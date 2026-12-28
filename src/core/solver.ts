import { rule } from './rules';
import type { Box, DimKey, Dims, FeasiblePoint, Project, VentPick, VentPlacement, Violation } from './types';
import { computeRanges, DIM_NAMES, toExt, toInt, type DimRange, type Ranges } from './bounds';
import { MM3_PER_L, volumeBreakdown } from './volume';
import {
  bendOf,
  boxWithVent,
  chooseVent,
  tooLarge,
  ventConfigs,
  ventCounts,
  ventDisplacementAt,
  ventIssues,
  ventKey,
  ventSpecIssue,
  type VentChoice,
  type VentConfig,
} from './vent';
import { ventSizeAt, ventSizing, type VentSize } from './ventTuning';
import { nearestPipe, pipeArea, pipeByOd, pipesOf } from './pipes';
import { fixedDims, shiftLocked, shiftOptions, spareHeight } from './constraints';
import { withShift } from './layout';

export const MAX_POINTS = 40000;
/** Relative tolerance on enclosed volume when all three dimensions are fixed. */
export const VOLUME_TOLERANCE = 0.005;

const DIMS: DimKey[] = ['w', 'h', 'd'];
const fmt = (v: number) => (Math.round(v * 10) / 10).toString();
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function boxFromInt(p: Project, int: Dims): Box {
  const m = p.material;
  return { int, ext: { w: toExt('w', int.w, m), h: toExt('h', int.h, m), d: toExt('d', int.d, m) } };
}

export const internalLitres = (int: Dims): number => (int.w * int.h * int.d) / MM3_PER_L;

const isFixed = (r: DimRange) => r.max !== null && r.max.value === r.min.value;

/** Check internal dimensions against all ranges. */
export function checkRanges(ranges: Ranges, int: Dims): Violation[] {
  const out: Violation[] = [];
  for (const dim of DIMS) {
    const r = ranges[dim];
    const v = int[dim];
    const eps = 1e-6;
    if (v < r.min.value - eps) out.push({ dim, kind: 'min', value: v, limit: r.min.value, label: r.min.label, reason: r.min.reason });
    if (r.max && v > r.max.value + eps)
      out.push({ dim, kind: 'max', value: v, limit: r.max.value, label: r.max.label, reason: r.max.reason });
  }
  return out;
}

function slackOf(r: DimRange, v: number): { slack: number; reason: string } {
  const toMin = v - r.min.value;
  const toMax = r.max ? r.max.value - v : Infinity;
  return toMin <= toMax ? { slack: toMin, reason: r.min.reason } : { slack: toMax, reason: r.max!.reason };
}

/** Driver shifts to try in a box of external height `extH`: Driver position auto only (else one, unshifted). */
const shiftsFor = (p: Project, extH: number): (number | undefined)[] => (p.layout.align === 'auto' ? shiftOptions(p, extH) : [undefined]);

function makePoint(p: Project, ranges: Ranges, int: Dims, ch?: VentChoice, shift?: number): FeasiblePoint {
  const box = boxFromInt(p, int);
  const s = { w: slackOf(ranges.w, int.w), h: slackOf(ranges.h, int.h), d: slackOf(ranges.d, int.d) };
  const tightest = DIMS.reduce((a, b) => (s[b].slack < s[a].slack ? b : a));
  return {
    ...box,
    ...(ch ? { vent: ch.placement, rank: ch.cfg.rank, ventKey: ventKey(ch.cfg) } : {}),
    ...(shift !== undefined ? { shift } : {}),
    slack: { w: s.w.slack, h: s.h.slack, d: s.d.slack },
    tightest,
    tightestReason: s[tightest].reason,
  };
}

export interface FeasibleResult {
  /**
   * Grid order. Bass reflex: one point per box, with the most preferred vent that fits (see `chooseVent`).
   */
  points: FeasiblePoint[];
  /** Dimension computed from the volume; the other two are stepped on the grid. */
  solvedDim: DimKey;
  /** Gross volume without the vent; each bass reflex point adds its own vent displacement. */
  grossL: number;
  ranges: Ranges;
  /** True when the grid had more than MAX_POINTS cells and the search was cut short. */
  truncated: boolean;
  /** Why the set is empty (when it is). */
  diagnosis: string[];
}

