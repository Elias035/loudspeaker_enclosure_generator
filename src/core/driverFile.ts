import type { Driver, DriverShapeKind } from './types';

/**
 * Driver dimension file: one or more drivers read off a datasheet, usually by an AI.
 * The format is specified in docs/DRIVER_FILE_INSTRUCTIONS.md; keep the two in step.
 */
export const DRIVER_FORMAT = 'enclosure-generator/driver';
export const DRIVER_FORMAT_VERSION = 1;

/** One driver as written in the file. Lengths in mm, volume in litres. Rectangles are width × height as mounted. */
export interface DriverFileEntry {
  manufacturer: string;
  model: string;
  shape: DriverShapeKind;
  /** Round flange: its Ø. Rectangular flange: flangeW and flangeH instead (with flangeCornerR when rounded). */
  flangeDia?: number;
  flangeW?: number;
  flangeH?: number;
  flangeCornerR?: number | null;
  /** Cone or cylinder: round cutout. Box: cutoutW and cutoutH instead. */
  cutoutDia?: number;
  cutoutW?: number;
  cutoutH?: number;
  mountDepth: number;
  basketDia?: number | null;
  magnetDia?: number | null;
  magnetDepth?: number | null;
  /** Box: body size inside the box. Empty = the cutout. */
  bodyW?: number | null;
  bodyH?: number | null;
  displacementL?: number | null;
  /** Where the numbers came from: datasheet title, revision or date. */
  source?: string;
  /** Assumptions and anything the app cannot represent (estimated cutout, …). */
  notes?: string;
}

export interface ImportedDriver {
  driver: Driver;
  notes?: string;
}

/** Size fields (mm, or L for the displacement). Which ones a driver needs depends on its flange and shape. */
const SIZES = [
  'flangeDia',
  'flangeW',
  'flangeH',
  'flangeCornerR',
  'cutoutDia',
  'cutoutW',
  'cutoutH',
  'mountDepth',
  'basketDia',
  'magnetDia',
  'magnetDepth',
  'bodyW',
  'bodyH',
  'displacementL',
] as const;
type SizeKey = (typeof SIZES)[number];
/** Sizes that may be left out or null (estimated or defaulted by the app). */
const NULLABLE = new Set<string>(['flangeCornerR', 'basketDia', 'magnetDia', 'magnetDepth', 'bodyW', 'bodyH', 'displacementL']);
const TEXT = ['manufacturer', 'model', 'source', 'notes'] as const;
const KEYS = new Set<string>(['shape', ...TEXT, ...SIZES]);
const SHAPES: DriverShapeKind[] = ['cone', 'cylinder', 'box'];

/** Smallest plausible flange (its longer side): anything smaller is almost certainly inches or cm. */
const MIN_FLANGE_MM = 30;
const MAX_MM = 1000;

export class DriverFileError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join('\n'));
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const given = (v: unknown) => v !== undefined && v !== null;

