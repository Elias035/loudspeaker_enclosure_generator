import type { Box, DimKey, Dims, FeasiblePoint, Project, Violation } from './types';
import { computeRanges, DIM_NAMES, toExt, toInt, type DimRange, type Ranges } from './bounds';
import { MM3_PER_L, volumeBreakdown } from './volume';

export const MAX_POINTS = 40000;
/** Relative tolerance on enclosed volume when all three dimensions are fixed. */
export const VOLUME_TOLERANCE = 0.005;

const DIMS: DimKey[] = ['w', 'h', 'd'];
const fmt = (v: number) => (Math.round(v * 10) / 10).toString();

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
    if (v < r.min.value - eps) out.push({ dim, kind: 'min', value: v, limit: r.min.value, reason: r.min.reason });
    if (r.max && v > r.max.value + eps)
      out.push({ dim, kind: 'max', value: v, limit: r.max.value, reason: r.max.reason });
  }
  return out;
}

function slackOf(r: DimRange, v: number): { slack: number; reason: string } {
  const toMin = v - r.min.value;
  const toMax = r.max ? r.max.value - v : Infinity;
  return toMin <= toMax ? { slack: toMin, reason: r.min.reason } : { slack: toMax, reason: r.max!.reason };
}

function makePoint(p: Project, ranges: Ranges, int: Dims): FeasiblePoint {
  const box = boxFromInt(p, int);
  const s = { w: slackOf(ranges.w, int.w), h: slackOf(ranges.h, int.h), d: slackOf(ranges.d, int.d) };
  const tightest = DIMS.reduce((a, b) => (s[b].slack < s[a].slack ? b : a));
  return {
    ...box,
    slack: { w: s.w.slack, h: s.h.slack, d: s.d.slack },
    tightest,
    tightestReason: s[tightest].reason,
  };
}

export interface FeasibleResult {
  points: FeasiblePoint[];
  /** Dimension computed from the volume; the other two are stepped on the grid. */
  solvedDim: DimKey;
  gridDims: [DimKey, DimKey];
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

  const diagnosis: string[] = [];
  for (const dim of DIMS) {
    const r = ranges[dim];
    if (r.max && r.max.value < r.min.value) {
      diagnosis.push(
        `Conflicting ${DIM_NAMES[dim]}: needs at least ${fmt(r.min.value)} mm internal (${r.min.reason}), ` +
          `but at most ${fmt(r.max.value)} mm is allowed (${r.max.reason}).`,
      );
    }
  }
  const solvedDim: DimKey = !isFixed(ranges.d) ? 'd' : !isFixed(ranges.h) ? 'h' : !isFixed(ranges.w) ? 'w' : 'd';
  const [a, b] = DIMS.filter((d) => d !== solvedDim) as [DimKey, DimKey];
  if (diagnosis.length) return { ...base, points: [], solvedDim, gridDims: [a, b], diagnosis };

  if (DIMS.every((d) => isFixed(ranges[d]))) {
    const int = { w: ranges.w.min.value, h: ranges.h.min.value, d: ranges.d.min.value };
    const got = internalLitres(int);
    if (Math.abs(got - grossL) / grossL <= VOLUME_TOLERANCE) {
      return { ...base, points: [makePoint(p, ranges, int)], solvedDim, gridDims: [a, b], diagnosis: [] };
    }
    return {
      ...base,
      points: [],
      solvedDim,
      gridDims: [a, b],
      diagnosis: [
        `All three dimensions are fixed: the box encloses ${got.toFixed(2)} L internally, ` +
          `but ${grossL.toFixed(2)} L is needed. Free up one dimension.`,
      ],
    };
  }

  const rs = ranges[solvedDim];
  const ra = ranges[a];
  const rb = ranges[b];
  // Without a user maximum, a grid dimension is still bounded: the other two are at their minimums.
  const upperA = ra.max?.value ?? V / (rb.min.value * rs.min.value);
  const upperB = rb.max?.value ?? V / (ra.min.value * rs.min.value);
  const valsA = gridValues(a, ra, upperA, p.step, p);
  const valsB = gridValues(b, rb, upperB, p.step, p);

  const points: FeasiblePoint[] = [];
  let truncated = false;
  outer: for (const va of valsA) {
    for (const vb of valsB) {
      const vs = V / (va * vb);
      if (vs < rs.min.value - 1e-9) break; // vb only grows, so vs only shrinks
      if (rs.max && vs > rs.max.value + 1e-9) continue;
      if (points.length >= MAX_POINTS) {
        truncated = true;
        break outer;
      }
      const int = { [a]: va, [b]: vb, [solvedDim]: vs } as unknown as Dims;
      points.push(makePoint(p, ranges, int));
    }
  }

  if (points.length === 0) {
    const sName = DIM_NAMES[solvedDim];
    const largest = V / (ra.min.value * rb.min.value);
    if (largest < rs.min.value) {
      diagnosis.push(
        `Too small in ${sName}: even at minimum ${DIM_NAMES[a]} × ${DIM_NAMES[b]} ` +
          `(${fmt(ra.min.value)} × ${fmt(rb.min.value)} mm internal) the ${sName} is only ${fmt(largest)} mm, ` +
          `but it must be at least ${fmt(rs.min.value)} mm (${rs.min.reason}). ` +
          `Lower the ${DIM_NAMES[a]}/${DIM_NAMES[b]} limits or increase the volume.`,
      );
    } else if (rs.max && ra.max && rb.max && V / (ra.max.value * rb.max.value) > rs.max.value) {
      const smallest = V / (ra.max.value * rb.max.value);
      diagnosis.push(
        `Too large in ${sName}: even at maximum ${DIM_NAMES[a]} × ${DIM_NAMES[b]} the ${sName} must be ` +
          `${fmt(smallest)} mm, but at most ${fmt(rs.max.value)} mm is allowed (${rs.max.reason}).`,
      );
    } else {
      diagnosis.push(`No grid point lands inside the allowed ${sName} range. Try a smaller step.`);
    }
  }

  return { ...base, points, solvedDim, gridDims: [a, b], truncated, diagnosis };
}

export interface ExactResult {
  box: Box;
  solvedDim: DimKey;
  violations: Violation[];
}

/**
 * Fix exactly two external dimensions; compute the third from the gross volume and check all bounds.
 * Returns null unless exactly two of w, h, d are given and positive.
 */
export function exactSolve(p: Project, fixedExt: Partial<Dims>): ExactResult | null {
  const given = DIMS.filter((d) => fixedExt[d] !== undefined && fixedExt[d]! > 0);
  if (given.length !== 2) return null;
  const solvedDim = DIMS.find((d) => !given.includes(d))!;
  const m = p.material;
  const int = {} as Dims;
  for (const d of given) int[d] = toInt(d, fixedExt[d]!, 'ext', m);
  if (given.some((d) => int[d] <= 0)) return null;
  const V = volumeBreakdown(p).gross * MM3_PER_L;
  int[solvedDim] = V / (int[given[0]] * int[given[1]]);
  return { box: boxFromInt(p, int), solvedDim, violations: checkRanges(computeRanges(p), int) };
}