/** Internal values to try for a grid dimension: external sizes on multiples of `step`. */
function gridValues(dim: DimKey, r: DimRange, upper: number, step: number, p: Project): number[] {
  if (isFixed(r)) return [r.min.value];
  const m = p.material;
  const lo = Math.ceil(toExt(dim, r.min.value, m) / step - 1e-9) * step;
  const hi = Math.floor(toExt(dim, upper, m) / step + 1e-9) * step;
  const vals: number[] = [];
  for (let e = lo; e <= hi + 1e-9; e += step) vals.push(toInt(dim, e, 'ext', m));
  return vals.length ? vals : upper >= r.min.value ? [r.min.value] : [];
}

/** Every (W, H, D) combination on the grid that encloses the gross volume and meets all bounds. */
export function feasibleSet(p: Project): FeasibleResult {
  const ranges = computeRanges(p);
  const grossL = volumeBreakdown(p).gross;
  const V = grossL * MM3_PER_L;
  const base = { ranges, grossL, truncated: false };
  const bassReflex = p.enclosure === 'bassReflex';
  const configs = bassReflex ? ventConfigs(p) : [];
  // Largest volume any configuration needs: bounds the grid and keeps the early break conservative.
  // A slot's displacement grows with the box width: take it at a width safely beyond any box the volume allows (twice
  // the widest without the slot's shelf, which is a small part of the volume).
  const V0 = (grossL + Math.max(0, ...configs.map((c) => c.displacementL))) * MM3_PER_L;
  const wMax = ranges.w.max?.value ?? (2 * V0) / (ranges.h.min.value * ranges.d.min.value);
  const Vmax = (grossL + Math.max(0, ...configs.map((c) => ventDisplacementAt(p, c, wMax)))) * MM3_PER_L;
  const ext = (dim: DimKey, vInt: number) => fmt(toExt(dim, vInt, p.material));

  const diagnosis: string[] = [...fixedDims(p).issues];
  if (!(p.netVolumeL > 0)) {
    diagnosis.push(
      p.basis?.linked
        ? `Net volume is 0 L: ${p.basis.file} hasn't been read yet (see the Enclosure card).`
        : 'Net volume is 0 L: set it in the Enclosure card, or choose a .vxe.',
    );
  }
  if (bassReflex && configs.length === 0) diagnosis.push(ventSpecIssue(p) ?? 'No vent configuration to try.');
  for (const dim of DIMS) {
    const r = ranges[dim];
    if (r.max && r.max.value < r.min.value) {
      diagnosis.push(
        `${cap(DIM_NAMES[dim])}: needs ≥ ${ext(dim, r.min.value)} (${r.min.label}), ` +
          `but max is ${ext(dim, r.max.value)} (${r.max.label}).`,
      );
    }
  }
  const solvedDim: DimKey = !isFixed(ranges.d) ? 'd' : !isFixed(ranges.h) ? 'h' : !isFixed(ranges.w) ? 'w' : 'd';
  const [a, b] = DIMS.filter((d) => d !== solvedDim) as [DimKey, DimKey];
  if (diagnosis.length) return { ...base, points: [], solvedDim, diagnosis };

  if (DIMS.every((d) => isFixed(ranges[d]))) {
    const int = { w: ranges.w.min.value, h: ranges.h.min.value, d: ranges.d.min.value };
    const got = internalLitres(int);
    const volOk = (L: number) => Math.abs(got - L) / L <= VOLUME_TOLERANCE;
    const shifts = shiftsFor(p, toExt('h', int.h, p.material));
    if (bassReflex) {
      for (const s of shifts) {
        const ch = chooseVent(configs, withShift(p, s), (cfg) => (volOk(grossL + ventDisplacementAt(p, cfg, int.w)) ? int : null));
        if (ch) return { ...base, points: [makePoint(p, ranges, int, ch, s)], solvedDim, diagnosis: [] };
      }
      const issues = ventIssues(configs, p, () => int);
      if (issues.length && configs.some((c) => volOk(grossL + ventDisplacementAt(p, c, int.w)))) {
        return { ...base, points: [], solvedDim, diagnosis: [`Vent doesn't fit: ${issues.join('; ')}.`] };
      }
    } else if (volOk(grossL) && shifts.length) {
      return { ...base, points: [makePoint(p, ranges, int, undefined, shifts[0])], solvedDim, diagnosis: [] };
    }
    return {
      ...base,
      points: [],
      solvedDim,
      diagnosis: [
        `All three dimensions fixed: ${got.toFixed(2)} L inside, ${grossL.toFixed(2)} L needed. Free one up.`,
      ],
    };
  }

  const rs = ranges[solvedDim];
  const ra = ranges[a];
  const rb = ranges[b];
  // Without an = constraint, a grid dimension is still bounded: the other two are at their minimums.
  const upperA = ra.max?.value ?? Vmax / (rb.min.value * rs.min.value);
  const upperB = rb.max?.value ?? Vmax / (ra.min.value * rs.min.value);
  const step = rule(p, 'searchStep');
  const valsA = gridValues(a, ra, upperA, step, p);
  const valsB = gridValues(b, rb, upperB, step, p);

  const byBend = [0, 90, 180].map((a) => configs.filter((c) => bendOf(c) === a));
  const inRange = (vs: number) => vs >= rs.min.value - 1e-9 && !(rs.max && vs > rs.max.value + 1e-9);
  const points: FeasiblePoint[] = [];
  let truncated = false;
  let cells = 0;
  let issues: string[] | null = null;
  outer: for (const va of valsA) {
    for (const vb of valsB) {
      if (Vmax / (va * vb) < rs.min.value - 1e-9) break; // vb only grows, so the solved size only shrinks
      if (cells >= MAX_POINTS) {
        truncated = true;
        break outer;
      }
      const make = (vs: number) => ({ [a]: va, [b]: vb, [solvedDim]: vs }) as unknown as Dims;
      // Inner height (with the height solved: before the vent, close enough to choose where the drivers sit).
      const hInt = make(V / (va * vb)).h;
      const shifts = shiftsFor(p, toExt('h', hInt, p.material));
      if (!bassReflex) {
        const vs = V / (va * vb);
        if (inRange(vs) && shifts.length) {
          points.push(makePoint(p, ranges, make(vs), undefined, shifts[0]));
          cells++;
        }
        continue;
      }
      const intFor = (cfg: VentConfig) => {
        const box = boxWithVent(p, cfg, grossL, (L) => make((L * MM3_PER_L) / (va * vb)));
        return inRange(box[solvedDim]) ? box : null;
      };
      // Vents larger than the box are left out once for all driver positions, with plain arithmetic: in a large search
      // that is nearly all of them. (A slot's size depends on the box: chooseVent sees to it.)
      const area = va * vb;
      const box = make(0);
      const couldFit = (c: VentConfig) => {
        if (c.slot) return true;
        const vs = ((grossL + c.displacementL) * MM3_PER_L) / area;
        if (!inRange(vs)) return false;
        box[solvedDim] = vs;
        return !tooLarge(c, box);
      };
      // Bend by bend, as chooseVent prefers them: most boxes never get to the U-turns.
      const small: VentConfig[][] = [];
      let found = false;
      for (const s of shifts) {
        const shifted = withShift(p, s);
        let ch: VentChoice | null = null;
        for (let k = 0; k < byBend.length && !ch; k++) ch = chooseVent((small[k] ??= byBend[k].filter(couldFit)), shifted, intFor);
        if (!ch) continue;
        points.push(makePoint(p, ranges, ch.int, ch, s));
        found = true;
        break;
      }
      if (found) cells++;
      else if (!issues && configs.some((c) => intFor(c))) issues = ventIssues(configs, p, intFor);
    }
  }

  if (points.length === 0 && issues?.length) {
    diagnosis.push(`Vent doesn't fit: ${issues.join('; ')}.`);
  } else if (points.length === 0) {
    const S = cap(DIM_NAMES[solvedDim]);
    const largest = V / (ra.min.value * rb.min.value);
    if (largest < rs.min.value) {
      diagnosis.push(
        `${S} too small: at most ${ext(solvedDim, largest)}, needs ≥ ${ext(solvedDim, rs.min.value)} (${rs.min.label}). ` +
          `Lower the ${DIM_NAMES[a]}/${DIM_NAMES[b]} (= constraints) or raise the volume.`,
      );
    } else if (rs.max && ra.max && rb.max && V / (ra.max.value * rb.max.value) > rs.max.value) {
      diagnosis.push(
        `${S} too large: at least ${ext(solvedDim, V / (ra.max.value * rb.max.value))}, ` +
          `max is ${ext(solvedDim, rs.max.value)} (${rs.max.label}).`,
      );
    } else {
      diagnosis.push(`No grid point fits the ${DIM_NAMES[solvedDim]} range. Try a smaller step.`);
    }
  }

  return { ...base, points, solvedDim, truncated, diagnosis };
}

