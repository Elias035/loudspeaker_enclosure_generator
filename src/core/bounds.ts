import type { DimKey, DimRef, Material, Project } from './types';
import { baffleRequirements } from './layout';
import { bodyOutline, flangeOutline } from './driver';
import { ventConfigs } from './vent';
import { rule } from './rules';
import { fixedDims } from './constraints';

/** Baffle thickness: the panel thickness unless set separately. */
export const baffleOf = (m: Material): number => m.baffle ?? m.panel;

/** A typical PVC pipe wall: PVC-U drain pipe Ø110 SN4 (EN 1401-1), 3.2 mm. */
export const DEFAULT_ROUND_VENT_WALL = 3.2;
/** Wall of a round vent tube: the user's value, else a typical PVC pipe wall. */
export const roundVentWall = (m: Material): number => m.ventWallRound ?? DEFAULT_ROUND_VENT_WALL;
/** Wall of a rectangular vent tube: the user's value, else the panel thickness (a slot built from board). */
export const rectVentWall = (m: Material): number => m.ventWallRect ?? m.panel;

/** External minus internal size for each dimension (simple joinery: baffle and back cover the full front/rear). */
export function extOffset(dim: DimKey, m: Material): number {
  return dim === 'd' ? baffleOf(m) + m.panel : 2 * m.panel;
}

export const toInt = (dim: DimKey, v: number, ref: DimRef, m: Material): number =>
  ref === 'int' ? v : v - extOffset(dim, m);

export const toExt = (dim: DimKey, vInt: number, m: Material): number => vInt + extOffset(dim, m);

export type LimitLabel =
  | 'minimum'
  | 'driver flange'
  | 'driver basket'
  | 'driver stack'
  | 'driver depth'
  | 'vent length'
  | 'your limit'
  | 'constraint';

export interface Limit {
  /** Internal mm. */
  value: number;
  /** Short source of the limit, for display. */
  label: LimitLabel;
  /** Longer explanation, for tooltips. */
  reason: string;
}

export interface DimRange {
  min: Limit;
  max: Limit | null;
}

export type Ranges = Record<DimKey, DimRange>;

export const DIM_NAMES: Record<DimKey, string> = { w: 'width', h: 'height', d: 'depth' };

function maxBy<T>(items: T[], f: (x: T) => number): T {
  return items.reduce((a, b) => (f(b) > f(a) ? b : a));
}

/** Allowed internal range of each dimension: driver-derived minimums and the fixing constraints ('=' on W, H, D or the tweeter). */
export function computeRanges(p: Project): Ranges {
  const m = p.material;
  const mins: Record<DimKey, Limit[]> = {
    w: [{ value: 1, label: 'minimum', reason: 'positive size' }],
    h: [{ value: 1, label: 'minimum', reason: 'positive size' }],
    d: [{ value: 1, label: 'minimum', reason: 'positive size' }],
  };
  const maxs: Record<DimKey, Limit[]> = { w: [], h: [], d: [] };

  if (p.drivers.length > 0) {
    const req = baffleRequirements(p.drivers, p.layout, m, p.clearances);
    const widestFlange = maxBy(p.drivers, (d) => flangeOutline(d).w);
    const widestBasket = maxBy(p.drivers, (d) => bodyOutline(d).w);
    const deepest = maxBy(p.drivers, (d) => d.mountDepth);
    mins.w.push({
      value: req.minExtW - extOffset('w', m),
      label: 'driver flange',
      reason: `baffle width: ${widestFlange.name} flange + side margins`,
    });
    mins.w.push({ value: req.minIntW, label: 'driver basket', reason: `internal width: ${widestBasket.name} basket + clearance` });
    mins.h.push({ value: req.minExtH - extOffset('h', m), label: 'driver stack', reason: 'baffle height: driver stack + margins' });
    mins.d.push({
      value: deepest.mountDepth - baffleOf(m) + rule(p, 'driverBackMin'),
      label: 'driver depth',
      reason: `driver depth: ${deepest.name} + rear clearance`,
    });
  }

  if (p.enclosure === 'bassReflex') {
    const need = ventConfigs(p).map((c) => c.insideLength + c.endGap);
    if (need.length) {
      mins.d.push({
        value: Math.min(...need),
        label: 'vent length',
        reason: 'vent length inside the box + free space at its inner end (Vent back (min)); folded once, when that takes less depth',
      });
    }
  }

  for (const dim of ['w', 'h', 'd'] as DimKey[]) {
    const c = p.dimConstraints[dim];
    if (!c.on || c.mode !== 'value' || c.value === undefined) continue;
    const v = toInt(dim, c.value, 'ext', m);
    const reason = `${DIM_NAMES[dim][0].toUpperCase()}${DIM_NAMES[dim].slice(1)} = ${c.value}`;
    mins[dim].push({ value: v, label: 'constraint', reason });
    maxs[dim].push({ value: v, label: 'constraint', reason });
  }
  const fixed = fixedDims(p);
  for (const [dim, f] of Object.entries(fixed.dims) as [DimKey, { ext: number; reason: string }][]) {
    const v = toInt(dim, f.ext, 'ext', m);
    mins[dim].push({ value: v, label: 'constraint', reason: f.reason });
    maxs[dim].push({ value: v, label: 'constraint', reason: f.reason });
  }
  for (const [dim, f] of Object.entries(fixed.mins) as [DimKey, { ext: number; reason: string }][]) {
    mins[dim].push({ value: toInt(dim, f.ext, 'ext', m), label: 'constraint', reason: f.reason });
  }

  const result = {} as Ranges;
  for (const dim of ['w', 'h', 'd'] as DimKey[]) {
    result[dim] = {
      min: maxBy(mins[dim], (l) => l.value),
      max: maxs[dim].length ? maxBy(maxs[dim], (l) => -l.value) : null,
    };
  }
  return result;
}

/** The automatic minimum of each dimension (drivers, vent), before any constraint, internal mm. */
export function autoMins(p: Project): Record<DimKey, Limit> {
  const off = { on: false, mode: 'smallest' as const };
  const r = computeRanges({ ...p, constraints: [], dimConstraints: { w: off, h: off, d: off } });
  return { w: r.w.min, h: r.h.min, d: r.d.min };
}
