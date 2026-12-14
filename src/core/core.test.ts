import { describe, expect, it } from 'vitest';
import { baffleRequirements, driverPositions, pairKey, slotReserve } from './layout';
import { computeRanges, extOffset } from './bounds';
import { volumeBreakdown, driverDisplacement } from './volume';
import {
  FILL,
  bodyDepthNear,
  bodyOutline,
  cutoutOutline,
  depthAtRadius,
  driverProfile,
  filledVolumeBehind,
  flangeOutline,
  outlineGap,
  rotated,
} from './driver';
import { exactSolve, feasibleSet, internalLitres } from './solver';
import { defaultVent } from './sample';
import { initProject } from './init';
import { RULES, changedRules, rule } from './rules';
import {
  boreRect,
  chooseVent,
  placeVent,
  sectionRatio,
  ventConfigs,
  ventDisplacementAt,
  ventDisplacementL,
  ventEndGap,
  ventInsideLength,
  ventHeightRange,
  ventShapes,
} from './vent';
import { applyConstraints, constraintValue, fixedDims, tweeterOf } from './constraints';
import { freedoms, pickOf } from './freedoms';
import { roundedEndsLength } from './ventEnds';
import { bendDeltaL } from './ventFold';
import { describeVent, vituixcadVent } from '../ui/ventText';
import type { Constraint, DimKey, Driver, Project, VentPick, VentPlacement, VentSpec } from './types';

const woofer: Driver = { id: 'w', name: 'W', cutoutDia: 145, flangeDia: 166, mountDepth: 78, displacementL: 0.5 };
const tweeter: Driver = { id: 't', name: 'T', cutoutDia: 75, flangeDia: 104, mountDepth: 33, displacementL: 0.05 };
const mid: Driver = { id: 'm', name: 'M', cutoutDia: 93, flangeDia: 120, mountDepth: 60, displacementL: 0.2 };

/** Closed 2-way: generic 1" dome tweeter over a generic 6.5" woofer, 12 L net, 18 mm MDF. */
const p: Project = {
  name: '',
  enclosure: 'closed',
  vent: defaultVent(),
  netVolumeL: 12,
  drivers: [
    { id: 'tw', name: '1" tweeter', cutoutDia: 75, flangeDia: 104, mountDepth: 33, displacementL: 0.05 },
    { id: 'wf', name: '6.5" woofer', shape: 'cone', cutoutDia: 145, flangeDia: 166, mountDepth: 78, displacementL: 0.5 },
  ],
  material: { panel: 18, ventWallRound: 3, ventWallRect: 3 },
  layout: { gap: 10, marginTop: 30, marginBottom: 30, marginSide: 25, offsetX: 0, align: 'top' },
  clearances: { basket: 5 },
  bracing: { mode: 'percent', value: 5 },
  dimConstraints: { w: { on: false, mode: 'smallest' }, h: { on: false, mode: 'smallest' }, d: { on: false, mode: 'smallest' } },
  constraints: [],
  symmetric: false,
  basis: null,
  rules: { driverBackMin: 10 },
};
/** A constraint: '= value', or smallest / largest. */
const con = (quantity: Constraint['quantity'], mode: Constraint['mode'], value?: number): Constraint => ({
  id: quantity + mode,
  on: true,
  quantity,
  mode,
  value,
});
const req = (drivers: Driver[], proj: Project = p) =>
  baffleRequirements(drivers, proj.layout, proj.material, proj.clearances);


/** The project with W, H or D set: a number is `=`, else smallest / largest. */
function withDims(q: Project, set: Partial<Record<DimKey, number | 'smallest' | 'largest'>>): Project {
  const dc = { ...q.dimConstraints };
  for (const [k, v] of Object.entries(set) as [DimKey, number | 'smallest' | 'largest'][])
    dc[k] = typeof v === 'number' ? { on: true, mode: 'value', value: v } : { on: true, mode: v };
  return { ...q, dimConstraints: dc };
}

describe('layout', () => {
  it('one driver', () => {
    const r = req([woofer]);
    expect(r.minExtW).toBe(166 + 2 * 25);
    expect(r.minIntW).toBe(145 + 2 * 5);
    expect(r.minExtH).toBe(30 + 166 + 30);
  });

  it('two drivers (tweeter over woofer)', () => {
    const r = req([tweeter, woofer]);
    expect(r.minExtW).toBe(216);
    // 30 + 104 + 10 + 166 + 30
    expect(r.minExtH).toBe(340);
    expect(r.centreOffsets).toEqual([0, 52 + 10 + 83]);
  });

  it('three drivers (MTM)', () => {
    const r = req([woofer, tweeter, woofer]);
    // 30 + 166 + 10 + 104 + 10 + 166 + 30
    expect(r.minExtH).toBe(516);
  });

  it('basket inside the box can push the top driver down', () => {
    const tight = { ...p, layout: { ...p.layout, marginTop: 0 } };
    const r = req([mid], tight);
    // flange rule: 0 + 60 = 60; basket rule: 18 + 5 + 46.5 = 69.5
    expect(r.firstCentreFromTop).toBe(69.5);
  });

  it('horizontal offset widens the baffle', () => {
    const off = { ...p, layout: { ...p.layout, offsetX: 20 } };
    expect(req([woofer], off).minExtW).toBe(216 + 40);
  });

  it('positions follow alignment', () => {
    const top = driverPositions([tweeter, woofer], p.layout, p.material, p.clearances, 216, 400);
    expect(top[0].y).toBe(82);
    const centered = driverPositions(
      [tweeter, woofer],
      { ...p.layout, align: 'center' },
      p.material,
      p.clearances,
      216,
      400,
    );
    expect(centered[0].y).toBe(82 + 30);
    expect(centered[1].x).toBe(108);
  });

  it('flange gap per neighbouring pair, kept when the order flips', () => {
    const layout = { ...p.layout, pairGaps: { [pairKey(tweeter, woofer)]: 25 } };
    const r = baffleRequirements([tweeter, woofer, mid], layout, p.material, p.clearances);
    // tweeter–woofer 25, woofer–mid falls back to the default 10
    expect(r.centreOffsets).toEqual([0, 52 + 25 + 83, 52 + 25 + 83 + 83 + 10 + 60]);
    const flipped = baffleRequirements([woofer, tweeter], layout, p.material, p.clearances);
    expect(flipped.centreOffsets).toEqual([0, 83 + 25 + 52]);
  });

});

describe('volume', () => {
  it('sums net + drivers + bracing', () => {
    const v = volumeBreakdown(p);
    expect(v.bracing).toBeCloseTo(0.6);
    expect(v.gross).toBeCloseTo(12 + 0.05 + 0.5 + 0.6);
  });

  it('estimates displacement when missing', () => {
    const d = driverDisplacement({ ...woofer, displacementL: undefined }, 18);
    expect(d.estimated).toBe(true);
    expect(d.litres).toBeCloseTo((Math.PI * 72.5 ** 2 * 60 * FILL.cylinder) / 1e6);
  });

  it('bracing in litres', () => {
    expect(volumeBreakdown({ ...p, bracing: { mode: 'litres', value: 0.3 } }).bracing).toBe(0.3);
  });
});

describe('baffle thickness', () => {
  it('empty means same as the panels', () => {
    expect(p.material.baffle).toBeUndefined();
    expect(extOffset('d', p.material)).toBe(36);
    expect(extOffset('d', { panel: 18, baffle: 25 })).toBe(43);
  });

  it('front vent inside length uses the fallback', () => {
    const vp: Project = { ...p, enclosure: 'bassReflex', material: { panel: 12 } };
    expect(ventInsideLength(vp, 'front')).toBe(vp.vent.length - 12);
    expect(ventInsideLength({ ...vp, material: { panel: 12, baffle: 30 } }, 'front')).toBe(vp.vent.length - 30);
  });
});

describe('bounds', () => {
  it('derives driver minimums', () => {
    const r = computeRanges(p);
    expect(r.w.min.value).toBe(216 - 36);
    expect(r.h.min.value).toBe(340 - 36);
    expect(r.d.min.value).toBe(78 - 18 + 10);
    expect(r.d.min.label).toBe('driver depth');
    expect(r.w.max).toBeNull();
  });

  it('= on a dimension fixes its range (external to internal)', () => {
    const r = computeRanges(withDims(p, { w: 250 }));
    expect(r.w.max!.value).toBe(214);
    expect(r.w.min.value).toBe(214);
    expect(r.w.min.reason).toBe('Width = 250');
  });
});

