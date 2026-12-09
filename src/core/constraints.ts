import type { Constraint, ConstraintMode, ConstraintQuantity, DimKey, Driver, FeasiblePoint, Project, RatioPreset } from './types';
import { baffleRequirements, driverPositions } from './layout';

/**
 * Dimension constraints: design decisions on the box's size and look (e.g. "smallest width", "tweeter height 950"),
 * applied before the performance goals rank what is left.
 * - '= value' on a dimension, the tweeter height or a tweeter distance fixes one dimension exactly in the search.
 * - smallest / largest (and '= value' on an area, and the inner ratio) keep the designs that fit nearest the best, one
 *   constraint after the other, in list order.
 */

export const CONSTRAINT_NAMES: Record<ConstraintQuantity, string> = {
  w: 'Width',
  h: 'Height',
  d: 'Depth',
  bottom: 'Bottom area',
  baffle: 'Baffle area',
  ratio: 'Inner ratio',
  twHeight: 'Tweeter height',
  twTop: 'Tweeter to top',
  twSide: 'Tweeter to side',
};

/** Tooltip per quantity, where the name alone isn't enough. */
export const CONSTRAINT_HINTS: Partial<Record<ConstraintQuantity, string>> = {
  bottom: 'Width × depth (external)',
  baffle: 'Width × height (external)',
  ratio: 'Inner width, height and depth closest to a ratio that spreads the standing waves. Sorted smallest to largest; the order of the dimensions doesn’t matter.',
  twHeight: 'Box bottom to the tweeter centre. Tweeter = the driver with the smallest flange.',
  twTop: 'Box top to the tweeter centre. Tweeter = the driver with the smallest flange.',
  twSide: 'Nearest side edge to the tweeter centre. Tweeter = the driver with the smallest flange.',
};

export const CONSTRAINT_UNITS: Record<ConstraintQuantity, string> = {
  w: 'mm',
  h: 'mm',
  d: 'mm',
  bottom: 'cm²',
  baffle: 'cm²',
  ratio: '',
  twHeight: 'mm',
  twTop: 'mm',
  twSide: 'mm',
};

export const MODE_NAMES: Record<ConstraintMode, string> = { value: '=', smallest: 'smallest', largest: 'largest' };

/** Inner dimension ratios, smallest first. */
export const RATIOS: Record<RatioPreset, { label: string; r: [number, number, number] }> = {
  cuberoot2: { label: '1 : 1.26 : 1.59', r: [1, 2 ** (1 / 3), 2 ** (2 / 3)] },
  golden: { label: '1 : 1.62 : 2.62 (golden)', r: [1, 1.618, 2.618] },
};

/** The tweeter: the driver with the smallest flange (the first one on a tie). */
export const tweeterOf = (drivers: Driver[]): Driver | undefined =>
  drivers.reduce<Driver | undefined>((a, d) => (!a || d.flangeDia < a.flangeDia ? d : a), undefined);

/** How far the sorted inner dimensions are from the ratio, % (largest log deviation after scaling). */
function ratioDeviation(pt: FeasiblePoint, preset: RatioPreset): number {
  const s = [pt.int.w, pt.int.h, pt.int.d].sort((a, b) => a - b);
  const r = RATIOS[preset].r;
  const logs = s.map((v, k) => Math.log(v / r[k]));
  const mean = (logs[0] + logs[1] + logs[2]) / 3;
  return 100 * Math.max(...logs.map((l) => Math.abs(l - mean)));
}

/** The quantity for a box (external). For the inner ratio: the deviation, %. */
export function constraintValue(c: Pick<Constraint, 'quantity' | 'preset'>, pt: FeasiblePoint, p: Project): number {
  const e = pt.ext;
  switch (c.quantity) {
    case 'bottom':
      return (e.w * e.d) / 100;
    case 'baffle':
      return (e.w * e.h) / 100;
    case 'ratio':
      return ratioDeviation(pt, c.preset ?? 'cuberoot2');
    case 'twHeight':
    case 'twTop':
    case 'twSide': {
      const tw = tweeterOf(p.drivers);
      const pos = driverPositions(p.drivers, p.layout, p.material, p.clearances, e.w, e.h).find((d) => d.driver === tw);
      if (!pos) return 0;
      if (c.quantity === 'twHeight') return e.h - pos.y;
      if (c.quantity === 'twTop') return pos.y;
      return Math.min(pos.x, e.w - pos.x);
    }
    default:
      return e[c.quantity];
  }
}

/** Constraints that take part: switched on, and a '= value' has its value. The inner ratio always takes part. */
export const activeConstraints = (cs: Constraint[]): Constraint[] =>
  cs.filter((c) => c.on && (c.quantity === 'ratio' || c.mode !== 'value' || (c.value !== undefined && c.value > 0)));

/** Quantities whose '= value' fixes one external dimension. */
const FIXES: Partial<Record<ConstraintQuantity, DimKey>> = { w: 'w', h: 'h', d: 'd', twHeight: 'h', twTop: 'h', twSide: 'w' };