export interface ExactResult {
  box: Box;
  solvedDim: DimKey;
  violations: Violation[];
  /** Bass reflex: the chosen placement, when one fits. */
  vent?: VentPlacement;
  /** Bass reflex: `ventKey` of the chosen configuration. */
  ventKey?: string;
  /** Bass reflex: why no vent fits (empty when one does). Also why a tweeter constraint can't be met here. */
  ventIssues: string[];
  /** Driver position auto: the drivers' shift below the top position (see `Layout.shift`). */
  shift?: number;
}

/** What a vent pick can hold, most important first. The solver drops them from the end until a vent fits. */
export const PICK_ORDER = ['size', 'count', 'location', 'arrangement', 'aspect', 'fold', 'bend'] as const;
export type PickPart = (typeof PICK_ORDER)[number];

/**
 * The sizes a pick (see `pickFor`) asks for (Vent size free only; null when it names none): the pipe for every allowed
 * count, or the area on the tuning curve for every allowed count.
 */
function pickedSizes(p: Project, pick: VentPick): VentSize[] | null {
  if (ventSizing(p).mode !== 'free') return null;
  const counts = ventCounts(p.vent);
  const ok = (s: VentSize) => s.length > 0;
  const pipe = pick.pipeOd !== undefined ? pipeByOd(p, pick.pipeOd) : undefined;
  if (pipe) return counts.map((c) => ventSizeAt(p, (c * pipeArea(pipe)) / 100, c, pipe)).filter(ok);
  const area = pick.areaCm2;
  if (area === undefined || !(area > 0)) return null;
  return counts.map((c) => ventSizeAt(p, area, c)).filter(ok);
}