describe('feasible set', () => {
  it('every point encloses the gross volume and meets all bounds', () => {
    const res = feasibleSet(p);
    expect(res.points.length).toBeGreaterThan(10);
    expect(res.solvedDim).toBe('d');
    for (const pt of res.points) {
      expect(Math.abs(internalLitres(pt.int) - res.grossL) / res.grossL).toBeLessThan(0.005);
      expect(pt.int.w).toBeGreaterThanOrEqual(180 - 1e-9);
      expect(pt.int.h).toBeGreaterThanOrEqual(304 - 1e-9);
      expect(pt.int.d).toBeGreaterThanOrEqual(70 - 1e-9);
      expect(pt.ext.w % 5).toBe(0);
      expect(pt.ext.h % 5).toBe(0);
    }
  });

  it('matches a hand calculation at the smallest baffle', () => {
    const res = feasibleSet(p);
    // Smallest grid baffle: 220 × 340 ext → 184 × 304 int; D = 13.15 L / (184·304)
    const pt = res.points.find((x) => x.ext.w === 220 && x.ext.h === 340)!;
    expect(pt.int.d).toBeCloseTo(13.15e6 / (184 * 304), 6);
    expect(pt.ext.d).toBeCloseTo(pt.int.d + 36, 6);
  });

  it('respects a fixed width (=)', () => {
    const res = feasibleSet(withDims(p, { w: 230 }));
    expect(res.points.length).toBeGreaterThan(0);
    for (const pt of res.points) expect(pt.ext.w).toBe(230);
  });

  it('fixed depth solves height instead', () => {
    const res = feasibleSet(withDims(p, { d: 250 }));
    expect(res.solvedDim).toBe('h');
    expect(res.points.length).toBeGreaterThan(0);
    for (const pt of res.points) {
      expect(pt.ext.d).toBe(250);
      expect(Math.abs(internalLitres(pt.int) - res.grossL)).toBeLessThan(1e-6);
    }
  });

  it('too shallow for the woofer gives an empty set blamed on driver depth', () => {
    const c: Project = withDims({ ...p, netVolumeL: 3 }, { w: 260, h: 450 });
    const res = feasibleSet(c);
    expect(res.points).toHaveLength(0);
    expect(res.diagnosis.join(' ')).toMatch(/driver depth/);
  });

  it('reports a dimension set below its automatic minimum', () => {
    const res = feasibleSet(withDims(p, { w: 200 }));
    expect(res.points).toHaveLength(0);
    expect(res.diagnosis[0]).toBe('Width: needs ≥ 216 (driver flange), but max is 200 (constraint).');
  });

  it('all three fixed: volume must match', () => {
    const c: Project = withDims(p, { w: 220, h: 340, d: 300 });
    expect(feasibleSet(c).diagnosis[0]).toMatch(/All three dimensions fixed/);
  });
});

describe('exact solve', () => {
  it('fixing two dimensions solves the third exactly', () => {
    const r = exactSolve(p, { w: 220, h: 360 })!;
    expect(r.solvedDim).toBe('d');
    expect(internalLitres(r.box.int)).toBeCloseTo(13.15, 9);
    expect(r.violations).toHaveLength(0);
  });

  it('reports violations', () => {
    const r = exactSolve(p, { w: 200, d: 300 })!;
    expect(r.violations.some((v) => v.dim === 'w' && v.kind === 'min')).toBe(true);
  });

  it('needs exactly two dimensions', () => {
    expect(exactSolve(p, { w: 220 })).toBeNull();
    expect(exactSolve(p, { w: 220, h: 300, d: 300 })).toBeNull();
  });
});

/** Inner area of one Ø 50 vent, cm². */
const A50 = (Math.PI * 25 ** 2) / 100;

/** Bass reflex sample: one round Ø 50 vent, 100 mm long, location and arrangement auto. */
/** Test vent settings; `wall` sets both vent walls (Material). */
type TestVent = Partial<VentSpec> & { wall?: number };
const withWall = (wall: number | undefined) => (wall === undefined ? p.material : { ...p.material, ventWallRound: wall, ventWallRect: wall });
const bassReflex = ({ wall, ...vent }: TestVent = {}, extra: Partial<Project> = {}): Project => ({
  ...p,
  enclosure: 'bassReflex',
  vent: { ...p.vent, shape: 'round', count: 1, areaCm2: A50, length: 100, ...vent },
  material: withWall(wall),
  ...extra,
});

