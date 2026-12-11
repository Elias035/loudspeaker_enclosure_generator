import { describe, expect, it } from 'vitest';
import { sampleProject } from './sample';
import { exactSolve, feasibleSet } from './solver';
import { constraintSteps, constraintValue, shiftOptions } from './constraints';
import { freedoms, isFree, nearestDesign, pickOf, withPart, type Freedom, type FreedomInput } from './freedoms';
import { effectiveLength, lengthOnCurve, tuningK, ventSizing } from './ventTuning';
import { ventConfigs } from './vent';
import { PIPES, pipeArea, pipeByOd, pipeInner } from './pipes';
import type { Constraint, DimKey, Dims, Project, VentPick, VentSpec } from './types';

/** The example (bass reflex 3-way, 90 L) with VituixCAD's default vent: 1 × 64 cm², 156 mm, VmaxR 25.1 m/s. */
const base = (vent: Partial<VentSpec> = {}, extra: Partial<Project> = {}): Project => {
  const p = sampleProject();
  const { maxVelocity: _m, minResonance: _r, velocityRef: _v, inputV: _i, ...plain } = p.vent;
  return {
    ...p,
    netVolumeL: 90,
    constraints: [],
    goals: {},
    limits: { w: { ref: 'ext' }, h: { ref: 'ext' }, d: { ref: 'ext' } },
    vent: {
      ...plain,
      areaCm2: 64,
      length: 156,
      count: 1,
      refCount: 1,
      endCorrection: 0.732,
      shape: 'round',
      location: 'auto',
      sizing: 'auto',
      velocityRef: { vmax: 25.1, areaCm2: 64, length: 156, count: 1, netVolumeL: 90 },
      maxVelocity: 40,
      ...vent,
    },
    ...extra,
  };
};

const K = tuningK(base().vent);

/** Free parameters of the first design the constraints keep (selected as from the results). */
function dof(p: Project): { list: Freedom[]; inp: FreedomInput; get: (k: Freedom['key']) => Freedom | undefined } {
  const result = feasibleSet(p);
  const steps = constraintSteps(result.points, p);
  const keep = steps.length ? steps[steps.length - 1].keep : result.points.map((_, i) => i);
  const pt = result.points[keep[0]];
  const given: Partial<Dims> = {};
  for (const d of ['w', 'h', 'd'] as DimKey[]) if (d !== result.solvedDim) given[d] = pt.ext[d];
  const exact = exactSolve(p, given, pt.vent && pickOf(pt.vent));
  const inp = { project: p, result, steps, exact, given };
  const list = freedoms(inp);
  return { list, inp, get: (k) => list.find((f) => f.key === k) };
}

describe('standard pipes (Snap Ø)', () => {
  it('inner Ø = outer − 2 × wall', () => {
    expect(pipeInner(pipeByOd(110)!)).toBeCloseTo(104.6, 9);
  });

  it('round sizes are the pipes in the range, plus the next one above it; lengths on the tuning curve', () => {
    // 40 m/s max: ≥ 40.2 cm²; ideal 17.2 m/s: 93.4 cm². Ø90 (57.5) and Ø110 (85.9) are in, Ø125 (110.8) is the next.
    const s = ventSizing(base({ snapRound: true }));
    expect(s.sizes.map((z) => z.pipe?.od)).toEqual([125, 110, 90]);
    for (const z of s.sizes) {
      expect(z.areaCm2 * 100).toBeCloseTo(pipeArea(z.pipe!), 9);
      expect(effectiveLength(z.length, z.areaCm2 * 100, 1, 0.732) / (z.areaCm2 * 100)).toBeCloseTo(K, 12);
    }
  });

  it('the next pipe up is left out when it breaks the resonance limit', () => {
    const s = ventSizing(base({ snapRound: true, minResonance: 500 }));
    expect(s.sizes.map((z) => z.pipe?.od)).toEqual([110, 90]);
  });

  it('shape auto: the other sizes are rectangular only', () => {
    const s = ventSizing(base({ snapRound: true, shape: 'auto' }));
    expect(s.sizes.filter((z) => !z.pipe).every((z) => z.shape === 'rect')).toBe(true);
    const cfgs = ventConfigs(base({ snapRound: true, shape: 'auto' }));
    const pipe = cfgs.find((c) => c.size.pipe?.od === 110)!;
    // The pipe's own wall, not the vent's (18 mm in the example).
    expect(pipe.shape.outerW).toBe(110);
    expect(pipe.shape.section).toEqual({ kind: 'round', dia: expect.closeTo(104.6, 9) });
    expect(cfgs.filter((c) => !c.size.pipe).every((c) => c.shape.section.kind === 'rect')).toBe(true);
  });

  it('round only and no pipe in range: says why', () => {
    const s = ventSizing(base({ snapRound: true, maxVelocity: 20, minResonance: 600 }));
    expect(s.sizes).toHaveLength(0);
    expect(s.issues[0]).toMatch(/No standard pipe between/);
  });

  it('a pipe vent says which pipe it is', () => {
    const res = feasibleSet(base({ snapRound: true }));
    expect(res.points.length).toBeGreaterThan(0);
    expect(res.points.every((pt) => PIPES.includes(pt.vent!.pipe!))).toBe(true);
  });
});