/** Checks one entry; returns the problems found (empty = valid). */
function check(e: Record<string, unknown>, at: string): string[] {
  const out: string[] = [];
  const bad = (msg: string) => out.push(`${at}: ${msg}`);

  for (const k of Object.keys(e)) if (!KEYS.has(k)) bad(`unknown field "${k}" (allowed: ${[...KEYS].join(', ')})`);
  for (const k of ['manufacturer', 'model'] as const)
    if (typeof e[k] !== 'string' || !(e[k] as string).trim()) bad(`"${k}" must be a non-empty text`);
  for (const k of ['source', 'notes'] as const)
    if (e[k] !== undefined && e[k] !== null && typeof e[k] !== 'string') bad(`"${k}" must be text`);
  if (!SHAPES.includes(e.shape as DriverShapeKind)) bad(`"shape" must be "cone", "cylinder" or "box"`);

  for (const k of SIZES) {
    const v = e[k];
    if (!given(v)) continue;
    if (!isNum(v)) bad(`"${k}" must be a number ${k === 'displacementL' ? '(litres)' : '(mm)'}${NULLABLE.has(k) ? ' or null' : ''}`);
    else if (v < 0 || (v === 0 && k !== 'flangeCornerR') || v > MAX_MM) bad(`"${k}" = ${v} is out of range (more than 0, at most ${MAX_MM})`);
  }
  if (!given(e.mountDepth)) bad(`"mountDepth" must be a number (mm)`);
  if (out.length) return out;

  const n = (k: SizeKey) => (isNum(e[k]) ? (e[k] as number) : undefined);
  const has = (k: SizeKey) => given(e[k]);
  const box = e.shape === 'box';
  const rectFlange = has('flangeW') || has('flangeH');

  // Which fields go together: a round or a rectangular flange; a round cutout and basket, or a box's rectangles.
  if (rectFlange) {
    if (has('flangeDia')) bad(`give either "flangeDia" (round flange) or "flangeW" and "flangeH" (rectangular), not both`);
    if (!has('flangeW') || !has('flangeH')) bad(`a rectangular flange needs both "flangeW" and "flangeH"`);
  } else {
    if (!has('flangeDia')) bad(`"flangeDia" must be a number (mm), or give "flangeW" and "flangeH" for a rectangular flange`);
    if (has('flangeCornerR')) bad(`"flangeCornerR" is for a rectangular flange (flangeW, flangeH) only`);
  }
  if (box) {
    if (!has('cutoutW') || !has('cutoutH')) bad(`shape "box" needs "cutoutW" and "cutoutH" (the rectangular cutout)`);
    for (const k of ['cutoutDia', 'basketDia', 'magnetDia', 'magnetDepth'] as const)
      if (has(k)) bad(`"${k}" is for shape "cone" or "cylinder"; a box has "cutoutW", "cutoutH", "bodyW", "bodyH"`);
  } else {
    if (!has('cutoutDia')) bad(`"cutoutDia" must be a number (mm)`);
    for (const k of ['cutoutW', 'cutoutH', 'bodyW', 'bodyH'] as const)
      if (has(k)) bad(`"${k}" is for shape "box" only; a ${String(e.shape)} has "cutoutDia" and "basketDia"`);
    if (e.shape === 'cylinder' && (has('magnetDia') || has('magnetDepth')))
      bad(`magnetDia and magnetDepth are for shape "cone" only; omit them for a cylinder`);
  }
  if (out.length) return out;

  const depth = n('mountDepth')!;
  const fw = rectFlange ? n('flangeW')! : n('flangeDia')!;
  const fh = rectFlange ? n('flangeH')! : fw;
  const flangeName = rectFlange ? `the flange (${fw} × ${fh})` : `flangeDia (${fw})`;
  if (Math.max(fw, fh) < MIN_FLANGE_MM)
    bad(`the flange (${Math.max(fw, fh)} mm) is too small for a driver: convert inches (× 25.4) or cm (× 10) to mm`);
  const cr = n('flangeCornerR');
  if (cr !== undefined && cr > Math.min(fw, fh) / 2)
    bad(`flangeCornerR (${cr}) is more than half the flange's shorter side (${Math.min(fw, fh)})`);

  let envelopeL: number;
  if (box) {
    const cw = n('cutoutW')!;
    const ch = n('cutoutH')!;
    const bw = n('bodyW') ?? cw;
    const bh = n('bodyH') ?? ch;
    const fits = rectFlange ? cw < fw && ch < fh : Math.hypot(cw, ch) < fw;
    if (!fits) bad(`the cutout (${cw} × ${ch}) must lie inside ${flangeName}: the flange covers the hole`);
    if (bw > cw || bh > ch) bad(`the body (${bw} × ${bh}) is larger than the cutout (${cw} × ${ch}): the body must pass through the cutout`);
    envelopeL = (bw * bh * depth) / 1e6;
  } else {
    const cutout = n('cutoutDia')!;
    const basket = n('basketDia') ?? cutout;
    const magnetDia = n('magnetDia');
    const magnetDepth = n('magnetDepth');
    if (cutout >= Math.min(fw, fh)) bad(`cutoutDia (${cutout}) must be smaller than ${flangeName}: the flange covers the hole`);
    if (basket > cutout) bad(`basketDia (${basket}) is larger than cutoutDia (${cutout}): the basket must pass through the cutout`);
    if (magnetDia !== undefined && magnetDia > basket) bad(`magnetDia (${magnetDia}) is larger than the basket (${basket})`);
    if (magnetDepth !== undefined && magnetDepth > depth) bad(`magnetDepth (${magnetDepth}) is larger than mountDepth (${depth})`);
    envelopeL = (Math.PI * (basket / 2) ** 2 * depth) / 1e6;
  }
  const disp = n('displacementL');
  if (disp !== undefined) {
    // About the envelope around everything behind the flange at most (published figures can be a little more: they
    // include the part inside the baffle hole). Twice that catches cm³ and Vd mix-ups, which are far off.
    if (disp > 2 * envelopeL)
      bad(
        `displacementL = ${disp} L is more than twice the ${envelopeL.toFixed(2)} L ${box ? 'box' : 'cylinder'} around the whole driver: ` +
          `is it in cm³ (÷ 1000), or the cone's Vd (Sd × Xmax), which is not the driver's displacement?`,
      );
  }
  return out;
}

/**
 * Reads a driver dimension file. Throws DriverFileError listing every problem, worded so it can be passed back to
 * whoever (or whatever) wrote the file.
 */
export function parseDriverFile(json: string, newId: () => string): ImportedDriver[] {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch (e) {
    throw new DriverFileError([`not valid JSON: ${(e as Error).message}`]);
  }
  const f = data as Record<string, unknown> | null;
  if (!f || typeof f !== 'object' || Array.isArray(f)) throw new DriverFileError(['the file must be a JSON object']);
  if (f.format !== DRIVER_FORMAT) throw new DriverFileError([`"format" must be "${DRIVER_FORMAT}"`]);
  if (f.version !== DRIVER_FORMAT_VERSION)
    throw new DriverFileError([`"version" must be ${DRIVER_FORMAT_VERSION} (this file says ${JSON.stringify(f.version)})`]);
  if (!Array.isArray(f.drivers) || f.drivers.length === 0) throw new DriverFileError(['"drivers" must be a non-empty list']);

  const problems: string[] = [];
  f.drivers.forEach((e, i) => {
    const at = `drivers[${i}]` + (e && typeof e === 'object' && 'model' in e ? ` (${String(e.model)})` : '');
    if (!e || typeof e !== 'object' || Array.isArray(e)) problems.push(`${at}: must be an object`);
    else problems.push(...check(e as Record<string, unknown>, at));
  });
  if (problems.length) throw new DriverFileError(problems);

  return (f.drivers as DriverFileEntry[]).map((e) => {
    const driver: Driver = {
      id: newId(),
      name: `${e.manufacturer.trim()} ${e.model.trim()}`,
      shape: e.shape,
      ...(isNum(e.flangeW) ? { flange: 'rect' as const } : {}),
      mountDepth: e.mountDepth,
    };
    for (const k of SIZES) {
      const v = e[k];
      if (isNum(v)) driver[k] = v;
    }
    return { driver, notes: e.notes?.trim() || undefined };
  });
}