describe('vent', () => {
  it('round displacement: outer area × inside length × count', () => {
    const [[shape]] = ventShapes({ ...p.vent, shape: 'round', areaCm2: A50 }, withWall(3));
    expect(shape.outerW).toBeCloseTo(56, 9);
    expect(ventDisplacementL(shape, 132, 2)).toBeCloseTo((Math.PI * 28 ** 2 * 132 * 2) / 1e6, 9);
  });

  it('two vents split the total area', () => {
    const [[shape]] = ventShapes({ ...p.vent, shape: 'round', areaCm2: 40 }, p.material, 2);
    expect(shape.section).toEqual({ kind: 'round', dia: expect.closeTo(2 * Math.sqrt(2000 / Math.PI), 9) });
  });

  it('rect: square first, squeezed shapes keep the area, never beyond max aspect', () => {
    const groups = ventShapes({ ...p.vent, shape: 'rect', areaCm2: 25, maxAspect: 3 }, withWall(0));
    expect(groups[0]).toHaveLength(1);
    expect(groups[0][0].outerW).toBeCloseTo(50);
    for (const g of groups)
      for (const s of g) {
        if (s.section.kind !== 'rect') throw new Error();
        expect(s.section.w * s.section.h).toBeCloseTo(2500);
        expect(s.aspect).toBeLessThanOrEqual(3);
      }
    expect(groups[groups.length - 1][0].aspect).toBe(3);
  });

  it('free space at the tube end: rule ventBackMin (1) × equal-area Ø', () => {
    const none = { rules: {} };
    expect(ventEndGap({ kind: 'round', dia: 50 }, none)).toBeCloseTo(50, 9);
    // 3600 mm² either way: the same Ø 67.7 for a flat and a square vent
    expect(ventEndGap({ kind: 'rect', w: 120, h: 30 }, none)).toBeCloseTo(Math.sqrt((4 * 3600) / Math.PI), 9);
    expect(ventEndGap({ kind: 'rect', w: 60, h: 60 }, none)).toBeCloseTo(Math.sqrt((4 * 3600) / Math.PI), 9);
    expect(ventEndGap({ kind: 'round', dia: 50 }, { rules: { ventBackMin: 2 } })).toBeCloseTo(100, 9);
  });

  it('depth minimum comes from the vent length + the end gap, folded when that takes less', () => {
    // Straight: inside length 300 − 18 (front and rear alike) + 1 × Ø 50.
    const straight = (q: Project) => Math.min(...ventConfigs(q).filter((c) => !c.fold).map((c) => c.insideLength + c.endGap));
    expect(straight(bassReflex({ length: 300 }))).toBeCloseTo(282 + 50, 9);
    expect(straight(bassReflex({ length: 300 }, { rules: { ventBackMin: 2 } }))).toBeCloseTo(282 + 100, 9);
    // Folded: centreline 300 + 2 × 0.392 × 50 (two mitred bends), legs 56 apart (Ø 56 outside), leg 2's opening
    // Vent back (min) from the panel: the corners at (339.2 − 18 − 56 + gap) / 2, the bends' outside 28 beyond.
    const r = computeRanges(bassReflex({ length: 300 }));
    expect(r.d.min.value).toBeCloseTo((339.2 - 18 - 56 + 50) / 2 + 28, 9);
    expect(r.d.min.label).toBe('vent length');
    const r2 = computeRanges(bassReflex({ length: 300 }, { rules: { ventBackMin: 2 } }));
    expect(r2.d.min.value).toBeCloseTo((339.2 - 18 - 56 + 100) / 2 + 28, 9);
  });

  it('every bassReflex point holds net + displacements + vent, and keeps the end free', () => {
    const vp = bassReflex();
    const res = feasibleSet(vp);
    expect(res.points.length).toBeGreaterThan(10);
    for (const pt of res.points) {
      expect(pt.vent).toBeDefined();
      const want = res.grossL + pt.vent!.displacementL;
      expect(Math.abs(internalLitres(pt.int) - want) / want).toBeLessThan(1e-9);
      expect(pt.vent!.endClearance).toBeGreaterThanOrEqual(ventEndGap(pt.vent!.section, vp) - 1e-9);
    }
  });

  it('prefers the front baffle when it fits', () => {
    const r = exactSolve(bassReflex(), { w: 220, h: 450 })!;
    expect(r.vent?.location).toBe('front');
    expect(r.ventIssues).toEqual([]);
  });

  it('too little height for a front vent moves it to the rear', () => {
    const r = exactSolve(bassReflex(), { w: 220, h: 360 })!;
    expect(r.vent?.location).toBe('rear');
  });

  it('rear vent goes where no driver is in the way when depth is short', () => {
    const vp = bassReflex({}, { rules: { ventBackMin: 1 } });
    const cfg = ventConfigs(vp).find((c) => c.location === 'rear')!;
    // 220 × 600 external; depth only enough for the bare tube (82 + 1 × Ø 50), not with the woofer behind it.
    const fit = placeVent(vp, { w: 184, h: 564, d: 140 }, cfg);
    expect(fit.placement).toBeDefined();
    expect(fit.placement!.endClearance).toBeGreaterThanOrEqual(50 - 1e-9);
    // below the woofer basket (centre 227, radius 72.5 + 5)
    expect(fit.placement!.centres[0].y - 28).toBeGreaterThanOrEqual(227 + 77.5 - 1e-9);
  });

  it('rear vent: any position that keeps Vent back (min) will do, the most central wins', () => {
    const vp = bassReflex({}, { rules: { ventBackMin: 1 } });
    const cfg = ventConfigs(vp).find((c) => c.location === 'rear')!;
    // Ø 50 tube: centred (y 300) it ends 158 mm short of the woofer in front of it; below the woofer it would get 218 mm.
    const pl = placeVent(vp, { w: 184, h: 564, d: 300 }, cfg).placement!;
    expect(pl.centres[0].y).toBeCloseTo(300, 0);
    expect(pl.endClearance).toBeCloseTo(158, 6);
    expect(pl.endFaces).toBe('driver');
  });

  it('the search shortcut (onlyFit) places every vent exactly as the full check does', () => {
    const vp = bassReflex({ shape: 'rect', areaCm2: 64, maxAspect: 4, count: 'auto', location: 'auto', arrangement: 'auto' }, { rules: { ventBackMin: 1 } });
    let fits = 0;
    let skipped = 0;
    for (const d of [100, 140, 180, 240, 320])
      for (const cfg of ventConfigs(vp)) {
        const int = { w: 184, h: 564, d };
        const full = placeVent(vp, int, cfg);
        const quick = placeVent(vp, int, cfg, true);
        expect(quick.placement).toEqual(full.placement);
        if (full.placement) fits++;
        if (quick.issue !== full.issue) skipped++;
      }
    expect(fits).toBeGreaterThan(0);
    expect(skipped).toBeGreaterThan(0); // some rear vents gave up early
  });

  it('front tubes keep the vent gap from every flange and from each other, inside the panels', () => {
    for (const vp of [
      bassReflex({ location: 'front' }),
      bassReflex({ location: 'front', flangeGap: 30 }),
      bassReflex({ location: 'front', count: 2, areaCm2: 2 * A50 }),
      bassReflex({ location: 'front', shape: 'rect', areaCm2: 80, count: 2, flangeGap: 0 }),
    ]) {
      const res = feasibleSet(vp);
      expect(res.points.length).toBeGreaterThan(0);
      const gap = vp.vent.flangeGap;
      for (const pt of res.points) {
        const v = pt.vent!;
        const rects = v.centres.map((c) => ({ x0: c.x - v.outerW / 2, x1: c.x + v.outerW / 2, y0: c.y - v.outerH / 2, y1: c.y + v.outerH / 2 }));
        for (const r of rects) {
          expect(r.x0).toBeGreaterThanOrEqual(18 - 1e-6);
          expect(r.y0).toBeGreaterThanOrEqual(18 - 1e-6);
          expect(r.x1).toBeLessThanOrEqual(pt.ext.w - 18 + 1e-6);
          expect(r.y1).toBeLessThanOrEqual(pt.ext.h - 18 + 1e-6);
          for (const d of driverPositions(vp.drivers, vp.layout, vp.material, vp.clearances, pt.ext.w, pt.ext.h)) {
            const dist = Math.hypot(Math.max(r.x0 - d.x, 0, d.x - r.x1), Math.max(r.y0 - d.y, 0, d.y - r.y1));
            expect(dist).toBeGreaterThanOrEqual(d.driver.flangeDia! / 2 + gap - 1e-6);
          }
        }
        if (rects.length === 2) {
          const [a, b] = rects;
          expect(Math.hypot(Math.max(a.x0 - b.x1, 0, b.x0 - a.x1), Math.max(a.y0 - b.y1, 0, b.y0 - a.y1))).toBeGreaterThanOrEqual(gap - 1e-6);
          expect(a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.y0 < b.y1 - 1e-6 && b.y0 < a.y1 - 1e-6).toBe(false);
        }
      }
    }
  });

  it('a front vent may sit beside a driver when there is no room above or below', () => {
    // smallest baffle height for the drivers: no room below the woofer, but space beside the tweeter
    const r = exactSolve(bassReflex({ location: 'front' }), { w: 300, h: 340 })!;
    expect(r.ventIssues).toEqual([]);
    const v = r.vent!;
    const [tw] = driverPositions(p.drivers, p.layout, p.material, p.clearances, 300, 340);
    expect(Math.abs(v.centres[0].x - tw.x)).toBeGreaterThan(52 + 10);
  });

  it('two front vents: one on each side of the tweeter', () => {
    const r = exactSolve(bassReflex({ location: 'front', count: 2, areaCm2: 2 * A50 }), { w: 300, h: 340 })!;
    expect(r.ventIssues).toEqual([]);
    const v = r.vent!;
    const [tw] = driverPositions(p.drivers, p.layout, p.material, p.clearances, 300, 340);
    const xs = v.centres.map((c) => c.x).sort((a, b) => a - b);
    expect(xs[0]).toBeLessThan(tw.x);
    expect(xs[1]).toBeGreaterThan(tw.x);
  });

  it('rect vent stays square when it can', () => {
    // deep enough for the square's end gap (82 + 0.9 × Ø 90.3)
    const r = exactSolve(bassReflex({ shape: 'rect', areaCm2: 64 }, { rules: { ventBackMin: 0.9 } }), { w: 220, h: 470 })!;
    expect(r.vent?.aspect).toBe(1);
  });

  it('rounded ends: built longer by the compensation, VituixCAD keeps the straight tube', () => {
    const sharp = ventConfigs(bassReflex({ location: 'rear' }))[0];
    const vp = bassReflex({ location: 'rear', endRadius: 10 });
    const cfg = ventConfigs(vp)[0];
    const added = roundedEndsLength({ kind: 'round', dia: 50 }, 10, 10).added;
    expect(added).toBeGreaterThan(0);
    expect(cfg.size.length).toBeCloseTo(sharp.length, 9);
    expect(cfg.length).toBeCloseTo(sharp.length + added, 9);
    expect(cfg.insideLength).toBeCloseTo(cfg.length - 18, 9);
    expect(cfg.displacementL).toBeGreaterThan(sharp.displacementL);
    // the opening reaches 10 − 3 beyond the tube wall, the lip 10
    expect(cfg.faceGrow).toBeCloseTo(7, 9);
    expect(cfg.lipGrow).toBe(10);
    const pl = placeVent(vp, { w: 184, h: 564, d: 400 }, cfg).placement!;
    expect(pl.length).toBeCloseTo(cfg.length, 9);
    expect(pl.sharpLength).toBeCloseTo(100, 9);
    expect(vituixcadVent(pl, vp.vent)).toBeNull();
    // slots don't take rounded ends
    const slot = ventConfigs(bassReflex({ shape: 'slot', endRadius: 10 }))[0];
    expect(slot.length).toBe(100);
    expect(slot.faceGrow + slot.lipGrow).toBe(0);
  });

  it('rounded inner end: its lip keeps the vent side clearance', () => {
    const fits = (w: number, endRadius?: number) => {
      const vp = bassReflex({ location: 'rear', endRadius }, { clearances: { basket: 5, ventSide: 10 } });
      const cfg = ventConfigs(vp)[0];
      return !!placeVent(vp, { w, h: 564, d: 400 }, cfg).placement;
    };
    // Ø 50 tube, 56 outside: 10 to each side panel, from the lip 12 wider on each side
    expect(fits(76)).toBe(true);
    expect(fits(76, 12)).toBe(false);
    expect(fits(99.9, 12)).toBe(false);
    expect(fits(100, 12)).toBe(true);
  });

  it('rectangular tube: its inner end is rounded into the wall, placed by its footprint alone', () => {
    const vp = (endRadius?: number) =>
      bassReflex({ shape: 'rect', areaCm2: 64, maxAspect: 1, location: 'rear', endRadius, wall: 10 }, { clearances: { basket: 5, ventSide: 10 } });
    const cfg = ventConfigs(vp(8)).find((c) => !c.against)!;
    expect(cfg.lipGrow).toBe(0);
    // 80 × 80 airway + 10 wall each side: 100 outside, 10 to each side panel
    const fits = (w: number, r?: number) => !!placeVent(vp(r), { w, h: 564, d: 400 }, ventConfigs(vp(r)).find((c) => !c.against)!).placement;
    expect(fits(120)).toBe(true);
    expect(fits(120, 8)).toBe(true);
    expect(fits(119.9, 8)).toBe(false);
    // the inner rounding can't take more than the wall: 30 at the face, 10 inside
    const big = ventConfigs(vp(30)).find((c) => !c.against)!;
    const sq = { kind: 'rect' as const, w: 80, h: 80 };
    expect(big.length - big.size.length).toBeCloseTo(roundedEndsLength(sq, 30, 10).added, 9);
  });

  it('rounded outer end: the opening on the baffle keeps the gap to the flanges', () => {
    const vp = bassReflex({ location: 'front', endRadius: 20 }, { symmetric: true });
    const r = exactSolve(vp, { w: 220, h: 450 })!;
    const v = r.vent!;
    expect(r.ventIssues).toEqual([]);
    const c = v.centres[0];
    const grow = 20 - 3;
    const face = { x0: c.x - v.outerW / 2 - grow, x1: c.x + v.outerW / 2 + grow, y0: c.y - v.outerH / 2 - grow, y1: c.y + v.outerH / 2 + grow };
    for (const d of driverPositions(vp.drivers, vp.layout, vp.material, vp.clearances, 220, 450)) {
      const dist = Math.hypot(Math.max(face.x0 - d.x, 0, d.x - face.x1), Math.max(face.y0 - d.y, 0, d.y - face.y1));
      expect(dist).toBeGreaterThanOrEqual(d.driver.flangeDia! / 2 + vp.vent.flangeGap - 1e-6);
    }
  });

  it('a rectangular tube uses a panel as its wall only when the outer radius fits in the panel', () => {
    const against = (r: number) => ventConfigs(bassReflex({ shape: 'rect', areaCm2: 64, endRadius: r })).some((c) => c.against);
    expect(against(18)).toBe(true);
    expect(against(19)).toBe(false);
  });

  it('rect vent squeezes when the square does not fit, never beyond max aspect', () => {
    const vp = bassReflex({ shape: 'rect', areaCm2: 400, maxAspect: 4, location: 'rear' });
    // the square (200 + walls) is wider than the inside; a tall flatter tube fits
    const int = { w: 184, h: 464, d: 400 };
    const ch = chooseVent(ventConfigs(vp), vp, () => int);
    expect(ch).not.toBeNull();
    expect(ch!.placement.aspect).toBeGreaterThan(1);
    expect(ch!.placement.aspect).toBeLessThanOrEqual(4);
  });

  it('every placement stays inside the panels', () => {
    for (const vp of [
      bassReflex(),
      bassReflex({ count: 2, areaCm2: 2 * A50 }),
      bassReflex({ shape: 'rect', areaCm2: 80, count: 2 }),
    ]) {
      const res = feasibleSet(vp);
      expect(res.points.length).toBeGreaterThan(0);
      for (const pt of res.points) {
        const v = pt.vent!;
        for (const c of v.centres) {
          expect(c.x - v.outerW / 2).toBeGreaterThanOrEqual(18 - 1e-6);
          expect(c.x + v.outerW / 2).toBeLessThanOrEqual(pt.ext.w - 18 + 1e-6);
          expect(c.y - v.outerH / 2).toBeGreaterThanOrEqual(18 - 1e-6);
          expect(c.y + v.outerH / 2).toBeLessThanOrEqual(pt.ext.h - 18 + 1e-6);
        }
      }
    }
  });

  it('a vent too long for the depth limit, even folded, is blamed on the vent length', () => {
    const vp = withDims(bassReflex({ length: 800 }), { d: 300 });
    const res = feasibleSet(vp);
    expect(res.points).toHaveLength(0);
    expect(res.diagnosis.join(' ')).toMatch(/vent length/);
  });

  it('rear vent behind a driver needs the driver depth too', () => {
    const vp = bassReflex();
    const cfg = ventConfigs(vp).find((c) => c.location === 'rear')!;
    // Box just big enough around the drivers: the vent can only sit behind one of them.
    const fit = placeVent(vp, { w: 180, h: 304, d: 120 }, cfg);
    expect(fit.placement).toBeUndefined();
    expect(fit.issue).toMatch(/rear vent: depth/);
  });
});

