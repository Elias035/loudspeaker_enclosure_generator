import type { Driver, DriverShapeKind } from './types';

/**
 * Driver dimension file: one or more drivers read off a datasheet, usually by an AI.
 * The format is specified in docs/DRIVER_FILE_INSTRUCTIONS.md; keep the two in step.
 */
export const DRIVER_FORMAT = 'enclosure-generator/driver';
export const DRIVER_FORMAT_VERSION = 1;

/** One driver as written in the file. Lengths in mm, volume in litres. */
export interface DriverFileEntry {
  manufacturer: string;
  model: string;
  shape: DriverShapeKind;
  flangeDia: number;
  cutoutDia: number;
  mountDepth: number;
  basketDia?: number | null;
  magnetDia?: number | null;
  magnetDepth?: number | null;
  displacementL?: number | null;
  /** Where the numbers came from: datasheet title, revision or date. */
  source?: string;
  /** Assumptions and anything the app cannot represent (non-round flange, estimated cutout, …). */
  notes?: string;
}

export interface ImportedDriver {
  driver: Driver;
  notes?: string;
}

const REQUIRED_NUM = ['flangeDia', 'cutoutDia', 'mountDepth'] as const;
const OPTIONAL_NUM = ['basketDia', 'magnetDia', 'magnetDepth', 'displacementL'] as const;
const TEXT = ['manufacturer', 'model', 'source', 'notes'] as const;
const KEYS = new Set<string>(['shape', ...TEXT, ...REQUIRED_NUM, ...OPTIONAL_NUM]);
const SHAPES: DriverShapeKind[] = ['cone', 'cylinder'];

/** Smallest plausible flange: anything smaller is almost certainly inches or cm. */
const MIN_FLANGE_MM = 30;
const MAX_MM = 1000;

export class DriverFileError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join('\n'));
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Checks one entry; returns the problems found (empty = valid). */
function check(e: Record<string, unknown>, at: string): string[] {
  const out: string[] = [];
  const bad = (msg: string) => out.push(`${at}: ${msg}`);

  for (const k of Object.keys(e)) if (!KEYS.has(k)) bad(`unknown field "${k}" (allowed: ${[...KEYS].join(', ')})`);
  for (const k of ['manufacturer', 'model'] as const)
    if (typeof e[k] !== 'string' || !(e[k] as string).trim()) bad(`"${k}" must be a non-empty text`);
  for (const k of ['source', 'notes'] as const)
    if (e[k] !== undefined && e[k] !== null && typeof e[k] !== 'string') bad(`"${k}" must be text`);
  if (!SHAPES.includes(e.shape as DriverShapeKind)) bad(`"shape" must be "cone" or "cylinder"`);

  for (const k of REQUIRED_NUM) {
    if (!isNum(e[k])) bad(`"${k}" must be a number (mm)`);
    else if (e[k] <= 0 || e[k] > MAX_MM) bad(`"${k}" = ${e[k]} is out of range (mm, more than 0, at most ${MAX_MM})`);
  }
  for (const k of OPTIONAL_NUM) {
    const v = e[k];
    if (v === undefined || v === null) continue;
    if (!isNum(v)) bad(`"${k}" must be a number or null`);
    else if (v <= 0 || v > MAX_MM) bad(`"${k}" = ${v} is out of range (more than 0)`);
  }
  if (out.length) return out;

  const n = (k: (typeof OPTIONAL_NUM)[number]) => (isNum(e[k]) ? (e[k] as number) : undefined);
  const flange = e.flangeDia as number;
  const cutout = e.cutoutDia as number;
  const depth = e.mountDepth as number;
  const basket = n('basketDia') ?? cutout;
  const magnetDia = n('magnetDia');
  const magnetDepth = n('magnetDepth');
  const disp = n('displacementL');

  if (flange < MIN_FLANGE_MM) bad(`flangeDia = ${flange} mm is too small for a driver: convert inches (× 25.4) or cm (× 10) to mm`);
  if (cutout >= flange) bad(`cutoutDia (${cutout}) must be smaller than flangeDia (${flange}): the flange covers the hole`);
  if (basket > cutout) bad(`basketDia (${basket}) is larger than cutoutDia (${cutout}): the basket must pass through the cutout`);
  if (e.shape === 'cylinder' && (magnetDia !== undefined || magnetDepth !== undefined))
    bad(`magnetDia and magnetDepth are for shape "cone" only; omit them for a cylinder`);
  if (magnetDia !== undefined && magnetDia > basket) bad(`magnetDia (${magnetDia}) is larger than the basket (${basket})`);
  if (magnetDepth !== undefined && magnetDepth > depth) bad(`magnetDepth (${magnetDepth}) is larger than mountDepth (${depth})`);
  if (disp !== undefined) {
    // About the cylinder around everything behind the flange at most (published figures can be a little more:
    // they include the part inside the baffle hole). Twice that catches cm³ and Vd mix-ups, which are far off.
    const envelopeL = (Math.PI * (basket / 2) ** 2 * depth) / 1e6;
    if (disp > 2 * envelopeL)
      bad(
        `displacementL = ${disp} L is more than twice the ${envelopeL.toFixed(2)} L cylinder around the whole driver: ` +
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
      flangeDia: e.flangeDia,
      cutoutDia: e.cutoutDia,
      mountDepth: e.mountDepth,
    };
    for (const k of OPTIONAL_NUM) {
      const v = e[k];
      if (isNum(v)) driver[k] = v;
    }
    return { driver, notes: e.notes?.trim() || undefined };
  });
}
