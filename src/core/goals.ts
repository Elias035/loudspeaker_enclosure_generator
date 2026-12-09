import type { FeasiblePoint, PerfGoal, Project, VentPlacement } from './types';
import { sectionRatio, type CandidateScorer, type VentConfig } from './vent';
import { rule, type RuleId } from './rules';
import { velocityState } from './ventTuning';

/**
 * Performance goals: how close a design's vent is to ideal (bass reflex). They rank the designs the constraints leave
 * (Pareto front). Each is a cost, smaller is better, with a tolerance below which differences count as none.
 * Clearances behind the drivers and the vent are hard minimums only (Rules), shown in the Design card's side view.
 */
export interface GoalDef {
  name: string;
  /** Short column heading in the results. */
  short: string;
  unit: string;
  /** The rule holding the ideal ("more/less than this counts for nothing"), if the goal has one. */
  ideal?: RuleId;
  hint: string;
  /** Label of the design that does best on it. */
  best: string;
}

/** In display order. */
export const PERF_GOALS: PerfGoal[] = ['velocity', 'resonance', 'section'];

export const GOALS: Record<PerfGoal, GoalDef> = {
  velocity: {
    name: 'Vent air velocity',
    short: 'v',
    unit: 'm/s',
    ideal: 'ventVelocityIdeal',
    hint: 'Peak air velocity in the vent at max input: lower is better, down to the ideal. Needs VmaxR (Vent requirements).',
    best: 'lowest air velocity',
  },
  resonance: {
    name: 'Vent resonance',
    short: 'f₁',
    unit: 'Hz',
    hint: 'First pipe resonance of the vent: higher is better, further above the band the vent carries. Min vent resonance (Vent requirements) is the hard limit.',
    best: 'highest f₁',
  },
  section: {
    name: 'Vent section',
    short: 'section',
    unit: '',
    hint: 'Hydraulic Ø ÷ equal-area Ø: round 1, square 0.89, flatter lower. Less wall per area means less friction and noise.',
    best: 'roundest vent',
  },
};

/** Why a goal can't take part in this project, or null when it can. */
export function goalUnavailable(g: PerfGoal, p: Project): string | null {
  if (p.enclosure !== 'bassReflex') return 'bass reflex only';
  if (g === 'velocity' && velocityState(p).kind !== 'ok') return 'needs VmaxR';
  return null;
}

/** Goals that take part: switched on (missing = on) and available. */
export const activeGoals = (p: Project): PerfGoal[] => PERF_GOALS.filter((g) => p.goals[g] !== false && !goalUnavailable(g, p));

/** What a goal looks at: the vent (as placed, or as configured before placing it). */
interface Subject {
  vent?: Pick<VentPlacement, 'section' | 'resonanceHz' | 'velocity'>;
}

/** The goal's measure, in its unit (shown in the results). */
export function goalMeasure(g: PerfGoal, s: Subject): number | undefined {
  switch (g) {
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

/** Differences below this count as none: 1 m/s for air velocity, 3 % for f₁, 0.02 for section. */
export function goalTol(g: PerfGoal): number {
  switch (g) {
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
  return goals.map((g) => Math.round(goalCost(g, s, p) / goalTol(g)));
}

/**
 * Scores the vent candidates of one box on the active goals (see `ventCandidates`), or null when no goal is active
 * (then each box keeps its most preferred vent). Every goal is known from the configuration, before placing it.
 */
export function candidateScorer(p: Project): CandidateScorer | null {
  const goals = activeGoals(p);
  if (goals.length === 0) return null;
  const known = (cfg: VentConfig) => ({ section: cfg.shape.section, resonanceHz: cfg.size.resonanceHz, velocity: cfg.size.velocity });
  return {
    bound: (cfg) => scoreOf(goals, { vent: known(cfg) }, p),
    score: (c) => scoreOf(goals, { vent: c.placement }, p),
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
    const all = raw.map((v, k) => Math.round(v / goalTol(goals[k])));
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
