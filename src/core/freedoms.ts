import { rule } from './rules';
import type { BendKind, Box, DimKey, Dims, FeasiblePoint, Project, VentPick, VentPlacement } from './types';
import { activeConstraints, constraintLabel, spareHeight, tweeterOf, type ConstraintStep } from './constraints';
import { baffleRequirements, withShift } from './layout';
import { exactSolve, pickPartFits, type ExactResult, type FeasibleResult, type PickPart } from './solver';
import { ASPECT_LADDER, ventArrangements, ventHeight, ventHeightRange } from './vent';
import { ventSizing } from './ventTuning';

/**
 * Free parameters: every degree of freedom of the selected design, and what fixes it. As in a CAD sketch, a design is
 * final when nothing is left free: each DOF is fixed by a limit, a constraint, a setting or an automatic rule, solved
 * from the volume, or still free (a slider over the designs that fit, or a choice between vent options).
 */

export type FreedomKey =
  | DimKey
  | 'drivers'
  | 'twHeight'
  | 'twTop'
  | 'ventSize'
  | 'ventCount'
  | 'ventLocation'
  | 'ventArrangement'
  | 'ventAspect'
  | 'ventFold'
  | 'ventBend'
  | 'ventPosition';
/** The vent parts a chooser sets ('size': a round vent's standard pipe, by its outer Ø). */
export type ChoicePart = PickPart;

export interface ChoiceOption {
  value: string;
  label: string;
  /** A vent with this option fits the selected box. */
  fits: boolean;
  /** Tooltip, e.g. a pipe's inner Ø, area and air velocity. */
  hint?: string;
}

export type FreedomStatus =
  | { kind: 'fixed'; by: string }
  | { kind: 'solved'; by: string }
  /** A slider from lo to hi; `stops`: the only values it can take (sorted). */
  | { kind: 'free'; lo: number; hi: number; step: number; stops?: number[] }
  | { kind: 'choice'; part: ChoicePart; current: string; options: ChoiceOption[] };

export interface Freedom {
  key: FreedomKey;
  name: string;
  /** The selected design's value, when it has one (dimensions mm, vent size cm²). */
  value?: number;
  status: FreedomStatus;
  /**
   * Vent height: the vent is off the centre line and its mirror image is just as good, so the side is free too: the
   * side it is on.
   */
  side?: 'left' | 'right';
}

/** Still free: a slider, or a choice with more than one option that fits. */
export const isFree = (f: Freedom): boolean =>
  f.status.kind === 'free' || (f.status.kind === 'choice' && f.status.options.filter((o) => o.fits).length > 1);

const DIMS: DimKey[] = ['w', 'h', 'd'];
const DIM_NAME: Record<DimKey, string> = { w: 'Width', h: 'Height', d: 'Depth' };

/**
 * The pick that describes a placed vent: its size (or pipe), count, location, arrangement and aspect; with `keep`,
 * also that pick's Vent height, side, bend and kind of pipe bend (they stay when another part
 * changes; a bend the solver chose doesn't, so a new size gets the least bend that fits).
 */
export function pickOf(v: VentPlacement, keep?: VentPick): VentPick {
  const count = v.centres.length as 1 | 2;
  return {
    ...(keep?.height !== undefined ? { height: keep.height } : {}),
    ...(keep?.side ? { side: keep.side } : {}),
    ...(keep?.fold !== undefined ? { fold: keep.fold } : {}),
    ...(keep?.bend ? { bend: keep.bend } : {}),
    ...(v.pipe ? { pipeOd: v.pipe.od } : { areaCm2: v.areaCm2 }),
    count,
    location: v.location,
    ...(count === 2 ? { arrangement: v.arrangement } : {}),
    ...(v.section.kind === 'rect' ? { aspect: v.aspect } : {}),
  };
}

/** A placed vent's value of one part, as a chooser shows it. */
export function partValue(v: VentPlacement, part: ChoicePart): string {
  switch (part) {
    case 'size':
      return v.pipe ? String(v.pipe.od) : '';
    case 'count':
      return String(v.centres.length);
    case 'location':
      return v.location;
    case 'arrangement':
      return v.arrangement;
    case 'aspect':
      return String(v.aspect);
    case 'fold':
      return String(v.fold?.angle ?? 0);
    case 'bend':
      return v.fold?.bend?.kind ?? '';
  }
}

