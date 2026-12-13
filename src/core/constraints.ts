import { rule } from './rules';
import type { Constraint, ConstraintMode, ConstraintQuantity, DimKey, Driver, FeasiblePoint, Project, RatioPreset } from './types';
import { baffleRequirements, driverPositions, slotReserve } from './layout';
import { flangeOutline } from './driver';

/**
 * Dimension constraints: design decisions on the box's size and look (e.g. "minimize width", "tweeter height 950"),
 * applied to the designs that fit; Free parameters pick among what is left. W, H and D have their own rows (`DimConstraint`).
 * - '= value' on the tweeter height or a tweeter distance fixes one dimension exactly in the search.
 * - minimize / maximize (and '= value' on an area, and the inner ratio) keep the designs that fit nearest the best, one
 *   constraint after the other, in list order.
 */

export const CONSTRAINT_NAMES: Record<ConstraintQuantity, string> = {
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
  bottom: 'cm²',
  baffle: 'cm²',
  ratio: '',
  twHeight: 'mm',
  twTop: 'mm',
  twSide: 'mm',
};

export const MODE_NAMES: Record<ConstraintMode, string> = { value: '=', smallest: 'minimize', largest: 'maximize' };

/** Inner dimension ratios, smallest first. */
export const RATIOS: Record<RatioPreset, { label: string; r: [number, number, number] }> = {
  cuberoot2: { label: '1 : 1.26 : 1.59', r: [1, 2 ** (1 / 3), 2 ** (2 / 3)] },
  golden: { label: '1 : 1.62 : 2.62 (golden)', r: [1, 1.618, 2.618] },
};

/** The tweeter: the driver with the smallest flange, by its longer side (the first one on a tie). */
const flangeSize = (d: Driver): number => Math.max(flangeOutline(d).w, flangeOutline(d).h);
export const tweeterOf = (drivers: Driver[]): Driver | undefined =>
  drivers.reduce<Driver | undefined>((a, d) => (!a || flangeSize(d) < flangeSize(a) ? d : a), undefined);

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
      const layout = p.layout.align === 'auto' ? { ...p.layout, shift: pt.shift ?? 0 } : p.layout;
      const pos = driverPositions(p.drivers, layout, p.material, p.clearances, e.w, e.h, slotReserve(pt.vent, p.material)).find(
        (d) => d.driver === tw,
      );
      if (!pos) return 0;
      if (c.quantity === 'twHeight') return e.h - pos.y;
      if (c.quantity === 'twTop') return pos.y;
      return Math.min(pos.x, e.w - pos.x);
    }
  }
}

/** Constraints that take part: switched on, and a '= value' has its value. The inner ratio always takes part. */
export const activeConstraints = (cs: Constraint[]): Constraint[] =>
  cs.filter((c) => c.on && (c.quantity === 'ratio' || c.mode !== 'value' || (c.value !== undefined && c.value > 0)));

/** Quantities whose '= value' fixes one external dimension. */
const FIXES: Partial<Record<ConstraintQuantity, DimKey>> = { twHeight: 'h', twTop: 'h', twSide: 'w' };

/** Quantities the driver position moves (Driver position auto). */
const MOVES = (q: ConstraintQuantity) => q === 'twHeight' || q === 'twTop';

/**
 * Whether the constraint fixes a dimension (rather than filtering the designs that fit). With Driver position auto the
 * tweeter height and distance to top set where the drivers sit instead (see `shiftOptions`).
 */
export const fixesDim = (c: Constraint, p: Pick<Project, 'layout'>): boolean =>
  c.mode === 'value' && FIXES[c.quantity] !== undefined && !(p.layout.align === 'auto' && MOVES(c.quantity));

const fmt = (v: number) => (Math.round(v * 10) / 10).toString();

export interface FixedDims {
  /** External size per fixed dimension, with the constraint that fixes it. */
  dims: Partial<Record<DimKey, { ext: number; reason: string }>>;
  /** Driver position auto: the least external size a constraint needs, per dimension, with the constraint. */
  mins: Partial<Record<DimKey, { ext: number; reason: string }>>;
  /** Why a constraint can't be met by any box (empty when all can). */
  issues: string[];
}