/** Whether the constraint fixes a dimension (rather than filtering the designs that fit). */
export const fixesDim = (c: Constraint): boolean => c.mode === 'value' && c.quantity !== 'ratio' && FIXES[c.quantity] !== undefined;

const fmt = (v: number) => (Math.round(v * 10) / 10).toString();

export interface FixedDims {
  /** External size per fixed dimension, with the constraint that fixes it. */
  dims: Partial<Record<DimKey, { ext: number; reason: string }>>;
  /** Why a constraint can't be met by any box (empty when all can). */
  issues: string[];
}

/**
 * The dimensions the '= value' constraints fix. Tweeter height and tweeter to top give the height through the layout
 * (driver centres sit at a fixed offset from the top; with centre alignment the spare height is split above and
 * below); tweeter to side gives the width (the column sits at the centre plus the horizontal offset).
 */
export function fixedDims(p: Project): FixedDims {
  const out: FixedDims = { dims: {}, issues: [] };
  for (const c of activeConstraints(p.constraints).filter(fixesDim)) {
    const name = CONSTRAINT_NAMES[c.quantity];
    const v = c.value!;
    const dim = FIXES[c.quantity]!;
    let ext: number | null = v;
    if (c.quantity.startsWith('tw')) {
      const tw = tweeterOf(p.drivers);
      if (!tw) {
        out.issues.push(`${name}: no drivers.`);
        continue;
      }
      const req = baffleRequirements(p.drivers, p.layout, p.material, p.clearances);
      const a = req.firstCentreFromTop + req.centreOffsets[p.drivers.indexOf(tw)];
      const centre = p.layout.align === 'center';
      if (c.quantity === 'twHeight') {
        // Top: v = H − a. Centre (H above the minimum): v = H − a − (H − minH)/2.
        ext = v + a;
        if (centre && ext > req.minExtH) ext = 2 * (v + a) - req.minExtH;
      } else if (c.quantity === 'twTop') {
        if (!centre) {
          if (Math.abs(v - a) > 0.05) out.issues.push(`${name}: the layout sets it to ${fmt(a)} (top alignment).`);
          continue;
        }
        if (v < a - 0.05) {
          out.issues.push(`${name}: at least ${fmt(a)} (layout).`);
          continue;
        }
        ext = req.minExtH + 2 * (v - a);
      } else {
        ext = 2 * (v + Math.abs(p.layout.offsetX));
      }
    }
    const cur = out.dims[dim];
    if (cur && Math.abs(cur.ext - ext) > 0.05) {
      out.issues.push(`${cur.reason} and ${name} = ${fmt(v)} disagree on the ${dim === 'w' ? 'width' : dim === 'h' ? 'height' : 'depth'}.`);
      continue;
    }
    out.dims[dim] = { ext, reason: `${name} = ${fmt(v)}` };
  }
  return out;
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
};

/**
 * Tolerance per quantity: differences smaller than this count as equal. One search step for lengths; for areas, what
 * one step on the shorter side changes; for the ratio, what one step on the middle dimension changes.
 */
export function tolerances(points: FeasiblePoint[], step: number): Record<ConstraintQuantity, number> {
  const wd = median(points.map((pt) => Math.min(pt.ext.w, pt.ext.d)));
  const wh = median(points.map((pt) => Math.min(pt.ext.w, pt.ext.h)));
  const mid = median(points.map((pt) => [pt.int.w, pt.int.h, pt.int.d].sort((a, b) => a - b)[1]));
  return {
    w: step,
    h: step,
    d: step,
    bottom: (step * wd) / 100 || 1,
    baffle: (step * wh) / 100 || 1,
    ratio: (100 * step) / mid || 1,
    twHeight: step,
    twTop: step,
    twSide: step,
  };
}

/** A filtering constraint's cost, smaller is better. */
function cost(c: Constraint, v: number): number {
  if (c.quantity === 'ratio') return v;
  if (c.mode === 'smallest') return v;
  if (c.mode === 'largest') return -v;
  return Math.abs(v - (c.value ?? 0));
}

/**
 * Indices of the points the filtering constraints keep, in grid order. Each constraint, in list order, keeps the
 * points within half a tolerance of the best of those left (on the grid: the best value only). The '= value' constraints that fix a dimension are already
 * met by every point.
 */
export function applyConstraints(points: FeasiblePoint[], p: Project): number[] {
  let keep = points.map((_, i) => i);
  const filters = activeConstraints(p.constraints).filter((c) => !fixesDim(c));
  if (filters.length === 0 || points.length === 0) return keep;
  const tol = tolerances(points, p.step);
  for (const c of filters) {
    const costs = new Map(keep.map((i) => [i, cost(c, constraintValue(c, points[i], p))]));
    const best = Math.min(...costs.values());
    keep = keep.filter((i) => costs.get(i)! <= best + tol[c.quantity] / 2 + 1e-9);
  }
  return keep;
}
