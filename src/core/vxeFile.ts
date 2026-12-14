import type { Driver, Project } from './types';
import { driverTS, findDriver, type DriverDbRow } from './driverDb';
import { seriesParallel, type VentModel, type Wiring } from './ventModel';

/**
 * VituixCAD Enclosure tool file (.vxe). No published spec: the format was read off sample files
 * (src/core/testdata/vxe). Flat XML, one element per form control, invariant-culture numbers:
 *
 *   <?xml …?><!--VituixCAD ENCLOSURE FILE--><ENCLOSURE><txtBoxRVb>90</txtBoxRVb>…</ENCLOSURE>
 *
 * VituixCAD's vent tuning (fits every sample exactly, at a fixed Qa):
 *   Fb ∝ √( N·S₁ / (Vb·(L + k·D₁)) )
 * with S₁ and D₁ the area and Ø of ONE vent and k the end correction in units of that Ø.
 *
 * txtBoxRVb is the net volume as entered. VituixCAD simulates with an effective volume, scaled up for box absorption
 * (more as Qa goes down), and its Info page shows that one: 8.0 l entered at Qa 25 shows Vb=8.4 l; a high Qa shows
 * 8.0 l. That is why Qa shifts Fb with the same vent, while Ql doesn't.
 */

/** What an enclosure file holds that this app can use, in VituixCAD's units. */
export interface VxeEnclosure {
  type: 'closed' | 'bassReflex';
  /** Net volume, litres. */
  vb: number;
  /** Tuning (bass reflex) or system resonance with the drivers (closed) VituixCAD computed, Hz. */
  fb: number;
  /** Box absorption and leakage loss Qs (used by the vent model, see ventModel.ts). */
  qa: number;
  ql: number;
  vent?: {
    /** Tube length, cm. */
    lengthCm: number;
    /** Inner area of one vent, cm². */
    areaCm2: number;
    count: number;
    /** End correction, in units of one vent's Ø. */
    endCorrection: number;
    qp: number;
  };
  /** Input voltage the file is set to (Eg), V, when present. Vent air velocity scales with it. */
  eg?: number;
  /** Power to Re (Pg), W, when present: Eg² over the drivers' total Re as wired. VituixCAD keeps it in step with Eg. */
  pg?: number;
  /**
   * Everything in the file that can change the vent's air velocity except the input level (driver, connection, box,
   * vent, losses, filters, …), as one string: when it changes, a VmaxR read earlier no longer applies.
   */
  signature: string;
  /** The drivers the file was made for. */
  driver: {
    name: string;
    manufacturer: string;
    model: string;
    /** As VituixCAD shows it: `2 drivers`. */
    count: string;
    /** Number of drivers. */
    n: number;
    wiring: Wiring;
    /** Extra moving mass per driver, g. */
    mmeG: number;
    /** Series resistance, Ω. */
    rsOhm: number;
  };
  /** What in the file the vent model (ventModel.ts) doesn't cover: filters, passive parts, isobaric loading. */
  modelGaps: string[];
}

export class VxeFileError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join('\n'));
  }
}

/** Fields left out of the signature: the input level (velocity scales with it) and display or database settings. */
const SIGNATURE_IGNORES = new Set([
  'txtEg',
  'txtPg',
  'optEg',
  'optPg',
  'LocalDatabase',
  'chkOnlineDatabase',
  'chkDiffraction',
  'txtDiffractionFile',
  'chkShowElectrical',
  'cmsShowInductance',
]);

/** Settings the vent model doesn't simulate: when one is on, the velocity has to come from VituixCAD (VmaxR). */
const MODEL_GAPS: Record<string, string> = {
  chkIsobaric: 'isobaric drivers',
  chkHP: 'high-pass filter',
  chkLP: 'low-pass filter',
  chkSLP: 'low shelf',
  chkSHP: 'high shelf',
  chkPEQ1: 'PEQ 1',
  chkPEQ2: 'PEQ 2',
  chkLT: 'Linkwitz transform',
  chkCs: 'series capacitor',
  chkLs: 'series inductor',
  chkCp: 'parallel capacitor',
  chkLp: 'parallel inductor',
  chkRp: 'parallel resistor',
};

