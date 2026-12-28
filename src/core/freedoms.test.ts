import { describe, expect, it } from 'vitest';
import { sampleProject } from './sample';
import { exactSolve, feasibleSet } from './solver';
import { constraintSteps, constraintValue, shiftOptions } from './constraints';
import { freedoms, isFree, nearestDesign, pickOf, withPart, type Freedom, type FreedomInput } from './freedoms';
import { effectiveLength, lengthOnCurve, tuningK, ventSizing } from './ventTuning';
import { ventConfigs } from './vent';
import { DEFAULT_PIPE_TABLE, parsePipeTable, pipeArea, pipeByOd, pipeInner, pipesOf } from './pipes';
import type { Constraint, DimConstraints, DimKey, Dims, Project, VentPick, VentSpec } from './types';

const FREE: DimConstraints = { w: { on: false, mode: 'smallest' }, h: { on: false, mode: 'smallest' }, d: { on: false, mode: 'smallest' } };

/** The example (bass reflex 3-way, 90 L) with VituixCAD's default vent: 1 × 64 cm², 156 mm, VmaxR 25.1 m/s. */
const base = (vent: Partial<VentSpec> = {}, extra: Partial<Project> = {}): Project => {
  const p = sampleProject();
  const { velocityRef: _v, inputV: _i, model: _m, fileSig: _s, ...plain } = p.vent;
  return {
    ...p,
    netVolumeL: 90,
    constraints: [],
    dimConstraints: FREE,
    vent: {
      ...plain,
      areaCm2: 64,
      length: 156,
      count: 1,
      refCount: 1,
      endCorrection: 0.732,
      shape: 'round',
      location: 'auto',
      sizing: 'free',
      velocityRef: { vmax: 25.1, areaCm2: 64, length: 156, count: 1, netVolumeL: 90 },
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

describe('standard pipes (round vents)', () => {
  it('inner Ø = outer − 2 × wall', () => {
    expect(pipeInner(pipeByOd({}, 110)!)).toBeCloseTo(104.6, 9);
  });

  it('round sizes are the pipes in the range, plus the next one above it; lengths on the tuning curve', () => {
    // 40 m/s max (rule): ≥ 40.2 cm²; ideal 17.2 m/s: 93.4 cm². Ø90 (57.5) and Ø110 (85.9) are in, Ø125 (110.8) is the next.
    const s = ventSizing(base());
    expect(s.sizes.map((z) => z.pipe?.od)).toEqual([125, 110, 90]);
    for (const z of s.sizes) {
      expect(z.areaCm2 * 100).toBeCloseTo(pipeArea(z.pipe!), 9);
      expect(effectiveLength(z.length, z.areaCm2 * 100, 1, 0.732) / (z.areaCm2 * 100)).toBeCloseTo(K, 12);
    }
  });

  it("the project's own pipe table replaces the default", () => {
    // Range 40.2…93.4 cm²: Ø100 × 2 (72.4 cm²) is in it, Ø140 × 3 (141.0 cm²) the next one above, Ø63 × 1.9 (27.5) below.
    const s = ventSizing(base({}, { pipeTable: '# other series\n100 x 2\n140 3\nØ63 × 1,9' }));
    expect(s.sizes.map((z) => [z.pipe?.od, z.pipe?.wall])).toEqual([[140, 3], [100, 2]]);
  });

  it('pipe table: comments and separators, problems listed by line, smallest first', () => {
    expect(parsePipeTable(DEFAULT_PIPE_TABLE)).toEqual({ pipes: expect.any(Array), problems: [] });
    expect(pipesOf({}).map((x) => x.od)).toEqual([32, 40, 50, 75, 90, 110, 125, 160, 200]);
    const t = parsePipeTable('110 × 2.7  # HT\n\n90x2.2\nfoo\n110 × 3\n20 × 10\n');
    expect(t.pipes.map(({ od, wall }) => [od, wall])).toEqual([[90, 2.2], [110, 2.7]]);
    expect(t.problems).toEqual([
      'line 4: “foo” is not outer Ø × wall',
      'line 5: Ø110 is already listed',
      'line 6: wall must be less than half the outer Ø',
    ]);
  });

  it('the table’s bends: short in proportion to the Ø unless given, long only when given; a bad one skips its pipe', () => {
    expect(pipesOf({}).filter((x) => !x.long).map((x) => x.od)).toEqual([125, 200]);
    expect(pipesOf({}).find((x) => x.od === 110)).toMatchObject({
      short: { z: 57, socketDia: 125, socketDepth: 76, plain: 119 },
      long: { z: 220, socketDia: 137, socketDepth: 61 },
    });
    const t = parsePipeTable('100 × 3\n110 × 2,7 | LONG 220,5, 137 x 61\n50 × 2 | long 20, 60 × 30\n40 × 2 | short 23, 53 × 55\n32 × 2 | short 20, 30 × 20, 40\n');
    expect(t.pipes.map((x) => x.od)).toEqual([100, 110]);
    expect(t.pipes[0].long).toBeUndefined();
    const { z, socketDia, socketDepth, plain } = t.pipes[0].short;
    [z, socketDia, socketDepth, plain!].forEach((x, i) => expect(x).toBeCloseTo([52, 115, 65, 108][i], 9));
    expect(t.pipes[1].long).toEqual({ z: 220.5, socketDia: 137, socketDepth: 61 });
    expect(t.problems).toEqual([
      'line 3: long bend: z must be at least half the outer Ø',
      expect.stringMatching(/^line 4: “short 23, 53 × 55” is not/),
      'line 5: short bend: the socket must be wider than the pipe',
    ]);
  });

  it('a lower max air velocity (rule) leaves out the smaller pipes', () => {
    // 20 m/s: ≥ 80.3 cm², so Ø90 (57.5) is out.
    const s = ventSizing(base({}, { rules: { ventVelocityMax: 20 } }));
    expect(s.sizes.map((z) => z.pipe?.od)).toEqual([125, 110]);
  });

  it('every size is a pipe, with its own wall', () => {
    const cfgs = ventConfigs(base());
    expect(cfgs.every((c) => c.size.pipe)).toBe(true);
    const pipe = cfgs.find((c) => c.size.pipe?.od === 110)!;
    expect(pipe.shape.outerW).toBe(110);
    expect(pipe.shape.section).toEqual({ kind: 'round', dia: expect.closeTo(104.6, 9) });
  });

  it('rectangular vents take any size', () => {
    const s = ventSizing(base({ shape: 'rect' }));
    expect(s.sizes.length).toBeGreaterThan(0);
    expect(s.sizes.every((z) => !z.pipe)).toBe(true);
  });

  it('no pipe in range: says why', () => {
    // 1 m/s needs ≥ 1606 cm²: larger than every pipe.
    const s = ventSizing(base({}, { rules: { ventVelocityMax: 1, ventVelocityIdeal: 1 } }));
    expect(s.sizes).toHaveLength(0);
    expect(s.issues[0]).toMatch(/No standard pipe between/);
  });

  it('as set: the pipe nearest the area, with its length on the curve; a note says what it replaced', () => {
    // 64 cm²: Ø90 (57.5) is nearer than Ø110 (85.9). As two: 32 cm² each, nearest Ø75 (39.8), not Ø50 (16.9).
    const s = ventSizing(base({ sizing: 'fixed', count: 'auto' }));
    expect(s.mode).toBe('fixed');
    expect(s.sizes.map((z) => [z.count, z.pipe!.od])).toEqual([[1, 90], [2, 75]]);
    for (const z of s.sizes) expect(effectiveLength(z.length, z.areaCm2 * 100, z.count, 0.732) / (z.areaCm2 * 100)).toBeCloseTo(K, 12);
    expect(s.pipeNote).toMatch(/Ø90 pipe \(57\.5 cm², 137 mm\) or 2 × Ø75 pipe .* instead of 64 cm²/);
    // An area that is a pipe's: as set exactly, no note.
    const own = ventSizing(base({ sizing: 'fixed', areaCm2: pipeArea(pipeByOd({}, 90)!) / 100 }));
    expect([own.sizes[0].length, own.pipeNote]).toEqual([156, undefined]);
    expect(ventSizing(base({}, { pipeTable: '# none' })).issues[0]).toMatch(/No standard pipes/);
  });

  it('a pipe vent says which pipe it is', () => {
    const res = feasibleSet(base());
    expect(res.points.length).toBeGreaterThan(0);
    const ods = pipesOf({}).map((x) => x.od);
    expect(res.points.every((pt) => ods.includes(pt.vent!.pipe!.od))).toBe(true);
  });
});

describe('vent pick', () => {
  const p = base({ shape: 'rect', location: 'auto' });
  const res = feasibleSet(p);
  const pt = res.points[0];
  const given = { w: pt.ext.w, h: pt.ext.h };

  it('any area on the tuning curve: its length keeps Fb', () => {
    const r = exactSolve(p, given, { ...pickOf(pt.vent!), areaCm2: 70 })!;
    expect(r.vent!.areaCm2).toBe(70);
    expect(r.vent!.sharpLength).toBeCloseTo(lengthOnCurve(K, 7000, 1, 0.732), 9);
  });

  it('a pipe pick builds that pipe', () => {
    const q = base();
    const r = exactSolve(q, given, { pipeOd: 90 })!;
    expect(r.vent!.pipe?.od).toBe(90);
  });

  it('a size picked before the shape changed: a pipe becomes its area, an area the nearest pipe', () => {
    const r = exactSolve(p, given, { pipeOd: 90, lead: 'size' })!;
    expect(r.vent!.pipe).toBeUndefined();
    expect(r.vent!.areaCm2).toBeCloseTo(pipeArea(pipeByOd({}, 90)!) / 100, 6);
    expect(exactSolve(base(), given, { areaCm2: 60, lead: 'size' })!.vent!.pipe?.od).toBe(90);
  });

  it('keeps what fits, dropping the least important part first', () => {
    // No vent has aspect 99: the aspect goes, the location stays.
    const r = exactSolve(p, given, { location: 'rear', aspect: 99 })!;
    expect(r.vent!.location).toBe('rear');
    expect(r.vent!.section.kind).toBe('rect');
  });

  it('a size that does not fit stops at the largest smaller one that does (no jump back)', () => {
    const q = base({ shape: 'rect', location: 'rear' });
    const sizes = ventSizing(q).sizes; // largest first
    const keeps = (box: Dims, a: number) => exactSolve(q, box, { areaCm2: a, lead: 'size' })!.vent?.areaCm2 === a;
    // A box too shallow for the largest (longest) vent, not for every one.
    let box: Dims | null = null;
    for (let w = 310; w <= 700 && !box; w += 5) {
      const b = { w, h: 1000 } as Dims;
      if (!keeps(b, sizes[0].areaCm2) && sizes.some((s) => keeps(b, s.areaCm2))) box = b;
    }
    expect(box).not.toBeNull();
    const largestSearched = sizes.find((s) => keeps(box!, s.areaCm2))!;
    const got = exactSolve(q, box!, { areaCm2: sizes[0].areaCm2, lead: 'size' })!.vent!.areaCm2;
    // At least as large as the search's own sizes allow, and just short of one that doesn't fit.
    expect(got).toBeGreaterThanOrEqual(largestSearched.areaCm2);
    expect(got).toBeLessThan(sizes[0].areaCm2);
    expect(keeps(box!, got)).toBe(true);
    expect(keeps(box!, got + 0.1)).toBe(false);
  });

  it('the part changed last leads', () => {
    const pick: VentPick = withPart({ location: 'front' }, 'location', 'rear');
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

  it('an = constraint fixes a dimension and says which', () => {
    const w = dof(base({}, { dimConstraints: { ...FREE, w: { on: true, mode: 'value', value: 400 } } })).get('w')!;
    expect(w.status).toEqual({ kind: 'fixed', by: 'Width = 400' });
    const h = dof(base({}, { constraints: [con('twHeight', 'value', 950)] })).get('h')!;
    expect(h.status).toEqual({ kind: 'fixed', by: 'Tweeter height = 950' });
  });

  it('a filter that leaves one value fixes it, named after the step', () => {
    const minW: DimConstraints = { ...FREE, w: { on: true, mode: 'smallest' } };
    const a = dof(base({}, { dimConstraints: minW }));
    expect(a.get('w')!.status).toEqual({ kind: 'fixed', by: 'Width: minimize' });
    const b = dof(base({}, { dimConstraints: minW, constraints: [con('baffle', 'smallest')] }));
    expect(b.get('h')!.status).toEqual({ kind: 'fixed', by: 'Baffle area: minimize' });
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

  it('vent size: a slider over the free range, or a button per pipe; fixed when as set', () => {
    const cont = dof(base({ shape: 'rect' })).get('ventSize')!.status;
    expect(cont.kind).toBe('free');
    if (cont.kind === 'free') {
      expect(cont.lo).toBeCloseTo((25.1 * 64) / 40, 9);
      expect(cont.stops).toBeUndefined();
    }
    const snap = dof(base()).get('ventSize')!.status;
    expect(snap.kind).toBe('choice');
    if (snap.kind === 'choice') {
      expect(snap.options.map((o) => o.label)).toEqual(['Ø90', 'Ø110', 'Ø125']);
      expect(snap.options.find((o) => o.value === snap.current)!.fits).toBe(true);
    }
    expect(dof(base({ sizing: 'fixed' })).get('ventSize')!.status.kind).toBe('fixed');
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
    const p = auto({ dimConstraints: { ...FREE, h: { on: true, mode: 'value', value: 1100 } } });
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
    const p = auto({ constraints: [c], dimConstraints: FREE });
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