/** Whether a configuration has the picked value of one part (a part the pick leaves empty always matches). */
function matchesPick(cfg: VentConfig, pick: VentPick, part: Exclude<PickPart, 'size'>): boolean {
  switch (part) {
    case 'count':
      return pick.count === undefined || cfg.count === pick.count;
    case 'location':
      return pick.location === undefined || cfg.location === pick.location;
    case 'arrangement':
      return pick.arrangement === undefined || cfg.count === 1 || cfg.arrangement === pick.arrangement;
    case 'aspect':
      return pick.aspect === undefined || !!cfg.slot || cfg.shape.section.kind === 'round' || Math.abs(cfg.shape.aspect - pick.aspect) < 1e-6;
    case 'fold':
      return pick.fold === undefined || bendOf(cfg) === pick.fold;
    case 'bend':
      return pick.bend === undefined || !cfg.fold?.bend || cfg.fold.bend.kind === pick.bend;
  }
}

/** Total area of one pipe by its outer Ø, cm² (undefined when it isn't in the table). */
const pipeAreaCm2 = (p: Project, od: number): number | undefined => {
  const pipe = pipeByOd(p, od);
  return pipe && pipeArea(pipe) / 100;
};

/**
 * The pick as the project allows it: a standard pipe for a round vent, an area for any other. One picked before the
 * shape changed becomes the nearest pipe, or the pipe's area.
 */
export function pickFor(p: Project, pick: VentPick | undefined): VentPick | undefined {
  if (!pick) return pick;
  if (p.vent.shape === 'round') {
    if (pick.pipeOd !== undefined || pick.areaCm2 === undefined) return pick;
    const { areaCm2, ...rest } = pick;
    const pipe = nearestPipe(pipesOf(p), (areaCm2 * 100) / (pick.count ?? 1));
    return pipe ? { ...rest, pipeOd: pipe.od } : rest;
  }
  if (pick.pipeOd === undefined) return pick;
  const { pipeOd, ...rest } = pick;
  const one = pipeAreaCm2(p, pipeOd);
  return one === undefined ? rest : { ...rest, areaCm2: one * (pick.count ?? 1) };
}

/**
 * The configurations with the sizes nearest `areaCm2` first (log distance per vent count's total area), preference
 * groups renumbered in that order; within one distance the original order stays.
 */