const TYPES: Record<string, VxeEnclosure['type']> = { Closed: 'closed', 'Bass reflex': 'bassReflex' };

const unescape = (s: string): string =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');

/** The ENCLOSURE element's children as name → text. Self-closing elements are empty text. */
function fields(text: string): Map<string, string> | null {
  const body = /<ENCLOSURE>([\s\S]*)<\/ENCLOSURE>/.exec(text)?.[1];
  if (body === undefined) return null;
  const out = new Map<string, string>();
  for (const m of body.matchAll(/<(\w+)\s*\/>|<(\w+)>([\s\S]*?)<\/\2>/g)) {
    if (m[1]) out.set(m[1], '');
    else out.set(m[2], unescape(m[3]).trim());
  }
  return out;
}

/** Reads a .vxe file. Throws VxeFileError listing every problem. */
export function parseVxe(text: string): VxeEnclosure {
  const f = fields(text);
  if (!f) throw new VxeFileError(['not a VituixCAD enclosure file (no <ENCLOSURE> element)']);
  const problems: string[] = [];

  const typeText = f.get('cmbEnclosureType');
  const type = typeText !== undefined ? TYPES[typeText] : undefined;
  if (typeText === undefined) problems.push('missing enclosure type (cmbEnclosureType)');
  else if (!type) problems.push(`enclosure type "${typeText}" is not supported (only Closed and Bass reflex)`);

  const num = (key: string, what: string, positive = true): number => {
    const s = f.get(key);
    if (s === undefined) {
      problems.push(`missing ${what} (${key})`);
      return NaN;
    }
    const v = Number(s);
    if (!s || !Number.isFinite(v) || (positive && v <= 0)) problems.push(`${what} (${key}) is not a ${positive ? 'positive ' : ''}number: "${s}"`);
    return v;
  };

  const vb = num('txtBoxRVb', 'net volume');
  const fb = num('txtBoxRFb', 'Fb');
  const qa = num('txtBoxRQa', 'Qa');
  const ql = num('txtBoxRQl', 'Ql');
  let vent: VxeEnclosure['vent'];
  if (type === 'bassReflex') {
    vent = {
      lengthCm: num('txtVentRLen', 'vent length'),
      areaCm2: num('txtVentRArea', 'vent area'),
      count: num('txtVentRNbr', 'number of vents'),
      endCorrection: num('txtEndCorR', 'end correction', false),
      qp: num('txtVentRQp', 'Qp'),
    };
    if (Number.isFinite(vent.count) && !Number.isInteger(vent.count)) problems.push(`number of vents is not a whole number: ${vent.count}`);
    if (vent.endCorrection < 0) problems.push(`end correction is negative: ${vent.endCorrection}`);
  }
  if (problems.length) throw new VxeFileError(problems);

  const signature = [...f]
    .filter(([key]) => !SIGNATURE_IGNORES.has(key))
    .map(([key, val]) => `${key}=${val}`)
    .join('|');
  const egText = f.get('txtEg');
  const eg = egText !== undefined && Number(egText) > 0 ? Number(egText) : undefined;
  const pgText = f.get('txtPg');
  const pg = pgText !== undefined && Number(pgText) > 0 ? Number(pgText) : undefined;
  const name = f.get('txtDrvName') || [f.get('DrvManufacturer'), f.get('DrvModel')].filter(Boolean).join(' ');
  const countText = f.get('cmbDriverCount') ?? '';
  const on = (k: string) => f.get(k) === 'True';
  const opt = (k: string) => (Number(f.get(k)) > 0 ? Number(f.get(k)) : 0);
  const wiring: Wiring = on('optDriverParallel') ? 'parallel' : on('optDriverConn22') ? '2x2' : on('optDriverConn33') ? '3x3' : 'series';
  const modelGaps = Object.entries(MODEL_GAPS)
    .filter(([k]) => on(k))
    .map(([, what]) => what);
  return {
    type: type!,
    vb,
    fb,
    qa,
    ql,
    vent,
    ...(eg !== undefined ? { eg } : {}),
    ...(pg !== undefined ? { pg } : {}),
    signature,
    driver: {
      name,
      manufacturer: f.get('DrvManufacturer') ?? '',
      model: f.get('DrvModel') ?? '',
      count: countText,
      n: parseInt(countText, 10) || 1,
      wiring,
      mmeG: opt('txtMme'),
      rsOhm: opt('txtRs'),
    },
    modelGaps,
  };
}