describe('vent pick', () => {
  const p = base({ shape: 'auto', location: 'auto' });
  const res = feasibleSet(p);
  const pt = res.points[0];
  const given = { w: pt.ext.w, h: pt.ext.h };

  it('any area on the tuning curve: its length keeps Fb', () => {
    const r = exactSolve(p, given, { ...pickOf(pt.vent!), areaCm2: 70 })!;
    expect(r.vent!.areaCm2).toBe(70);
    expect(r.vent!.length).toBeCloseTo(lengthOnCurve(K, 7000, 1, 0.732), 9);
  });

  it('a pipe pick builds that pipe', () => {
    const q = base({ shape: 'auto', snapRound: true });
    const r = exactSolve(q, given, { pipeOd: 90, shape: 'round' })!;
    expect(r.vent!.pipe?.od).toBe(90);
  });

  it('keeps what fits, dropping the least important part first', () => {
    // No vent has aspect 99: the aspect goes, the location stays.
    const r = exactSolve(p, given, { location: 'rear', shape: 'rect', aspect: 99 })!;
    expect(r.vent!.location).toBe('rear');
    expect(r.vent!.section.kind).toBe('rect');
  });

  it('a size that does not fit gives way to the nearest one that does', () => {
    const q = base({ shape: 'round', location: 'rear', maxVelocity: 20, minResonance: 500 });
    const sizes = ventSizing(q).sizes; // largest first
    const keeps = (box: Dims, a: number) => exactSolve(q, box, { areaCm2: a, lead: 'size' })!.vent?.areaCm2 === a;
    // A box too shallow for the largest (longest) vent, not for every one.
    let box: Dims | null = null;
    for (let w = 310; w <= 700 && !box; w += 5) {
      const b = { w, h: 1000 } as Dims;
      if (!keeps(b, sizes[0].areaCm2) && sizes.some((s) => keeps(b, s.areaCm2))) box = b;
    }
    expect(box).not.toBeNull();
    const largestFit = sizes.find((s) => keeps(box!, s.areaCm2))!;
    expect(exactSolve(q, box!, { areaCm2: sizes[0].areaCm2, lead: 'size' })!.vent!.areaCm2).toBe(largestFit.areaCm2);
  });

  it('the part changed last leads', () => {
    const pick: VentPick = withPart({ location: 'front', shape: 'round' }, 'location', 'rear');
    expect(pick.lead).toBe('location');
    expect(exactSolve(p, given, pick)!.vent!.location).toBe('rear');
  });
});

const con = (quantity: Constraint['quantity'], mode: Constraint['mode'], value?: number): Constraint => ({
  id: quantity + mode,
  on: true,
  quantity,
  mode,
  value,
});

