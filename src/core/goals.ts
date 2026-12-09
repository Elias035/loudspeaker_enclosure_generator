import type { Dims, FeasiblePoint, PerfGoal, Project, VentPlacement } from './types';
import { baffleOf } from './bounds';
import { sectionRatio, ventBackDeficit, type CandidateScorer, type VentConfig } from './vent';
import { rule, type RuleId } from './rules';
import { velocityState } from './ventTuning';

/**
 * Performance goals: how close a design is to ideal. They rank the designs the constraints leave (Pareto front).
 * Each is a cost, smaller is better, with a tolerance below which differences count as none.
 */
export interface GoalDef {
  name: string;
  /** Short column heading in the results. */
  short: string;
  unit: string;
  /** Concerns the vent: bass reflex only. */
  vent: boolean;
  /** The rule holding the ideal ("more/less than this counts for nothing"), if the goal has one. */
  ideal?: RuleId;
  hint: string;
  /** Label of the design that does best on it. */
  best: string;
}

/** In display order. */
export const PERF_GOALS: PerfGoal[] = ['velocity', 'resonance', 'ventBack', 'section', 'driverBack'];

export const GOALS: Record<PerfGoal, GoalDef> = {
  velocity: {
    name: 'Vent air velocity',
    short: 'v',
    unit: 'm/s',
    vent: true,
    ideal: 'ventVelocityIdeal',
    hint: 'Peak air velocity in the vent at max input: lower is better, down to the ideal. Needs VmaxR (Vent requirements).',
    best: 'lowest air velocity',
  },
  resonance: {
    name: 'Vent resonance',
    short: 'f₁',
    unit: 'Hz',
    vent: true,
    hint: 'First pipe resonance of the vent: higher is better, further above the band the vent carries. Min vent resonance (Vent requirements) is the hard limit.',
    best: 'highest f₁',
  },
  ventBack: {
    name: 'Vent back',
    short: 'vent back',
    unit: 'mm',
    vent: true,
    ideal: 'ventBackIdeal',
    hint: 'Free space at the inner end of the tube: more is better, up to the ideal.',
    best: 'most vent back',
  },
  section: {
    name: 'Vent section',
    short: 'section',
    unit: '',
    vent: true,
    hint: 'Hydraulic Ø ÷ equal-area Ø: round 1, square 0.89, flatter lower. Less wall per area means less friction and noise.',
    best: 'roundest vent',
  },
  driverBack: {
    name: 'Driver back',
    short: 'driver back',
    unit: 'mm',
    vent: false,
    ideal: 'driverBackIdeal',
    hint: 'Room behind the deepest driver: more is better, up to the ideal.',
    best: 'most driver back',
  },
};

/** Why a goal can't take part in this project, or null when it can. */
export function goalUnavailable(g: PerfGoal, p: Project): string | null {
  if (GOALS[g].vent && p.enclosure !== 'bassReflex') return 'bass reflex only';
  if (g === 'velocity' && velocityState(p).kind !== 'ok') return 'needs VmaxR';
  if (g === 'driverBack' && p.drivers.length === 0) return 'no drivers';
  return null;
}

/** Goals that take part: switched on (missing = on) and available. */
export const activeGoals = (p: Project): PerfGoal[] => PERF_GOALS.filter((g) => p.goals[g] !== false && !goalUnavailable(g, p));

/** What a goal looks at: the inner box and the vent (as placed, or as far as known before placing it). */
interface Subject {
  int: Dims;
  vent?: Pick<VentPlacement, 'section' | 'endClearance' | 'resonanceHz' | 'velocity'>;
}

const driverBackOf = (p: Project, int: Dims): number =>
  int.d + baffleOf(p.material) - Math.max(0, ...p.drivers.map((d) => d.mountDepth));

/** The goal's measure, in its unit (shown in the results). */
export function goalMeasure(g: PerfGoal, s: Subject, p: Project): number | undefined {
  switch (g) {
    case 'driverBack':
      return driverBackOf(p, s.int);
    case 'ventBack':
      return s.vent?.endClearance;
    case 'velocity':
      return s.vent?.velocity;
    case 'resonance':
      return s.vent?.resonanceHz;
    case 'section':
      return s.vent && sectionRatio(s.vent.section);
  }
}