describe('vent requirements', () => {
  it("count 'auto': one vent preferred, two when one doesn't fit", () => {
    const cfgs = ventConfigs(bassReflex({ count: 'auto', areaCm2: 2 * A50 }));
    expect(cfgs[0].count).toBe(1);
    expect(cfgs.some((c) => c.count === 2)).toBe(true);
    expect(cfgs.filter((c) => c.count === 2).every((c) => c.rank > cfgs[0].rank)).toBe(true);
  });

  it('location and arrangement filter the configurations', () => {
    expect(ventConfigs(bassReflex({ location: 'rear' })).every((c) => c.location === 'rear')).toBe(true);
    const stacked = ventConfigs(bassReflex({ count: 2, arrangement: 'stacked' }));
    expect(stacked.length).toBeGreaterThan(0);
    expect(stacked.every((c) => c.arrangement === 'stacked')).toBe(true);
  });

  it('every listed design honours a fixed location', () => {
    const res = feasibleSet(bassReflex({ location: 'rear' }));
    expect(res.points.length).toBeGreaterThan(0);
    expect(res.points.every((pt) => pt.vent?.location === 'rear')).toBe(true);
  });

  it('front pairs may be stacked or apart too', () => {
    const arr = (v: Partial<VentSpec>) => new Set(ventConfigs(bassReflex({ location: 'front', count: 2, ...v })).map((c) => c.arrangement));
    expect(arr({})).toEqual(new Set(['side', 'stacked', 'apart']));
    expect(arr({ arrangement: 'stacked' })).toEqual(new Set(['stacked']));
  });
});

describe('driver shape', () => {
  const cone: Driver = { ...woofer, shape: 'cone', basketDia: 140, magnetDia: 100, magnetDepth: 38, displacementL: undefined };

  it('cylinder is one segment; cone is basket taper + magnet', () => {
    expect(driverProfile({ ...woofer, basketDia: 140 })).toEqual([{ z0: 0, z1: 78, r0: 70, r1: 70, fill: FILL.cylinder }]);
    const segs = driverProfile(cone);
    expect(segs.map((s) => [s.z0, s.z1, s.r0, s.r1])).toEqual([
      [0, 40, 70, 50],
      [40, 78, 50, 50],
    ]);
  });

  it('depth at radius follows the outline', () => {
    expect(depthAtRadius(cone, 0)).toBe(78);
    expect(depthAtRadius(cone, 50)).toBe(78);
    expect(depthAtRadius(cone, 60)).toBeCloseTo(20);
    expect(depthAtRadius(cone, 71)).toBe(0);
  });

  it('cone displacement: magnet + clipped basket frustum behind the baffle', () => {
    const basket = ((Math.PI * 22) / 3) * (61 ** 2 + 61 * 50 + 50 ** 2) * FILL.basket;
    const magnet = Math.PI * 50 ** 2 * 38 * FILL.magnet;
    expect(filledVolumeBehind(cone, 18)).toBeCloseTo(basket + magnet, 0);
    expect(driverDisplacement(cone, 18).litres).toBeCloseTo((basket + magnet) / 1e6, 6);
  });

  it('defaults magnet size from basket and depth', () => {
    const segs = driverProfile({ ...woofer, shape: 'cone', basketDia: 140 });
    expect(segs[1]).toMatchObject({ z0: 78 - 35, r0: 49 });
  });
});


describe('vent against a panel', () => {
  const A50 = (Math.PI * 25 ** 2) / 100;
  const bassReflex = ({ wall, ...vent }: TestVent = {}): Project => ({
    ...p,
    enclosure: 'bassReflex',
    vent: { ...p.vent, shape: 'round', count: 1, areaCm2: A50, length: 100, ...vent },
    material: withWall(wall),
  });

  it('only rectangular tubes get panel variants, one wall thinner, less displacement', () => {
    expect(ventConfigs(bassReflex()).every((c) => c.against === null)).toBe(true);
    const cfgs = ventConfigs(bassReflex({ shape: 'rect', areaCm2: 64, wall: 10, maxAspect: 1, location: 'rear' }));
    const free = cfgs.find((c) => c.against === null)!;
    const bottom = cfgs.find((c) => c.against === 'bottom')!;
    const left = cfgs.find((c) => c.against === 'left')!;
    expect(free.shape.outerH).toBeCloseTo(100, 9);
    expect(bottom.shape.outerH).toBeCloseTo(90, 9);
    expect(bottom.shape.outerW).toBeCloseTo(100, 9);
    expect(left.shape.outerW).toBeCloseTo(90, 9);
    expect(bottom.displacementL).toBeLessThan(free.displacementL);
  });

  it('pairs apart never use a panel; stacked pairs use a side panel', () => {
    const front = ventConfigs(bassReflex({ shape: 'rect', count: 2, location: 'front' }));
    expect(front.filter((c) => c.arrangement === 'apart').every((c) => c.against === null)).toBe(true);
    const stacked = ventConfigs(bassReflex({ shape: 'rect', count: 2, location: 'rear', arrangement: 'stacked' }));
    expect(new Set(stacked.map((c) => c.against))).toEqual(new Set([null, 'left', 'right']));
  });

  it('a front tube against the bottom sits flush on the bottom panel, its airway too', () => {
    const vp = bassReflex({ shape: 'rect', areaCm2: 64, wall: 10, maxAspect: 1 });
    const cfg = ventConfigs(vp).find((c) => c.location === 'front' && c.against === 'bottom')!;
    const fit = placeVent(vp, { w: 184, h: 564, d: 300 }, cfg);
    const pl = fit.placement!;
    expect(pl.open).toEqual(['bottom']);
    expect(pl.centres[0].y + pl.outerH / 2).toBeCloseTo(600 - 18, 9);
    const b = boreRect(pl, 0);
    expect(b.y + b.h).toBeCloseTo(600 - 18, 9);
    expect(b.x + b.w / 2).toBeCloseTo(pl.centres[0].x, 9);
  });

  it('a rear pair against the side panels: each tube on its own side', () => {
    const vp = bassReflex({ shape: 'rect', areaCm2: 2 * 64, count: 2, wall: 10, maxAspect: 1, location: 'rear' });
    const cfg = ventConfigs(vp).find((c) => c.against === 'sides')!;
    const pl = placeVent(vp, { w: 284, h: 600, d: 300 }, cfg).placement!;
    expect(pl.open).toEqual(['left', 'right']);
    expect(pl.centres[0].x - pl.outerW / 2).toBeCloseTo(18, 9);
    expect(pl.centres[1].x + pl.outerW / 2).toBeCloseTo(18 + 284, 9);
    expect(boreRect(pl, 0).x).toBeCloseTo(18, 9);
    expect(boreRect(pl, 1).x + boreRect(pl, 1).w).toBeCloseTo(18 + 284, 9);
  });

  it('used when a free-standing tube does not fit, not otherwise', () => {
    // square 170 mm airway, 10 mm wall: 190 free-standing, 180 against a side panel; 184 inside
    const vp = bassReflex({ shape: 'rect', areaCm2: 289, wall: 10, maxAspect: 1, location: 'rear' });
    const tight = chooseVent(ventConfigs(vp), vp, () => ({ w: 184, h: 600, d: 400 }))!;
    expect(['left', 'right']).toContain(tight.placement.open[0]);
    expect(tight.placement.outerW).toBeCloseTo(180, 9);
    const roomy = chooseVent(ventConfigs(vp), vp, () => ({ w: 300, h: 600, d: 400 }))!;
    expect(roomy.placement.open).toEqual([null]);
  });

  it('vent side (min): free tubes keep it from every panel, a tube against a panel only from the others', () => {
    const t = 18;
    const gaps = (pl: VentPlacement, ext: { w: number; h: number }) =>
      pl.centres.map((c) => ({
        left: c.x - pl.outerW / 2 - t,
        right: ext.w - t - c.x - pl.outerW / 2,
        top: c.y - pl.outerH / 2 - t,
        bottom: ext.h - t - c.y - pl.outerH / 2,
      }));
    for (const location of ['front', 'rear'] as const) {
      const vp = { ...bassReflex({ shape: 'rect', areaCm2: 64, wall: 5, maxAspect: 1, location }), clearances: { basket: 5, ventSide: 30 } };
      const int = { w: 264, h: 600, d: 400 };
      const ext = { w: int.w + 2 * t, h: int.h + 2 * t };
      for (const cfg of ventConfigs(vp)) {
        const pl = placeVent(vp, int, cfg).placement;
        if (!pl) continue;
        gaps(pl, ext).forEach((g, i) => {
          for (const side of ['left', 'right', 'top', 'bottom'] as const) {
            if (pl.open[i] === side) expect(g[side]).toBeCloseTo(0, 6);
            else expect(g[side]).toBeGreaterThanOrEqual(30 - 1e-6);
          }
        });
      }
    }
  });

  it('vent side (min) too large for the box: no fit, said why', () => {
    const vp = { ...bassReflex({ location: 'rear' }), clearances: { basket: 5, ventSide: 200 } };
    const cfg = ventConfigs(vp)[0];
    expect(placeVent(vp, { w: 264, h: 600, d: 400 }, cfg).issue).toMatch(/width needs/);
  });
});