/** The pick with one part set from a chooser's value, that part leading. */
export function withPart(pick: VentPick, part: ChoicePart, value: string): VentPick {
  if (part === 'size') {
    const { areaCm2: _a, ...rest } = pick;
    return { ...rest, pipeOd: Number(value), lead: 'size' };
  }
  const v: unknown = part === 'count' || part === 'aspect' || part === 'fold' ? Number(value) : value;
  return { ...pick, [part]: v, lead: part } as VentPick;
}

export interface FreedomInput {
  project: Project;
  result: FeasibleResult;
  /** The constraint filtering steps over `result.points` (see `constraintSteps`). */
  steps: ConstraintStep[];
  /** The selected design. */
  exact: ExactResult | null;
  /** The two external dimensions the selected design was solved from. */
  given: Partial<Dims>;
  /** The vent picked for it (its Vent height and side say where the vent goes). */
  pick?: VentPick;
}

/** Indices of the designs the constraints keep. */
const kept = (inp: FreedomInput): number[] =>
  inp.steps.length ? inp.steps[inp.steps.length - 1].keep : inp.result.points.map((_, i) => i);

/** Every DOF of the selected design, box first, then the vent (bass reflex). */
export function freedoms(inp: FreedomInput): Freedom[] {
  const out = DIMS.map((d) => boxFreedom(inp, d));
  out.push(...driverFreedoms(inp));
  if (inp.project.enclosure === 'bassReflex' && inp.exact?.vent) out.push(...ventFreedoms(inp, inp.exact.vent));
  return out;
}

function boxFreedom(inp: FreedomInput, dim: DimKey): Freedom {
  const { project: p, result, steps } = inp;
  const name = DIM_NAME[dim];
  const value = inp.exact?.box.ext[dim];
  const base = { key: dim, name, ...(value !== undefined ? { value } : {}) };
  const r = result.ranges[dim];
  if (r.max && Math.abs(r.max.value - r.min.value) < 1e-6) {
    const by = r.max.label === 'constraint' ? r.max.reason : r.min.label === r.max.label ? 'min = max' : `${r.min.label} = ${r.max.label}`;
    return { ...base, status: { kind: 'fixed', by } };
  }
  if (dim === result.solvedDim) return { ...base, status: { kind: 'solved', by: 'from the volume' } };
  const spread = (idx: number[]) => {
    const vs = idx.map((i) => result.points[i].ext[dim]);
    return { lo: Math.min(...vs), hi: Math.max(...vs) };
  };
  const all = result.points.map((_, i) => i);
  if (all.length === 0) return { ...base, status: { kind: 'fixed', by: 'nothing fits' } };
  const tight = (idx: number[]) => {
    const s = spread(idx);
    return s.hi - s.lo < rule(p, 'searchStep') / 2;
  };
  if (tight(all)) return { ...base, status: { kind: 'fixed', by: 'the only size that fits' } };
  const collapsed = steps.find((s) => tight(s.keep));
  if (collapsed) return { ...base, status: { kind: 'fixed', by: collapsed.label } };
  const keep = kept(inp);
  const stops = [...new Set(keep.map((i) => Math.round(result.points[i].ext[dim] * 100) / 100))].sort((a, b) => a - b);
  return { ...base, status: { kind: 'free', lo: stops[0], hi: stops[stops.length - 1], step: rule(p, 'searchStep'), stops } };
}

const LOCATION_LABEL: Record<string, string> = { front: 'front', rear: 'rear' };
const ARR_LABEL: Record<string, string> = { side: 'side by side', stacked: 'stacked', apart: 'apart' };
const FOLD_LABEL: Record<string, string> = { 0: 'straight', 90: '90°', 180: 'U-turn' };
const FOLD_HINT: Record<string, string> = {
  0: 'A straight vent',
  90: 'One 90° bend: leg 2 runs across the box',
  180: 'Two bends: leg 2 runs back beside leg 1. The most flow loss',
};
/** Steady-flow loss of one bend against the air's dynamic pressure (docs/VENT_RESEARCH.md). */
export const BEND_LOSS: Record<BendKind, string> = { long: 'about 0.13', short: 'about 0.6 to 0.7' };
const BEND_NAME: Record<BendKind, string> = { short: 'Short: a push-fit drain bend', long: 'Long: a PVC-U pressure pipe bend, radius 2 × Ø' };
const SETTING_ARR: Record<string, string> = { side: 'side by side', stacked: 'stacked' };