/**
 * The dimensions the '= value' constraints fix. Tweeter height and tweeter to top give the height through the layout
 * (driver centres sit at a fixed offset from the top; with centre alignment the spare height is split above and
 * below); tweeter to side gives the width (the column sits at the centre plus the horizontal offset).
 */
export function fixedDims(p: Project): FixedDims {
  const out: FixedDims = { dims: {}, mins: {}, issues: [] };
  if (p.layout.align === 'auto') autoMins(p, out);
  for (const c of activeConstraints(p.constraints).filter((c) => fixesDim(c, p))) {
    const name = CONSTRAINT_NAMES[c.quantity];
    const v = c.value!;
    const dim = FIXES[c.quantity]!;
    const tw = tweeterOf(p.drivers);
    if (!tw) {
      out.issues.push(`${name}: no drivers.`);
      continue;
    }
    const req = baffleRequirements(p.drivers, p.layout, p.material, p.clearances);
    const a = req.firstCentreFromTop + req.centreOffsets[p.drivers.indexOf(tw)];
    const centre = p.layout.align === 'center';
    if (centre && c.quantity !== 'twSide' && p.enclosure === 'bassReflex' && p.vent.shape === 'slot' && p.vent.location !== 'rear') {
      // A front slot's band depends on the width, so the height can't be read off the layout.
      out.issues.push(`${name}: not with Driver position centre and a front slot. Use Driver position auto, or a rear slot.`);
      continue;
    }
    let ext: number;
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
    const cur = out.dims[dim];
    if (cur && Math.abs(cur.ext - ext) > 0.05) {
      out.issues.push(`${cur.reason} and ${name} = ${fmt(v)} disagree on the ${dim === 'w' ? 'width' : dim === 'h' ? 'height' : 'depth'}.`);
      continue;
    }
    out.dims[dim] = { ext, reason: `${name} = ${fmt(v)}` };
  }
  return out;
}

/** Where the tweeter centre is below the top edge with the drivers at the top, and how far they can move down at least. */
function tweeterTop(p: Project): { a: number; minExtH: number } | null {
  const tw = tweeterOf(p.drivers);
  if (!tw) return null;
  const req = baffleRequirements(p.drivers, p.layout, p.material, p.clearances);
  return { a: req.firstCentreFromTop + req.centreOffsets[p.drivers.indexOf(tw)], minExtH: req.minExtH };
}

/**
 * Driver position auto: '= value' on the tweeter height or distance to top sets where the drivers sit, so it only
 * bounds the height from below (drivers at the top, or at the bottom). Too small a value can't be met by any box.
 */
function autoMins(p: Project, out: FixedDims): void {
  const t = tweeterTop(p);
  for (const c of activeConstraints(p.constraints).filter((c) => c.mode === 'value' && MOVES(c.quantity))) {
    const name = CONSTRAINT_NAMES[c.quantity];
    const v = c.value!;
    if (!t) {
      out.issues.push(`${name}: no drivers.`);
      continue;
    }
    // Height: shift = H − v − a ≥ 0, and v ≥ minH − a (the drivers can go no lower). To top: shift = v − a ≥ 0.
    const [least, ext] = c.quantity === 'twHeight' ? [t.minExtH - t.a, v + t.a] : [t.a, t.minExtH + v - t.a];
    if (v < least - 0.05) {
      out.issues.push(`${name}: at least ${fmt(least)} (layout).`);
      continue;
    }
    const cur = out.mins.h;
    if (!cur || ext > cur.ext) out.mins.h = { ext, reason: `${name} = ${fmt(v)}` };
  }
}

/** Spare baffle height: how far the drivers can move down from the top (Driver position auto), mm. */
export function spareHeight(p: Project, extH: number): number {
  const t = tweeterTop(p);
  return t ? Math.max(0, extH - t.minExtH) : 0;
}

/** Driver position auto: whether a tweeter-height or tweeter-to-top constraint sets where the drivers sit. */
export const shiftLocked = (p: Project): boolean => activeConstraints(p.constraints).some((c) => MOVES(c.quantity));