describe('slot vent', () => {
  const slot = (vent: TestVent = {}) => bassReflex({ shape: 'slot', areaCm2: 60, wall: 10, ...vent });

  it('is one vent, along the bottom or the top panel, whatever the number of vents asks', () => {
    const cfgs = ventConfigs(slot({ count: 2, location: 'rear' }));
    expect(cfgs.every((c) => c.slot && c.count === 1 && c.arrangement === 'single')).toBe(true);
    expect(cfgs.map((c) => `${c.against}${c.fold ? ' folded' : ''}`)).toEqual(['bottom', 'top', 'bottom folded', 'top folded']);
  });

  it('spans the inside width, keeps the area; the shelf is its only own wall', () => {
    const vp = slot({ location: 'rear' });
    const cfg = ventConfigs(vp).find((c) => c.against === 'bottom')!;
    const pl = placeVent(vp, { w: 200, h: 500, d: 300 }, cfg).placement!;
    expect(pl.slot).toBe(true);
    expect(pl.open).toEqual(['bottom']);
    expect(pl.section).toEqual({ kind: 'rect', w: 200, h: expect.closeTo(30, 9) });
    expect(pl.outerW).toBeCloseTo(200, 9);
    expect(pl.outerH).toBeCloseTo(40, 9);
    expect(pl.centres[0].x).toBeCloseTo(18 + 100, 9);
    expect(pl.centres[0].y + pl.outerH / 2).toBeCloseTo(18 + 500, 9);
    // (airway + shelf) × inside length
    expect(pl.displacementL).toBeCloseTo(((6000 + 200 * 10) * (100 - 18)) / 1e6, 9);
    expect(ventDisplacementAt(vp, cfg, 200)).toBeCloseTo(pl.displacementL, 9);
  });

  it('front: clears the driver flanges by the vent gap, else does not fit', () => {
    const vp = slot({ location: 'front' });
    const cfg = ventConfigs(vp).find((c) => c.against === 'bottom')!;
    // Drivers fill the baffle down to 12 mm above the bottom panel: no room for the 40 mm slot.
    expect(placeVent(vp, { w: 200, h: 304, d: 300 }, cfg).placement).toBeUndefined();
    const pl = placeVent(vp, { w: 200, h: 400, d: 300 }, cfg).placement!;
    const wooferBottom = 30 + 104 + 10 + 166;
    expect(pl.centres[0].y - pl.outerH / 2).toBeGreaterThanOrEqual(wooferBottom + vp.vent.flangeGap - 1e-6);
  });

  it('width solved: the box holds the net volume plus the slot at its own width', () => {
    const vp = slot({ location: 'rear' });
    const r = exactSolve(vp, { h: 360, d: 220 })!;
    expect(r.vent?.slot).toBe(true);
    expect(r.vent!.outerW).toBeCloseTo(r.box.int.w, 6);
    const need = volumeBreakdown(vp).gross + r.vent!.displacementL;
    expect(internalLitres(r.box.int)).toBeCloseTo(need, 6);
  });

  it('Driver position centre: drivers centred on the baffle above a front slot', () => {
    const vp = { ...slot({ location: 'front' }), layout: { ...p.layout, align: 'center' as const } };
    const cfg = ventConfigs(vp).find((c) => c.against === 'bottom')!;
    const int = { w: 200, h: 600, d: 300 };
    const pl = placeVent(vp, int, cfg).placement!;
    const ext = { w: 236, h: 636 };
    const pos = driverPositions(vp.drivers, vp.layout, vp.material, vp.clearances, ext.w, ext.h, slotReserve(pl, vp.material));
    const above = pos[0].y - pos[0].driver.flangeDia! / 2;
    const slotTop = ext.h - 18 - (pl.section.kind === 'rect' ? pl.section.h : 0);
    const below = slotTop - (pos[1].y + pos[1].driver.flangeDia! / 2);
    expect(above).toBeCloseTo(below, 6);
    // Without the slot the drivers sit lower: centred on the whole baffle.
    expect(driverPositions(vp.drivers, vp.layout, vp.material, vp.clearances, ext.w, ext.h)[0].y).toBeGreaterThan(pos[0].y);
  });

  it('tweeter height = with Driver position centre and a front slot: said why', () => {
    const vp = { ...slot({ location: 'auto' }), layout: { ...p.layout, align: 'center' as const }, constraints: [con('twHeight', 'value', 300)] };
    expect(fixedDims(vp).issues.join()).toMatch(/front slot/);
  });

  it('a picked squeeze does not apply to a slot', () => {
    const vp = slot({ location: 'rear' });
    expect(exactSolve(vp, { w: 250, h: 360 }, { aspect: 2 })!.vent?.slot).toBe(true);
  });
});

describe('symmetry', () => {
  const A50 = (Math.PI * 25 ** 2) / 100;
  const sym = (vent: Partial<VentSpec> = {}): Project => ({
    ...p,
    symmetric: true,
    enclosure: 'bassReflex',
    vent: { ...p.vent, shape: 'round', count: 1, areaCm2: A50, length: 100, ...vent },
  });

  it('no pairs apart and no single tube against a side panel', () => {
    const cfgs = ventConfigs(sym({ shape: 'rect', count: 'auto' }));
    expect(cfgs.some((c) => c.arrangement === 'apart')).toBe(false);
    expect(cfgs.some((c) => c.count === 1 && (c.against === 'left' || c.against === 'right'))).toBe(false);
    expect(cfgs.some((c) => c.arrangement === 'stacked' && c.against !== null)).toBe(false);
  });

  it('every vent sits on the centre line or in a mirrored pair', () => {
    for (const vp of [
      sym(),
      sym({ location: 'rear' }),
      sym({ count: 2, areaCm2: 2 * A50 }),
      sym({ count: 2, areaCm2: 2 * A50, location: 'rear' }),
      sym({ shape: 'rect', count: 'auto', areaCm2: 80 }),
    ]) {
      const res = feasibleSet(vp);
      expect(res.points.length).toBeGreaterThan(0);
      for (const pt of res.points) {
        const v = pt.vent!;
        const mid = pt.ext.w / 2;
        if (v.centres.length === 1 || v.arrangement === 'stacked') {
          for (const c of v.centres) expect(c.x).toBeCloseTo(mid, 6);
        } else {
          const [a, b] = v.centres;
          expect(a.x + b.x).toBeCloseTo(2 * mid, 6);
          expect(a.y).toBeCloseTo(b.y, 6);
        }
      }
    }
  });

  it('a mirrored pair either side of the tweeter', () => {
    const r = exactSolve(sym({ location: 'front', count: 2, areaCm2: 2 * A50 }), { w: 300, h: 340 })!;
    expect(r.ventIssues).toEqual([]);
    const [a, b] = r.vent!.centres;
    expect(a.x + b.x).toBeCloseTo(300, 6);
  });
});