const ALIGN_NAME: Record<string, string> = { top: 'top', center: 'centre' };

/**
 * Where the drivers sit. Top / centre: fixed by the setting. Auto: the tweeter height and its distance to the top,
 * two sliders over one DOF (moving one moves the other), unless a tweeter constraint sets it.
 */
function driverFreedoms(inp: FreedomInput): Freedom[] {
  const p = inp.project;
  const tw = tweeterOf(p.drivers);
  if (!tw) return [];
  if (p.layout.align !== 'auto') {
    return [{ key: 'drivers', name: 'Driver position', status: { kind: 'fixed', by: `Driver position: ${ALIGN_NAME[p.layout.align]}` } }];
  }
  const box = inp.exact?.box;
  if (!box) return [];
  const req = baffleRequirements(p.drivers, p.layout, p.material, p.clearances);
  const a = req.firstCentreFromTop + req.centreOffsets[p.drivers.indexOf(tw)];
  const H = box.ext.h;
  const spare = spareHeight(p, H);
  const s = Math.min(spare, Math.max(0, inp.exact?.shift ?? 0));
  const lock = activeConstraints(p.constraints).find((c) => c.quantity === 'twHeight' || c.quantity === 'twTop');
  const status = (lo: number, hi: number): FreedomStatus =>
    lock ? { kind: 'fixed', by: constraintLabel(lock) } : spare < 0.5 ? { kind: 'fixed', by: 'no spare height' } : { kind: 'free', lo, hi, step: 1 };
  return [
    { key: 'twHeight', name: 'Tweeter height', value: H - a - s, status: status(H - a - spare, H - a) },
    { key: 'twTop', name: 'Tweeter to top', value: a + s, status: status(a, a + spare) },
  ];
}

/** The shift that puts the tweeter at `value` on the row `key` (Tweeter height or Tweeter to top). */
export function shiftFor(inp: FreedomInput, key: 'twHeight' | 'twTop', value: number): number {
  const p = inp.project;
  const tw = tweeterOf(p.drivers)!;
  const req = baffleRequirements(p.drivers, p.layout, p.material, p.clearances);
  const a = req.firstCentreFromTop + req.centreOffsets[p.drivers.indexOf(tw)];
  const H = inp.exact!.box.ext.h;
  return Math.min(spareHeight(p, H), Math.max(0, key === 'twHeight' ? H - a - value : value - a));
}

