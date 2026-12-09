import type { Box, DimKey, Dims, FeasiblePoint, Project, VentPlacement, Violation } from './types';
import { computeRanges, DIM_NAMES, toExt, toInt, type DimRange, type Ranges } from './bounds';
import { MM3_PER_L, volumeBreakdown } from './volume';
import { chooseVent, ventCandidates, ventConfigs, ventIssues, ventKey, ventSpecIssue, type VentChoice, type VentConfig } from './vent';
import { candidateScorer } from './goals';
import { fixedDims } from './constraints';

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

function makePoint(p: Project, ranges: Ranges, int: Dims, ch?: VentChoice): FeasiblePoint {
  const box = boxFromInt(p, int);
  const s = { w: slackOf(ranges.w, int.w), h: slackOf(ranges.h, int.h), d: slackOf(ranges.d, int.d) };
  const tightest = DIMS.reduce((a, b) => (s[b].slack < s[a].slack ? b : a));
  return {
    ...box,
    ...(ch ? { vent: ch.placement, rank: ch.cfg.rank, ventKey: ventKey(ch.cfg) } : {}),
    slack: { w: s.w.slack, h: s.h.slack, d: s.d.slack },
    tightest,
    tightestReason: s[tightest].reason,
  };
}

export interface FeasibleResult {
  /**
   * Grid order. Bass reflex: one point per (box, vent candidate), see `ventCandidates`; the points of one grid cell are
   * consecutive, most preferred vent first.
   */
  points: FeasiblePoint[];
  /** Dimension computed from the volume; the other two are stepped on the grid. */
  solvedDim: DimKey;
  gridDims: [DimKey, DimKey];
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
  const Vmax = (grossL + Math.max(0, ...configs.map((c) => c.displacementL))) * MM3_PER_L;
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
  if (diagnosis.length) return { ...base, points: [], solvedDim, gridDims: [a, b], diagnosis };

  if (DIMS.every((d) => isFixed(ranges[d]))) {
    const int = { w: ranges.w.min.value, h: ranges.h.min.value, d: ranges.d.min.value };
    const got = internalLitres(int);
    const volOk = (L: number) => Math.abs(got - L) / L <= VOLUME_TOLERANCE;
    if (bassReflex) {
      const ch = chooseVent(configs, p, (cfg) => (volOk(grossL + cfg.displacementL) ? int : null));
      if (ch) return { ...base, points: [makePoint(p, ranges, int, ch)], solvedDim, gridDims: [a, b], diagnosis: [] };
      const issues = ventIssues(configs, p, () => int);
      if (issues.length && configs.some((c) => volOk(grossL + c.displacementL))) {
        return { ...base, points: [], solvedDim, gridDims: [a, b], diagnosis: [`Vent doesn't fit: ${issues.join('; ')}.`] };
      }
    } else if (volOk(grossL)) {
      return { ...base, points: [makePoint(p, ranges, int)], solvedDim, gridDims: [a, b], diagnosis: [] };
    }
    return {
      ...base,
      points: [],
      solvedDim,
      gridDims: [a, b],
      diagnosis: [
        `All three dimensions fixed: ${got.toFixed(2)} L inside, ${grossL.toFixed(2)} L needed. Free one up.`,
      ],
    };
  }

  const rs = ranges[solvedDim];
  const ra = ranges[a];
  const rb = ranges[b];
  // Without a user maximum, a grid dimension is still bounded: the other two are at their minimums.
  const upperA = ra.max?.value ?? Vmax / (rb.min.value * rs.min.value);
  const upperB = rb.max?.value ?? Vmax / (ra.min.value * rs.min.value);
  const valsA = gridValues(a, ra, upperA, p.step, p);
  const valsB = gridValues(b, rb, upperB, p.step, p);

  const inRange = (vs: number) => vs >= rs.min.value - 1e-9 && !(rs.max && vs > rs.max.value + 1e-9);
  const scorer = candidateScorer(p);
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
      if (!bassReflex) {
        const vs = V / (va * vb);
        if (inRange(vs)) {
          points.push(makePoint(p, ranges, make(vs)));
          cells++;
        }
        continue;
      }
      const intFor = (cfg: VentConfig) => {
        const vs = ((grossL + cfg.displacementL) * MM3_PER_L) / (va * vb);
        return inRange(vs) ? make(vs) : null;
      };
      const cands = ventCandidates(configs, p, intFor, scorer);
      for (const ch of cands) points.push(makePoint(p, ranges, ch.int, ch));
      if (cands.length) cells++;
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
          `Lower the ${DIM_NAMES[a]}/${DIM_NAMES[b]} minimums or raise the volume.`,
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

  return { ...base, points, solvedDim, gridDims: [a, b], truncated, diagnosis };
}

export interface ExactResult {
  box: Box;
  solvedDim: DimKey;
  violations: Violation[];
  /** Bass reflex: the chosen placement, when one fits. */
  vent?: VentPlacement;
  /** Bass reflex: `ventKey` of the chosen configuration. */
  ventKey?: string;
  /** Bass reflex: why no vent fits (empty when one does). */
  ventIssues: string[];
}

/**
 * Fix exactly two external dimensions; compute the third from the gross volume and check all bounds.
 * Returns null unless exactly two of w, h, d are given and positive.
 * `preferVent`: a `ventKey` to use when that configuration fits (the vent of a design picked from the front).
 */
export function exactSolve(p: Project, fixedExt: Partial<Dims>, preferVent?: string): ExactResult | null {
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
  if (p.enclosure !== 'bassReflex') {
    const box = solve(grossL);
    return { box: boxFromInt(p, box), solvedDim, violations: checkRanges(ranges, box), ventIssues: [] };
  }
  const configs = ventConfigs(p);
  if (configs.length === 0) {
    const box = solve(grossL);
    const why = ventSpecIssue(p) ?? 'No vent configuration to try.';
    return { box: boxFromInt(p, box), solvedDim, violations: checkRanges(ranges, box), ventIssues: [why] };
  }
  const intFor = (cfg: VentConfig) => {
    const b = solve(grossL + cfg.displacementL);
    return checkRanges(ranges, b).length ? null : b;
  };
  const preferred = preferVent ? configs.filter((c) => ventKey(c) === preferVent) : [];
  const ch = (preferred.length ? chooseVent(preferred, p, intFor) : null) ?? chooseVent(configs, p, intFor);
  if (ch) {
    return { box: boxFromInt(p, ch.int), solvedDim, violations: [], vent: ch.placement, ventKey: ventKey(ch.cfg), ventIssues: [] };
  }
  // Nothing fits: show the squarest front configuration's box and say why.
  const fallback = solve(grossL + configs[0].displacementL);
  return {
    box: boxFromInt(p, fallback),
    solvedDim,
    violations: checkRanges(ranges, fallback),
    ventIssues: ventIssues(configs, p, (cfg) => solve(grossL + cfg.displacementL)),
  };
}