describe('free parameters', () => {
  it('two box dimensions free, the third from the volume', () => {
    const { get } = dof(base());
    expect(get('w')!.status.kind).toBe('free');
    expect(get('h')!.status.kind).toBe('free');
    expect(get('d')!.status).toEqual({ kind: 'solved', by: 'from the volume' });
  });

  it('min = max fixes a dimension; an = constraint says which', () => {
    const w = dof(base({}, { limits: { w: { ref: 'ext', min: 400, max: 400 }, h: { ref: 'ext' }, d: { ref: 'ext' } } })).get('w')!;
    expect(w.status).toEqual({ kind: 'fixed', by: 'min = max' });
    const h = dof(base({}, { constraints: [con('twHeight', 'value', 950)] })).get('h')!;
    expect(h.status).toEqual({ kind: 'fixed', by: 'Tweeter height = 950' });
  });

  it('a filter that leaves one value fixes it, named after the step', () => {
    const minW = { w: { ref: 'ext' as const, minimize: true }, h: { ref: 'ext' as const }, d: { ref: 'ext' as const } };
    const a = dof(base({}, { limits: minW }));
    expect(a.get('w')!.status).toEqual({ kind: 'fixed', by: 'Width: minimize' });
    const b = dof(base({}, { limits: minW, constraints: [con('baffle', 'smallest')] }));
    expect(b.get('h')!.status).toEqual({ kind: 'fixed', by: 'Baffle area smallest' });
    expect(b.list.filter(isFree).map((f) => f.key)).not.toContain('h');
  });

  it('vent: settings fix their part, auto ones are choices', () => {
    const fixed = dof(base({ count: 1, location: 'front', shape: 'round' }));
    expect(fixed.get('ventCount')!.status).toEqual({ kind: 'fixed', by: 'Number of vents: 1' });
    expect(fixed.get('ventLocation')!.status).toEqual({ kind: 'fixed', by: 'Location: front' });
    const auto = dof(base({ location: 'auto' }));
    const loc = auto.get('ventLocation')!.status;
    expect(loc.kind).toBe('choice');
    if (loc.kind === 'choice') {
      expect(loc.options.map((o) => o.value)).toEqual(['front', 'rear']);
      expect(loc.options.find((o) => o.value === loc.current)!.fits).toBe(true);
    }
  });

  it('vent size: a slider over the auto range, or over the pipes; fixed when as set', () => {
    const cont = dof(base()).get('ventSize')!.status;
    expect(cont.kind).toBe('free');
    if (cont.kind === 'free') {
      expect(cont.lo).toBeCloseTo((25.1 * 64) / 40, 9);
      expect(cont.stops).toBeUndefined();
    }
    const snap = dof(base({ snapRound: true })).get('ventSize')!.status;
    expect(snap.kind === 'free' && snap.stops?.length).toBe(3);
    expect(dof(base({ sizing: 'fixed', maxVelocity: undefined })).get('ventSize')!.status.kind).toBe('fixed');
  });

  it('a box slider picks the kept design at that value nearest the selection', () => {
    const { inp, get } = dof(base());
    const w = get('w')!.status;
    if (w.kind !== 'free') throw new Error('width should be free');
    const target = w.stops![Math.floor(w.stops!.length / 2)];
    const i = nearestDesign(inp, 'w', target, inp.exact!.box, ['w', 'h'])!;
    expect(inp.result.points[i].ext.w).toBeCloseTo(target, 6);
  });
});

describe('driver position auto', () => {
  const auto = (extra: Partial<Project> = {}) => {
    const p = base({}, extra);
    return { ...p, layout: { ...p.layout, align: 'auto' as const }, ...extra };
  };
  const tw = (c: Constraint) => (pt: Parameters<typeof constraintValue>[1], p: Project) => constraintValue(c, pt, p);

  it('top / centre: the setting fixes it', () => {
    expect(dof(base()).get('drivers')!.status).toEqual({ kind: 'fixed', by: 'Driver position: top' });
  });

  it('auto: tweeter height and tweeter to top are sliders over the spare height; moving the drivers moves both', () => {
    // Height 1100: 232 mm above the stack's minimum (868).
    const p = auto({ limits: { w: { ref: 'ext' }, h: { ref: 'ext', min: 1100, max: 1100 }, d: { ref: 'ext' } } });
    const { get, inp } = dof(p);
    const h = get('twHeight')!;
    const top = get('twTop')!;
    expect(h.status.kind).toBe('free');
    expect(top.status.kind).toBe('free');
    if (h.status.kind !== 'free' || top.status.kind !== 'free') return;
    // One DOF: both ranges are the spare height.
    expect(h.status.hi - h.status.lo).toBeCloseTo(top.status.hi - top.status.lo, 6);
    const r = exactSolve(p, inp.given, pickOf(inp.exact!.vent!), 40)!;
    expect(r.shift).toBe(40);
    const moved = freedoms({ ...inp, exact: r });
    expect(moved.find((f) => f.key === 'twTop')!.value).toBeCloseTo(top.status.lo + 40, 6);
  });

  it("'= tweeter height' sets where the drivers sit, not the box height", () => {
    const c = con('twHeight', 'value', 950);
    const p = auto({ constraints: [c], limits: { w: { ref: 'ext' }, h: { ref: 'ext' }, d: { ref: 'ext' } } });
    const { get, inp } = dof(p);
    expect(get('h')!.status.kind).not.toEqual('fixed');
    expect(get('twHeight')!.status).toEqual({ kind: 'fixed', by: 'Tweeter height = 950 mm' });
    for (const i of inp.steps[inp.steps.length - 1].keep) expect(tw(c)(inp.result.points[i], p)).toBeCloseTo(950, 6);
    // The drivers can go no lower than the stack allows.
    expect(feasibleSet(auto({ constraints: [con('twHeight', 'value', 600)] })).diagnosis).toEqual(['Tweeter height: at least 786 (layout).']);
  });

  it('smallest tweeter height puts the drivers at the bottom; largest at the top', () => {
    const p = auto({ constraints: [con('twHeight', 'smallest')] });
    const all = shiftOptions(auto(), 1000);
    expect(shiftOptions(p, 1000)).toEqual([all[all.length - 1]]);
    expect(shiftOptions(auto({ constraints: [con('twHeight', 'largest')] }), 1000)).toEqual([0]);
  });
});
