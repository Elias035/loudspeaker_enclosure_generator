import type { Driver, FeasiblePoint, Goal, GoalKind, GoalQuantity, Project, RatioPreset } from './types';
import { baffleOf } from './bounds';
import { driverPositions } from './layout';
import { ventBackDeficit } from './vent';

/** Driver back clearance counts up to this much ("prefer more", saturating), mm. */
export const DRIVER_BACK_SATURATION = 100;

export const GOAL_NAMES: Record<GoalQuantity, string> = {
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
export const GOAL_HINTS: Partial<Record<GoalQuantity, string>> = {
  bottom: 'Width × depth (external)',
  baffle: 'Width × height (external)',
  ratio: 'Inner width, height and depth in a ratio that spreads the standing waves. Sorted smallest to largest; the order of the dimensions doesn’t matter.',
  twHeight: 'Box bottom to the tweeter centre. Tweeter = the driver with the smallest flange.',
  twTop: 'Box top to the tweeter centre. Tweeter = the driver with the smallest flange.',
  twSide: 'Nearest side edge to the tweeter centre. Tweeter = the driver with the smallest flange.',
};

export const GOAL_UNITS: Record<GoalQuantity, string> = {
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

/** Quantities that only make sense as 'aim at'. */
export const AIM_ONLY = new Set<GoalQuantity>(['ratio', 'twHeight', 'twTop', 'twSide']);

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

/** The goal's quantity for a box (external). For the inner ratio: the deviation, %. */
export function goalValue(g: Pick<Goal, 'quantity' | 'preset'>, pt: FeasiblePoint, p: Project): number {
  const e = pt.ext;
  switch (g.quantity) {
    case 'bottom':
      return (e.w * e.d) / 100;
    case 'baffle':
      return (e.w * e.h) / 100;
    case 'ratio':
      return ratioDeviation(pt, g.preset ?? 'cuberoot2');
    case 'twHeight':
    case 'twTop':
    case 'twSide': {
      const tw = tweeterOf(p.drivers);
      const pos = driverPositions(p.drivers, p.layout, p.material, p.clearances, e.w, e.h).find((d) => d.driver === tw);
      if (!pos) return 0;
      if (g.quantity === 'twHeight') return e.h - pos.y;
      if (g.quantity === 'twTop') return pos.y;
      return Math.min(pos.x, e.w - pos.x);
    }
    default:
      return e[g.quantity];
  }
}

/**
 * How the Pareto front is formed (temporary, to compare):
 * - A: user goals and built-in goals are all axes.
 * - B: user goals are the axes; among designs equal on them, the built-in goals decide.
 * - C: user goals only.
 */
export type ScoringMode = 'A' | 'B' | 'C';

/** Goals that take part: switched on, and an aim has its target. */
export const activeGoals = (goals: Goal[]): Goal[] =>
  goals.filter((g) => g.on && (g.kind !== 'aim' || g.quantity === 'ratio' || (g.target !== undefined && g.target > 0)));

/** Driver back clearance short of saturation, mm (0 = saturated). */
function driverBackDeficit(p: Project, pt: FeasiblePoint): number {
  if (p.drivers.length === 0) return 0;
  const deepest = Math.max(...p.drivers.map((d) => d.mountDepth));
  const clearance = pt.int.d + baffleOf(p.material) - deepest;
  return Math.max(0, DRIVER_BACK_SATURATION - clearance);
}

/** Built-in "prefer more" goals as deficits (smaller is better), mm: driver back, then vent back. */
export function builtinDeficits(p: Project, pt: FeasiblePoint): number[] {
  const out = [driverBackDeficit(p, pt)];
  if (pt.vent) out.push(ventBackDeficit(pt.vent));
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
function tolerances(points: FeasiblePoint[], step: number): Record<GoalQuantity, number> {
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

/** Goal cost, smaller is better. */
function cost(g: Goal, v: number): number {
  if (g.quantity === 'ratio') return v;
  if (g.kind === 'min') return v;
  if (g.kind === 'max') return -v;
  return Math.abs(v - (g.target ?? 0));
}

const MIN_WORDS: Partial<Record<GoalQuantity, string>> = { w: 'narrowest', h: 'lowest', d: 'shallowest' };
const MAX_WORDS: Partial<Record<GoalQuantity, string>> = { w: 'widest', h: 'tallest', d: 'deepest' };

/** Short label for the design that does best on a goal, e.g. `narrowest`, `tweeter height on target`. */
export function goalLabel(q: GoalQuantity, kind: GoalKind): string {
  const name = GOAL_NAMES[q].toLowerCase();
  if (q === 'ratio') return 'best inner ratio';
  if (kind === 'aim' || AIM_ONLY.has(q)) return `${name} on target`;
  if (kind === 'min') return MIN_WORDS[q] ?? `smallest ${name}`;
  return MAX_WORDS[q] ?? `largest ${name}`;
}

/** A front member worth listing, with why. */
export interface FrontPick {
  /** Index into the points. */
  i: number;
  labels: string[];
}

export interface FrontScore {
  /** Indices of every front member (grid order). */
  front: number[];
  /** The best design per goal, then the most balanced one. Several reasons on one design share a row. */
  picks: FrontPick[];
}

/**
 * The Pareto front: the designs no other design beats on every goal, with differences below the tolerance counted as
 * equal. Designs equal on every goal are kept once: fewest vents and squarest first, then the most free space to the
 * side panels, then grid order. Empty when no user goal is active.
 *
 * Picks: for each user goal the front member best on it (built-in goals get no label), and the balanced one: the
 * member whose worst goal is least bad, each goal (built-ins included, in every mode) scaled to its range over the front.
 */
export function scoreFront(points: FeasiblePoint[], p: Project, mode: ScoringMode): FrontScore {
  const goals = activeGoals(p.goals);
  if (goals.length === 0 || points.length === 0) return { front: [], picks: [] };
  const tol = tolerances(points, p.step);
  const items = points.map((pt, i) => {
    const userRaw = goals.map((g) => cost(g, goalValue(g, pt, p)));
    // Built-ins always count for balance; for the front only in modes A and B.
    const builtRaw = builtinDeficits(p, pt);
    const user = userRaw.map((v, k) => Math.round(v / tol[goals[k].quantity]));
    const built = mode === 'C' ? [] : builtRaw.map((v) => Math.round(v / p.step));
    return { i, user, built, all: [...user, ...built], raw: [...userRaw, ...builtRaw], pt };
  });
  type Item = (typeof items)[number];

  // One design per vector.
  const better = (a: Item, b: Item) =>
    (a.pt.rank ?? 0) !== (b.pt.rank ?? 0)
      ? (a.pt.rank ?? 0) < (b.pt.rank ?? 0)
      : (a.pt.vent?.wallDist ?? 0) > (b.pt.vent?.wallDist ?? 0) + 1e-6;
  const byVec = new Map<string, Item>();
  for (const it of items) {
    const k = it.all.join(',');
    const cur = byVec.get(k);
    if (!cur || better(it, cur)) byVec.set(k, it);
  }
  const uniq = [...byVec.values()];

  const leq = (a: number[], b: number[]) => a.every((v, k) => v <= b[k]);
  const eq = (a: number[], b: number[]) => a.every((v, k) => v === b[k]);
  // Vectors are distinct, so ≤ everywhere means better somewhere.
  const dominates =
    mode === 'B'
      ? (a: Item, b: Item) => leq(a.user, b.user) && (!eq(a.user, b.user) || leq(a.built, b.built))
      : (a: Item, b: Item) => leq(a.all, b.all);

  // Lexicographic order: nothing later can dominate anything earlier.
  uniq.sort((a, b) => {
    for (let k = 0; k < a.all.length; k++) if (a.all[k] !== b.all[k]) return a.all[k] - b.all[k];
    return a.i - b.i;
  });
  const front: Item[] = [];
  for (const it of uniq) if (!front.some((f) => dominates(f, it))) front.push(it);

  // Picks. Balance is judged on the user goals and the built-ins.
  const nAxes = front[0].raw.length;
  const lo: number[] = [];
  const hi: number[] = [];
  for (let k = 0; k < nAxes; k++) {
    lo.push(Math.min(...front.map((f) => f.raw[k])));
    hi.push(Math.max(...front.map((f) => f.raw[k])));
  }
  const scaled = (f: Item, k: number) => (hi[k] > lo[k] ? (f.raw[k] - lo[k]) / (hi[k] - lo[k]) : 0);
  const balance = (f: Item) => {
    const s = Array.from({ length: nAxes }, (_, k) => scaled(f, k));
    return [Math.max(...s), s.reduce((a, b) => a + b, 0)];
  };
  const lessBalanced = (a: Item, b: Item) => {
    const [ma, sa] = balance(a);
    const [mb, sb] = balance(b);
    return ma !== mb ? ma < mb : sa < sb;
  };

  const picks: FrontPick[] = [];
  const add = (f: Item, label: string) => {
    const cur = picks.find((x) => x.i === f.i);
    if (cur) cur.labels.push(label);
    else picks.push({ i: f.i, labels: [label] });
  };
  for (let k = 0; k < goals.length; k++) {
    let best = front[0];
    for (const f of front) if (f.all[k] < best.all[k] || (f.all[k] === best.all[k] && lessBalanced(f, best))) best = f;
    add(best, goalLabel(goals[k].quantity, goals[k].kind));
  }
  if (nAxes > 1 && front.length > 1) add(front.reduce((a, b) => (lessBalanced(b, a) ? b : a)), 'balanced');

  return { front: front.map((f) => f.i).sort((a, b) => a - b), picks };
}