/** What in a valid file the app can't build, or null. */
export function vxeIssue(v: VxeEnclosure): string | null {
  const n = v.vent?.count;
  return n === undefined || n === 1 || n === 2 ? null : `${n} vents: the app supports 1 or 2`;
}

/**
 * Merges a VituixCAD enclosure into the project: type, net volume and, for bass reflex, the vent's total area,
 * length and count (as the vent as set), end correction, Fb, input voltage and acoustic signature (for the air velocity). Everything else (drivers, panels, vent shape and placement) is kept.
 * `firstImport`: the file was just chosen; the number of vents to build follows the file's.
 * Throws VxeFileError when the file has more vents than the app supports.
 */
export function applyVxe(p: Project, v: VxeEnclosure, firstImport = false): Project {
  const issue = vxeIssue(v);
  if (issue) throw new VxeFileError([issue]);
  const out: Project = { ...p, enclosure: v.type, netVolumeL: v.vb };
  if (v.vent) {
    const n = v.vent.count as 1 | 2;
    out.vent = {
      ...p.vent,
      areaCm2: v.vent.areaCm2 * n,
      length: v.vent.lengthCm * 10,
      // The file's count is the vent as set. The count to build follows it on the first import only, then stays the
      // user's choice (same Fb either way).
      refCount: n,
      ...(firstImport ? { count: n } : {}),
      endCorrection: v.vent.endCorrection,
      fileSig: v.signature,
      fb: v.fb,
      ...(v.eg !== undefined ? { inputV: v.eg } : {}),
    };
  }
  return out;
}

/** Whether a driver in the list looks like the one the file was made for (its model in the name, case ignored). */
export function driverMatches(drivers: Driver[], v: VxeEnclosure): boolean {
  const model = v.driver.model.trim().toLowerCase();
  return !model || drivers.some((d) => d.name.toLowerCase().includes(model));
}

/**
 * The vent model for a bass reflex file, with the driver's T/S from VituixCAD's driver database; or why there is none.
 */
export function ventModelFor(v: VxeEnclosure, db: DriverDbRow[]): { model: VentModel } | { why: string } {
  if (!v.vent) return { why: 'not a bass reflex file' };
  if (v.modelGaps.length) return { why: `the file uses ${v.modelGaps.join(', ')}, which the app doesn't simulate` };
  if (v.eg === undefined) return { why: 'the file has no input voltage' };
  const row = findDriver(db, v.driver.manufacturer, v.driver.model);
  if (!row) return { why: `${v.driver.manufacturer} ${v.driver.model} is not in the driver database` };
  try {
    seriesParallel(v.driver.n, v.driver.wiring);
    const n = v.vent.count as 1 | 2;
    return {
      model: {
        driverName: `${row.manufacturer} ${row.model}`,
        ts: driverTS(row),
        count: v.driver.n,
        wiring: v.driver.wiring,
        mmeG: v.driver.mmeG,
        rsOhm: v.driver.rsOhm,
        fb: v.fb,
        qa: v.qa,
        ql: v.ql,
        qp: v.vent.qp,
        areaCm2: v.vent.areaCm2 * n,
        length: v.vent.lengthCm * 10,
        ventCount: n,
        endCorrection: v.vent.endCorrection,
        netVolumeL: v.vb,
        inputV: v.eg,
        fileSig: v.signature,
      },
    };
  } catch (e) {
    return { why: (e as Error).message };
  }
}