describe('vent height and side', () => {
  const vp = bassReflex({}, { rules: { ventBackMin: 1 } });
  const front = bassReflex({ location: 'front' }, { rules: { ventBackMin: 1 } });
  const rearCfg = ventConfigs(vp).find((c) => c.location === 'rear')!;
  const frontCfg = ventConfigs(front)[0];
  const height = (pl: VentPlacement, extH: number) => extH - pl.centres.reduce((a, c) => a + c.y, 0) / pl.centres.length;

  it('rear: at the set height on the centre line, or as near as the panels allow', () => {
    const int = { w: 184, h: 564, d: 400 };
    for (const h of [100, 250, 480]) {
      const pl = placeVent(vp, int, rearCfg, false, { height: h }).placement!;
      expect(height(pl, 600)).toBeCloseTo(h, 6);
      expect(pl.centres[0].x).toBeCloseTo(110, 6);
    }
    // Ø56 outside inside 18 mm panels: 46 … 554.
    expect(height(placeVent(vp, int, rearCfg, false, { height: 0 }).placement!, 600)).toBeCloseTo(46, 6);
    expect(height(placeVent(vp, int, rearCfg, false, { height: 600 }).placement!, 600)).toBeCloseTo(554, 6);
    const pl = placeVent(vp, int, rearCfg).placement!;
    expect(ventHeightRange(pl, 600, 18)).toEqual({ lo: expect.closeTo(46, 6), hi: expect.closeTo(554, 6) });
  });

  it('rear pair: its middle at the set height', () => {
    const pair = bassReflex({ count: 2, areaCm2: 2 * A50, location: 'rear', arrangement: 'stacked' }, { rules: { ventBackMin: 1 } });
    const cfg = ventConfigs(pair).find((c) => c.arrangement === 'stacked')!;
    const pl = placeVent(pair, { w: 184, h: 564, d: 400 }, cfg, false, { height: 200 }).placement!;
    expect(height(pl, 600)).toBeCloseTo(200, 6);
  });

  it('front: a set height behind a driver goes to the nearest spot clear of it', () => {
    const int = { w: 184, h: 564, d: 300 };
    const [, wf] = driverPositions(front.drivers, front.layout, front.material, front.clearances, 220, 600);
    const low = placeVent(front, int, frontCfg, false, { height: 100 }).placement!;
    expect(height(low, 600)).toBeCloseTo(100, 6);
    // At the woofer's centre the centre line is taken and the baffle too narrow beside it: just below its flange.
    const pl = placeVent(front, int, frontCfg, false, { height: 600 - wf.y }).placement!;
    expect(pl.centres[0].x).toBeCloseTo(110, 6);
    expect(pl.centres[0].y - 28).toBeCloseTo(wf.y + 83 + 10, 6);
  });

  it('off the centre line: left by default, its mirror image when asked for the right', () => {
    const int = { w: 400, h: 564, d: 300 };
    const [, wf] = driverPositions(front.drivers, front.layout, front.material, front.clearances, 436, 600);
    const at = { height: 600 - wf.y };
    const left = placeVent(front, int, frontCfg, false, at).placement!;
    const right = placeVent(front, int, frontCfg, false, { ...at, side: 'right' }).placement!;
    expect(left.centres[0].y).toBeCloseTo(wf.y, 6);
    expect(left.centres[0].x).toBeLessThan(218);
    expect(right.centres[0].x).toBeCloseTo(436 - left.centres[0].x, 6);
    expect(right.centres[0].y).toBeCloseTo(left.centres[0].y, 6);
  });

  it('free parameters: Vent height a slider; the side free only when the mirror image is just as good', () => {
    const fp = bassReflex({ location: 'front' }, { rules: { ventBackMin: 1 }, netVolumeL: 40 });
    const result = feasibleSet(fp);
    const given = { w: 436, h: 600 };
    const row = (pick?: VentPick) => {
      const exact = exactSolve(fp, given, pick)!;
      return freedoms({ project: fp, result, steps: [], exact, given, pick }).find((f) => f.key === 'ventPosition')!;
    };
    const centred = row();
    expect(centred.name).toBe('Vent height');
    expect(centred.status.kind).toBe('free');
    expect(centred.side).toBeUndefined();
    const [, wf] = driverPositions(fp.drivers, fp.layout, fp.material, fp.clearances, 436, 600);
    const off = row({ height: 600 - wf.y });
    expect(off.value).toBeCloseTo(600 - wf.y, 6);
    expect(off.side).toBe('left');
    expect(row({ height: 600 - wf.y, side: 'right' }).side).toBe('right');
  });

  it('the height and side stay when another part of the pick changes', () => {
    const pl = placeVent(vp, { w: 184, h: 564, d: 400 }, rearCfg).placement!;
    expect(pickOf(pl, { height: 120, side: 'right' })).toMatchObject({ height: 120, side: 'right', location: 'rear' });
    expect(pickOf(pl)).not.toHaveProperty('height');
  });
});

describe('vent preference', () => {
  it('rectangular: square first, then flatter; round: one round group', () => {
    const vp: Project = { ...p, enclosure: 'bassReflex', vent: { ...p.vent, shape: 'rect', count: 1, areaCm2: 50, length: 100, maxAspect: 2 } };
    const groups = ventShapes(vp.vent, vp.material);
    expect(groups[0].every((s) => s.section.kind === 'rect' && s.aspect === 1)).toBe(true);
    expect(groups.slice(1).every((g) => g.every((s) => s.aspect > 1))).toBe(true);
    expect(ventShapes({ ...vp.vent, shape: 'round' }, vp.material).map((g) => g.map((s) => s.section.kind))).toEqual([['round']]);
  });

  it('section ratio: round 1, square 0.89, flatter lower', () => {
    expect(sectionRatio({ kind: 'round', dia: 50 })).toBeCloseTo(1, 9);
    expect(sectionRatio({ kind: 'rect', w: 50, h: 50 })).toBeCloseTo(Math.sqrt(Math.PI) / 2, 9);
    expect(sectionRatio({ kind: 'rect', w: 100, h: 25 })).toBeLessThan(sectionRatio({ kind: 'rect', w: 50, h: 50 }));
  });
});

describe('constraints', () => {
  it('= value on tweeter height fixes the height (top alignment)', () => {
    const c: Project = { ...p, constraints: [con('twHeight', 'value', 400)] };
    const res = feasibleSet(c);
    expect(res.points.length).toBeGreaterThan(0);
    for (const pt of res.points) expect(constraintValue({ quantity: 'twHeight' }, pt, c)).toBeCloseTo(400, 6);
  });

  it('= value on tweeter height and tweeter to top with centre alignment', () => {
    const centre: Project = { ...p, layout: { ...p.layout, align: 'center' } };
    for (const [q, v] of [['twHeight', 420], ['twTop', 120]] as const) {
      const c: Project = { ...centre, constraints: [con(q, 'value', v)] };
      const res = feasibleSet(c);
      expect(res.points.length).toBeGreaterThan(0);
      for (const pt of res.points) expect(constraintValue({ quantity: q }, pt, c)).toBeCloseTo(v, 6);
    }
  });

  it('tweeter to top with top alignment is set by the layout', () => {
    const res = feasibleSet({ ...p, constraints: [con('twTop', 'value', 150)] });
    expect(res.diagnosis[0]).toMatch(/layout sets it to 82/);
  });

  it('= value on tweeter to side fixes the width', () => {
    const c: Project = { ...p, constraints: [con('twSide', 'value', 130)] };
    for (const pt of feasibleSet(c).points) expect(pt.ext.w).toBeCloseTo(260, 6);
  });

  it('two values on one dimension that disagree are reported', () => {
    const { issues } = fixedDims({ ...p, constraints: [con('twTop', 'value', 82), con('twHeight', 'value', 300), con('twHeight', 'value', 400)] });
    expect(issues[0]).toMatch(/disagree on the height/);
  });

  it('smallest baffle area, then largest tweeter to side: applied in list order', () => {
    const c: Project = withDims(p, { d: 250 });
    const res = feasibleSet(c);
    const area = (i: number) => (res.points[i].ext.w * res.points[i].ext.h) / 100;
    const all = res.points.map((_, i) => i);
    const first = applyConstraints(res.points, { ...c, constraints: [con('baffle', 'smallest')] });
    const keep = applyConstraints(res.points, { ...c, constraints: [con('baffle', 'smallest'), con('twSide', 'largest')] });
    expect(keep.length).toBeGreaterThan(0);
    expect(keep.every((i) => first.includes(i))).toBe(true);
    const tol = (5 * Math.min(...all.map((i) => Math.min(res.points[i].ext.w, res.points[i].ext.h)))) / 100;
    for (const i of first) expect(area(i)).toBeLessThan(Math.min(...all.map(area)) + tol);
    // tweeter to side = W / 2: within half a step of the most
    const most = Math.max(...first.map((i) => res.points[i].ext.w / 2));
    for (const i of keep) expect(res.points[i].ext.w / 2).toBeGreaterThanOrEqual(most - 2.5);
  });

  it('smallest W, then D: smallest width first, then the shallowest of those, before the rows', () => {
    const c: Project = { ...withDims(p, { w: 'smallest', d: 'smallest' }), constraints: [con('twSide', 'largest')] };
    const res = feasibleSet(c);
    const minW = Math.min(...res.points.map((x) => x.ext.w));
    const minD = Math.min(...res.points.filter((x) => x.ext.w === minW).map((x) => x.ext.d));
    const keep = applyConstraints(res.points, c);
    expect(keep.length).toBeGreaterThan(0);
    for (const i of keep) {
      expect(res.points[i].ext.w).toBe(minW);
      expect(res.points[i].ext.d).toBeLessThanOrEqual(minD + 2.5 + 1e-9);
    }
  });

  it('inner ratio: 0 for an exact match, in any order; closest keeps the nearest', () => {
    const r = Math.cbrt(2);
    const box = (w: number, h: number, d: number) => ({ int: { w, h, d } }) as never;
    expect(constraintValue({ quantity: 'ratio' }, box(200 * r, 200 * r * r, 200), p)).toBeCloseTo(0, 9);
    expect(constraintValue({ quantity: 'ratio', preset: 'golden' }, box(200 * r, 200 * r * r, 200), p)).toBeGreaterThan(5);
    const c: Project = { ...p, constraints: [con('ratio', 'smallest')] };
    const res = feasibleSet(c);
    const keep = applyConstraints(res.points, c);
    expect(keep.length).toBeLessThan(res.points.length);
    for (const i of keep) expect(constraintValue({ quantity: 'ratio' }, res.points[i], c)).toBeLessThan(5);
  });

  it('tweeter measures: height, distance to top and to the nearest side', () => {
    const pt = feasibleSet(p).points[0];
    expect(tweeterOf(p.drivers)!.id).toBe('tw');
    const [tw] = driverPositions(p.drivers, p.layout, p.material, p.clearances, pt.ext.w, pt.ext.h);
    expect(constraintValue({ quantity: 'twTop' }, pt, p)).toBeCloseTo(tw.y);
    expect(constraintValue({ quantity: 'twHeight' }, pt, p)).toBeCloseTo(pt.ext.h - tw.y);
    expect(constraintValue({ quantity: 'twSide' }, pt, p)).toBeCloseTo(pt.ext.w / 2);
    expect(tw.y).toBeCloseTo(30 + 52);
  });
});