function nearestSizesFirst(configs: VentConfig[], areaCm2: number): VentConfig[] {
  const dist = (c: VentConfig) => Math.abs(Math.log(c.size.areaCm2 / areaCm2));
  const sorted = [...configs].sort((a, b) => dist(a) - dist(b) || a.rank - b.rank);
  let rank = -1;
  let last: number | null = null;
  return sorted.map((c) => {
    if (c.rank !== last) {
      rank++;
      last = c.rank;
    }
    return { ...c, rank };
  });
}

const PICK_FIELD: Record<Exclude<PickPart, 'size'>, keyof VentPick> = {
  count: 'count',
  location: 'location',
  arrangement: 'arrangement',
  aspect: 'aspect',
  fold: 'fold',
  bend: 'bend',
};

/**
 * The best fitting vent that keeps as much of the pick as it can: every part, else drop the least important part
 * (pipe bend, fold, aspect, arrangement, location, count, size), and so on. No pick: the most preferred vent that fits. The pick's
 * Vent height and side only say where it goes among the spots that fit.
 */
function choosePicked(configs: VentConfig[], p: Project, intFor: (cfg: VentConfig) => Dims | null, asked?: VentPick): VentChoice | null {
  const pick = pickFor(p, asked);
  if (!pick) return chooseVent(configs, p, intFor);
  const pos = { height: pick.height, side: pick.side };
  const sized = pickedSizes(p, pick);
  const sizedConfigs = sized ? ventConfigs(p, sized) : null;
  // Without the picked size, the sizes nearest it come first.
  const one = pick.pipeOd !== undefined ? pipeAreaCm2(p, pick.pipeOd) : undefined;
  const target = one !== undefined ? one * (pick.count ?? 1) : pick.areaCm2;
  if (target) configs = nearestSizesFirst(configs, target);
  const order = pick.lead ? [pick.lead, ...PICK_ORDER.filter((a) => a !== pick.lead)] : PICK_ORDER;
  const parts = order.filter((a) => (a === 'size' ? !!sizedConfigs : pick[PICK_FIELD[a]] !== undefined));
  const keeps = (base: VentConfig[], use: PickPart[]) => base.filter((c) => use.every((a) => a === 'size' || matchesPick(c, pick, a)));
  for (let n = parts.length; n >= 0; n--) {
    const use = parts.slice(0, n);
    const ch = chooseVent(keeps(use.includes('size') ? sizedConfigs! : configs, use), p, intFor, pos);
    if (ch) return ch;
    // A continuous size that doesn't fit: the largest smaller size on the curve that does (fit gets harder with size).
    if (use.includes('size') && pick.pipeOd === undefined && pick.areaCm2 !== undefined) {
      const near = largestFitting(p, pick.areaCm2, (a) => chooseVent(keeps(ventConfigs(p, sizesAt(p, a)), use), p, intFor, pos));
      if (near) return near;
    }
  }
  return null;
}

/** The vent sizes of total area `areaCm2` on the tuning curve, one per allowed count. */
const sizesAt = (p: Project, areaCm2: number): VentSize[] => ventCounts(p.vent).map((c) => ventSizeAt(p, areaCm2, c)).filter((s) => s.length > 0);

/**
 * The largest area from the bottom of the free range up to `areaCm2` at which `choose` finds a vent, to 0.05 cm²
 * (bisection: assumes that a vent that fits also fits smaller). Null when none fits even at the bottom.
 */
function largestFitting(p: Project, areaCm2: number, choose: (a: number) => VentChoice | null): VentChoice | null {
  const lo0 = ventSizing(p).range?.lo;
  if (lo0 === undefined || lo0 >= areaCm2) return null;
  let best = choose(lo0);
  if (!best) return null;
  let lo = lo0;
  let hi = areaCm2;
  while (hi - lo > 0.05) {
    const mid = (lo + hi) / 2;
    const ch = choose(mid);
    if (ch) {
      best = ch;
      lo = mid;
    } else hi = mid;
  }
  return best;
}

/**
 * Fix exactly two external dimensions; compute the third from the gross volume and check all bounds.
 * Returns null unless exactly two of w, h, d are given and positive.
 * `pick`: the vent the user picked (see `choosePicked`). `shift`: Driver position auto, where the user put the drivers
 * (tried first; a tweeter constraint overrides it).
 */