function ventFreedoms(inp: FreedomInput, v: VentPlacement): Freedom[] {
  const p = withShift(inp.project, inp.exact?.shift);
  const spec = p.vent;
  const out: Freedom[] = [];
  const current = pickOf(v);
  /** A chooser over `values`, each checked for fit in the selected box (the current one fits). */
  const choice = (key: FreedomKey, name: string, part: ChoicePart, values: string[], label: (x: string) => string, hint?: (x: string) => string): Freedom => {
    const cur = partValue(v, part);
    const options = values.map((x) => ({
      value: x,
      label: label(x),
      fits: x === cur || pickPartFits(p, inp.given, withPart(current, part, x), part),
      ...(hint ? { hint: hint(x) } : {}),
    }));
    return { key, name, status: { kind: 'choice', part, current: cur, options } };
  };

  // Size along the tuning curve.
  const sz = ventSizing(p);
  const size: Freedom = { key: 'ventSize', name: 'Vent size', value: v.areaCm2, status: { kind: 'fixed', by: `Vent size (Fb locked): as set${sz.pipeNote ? ', nearest standard pipe' : ''}` } };
  if (sz.mode === 'free' && sz.range) {
    if (v.pipe) {
      // Round: one button per standard pipe in the velocity range, smallest first; those that don't fit dimmed.
      const pipes = sz.sizes.filter((s) => s.pipe && s.count === v.centres.length).sort((a, b) => a.areaCm2 - b.areaCm2);
      const at = new Map(pipes.map((s) => [String(s.pipe!.od), s]));
      const r1 = (x: number) => String(Math.round(x * 10) / 10);
      size.status =
        pipes.length > 1
          ? choice('ventSize', 'Vent size', 'size', [...at.keys()], (x) => `Ø${x}`, (x) => {
              const s = at.get(x)!;
              return `${r1(s.areaCm2)} cm², ${Math.round(s.length)} mm long${s.velocity !== undefined ? `, ${r1(s.velocity)} m/s` : ''}, f₁ ${Math.round(s.resonanceHz)} Hz`;
            }).status
          : { kind: 'fixed', by: 'the only standard pipe in the velocity range' };
    } else {
      const { lo, hi } = sz.range;
      size.status = hi - lo >= 0.1 ? { kind: 'free', lo, hi, step: 0.1 } : { kind: 'fixed', by: 'the only size in the velocity range' };
    }
  } else if (spec.sizing === 'free') {
    size.status = { kind: 'fixed', by: `as set (${sz.notes[0]?.replace(/\.$/, '') ?? 'free size unavailable'})` };
  }
  out.push(size);

  out.push(
    v.slot
      ? { key: 'ventCount', name: 'Number of vents', status: { kind: 'fixed', by: 'Shape: slot (always one)' } }
      : spec.count !== 'auto'
      ? { key: 'ventCount', name: 'Number of vents', status: { kind: 'fixed', by: `Number of vents: ${spec.count}` } }
      : choice('ventCount', 'Number of vents', 'count', ['1', '2'], (x) => x),
  );
  out.push(
    spec.location !== 'auto'
      ? { key: 'ventLocation', name: 'Location', status: { kind: 'fixed', by: `Location: ${spec.location}` } }
      : choice('ventLocation', 'Location', 'location', ['front', 'rear'], (x) => LOCATION_LABEL[x]),
  );
  if (v.centres.length === 2) {
    const arrs = ventArrangements(spec, v.location, 2, p.symmetric);
    out.push(
      spec.arrangement !== 'auto'
        ? { key: 'ventArrangement', name: 'Arrangement', status: { kind: 'fixed', by: `Arrangement: ${SETTING_ARR[spec.arrangement]}` } }
        : arrs.length > 1
          ? choice('ventArrangement', 'Arrangement', 'arrangement', arrs, (x) => ARR_LABEL[x])
          : { key: 'ventArrangement', name: 'Arrangement', status: { kind: 'fixed', by: p.symmetric ? 'symmetric' : 'the only one allowed' } },
    );
  }
  if (v.slot) {
    out.push({ key: 'ventAspect', name: 'Squeeze', status: { kind: 'fixed', by: 'slot: the inside width' } });
  } else if (v.section.kind === 'rect') {
    const max = Math.max(1, spec.maxAspect);
    const aspects = [...ASPECT_LADDER.filter((a) => a < max - 1e-6), max].map(String);
    out.push(
      aspects.length > 1
        ? choice('ventAspect', 'Squeeze', 'aspect', aspects, (x) => `${x} : 1`)
        : { key: 'ventAspect', name: 'Squeeze', status: { kind: 'fixed', by: 'square (Max squeeze 1 : 1)' } },
    );
  }
  // The least bend that fits, unless the user picks another.
  out.push(choice('ventFold', 'Fold', 'fold', Object.keys(FOLD_LABEL), (x) => FOLD_LABEL[x], (x) => FOLD_HINT[x]));
  if (v.fold?.bend && v.pipe) {
    const pipe = v.pipe;
    const at = { ...current, fold: v.fold.angle };
    const cur = v.fold.bend.kind;
    out.push(
      pipe.long
        ? {
            key: 'ventBend',
            name: 'Bend',
            status: {
              kind: 'choice',
              part: 'bend',
              current: cur,
              options: (['short', 'long'] as const).map((k) => ({
                value: k,
                label: k,
                fits: k === cur || pickPartFits(p, inp.given, withPart(at, 'bend', k), 'bend'),
                hint: `${BEND_NAME[k]} (R ${pipe[k]!.z} mm). Flow loss ${BEND_LOSS[k]} × the dynamic pressure; both vent ends together about 1.5`,
              })),
            },
          }
        : { key: 'ventBend', name: 'Bend', status: { kind: 'fixed', by: `no standard long bend for Ø${pipe.od}` } },
    );
  }
  out.push(heightFreedom(inp, v));
  return out;
}

/**
 * Vent height: a slider over the heights the tubes could take between the bottom and top panels (the vent goes as
 * near as it fits). A slot runs along its panel.
 */