describe('one vent per box', () => {
  it('each box has one point, with the most preferred vent that fits', () => {
    const vp = bassReflex({ shape: 'rect', count: 'auto', areaCm2: 40 });
    const res = feasibleSet(vp);
    const cells = new Set(res.points.map((x) => `${x.ext.w},${x.ext.h}`));
    expect(res.points.length).toBeGreaterThan(0);
    expect(cells.size).toBe(res.points.length);
  });

  it('a design keeps its vent in the Design card, straight or folded', () => {
    const vp = bassReflex({ shape: 'rect', count: 'auto', areaCm2: 40 });
    const res = feasibleSet(vp);
    const every = Math.ceil(res.points.length / 25);
    const some = res.points.filter((_, i) => i % every === 0);
    expect(some.some((pt) => pt.vent!.fold) && some.some((pt) => !pt.vent!.fold)).toBe(true);
    for (const pt of some) {
      const r = exactSolve(vp, { w: pt.ext.w, h: pt.ext.h }, pickOf(pt.vent!))!;
      expect(r.ventKey).toBe(pt.ventKey);
      expect(r.box.ext.d).toBeCloseTo(pt.ext.d, 6);
    }
  });
});

describe('no volume', () => {
  it('says the net volume is missing, not that the box is too shallow', () => {
    expect(feasibleSet({ ...p, netVolumeL: 0 }).diagnosis).toEqual(['Net volume is 0 L: set it in the Enclosure card, or choose a .vxe.']);
    const linked = { ...p, netVolumeL: 0, basis: { file: 'a.vxe', linked: true } };
    expect(feasibleSet(linked).diagnosis[0]).toMatch(/a\.vxe hasn't been read yet/);
  });
});

describe('init template', () => {
  it('solves without throwing (no drivers, all zero)', () => {
    const p = initProject();
    expect(() => feasibleSet(p)).not.toThrow();
    expect(() => exactSolve(p, { w: 300, h: 400 })).not.toThrow();
    expect(() => feasibleSet({ ...p, enclosure: 'bassReflex' })).not.toThrow();
  });
});

describe('rules', () => {
  it('a missing rule uses its default; a set one replaces it', () => {
    expect(rule({ rules: {} }, 'driverBackMin')).toBe(RULES.driverBackMin.default);
    expect(rule({ rules: { driverBackMin: 80 } }, 'driverBackMin')).toBe(80);
    expect(changedRules({ rules: { driverBackMin: 80, ventBackMin: 1 } })).toBe(2);
  });

  it('driver back (min) sets the depth minimum', () => {
    const a = computeRanges({ ...p, rules: {} }).d.min.value;
    const b = computeRanges({ ...p, rules: { driverBackMin: 60 } }).d.min.value;
    expect(b - a).toBeCloseTo(40, 9);
  });
});

describe('rectangular drivers', () => {
  /** Dayton AMT3-4: 95 × 130 faceplate, 68 × 113 cutout and body, 21.5 deep behind the faceplate. */
  const amt: Driver = {
    id: 'amt',
    name: 'AMT',
    shape: 'box',
    flange: 'rect',
    flangeW: 95,
    flangeH: 130,
    cutoutW: 68,
    cutoutH: 113,
    mountDepth: 21.5,
  };

  it('outlines: a circle is a fully rounded square; corner radius at most half the short side', () => {
    expect(flangeOutline(woofer)).toEqual({ w: 166, h: 166, r: 83 });
    expect(flangeOutline(amt)).toEqual({ w: 95, h: 130, r: 0 });
    expect(flangeOutline({ ...amt, flangeCornerR: 80 }).r).toBe(47.5);
    expect(cutoutOutline(amt)).toEqual({ w: 68, h: 113, r: 0 });
    expect(bodyOutline(amt)).toEqual({ w: 68, h: 113, r: 0 });
    expect(bodyOutline({ ...amt, bodyW: 60 })).toMatchObject({ w: 60, h: 113 });
    // A rectangular flange on a round body: the cutout and body stay round.
    expect(cutoutOutline({ ...woofer, flange: 'rect', flangeW: 170, flangeH: 170 })).toEqual({ w: 145, h: 145, r: 72.5 });
  });

  it('a quarter turn swaps every width and height', () => {
    const t = rotated({ ...amt, bodyW: 60, bodyH: 100 });
    expect([flangeOutline(t).w, flangeOutline(t).h]).toEqual([130, 95]);
    expect([cutoutOutline(t).w, cutoutOutline(t).h]).toEqual([113, 68]);
    expect([bodyOutline(t).w, bodyOutline(t).h]).toEqual([100, 60]);
    expect(rotated(rotated(amt))).toEqual(amt);
  });

  it('baffle width from the flange width, stack height from the flange height', () => {
    const r = req([amt]);
    expect(r.minExtW).toBe(95 + 2 * 25);
    expect(r.minIntW).toBe(68 + 2 * 5);
    expect(r.minExtH).toBe(30 + 130 + 30);
    expect(req([rotated(amt)]).minExtW).toBe(130 + 2 * 25);
    // AMT over the woofer: half the AMT's height + gap + half the woofer's flange.
    expect(req([amt, woofer]).centreOffsets).toEqual([0, 65 + 10 + 83]);
  });

  it('a box body sets the internal width and the fit below the top panel', () => {
    expect(req([{ ...amt, bodyW: 60 }]).minIntW).toBe(60 + 2 * 5);
    // Tall body, small top margin: the body (not the flange) sets how far down the AMT sits.
    const tall = { ...p, layout: { ...p.layout, marginTop: 0 } };
    expect(req([amt], tall).firstCentreFromTop).toBe(18 + 5 + 113 / 2);
  });

  it('gap to a rectangle: straight sides, then the rounded corner', () => {
    const sq = { w: 100, h: 100, r: 0 };
    const beside = { x0: 60, y0: -5, x1: 70, y1: 5 };
    const diagonal = { x0: 55, y0: 55, x1: 65, y1: 65 };
    expect(outlineGap(sq, 0, 0, beside)).toBe(10);
    expect(outlineGap({ ...sq, r: 20 }, 0, 0, beside)).toBe(10);
    expect(outlineGap(sq, 0, 0, diagonal)).toBeCloseTo(Math.hypot(5, 5), 9);
    expect(outlineGap({ ...sq, r: 20 }, 0, 0, diagonal)).toBeCloseTo(Math.hypot(25, 25) - 20, 9);
    // A circle: distance to the centre less the radius.
    expect(outlineGap({ w: 100, h: 100, r: 50 }, 0, 0, diagonal)).toBeCloseTo(Math.hypot(55, 55) - 50, 9);
    // Overlapping: negative even with sharp corners, so a vent gap of 0 still keeps them apart.
    expect(outlineGap(sq, 0, 0, { x0: 40, y0: 40, x1: 60, y1: 60 })).toBe(-10);
    expect(outlineGap({ w: 100, h: 100, r: 50 }, 0, 0, { x0: 40, y0: -5, x1: 60, y1: 5 })).toBe(-10);
  });

  it('a box body blocks the full depth within the clearance, nothing beyond', () => {
    // Body 68 × 113: its right side at x = 34.
    expect(bodyDepthNear(amt, 0, 0, { x0: 38, y0: -10, x1: 60, y1: 10 }, 5)).toBe(21.5);
    expect(bodyDepthNear(amt, 0, 0, { x0: 40, y0: -10, x1: 60, y1: 10 }, 5)).toBe(0);
    // Round bodies as before: the outline's depth at the rectangle's distance less the clearance.
    expect(bodyDepthNear(woofer, 0, 0, { x0: 70, y0: -10, x1: 90, y1: 10 }, 5)).toBe(depthAtRadius(woofer, 65));
  });

  it('box displacement: width × height × depth behind the baffle, solid', () => {
    expect(filledVolumeBehind(amt, 18)).toBeCloseTo(68 * 113 * 3.5 * FILL.box, 6);
    expect(driverDisplacement(amt, 0).litres).toBeCloseTo((68 * 113 * 21.5) / 1e6, 9);
    expect(driverProfile(amt)).toEqual([{ z0: 0, z1: 21.5, r0: 56.5, r1: 56.5, fill: FILL.box }]);
  });

  it('front vents keep the vent gap from a rectangular flange', () => {
    const drivers = [{ ...amt, flangeCornerR: 10, displacementL: 0.17 }, p.drivers[1]];
    const vp = bassReflex({ location: 'front' }, { drivers });
    const gap = vp.vent.flangeGap;
    const res = feasibleSet(vp);
    expect(res.points.length).toBeGreaterThan(0);
    for (const pt of res.points.slice(0, 40)) {
      const v = pt.vent!;
      for (const c of v.centres) {
        const r = { x0: c.x - v.outerW / 2, x1: c.x + v.outerW / 2, y0: c.y - v.outerH / 2, y1: c.y + v.outerH / 2 };
        for (const d of driverPositions(vp.drivers, vp.layout, vp.material, vp.clearances, pt.ext.w, pt.ext.h))
          expect(outlineGap(flangeOutline(d.driver), d.x, d.y, r)).toBeGreaterThanOrEqual(gap - 1e-6);
      }
    }
  });

  it('the tweeter is the smallest flange by its longer side', () => {
    expect(tweeterOf([woofer, amt])?.id).toBe('amt');
    expect(tweeterOf([amt, tweeter])?.id).toBe('t');
  });
});

describe('folded vent', () => {
  // Ø 50 round, 300 mm, front: straight it needs 282 + 50 mm of depth inside the box.
  const long = (vent: TestVent = {}, extra: Partial<Project> = {}) => bassReflex({ length: 300, location: 'front', ...vent }, extra);
  const int = { w: 184, h: 564, d: 250 };

  it('only when the vent does not fit straight: the same size, folded once', () => {
    const vp = long();
    const cfgs = ventConfigs(vp);
    expect(chooseVent(cfgs, vp, () => ({ ...int, d: 340 }))!.placement.fold).toBeUndefined();
    const ch = chooseVent(cfgs, vp, () => int)!;
    expect(ch.placement.fold).toBeDefined();
    expect(ch.placement.areaCm2).toBeCloseTo(A50, 9);
    expect(ch.cfg.rank).toBeGreaterThan(cfgs.find((c) => !c.fold)!.rank);
    expect(describeVent(ch.placement)).toBe('front, Ø 50 × 339 mm, folded up');
  });

  it('round: two mitred bends add 2 × 0.392 D; both legs as deep; leg 2 opens Vent back (min) from the baffle', () => {
    const vp = long();
    const pl = chooseVent(ventConfigs(vp), vp, () => int)!.placement;
    const f = pl.fold!;
    expect(f.added).toBeCloseTo(2 * 0.392 * 50, 9);
    expect(pl.length).toBeCloseTo(300 + f.added, 9);
    expect(pl.sharpLength).toBeCloseTo(300, 9);
    // Centreline: baffle 18, leg 1 to the corners, 56 across (Ø 56 outside, touching), leg 2 back to 50 mm from the baffle.
    expect(f.spacing).toBeCloseTo(56, 9);
    expect(f.open).toBeCloseTo(50, 9);
    expect(18 + f.corner + f.spacing + (f.corner - f.open)).toBeCloseTo(pl.length, 9);
    expect(pl.insideLength).toBeCloseTo(f.corner + 28, 9);
    expect(pl.endClearance).toBeCloseTo(50, 9);
    expect(pl.endFaces).toBe('panel');
    expect([pl.outerW, pl.outerH, f.leg1H]).toEqual([expect.closeTo(56, 9), expect.closeTo(112, 9), expect.closeTo(56, 9)]);
    // The pipes: leg 1, leg 2 and the piece across, Ø 56 outside.
    expect(pl.displacementL).toBeCloseTo((Math.PI * 28 ** 2 * (2 * f.corner - 50 + 56)) / 1e6, 9);
  });

  it('rectangular: turns around its wall at Turn gap (min) × the airway height, against an end wall as thick', () => {
    const vp = long({ shape: 'rect', areaCm2: 64, maxAspect: 1 });
    for (const [turnGapMin, gap] of [[undefined, 80], [1.5, 120]] as const) {
      const q = turnGapMin === undefined ? vp : { ...vp, rules: { ...vp.rules, turnGapMin } };
      const cfg = ventConfigs(q).find((c) => c.fold && c.against === null)!;
      const f = cfg.fold!;
      expect(f.gap).toBeCloseTo(gap, 9);
      expect(f.divider).toBe(3);
      expect(f.added).toBeCloseTo(-bendDeltaL({ kind: 'turn', width: 80, gap, divider: 3 }).dL, 9);
      expect(cfg.length).toBeCloseTo(300 + f.added, 9);
      // 80 × 80 airways stacked with the divider between: 83 apart, the footprint 86 wide and 86 + 83 high.
      expect(f.spacing).toBeCloseTo(83, 9);
      expect(cfg.shape.outerH).toBeCloseTo(86 + 83, 9);
      expect(cfg.insideLength).toBeCloseTo(f.corner + gap / 2 + 3, 9);
      expect(18 + 2 * f.corner + 83 - f.open).toBeCloseTo(cfg.length, 9);
    }
  });

  it('leg 2 goes down from a tube against the top panel, else up', () => {
    const cfgs = ventConfigs(long({ shape: 'rect', areaCm2: 64, maxAspect: 1 })).filter((c) => c.fold);
    expect(cfgs.find((c) => c.against === 'top')!.fold!.dir).toBe('down');
    expect(cfgs.find((c) => c.against === 'bottom')!.fold!.dir).toBe('up');
    expect(cfgs.find((c) => c.against === null)!.fold!.dir).toBe('up');
  });

  it('not when leg 2 would end less than 0.75 w past its corner', () => {
    expect(ventConfigs(bassReflex({ length: 100 })).some((c) => c.fold)).toBe(false);
    expect(ventConfigs(bassReflex({ length: 300 })).some((c) => c.fold)).toBe(true);
  });

  it('search: a depth too shallow for the straight vent gets it folded, inside the box', () => {
    const vp = withDims(bassReflex({ length: 300 }), { d: 290 });
    const res = feasibleSet(vp);
    expect(res.points.length).toBeGreaterThan(0);
    for (const pt of res.points) {
      const v = pt.vent!;
      expect(v.fold).toBeDefined();
      expect(v.insideLength).toBeLessThanOrEqual(pt.int.d + 1e-9);
      expect(v.endClearance).toBeGreaterThanOrEqual(ventEndGap(v.section, vp) - 1e-9);
      const want = res.grossL + v.displacementL;
      expect(Math.abs(internalLitres(pt.int) - want) / want).toBeLessThan(1e-9);
    }
    // The Design card solves the same folded vent again.
    for (const pt of res.points.filter((_, i) => i % 5 === 0)) {
      const r = exactSolve(vp, { w: pt.ext.w, d: pt.ext.d }, pickOf(pt.vent!))!;
      expect(r.ventKey).toBe(pt.ventKey);
      expect(r.vent!.fold).toEqual(pt.vent!.fold);
    }
  });

  it('slot: folded at its box width, the airway height setting the turn, the shelf its divider', () => {
    const vp = bassReflex({ shape: 'slot', areaCm2: 60, wall: 10, length: 400, location: 'rear' });
    const cfg = ventConfigs(vp).find((c) => c.fold && c.against === 'bottom')!;
    const pl = placeVent(vp, { w: 200, h: 500, d: 260 }, cfg).placement!;
    // 200 wide inside: a 30 mm airway, legs 40 apart, the footprint 80 high (two airways and shelves).
    expect([pl.fold!.gap, pl.fold!.spacing, pl.outerH]).toEqual([expect.closeTo(30, 9), expect.closeTo(40, 9), expect.closeTo(80, 9)]);
    expect(pl.length).toBeCloseTo(400 - bendDeltaL({ kind: 'turn', width: 30, gap: 30, divider: 10 }).dL, 9);
    expect(ventDisplacementAt(vp, cfg, 200)).toBeCloseTo(pl.displacementL, 9);
    expect(placeVent(vp, { w: 200, h: 500, d: 250 }, cfg).placement).toBeUndefined();
  });
});