export function exactSolve(p: Project, fixedExt: Partial<Dims>, pick?: VentPick, shift?: number): ExactResult | null {
  const st = setup(p, fixedExt);
  if (!st) return null;
  const { solvedDim, grossL, ranges, solve, configs, intFor } = st;
  const extH = toExt('h', solve(grossL).h, p.material);
  let shifts = shiftsFor(p, extH);
  if (p.layout.align === 'auto' && shift !== undefined && !shiftLocked(p)) {
    const own = Math.min(spareHeight(p, extH), Math.max(0, shift));
    shifts = [own, ...shifts.filter((s) => Math.abs(s! - own) > 1e-6)];
  }
  const noShift = shifts.length === 0 ? ['A tweeter constraint can’t be met in this box (driver position).'] : [];
  const s0 = shifts[0];
  if (p.enclosure !== 'bassReflex') {
    const box = solve(grossL);
    return { box: boxFromInt(p, box), solvedDim, violations: checkRanges(ranges, box), ventIssues: noShift, ...(s0 !== undefined ? { shift: s0 } : {}) };
  }
  if (configs.length === 0) {
    const box = solve(grossL);
    const why = ventSpecIssue(p) ?? 'No vent configuration to try.';
    return { box: boxFromInt(p, box), solvedDim, violations: checkRanges(ranges, box), ventIssues: [why, ...noShift] };
  }
  for (const s of shifts) {
    const ch = choosePicked(configs, withShift(p, s), intFor, pick);
    if (ch) {
      return {
        box: boxFromInt(p, ch.int),
        solvedDim,
        violations: [],
        vent: ch.placement,
        ventKey: ventKey(ch.cfg),
        ventIssues: [],
        ...(s !== undefined ? { shift: s } : {}),
      };
    }
  }
  // Nothing fits: show the squarest front configuration's box and say why.
  const fallback = boxWithVent(p, configs[0], grossL, solve);
  return {
    box: boxFromInt(p, fallback),
    solvedDim,
    violations: checkRanges(ranges, fallback),
    ventIssues: [...ventIssues(configs, withShift(p, s0), (cfg) => boxWithVent(p, cfg, grossL, solve)), ...noShift],
    ...(s0 !== undefined ? { shift: s0 } : {}),
  };
}

/** What `exactSolve` works from: two given external dimensions, the third solved from a volume. */
function setup(p: Project, fixedExt: Partial<Dims>) {
  const given = DIMS.filter((d) => fixedExt[d] !== undefined && fixedExt[d]! > 0);
  if (given.length !== 2) return null;
  const solvedDim = DIMS.find((d) => !given.includes(d))!;
  const m = p.material;
  const int = {} as Dims;
  for (const d of given) int[d] = toInt(d, fixedExt[d]!, 'ext', m);
  if (given.some((d) => int[d] <= 0)) return null;
  const grossL = volumeBreakdown(p).gross;
  const ranges = computeRanges(p);
  const solve = (L: number): Dims => ({ ...int, [solvedDim]: (L * MM3_PER_L) / (int[given[0]] * int[given[1]]) });
  const configs = p.enclosure === 'bassReflex' ? ventConfigs(p) : [];
  const intFor = (cfg: VentConfig) => {
    const b = boxWithVent(p, cfg, grossL, solve);
    return checkRanges(ranges, b).length ? null : b;
  };
  return { solvedDim, grossL, ranges, solve, configs, intFor };
}

/**
 * Whether a vent with this part set to `pick[part]` fits the box of `fixedExt` (the third dimension solved), the
 * picked size kept when it can be: what choosing that option in Free parameters would give.
 */
export function pickPartFits(p: Project, fixedExt: Partial<Dims>, asked: VentPick, part: PickPart): boolean {
  const pick = pickFor(p, asked)!;
  const st = setup(p, fixedExt);
  if (!st || st.configs.length === 0) return false;
  const sized = pickedSizes(p, pick);
  // A size (a pipe): that size with the picked count, anywhere it fits.
  if (part === 'size') return !!sized && !!chooseVent(ventConfigs(p, sized).filter((c) => matchesPick(c, pick, 'count')), p, st.intFor);
  // A kind of pipe bend: in a vent folded as asked.
  const keeps = (c: VentConfig) => matchesPick(c, pick, part) && (part !== 'bend' || (!!c.fold && matchesPick(c, pick, 'fold')));
  for (const base of sized ? [ventConfigs(p, sized), st.configs] : [st.configs]) {
    if (chooseVent(base.filter(keeps), p, st.intFor)) return true;
  }
  return false;
}