function heightFreedom(inp: FreedomInput, v: VentPlacement): Freedom {
  const base = { key: 'ventPosition' as const, name: 'Vent height' };
  if (v.slot) {
    const by = `slot: along the ${v.open[0]} panel${v.open[0] === 'top' ? ' (no room at the bottom)' : ''}`;
    return { ...base, status: { kind: 'fixed', by } };
  }
  const ext = inp.exact!.box.ext;
  const value = ventHeight(v.centres, ext.h);
  const { lo, hi } = ventHeightRange(v, ext.h, inp.project.material.panel);
  const side = freeSide(inp, v);
  const status: FreedomStatus = hi - lo >= 1 ? { kind: 'free', lo, hi, step: 1 } : { kind: 'fixed', by: 'no room to move' };
  return { ...base, value, status, ...(side ? { side } : {}) };
}

/** Which side of the centre line tubes with these centres are on (undefined: centred). */
const sideOf = (centres: { x: number }[], extW: number): 'left' | 'right' | undefined => {
  const off = centres.reduce((a, c) => a + c.x, 0) / centres.length - extW / 2;
  return Math.abs(off) < 1e-3 ? undefined : off < 0 ? 'left' : 'right';
};

/**
 * The vent's side when the side is free: off the centre line, and preferring the other side puts it there (its
 * mirror image is just as good). One more solve of the selected box.
 */
function freeSide(inp: FreedomInput, v: VentPlacement): 'left' | 'right' | undefined {
  const extW = inp.exact!.box.ext.w;
  const cur = sideOf(v.centres, extW);
  if (!cur) return undefined;
  const other = cur === 'left' ? 'right' : 'left';
  const alt = exactSolve(inp.project, inp.given, { ...inp.pick, side: other }, inp.exact!.shift)?.vent;
  return alt && sideOf(alt.centres, extW) === other ? cur : undefined;
}

/**
 * The design the constraints keep with `dim` nearest `value` (snapped to a value some design has), and on the other
 * free dimensions nearest the selected box (each scaled to its range). Index into `result.points`, or null.
 */
export function nearestDesign(inp: FreedomInput, dim: DimKey, value: number, current: Box | undefined, free: DimKey[]): number | null {
  const pts = inp.result.points;
  const keep = kept(inp);
  if (keep.length === 0) return null;
  const at = (i: number) => Math.abs(pts[i].ext[dim] - value);
  const best = Math.min(...keep.map(at));
  const near = keep.filter((i) => at(i) <= best + 1e-6);
  if (!current) return near[0];
  const others = free.filter((d) => d !== dim);
  const span: Record<string, number> = {};
  for (const d of others) {
    const vs = keep.map((i) => pts[i].ext[d]);
    span[d] = Math.max(1e-9, Math.max(...vs) - Math.min(...vs));
  }
  const dist = (pt: FeasiblePoint) => others.reduce((s, d) => s + ((pt.ext[d] - current.ext[d]) / span[d]) ** 2, 0);
  return near.reduce((a, b) => (dist(pts[b]) < dist(pts[a]) - 1e-12 || (Math.abs(dist(pts[b]) - dist(pts[a])) <= 1e-12 && (pts[b].rank ?? 0) < (pts[a].rank ?? 0)) ? b : a));
}

/**
 * Whether `box` is one of the designs the constraints keep (its grid dimensions; the solved one follows the vent),
 * else the kept design nearest it (null when nothing is kept).
 */
export function keptOrNearest(inp: Pick<FreedomInput, 'result' | 'steps'>, box: Box | undefined): { kept: boolean; i: number | null } {
  const { points, solvedDim } = inp.result;
  const keep = inp.steps.length ? inp.steps[inp.steps.length - 1].keep : points.map((_, i) => i);
  if (keep.length === 0) return { kept: false, i: null };
  if (!box) return { kept: false, i: keep[0] };
  const grid = DIMS.filter((d) => d !== solvedDim);
  const dist = (i: number) => grid.reduce((s, d) => s + (points[i].ext[d] - box.ext[d]) ** 2, 0);
  const i = keep.reduce((a, b) => (dist(b) < dist(a) - 1e-9 ? b : a));
  return { kept: dist(i) < 0.06 ** 2, i };
}