/**
 * Driver position auto: the shifts to try for a box of external height `extH`, best first. A '= value' tweeter
 * constraint gives its own (none when the box can't meet it); minimize / maximize put the drivers at the bottom or the
 * top; else top, centre, bottom.
 */
export function shiftOptions(p: Project, extH: number): number[] {
  const t = tweeterTop(p);
  if (!t) return [0];
  const spare = Math.max(0, extH - t.minExtH);
  const c = activeConstraints(p.constraints).find((c) => MOVES(c.quantity));
  if (c?.mode === 'value') {
    const s = c.quantity === 'twHeight' ? extH - c.value! - t.a : c.value! - t.a;
    return s >= -0.05 && s <= spare + 0.05 ? [Math.min(spare, Math.max(0, s))] : [];
  }
  if (c) return [(c.mode === 'smallest') === (c.quantity === 'twHeight') ? spare : 0];
  return spare < 0.5 ? [0] : [0, spare / 2, spare];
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

/** One filtering step: what it is, and the points left after it (grid order). */
export interface ConstraintStep {
  label: string;
  keep: number[];
}

/**
 * The filtering steps, in order: first each dimension set to smallest / largest (W, H, D), then each constraint row in list
 * order, each keeping the points within half a tolerance of the best of those left (on the grid: the best value
 * only). The '= value' constraints that fix a dimension are already met by every point, so they are no step.
 */
export function constraintSteps(points: FeasiblePoint[], p: Project): ConstraintStep[] {
  let keep = points.map((_, i) => i);
  const steps: ConstraintStep[] = [];
  const dimFilters = DIMS.filter((d) => p.dimConstraints[d].on && p.dimConstraints[d].mode !== 'value');
  const filters = activeConstraints(p.constraints).filter((c) => !fixesDim(c, p));
  if (points.length === 0) return steps;
  /** Keeps the points within half a tolerance of the lowest cost. */
  const best = (label: string, costOf: (i: number) => number, tol: number) => {
    const costs = new Map(keep.map((i) => [i, costOf(i)]));
    const lo = Math.min(...costs.values());
    keep = keep.filter((i) => costs.get(i)! <= lo + tol / 2 + 1e-9);
    steps.push({ label, keep });
  };
  for (const d of dimFilters) {
    const sign = p.dimConstraints[d].mode === 'largest' ? -1 : 1;
    best(`${DIM_LABEL[d]}: ${MODE_NAMES[p.dimConstraints[d].mode]}`, (i) => sign * points[i].ext[d], rule(p, 'searchStep'));
  }
  if (filters.length === 0) return steps;
  const tol = tolerances(points, rule(p, 'searchStep'));
  for (const c of filters) best(constraintLabel(c), (i) => cost(c, constraintValue(c, points[i], p)), tol[c.quantity]);
  return steps;
}

/** Indices of the points the filtering constraints keep, in grid order (see `constraintSteps`). */
export function applyConstraints(points: FeasiblePoint[], p: Project): number[] {
  const steps = constraintSteps(points, p);
  return steps.length ? steps[steps.length - 1].keep : points.map((_, i) => i);
}

const DIM_LABEL: Record<DimKey, string> = { w: 'Width', h: 'Height', d: 'Depth' };

/** A constraint row in words, e.g. `Bottom area: minimize`, `Inner ratio closest to 1 : 1.26 : 1.59`. */
export function constraintLabel(c: Constraint): string {
  const name = CONSTRAINT_NAMES[c.quantity];
  if (c.quantity === 'ratio') return `${name} closest to ${RATIOS[c.preset ?? 'cuberoot2'].label}`;
  if (c.mode === 'value') return `${name} = ${fmt(c.value ?? 0)}${CONSTRAINT_UNITS[c.quantity] ? ` ${CONSTRAINT_UNITS[c.quantity]}` : ''}`;
  return `${name}: ${MODE_NAMES[c.mode]}`;
}

const DIMS: DimKey[] = ['w', 'h', 'd'];