/** The goal's cost, smaller is better. */
export function goalCost(g: PerfGoal, s: Subject, p: Project): number {
  const v = s.vent;
  switch (g) {
    case 'driverBack':
      return Math.max(0, rule(p, 'driverBackIdeal') - driverBackOf(p, s.int));
    case 'ventBack':
      return v ? ventBackDeficit(v, p) : 0;
    case 'velocity':
      return v?.velocity !== undefined ? Math.max(0, v.velocity - rule(p, 'ventVelocityIdeal')) : 0;
    case 'resonance':
      // In octaves, so the tolerance is relative.
      return v ? -Math.log2(v.resonanceHz) : 0;
    case 'section':
      return v ? -sectionRatio(v.section) : 0;
  }
}

/** f₁ within 3 % counts as the same. */
const RESONANCE_TOL = Math.log2(1.03);

/** Differences below this count as none: a search step for room, 1 m/s for air velocity, 3 % for f₁, 0.02 for section. */
export function goalTol(g: PerfGoal, p: Project): number {
  switch (g) {
    case 'driverBack':
    case 'ventBack':
      return Math.max(p.step, 1e-6);
    case 'velocity':
      return 1;
    case 'resonance':
      return RESONANCE_TOL;
    case 'section':
      return 0.02;
  }
}

/** One number per active goal, rounded to its tolerance (smaller is better). */
function scoreOf(goals: PerfGoal[], s: Subject, p: Project): number[] {
  return goals.map((g) => Math.round(goalCost(g, s, p) / goalTol(g, p)));
}

/**
 * Scores the vent candidates of one box on the active goals (see `ventCandidates`), or null when no active goal
 * concerns the vent (then each box keeps its most preferred vent).
 */
export function candidateScorer(p: Project): CandidateScorer | null {
  const goals = activeGoals(p);
  if (!goals.some((g) => GOALS[g].vent)) return null;
  const known = (cfg: VentConfig, endClearance: number) => ({
    section: cfg.shape.section,
    endClearance,
    resonanceHz: cfg.size.resonanceHz,
    velocity: cfg.size.velocity,
  });
  return {
    bound: (cfg, int) => scoreOf(goals, { int, vent: known(cfg, int.d - cfg.insideLength) }, p),
    score: (c) => scoreOf(goals, { int: c.int, vent: c.placement }, p),
  };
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
 * The Pareto front of the points in `keep` (default: all): the designs no other design beats on every active goal,
 * with differences below the tolerance counted as equal. Designs equal on every goal are kept once: the most
 * preferred vent (larger, fewer, rounder) first, then grid order. Empty when no goal is active.
 *
 * Picks: for each goal the front member best on it, and the balanced one: the member whose worst goal is least bad,
 * each goal scaled to its range over the front.
 */
export function scoreFront(points: FeasiblePoint[], p: Project, keep?: number[]): FrontScore {
  const goals = activeGoals(p);
  const idx = keep ?? points.map((_, i) => i);
  if (goals.length === 0 || idx.length === 0) return { front: [], picks: [] };
  const items = idx.map((i) => {
    const pt = points[i];
    const raw = goals.map((g) => goalCost(g, pt, p));
    const all = raw.map((v, k) => Math.round(v / goalTol(goals[k], p)));
    return { i, all, raw, pt };
  });
  type Item = (typeof items)[number];

  // One design per vector.
  const byVec = new Map<string, Item>();
  for (const it of items) {
    const k = it.all.join(',');
    const cur = byVec.get(k);
    if (!cur || (it.pt.rank ?? 0) < (cur.pt.rank ?? 0)) byVec.set(k, it);
  }
  const uniq = [...byVec.values()];

  // Vectors are distinct, so ≤ everywhere means better somewhere.
  const dominates = (a: Item, b: Item) => a.all.every((v, k) => v <= b.all[k]);

  // Lexicographic order: nothing later can dominate anything earlier.
  uniq.sort((a, b) => {
    for (let k = 0; k < a.all.length; k++) if (a.all[k] !== b.all[k]) return a.all[k] - b.all[k];
    return a.i - b.i;
  });
  const front: Item[] = [];
  for (const it of uniq) if (!front.some((f) => dominates(f, it))) front.push(it);

  const nAxes = goals.length;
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
  // A goal every front member meets equally picks nothing.
  for (let k = 0; k < nAxes; k++) {
    if (front.every((f) => f.all[k] === front[0].all[k])) continue;
    let best = front[0];
    for (const f of front) if (f.all[k] < best.all[k] || (f.all[k] === best.all[k] && lessBalanced(f, best))) best = f;
    add(best, GOALS[goals[k]].best);
  }
  if (front.length > 1) add(front.reduce((a, b) => (lessBalanced(b, a) ? b : a)), 'balanced');
  if (picks.length === 0) add(front[0], 'best');

  return { front: front.map((f) => f.i).sort((a, b) => a - b), picks };
}
