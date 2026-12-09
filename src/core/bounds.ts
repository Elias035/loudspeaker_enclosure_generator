import type { DimKey, DimRef, Material, Project } from './types';
import { baffleRequirements, basketDia } from './layout';
import { ventConfigs } from './vent';
import { rule } from './rules';

/** Baffle thickness: the panel thickness unless set separately. */
export const baffleOf = (m: Material): number => m.baffle ?? m.panel;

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
  | 'manual constraint';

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

/** Allowed internal range of each dimension: driver-derived minimums combined with the user's constraints. */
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
    const widestFlange = maxBy(p.drivers, (d) => d.flangeDia);
    const widestBasket = maxBy(p.drivers, basketDia);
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
        reason: 'vent length inside the box + free space at its end (side of a square with one vent’s area)',
      });
    }
  }

  for (const dim of ['w', 'h', 'd'] as DimKey[]) {
    const c = p.constraints[dim];
    const label = `your ${c.ref === 'ext' ? 'external' : 'internal'} ${DIM_NAMES[dim]}`;
    if (c.fixed !== undefined) {
      const v = toInt(dim, c.fixed, c.ref, m);
      mins[dim].push({ value: v, label: 'manual constraint', reason: `${label} (fixed)` });
      maxs[dim].push({ value: v, label: 'manual constraint', reason: `${label} (fixed)` });
    } else {
      if (c.min !== undefined) mins[dim].push({ value: toInt(dim, c.min, c.ref, m), label: 'manual constraint', reason: `${label} minimum` });
      if (c.max !== undefined) maxs[dim].push({ value: toInt(dim, c.max, c.ref, m), label: 'manual constraint', reason: `${label} maximum` });
    }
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
