import { describe, expect, it } from 'vitest';
import { baffleRequirements, driverPositions, pairKey } from './layout';
import { computeRanges, extOffset } from './bounds';
import { volumeBreakdown, driverDisplacement } from './volume';
import { FILL, depthAtRadius, driverProfile, filledVolumeBehind } from './driver';
import { exactSolve, feasibleSet, internalLitres } from './solver';
import { defaultVent } from './sample';
import { areaForInertance, boreRect, chooseVent, editVent, lengthForInertance, placeVent, ventConfigs, ventEndGap, ventInertance, ventInsideLength, ventDisplacementL, ventLength, ventShapes } from './vent';
import { builtinDeficits, goalValue, scoreFront, tweeterOf } from './goals';
import { ventBackDeficit } from './vent';
import type { Driver, Goal, Project, VentSpec } from './types';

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
  material: { panel: 18 },
  layout: { gap: 10, marginTop: 30, marginBottom: 30, marginSide: 25, offsetX: 0, align: 'top' },
  clearances: { basket: 5, rear: 10 },
  bracing: { mode: 'percent', value: 5 },
  constraints: { w: { ref: 'ext' }, h: { ref: 'ext' }, d: { ref: 'ext' } },
  step: 5,
  symmetric: false,
  goals: [],
};
const req = (drivers: Driver[], proj: Project = p) =>
  baffleRequirements(drivers, proj.layout, proj.material, proj.clearances);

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
    const vp: Project = { ...p, enclosure: 'vented', material: { panel: 12 } };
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

  it('user constraints convert ext/int', () => {
    const c = { ...p, constraints: { ...p.constraints, w: { ref: 'ext' as const, max: 250 }, d: { ref: 'int' as const, min: 200 } } };
    const r = computeRanges(c);
    expect(r.w.max!.value).toBe(214);
    expect(r.d.min.value).toBe(200);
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

  it('respects fixed and max constraints', () => {
    const c: Project = {
      ...p,
      constraints: { w: { ref: 'ext', fixed: 230 }, h: { ref: 'ext', max: 420 }, d: { ref: 'ext' } },
    };
    const res = feasibleSet(c);
    expect(res.points.length).toBeGreaterThan(0);
    for (const pt of res.points) {
      expect(pt.ext.w).toBe(230);
      expect(pt.ext.h).toBeLessThanOrEqual(420);
    }
  });

  it('fixed depth solves height instead', () => {
    const c: Project = { ...p, constraints: { ...p.constraints, d: { ref: 'ext', fixed: 250 } } };
    const res = feasibleSet(c);
    expect(res.solvedDim).toBe('h');
    expect(res.points.length).toBeGreaterThan(0);
    for (const pt of res.points) {
      expect(pt.ext.d).toBe(250);
      expect(Math.abs(internalLitres(pt.int) - res.grossL)).toBeLessThan(1e-6);
    }
  });

  it('too shallow for the woofer gives an empty set blamed on driver depth', () => {
    const c: Project = {
      ...p,
      netVolumeL: 3,
      constraints: { w: { ref: 'ext', min: 260 }, h: { ref: 'ext', min: 450 }, d: { ref: 'ext' } },
    };
    const res = feasibleSet(c);
    expect(res.points).toHaveLength(0);
    expect(res.diagnosis.join(' ')).toMatch(/driver depth/);
  });

  it('reports conflicting constraints', () => {
    const c: Project = { ...p, constraints: { ...p.constraints, w: { ref: 'ext', max: 200 } } };
    const res = feasibleSet(c);
    expect(res.points).toHaveLength(0);
    expect(res.diagnosis[0]).toBe('Width: needs ≥ 216 (driver flange), but max is 200 (manual constraint).');
  });

  it('all three fixed: volume must match', () => {
    const c: Project = {
      ...p,
      constraints: { w: { ref: 'ext', fixed: 220 }, h: { ref: 'ext', fixed: 340 }, d: { ref: 'ext', fixed: 300 } },
    };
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

/** Vented sample: one round Ø 50 vent, 100 mm long, location and arrangement auto. */
const vented = (vent: Partial<VentSpec> = {}, extra: Partial<Project> = {}): Project => ({
  ...p,
  enclosure: 'vented',
  vent: { ...p.vent, shape: 'round', count: 1, areaCm2: A50, length: 100, ...vent },
  ...extra,
});

describe('vent', () => {
  it('round displacement: outer area × inside length × count', () => {
    const [[shape]] = ventShapes({ ...p.vent, shape: 'round', areaCm2: A50, wall: 3 });
    expect(shape.outerW).toBeCloseTo(56, 9);
    expect(ventDisplacementL(shape, 132, 2)).toBeCloseTo((Math.PI * 28 ** 2 * 132 * 2) / 1e6, 9);
  });

  it('two vents split the total area', () => {
    const [[shape]] = ventShapes({ ...p.vent, shape: 'round', areaCm2: 40 }, 2);
    expect(shape.section).toEqual({ kind: 'round', dia: expect.closeTo(2 * Math.sqrt(2000 / Math.PI), 9) });
  });

  it('rect: square first, squeezed shapes keep the area, never beyond max aspect', () => {
    const groups = ventShapes({ ...p.vent, shape: 'rect', areaCm2: 25, wall: 0, maxAspect: 3 });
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

  it("shape 'auto': round joins the square group, round first", () => {
    const groups = ventShapes({ ...p.vent, shape: 'auto', areaCm2: 25, maxAspect: 3 });
    expect(groups[0].map((s) => s.section.kind)).toEqual(['round', 'rect']);
    expect(groups.length).toBeGreaterThan(1);
  });

  it('free space at the tube end: side of a square with the same area, whatever the shape', () => {
    expect(ventEndGap({ kind: 'round', dia: 50 })).toBeCloseTo(Math.sqrt(Math.PI * 25 ** 2), 9);
    expect(ventEndGap({ kind: 'rect', w: 120, h: 30 })).toBeCloseTo(60, 9);
    expect(ventEndGap({ kind: 'rect', w: 60, h: 60 })).toBeCloseTo(60, 9);
  });

  it('depth minimum comes from the vent length + the square side', () => {
    const r = computeRanges(vented({ length: 300 }));
    // inside length 300 − 18 (front and rear alike) + √(π 25²)
    expect(r.d.min.value).toBeCloseTo(282 + Math.sqrt(Math.PI) * 25, 9);
    expect(r.d.min.label).toBe('vent length');
  });

  it('every vented point holds net + displacements + vent, and keeps the end free', () => {
    const vp = vented();
    const res = feasibleSet(vp);
    expect(res.points.length).toBeGreaterThan(10);
    for (const pt of res.points) {
      expect(pt.vent).toBeDefined();
      const want = res.grossL + pt.vent!.displacementL;
      expect(Math.abs(internalLitres(pt.int) - want) / want).toBeLessThan(1e-9);
      expect(pt.vent!.endClearance).toBeGreaterThanOrEqual(ventEndGap(pt.vent!.section) - 1e-9);
    }
  });

  it('prefers the front baffle when it fits', () => {
    const r = exactSolve(vented(), { w: 220, h: 450 })!;
    expect(r.vent?.location).toBe('front');
    expect(r.ventIssues).toEqual([]);
  });

  it('too little height for a front vent moves it to the rear', () => {
    const r = exactSolve(vented(), { w: 220, h: 360 })!;
    expect(r.vent?.location).toBe('rear');
  });

  it('rear vent goes where no driver is in the way when depth is short', () => {
    const vp = vented();
    const cfg = ventConfigs(vp).find((c) => c.location === 'rear')!;
    // 220 × 600 external; depth only enough for the bare tube (82 + 50), not with the woofer behind it.
    const fit = placeVent(vp, { w: 184, h: 564, d: 140 }, cfg);
    expect(fit.placement).toBeDefined();
    expect(fit.placement!.endClearance).toBeGreaterThanOrEqual(50 - 1e-9);
    // below the woofer basket (centre 227, radius 72.5 + 5)
    expect(fit.placement!.centres[0].y - 28).toBeGreaterThanOrEqual(227 + 77.5 - 1e-9);
  });

  it('front tubes keep the vent gap from every flange and from each other, inside the panels', () => {
    for (const vp of [
      vented({ location: 'front' }),
      vented({ location: 'front', flangeGap: 30 }),
      vented({ location: 'front', count: 2, areaCm2: 2 * A50 }),
      vented({ location: 'front', shape: 'rect', areaCm2: 80, count: 2, flangeGap: 0 }),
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
            expect(dist).toBeGreaterThanOrEqual(d.driver.flangeDia / 2 + gap - 1e-6);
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
    const r = exactSolve(vented({ location: 'front' }), { w: 300, h: 340 })!;
    expect(r.ventIssues).toEqual([]);
    const v = r.vent!;
    const [tw] = driverPositions(p.drivers, p.layout, p.material, p.clearances, 300, 340);
    expect(Math.abs(v.centres[0].x - tw.x)).toBeGreaterThan(52 + 10);
  });

  it('two front vents: one on each side of the tweeter', () => {
    const r = exactSolve(vented({ location: 'front', count: 2, areaCm2: 2 * A50 }), { w: 300, h: 340 })!;
    expect(r.ventIssues).toEqual([]);
    const v = r.vent!;
    const [tw] = driverPositions(p.drivers, p.layout, p.material, p.clearances, 300, 340);
    const xs = v.centres.map((c) => c.x).sort((a, b) => a - b);
    expect(xs[0]).toBeLessThan(tw.x);
    expect(xs[1]).toBeGreaterThan(tw.x);
  });

  it('rect vent stays square when it can', () => {
    // deep enough for the square's end gap (82 + 80)
    const r = exactSolve(vented({ shape: 'rect', areaCm2: 64 }), { w: 220, h: 470 })!;
    expect(r.vent?.aspect).toBe(1);
  });

  it('rect vent squeezes when the square does not fit, never beyond max aspect', () => {
    const vp = vented({ shape: 'rect', areaCm2: 400, maxAspect: 4, location: 'rear' });
    // the square (200 + walls) is wider than the inside; a tall flatter tube fits
    const int = { w: 184, h: 464, d: 400 };
    const ch = chooseVent(ventConfigs(vp), vp, () => int);
    expect(ch).not.toBeNull();
    expect(ch!.placement.aspect).toBeGreaterThan(1);
    expect(ch!.placement.aspect).toBeLessThanOrEqual(4);
  });

  it('every placement stays inside the panels', () => {
    for (const vp of [
      vented(),
      vented({ count: 2, areaCm2: 2 * A50 }),
      vented({ shape: 'rect', areaCm2: 80, count: 2 }),
    ]) {
      const res = feasibleSet(vp);
      expect(res.points.length).toBeGreaterThan(0);
      for (const pt of res.points) expect(pt.vent!.wallDist).toBeGreaterThanOrEqual(-1e-9);
    }
  });

  it('a vent too long for the depth limit is blamed on the vent length', () => {
    const vp = vented({ length: 400 }, { constraints: { ...p.constraints, d: { ref: 'ext', max: 300 } } });
    const res = feasibleSet(vp);
    expect(res.points).toHaveLength(0);
    expect(res.diagnosis.join(' ')).toMatch(/vent length/);
  });

  it('rear vent behind a driver needs the driver depth too', () => {
    const vp = vented();
    const cfg = ventConfigs(vp).find((c) => c.location === 'rear')!;
    // Box just big enough around the drivers: the vent can only sit behind one of them.
    const fit = placeVent(vp, { w: 180, h: 304, d: 140 }, cfg);
    expect(fit.placement).toBeUndefined();
    expect(fit.issue).toMatch(/rear vent: depth/);
  });
});

describe('vent requirements', () => {
  it("count 'auto': one vent preferred, two when one doesn't fit", () => {
    const cfgs = ventConfigs(vented({ count: 'auto', areaCm2: 2 * A50 }));
    expect(cfgs[0].count).toBe(1);
    expect(cfgs.some((c) => c.count === 2)).toBe(true);
    expect(cfgs.filter((c) => c.count === 2).every((c) => c.rank > cfgs[0].rank)).toBe(true);
  });

  it('location and arrangement filter the configurations', () => {
    expect(ventConfigs(vented({ location: 'rear' })).every((c) => c.location === 'rear')).toBe(true);
    const stacked = ventConfigs(vented({ count: 2, arrangement: 'stacked' }));
    expect(stacked.length).toBeGreaterThan(0);
    expect(stacked.every((c) => c.arrangement === 'stacked')).toBe(true);
  });

  it('every listed design honours a fixed location', () => {
    const res = feasibleSet(vented({ location: 'rear' }));
    expect(res.points.length).toBeGreaterThan(0);
    expect(res.points.every((pt) => pt.vent?.location === 'rear')).toBe(true);
  });

  it('front pairs may be stacked or apart too', () => {
    const arr = (v: Partial<VentSpec>) => new Set(ventConfigs(vented({ location: 'front', count: 2, ...v })).map((c) => c.arrangement));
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
  const vented = (vent: Partial<VentSpec> = {}): Project => ({
    ...p,
    enclosure: 'vented',
    vent: { ...p.vent, shape: 'round', count: 1, areaCm2: A50, length: 100, ...vent },
  });

  it('only rectangular tubes get panel variants, one wall thinner, less displacement', () => {
    expect(ventConfigs(vented()).every((c) => c.against === null)).toBe(true);
    const cfgs = ventConfigs(vented({ shape: 'rect', areaCm2: 64, wall: 10, maxAspect: 1, location: 'rear' }));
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
    const front = ventConfigs(vented({ shape: 'rect', count: 2, location: 'front' }));
    expect(front.filter((c) => c.arrangement === 'apart').every((c) => c.against === null)).toBe(true);
    const stacked = ventConfigs(vented({ shape: 'rect', count: 2, location: 'rear', arrangement: 'stacked' }));
    expect(new Set(stacked.map((c) => c.against))).toEqual(new Set([null, 'left', 'right']));
  });

  it('a front tube against the bottom sits flush on the bottom panel, its airway too', () => {
    const vp = vented({ shape: 'rect', areaCm2: 64, wall: 10, maxAspect: 1 });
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
    const vp = vented({ shape: 'rect', areaCm2: 2 * 64, count: 2, wall: 10, maxAspect: 1, location: 'rear' });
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
    const vp = vented({ shape: 'rect', areaCm2: 289, wall: 10, maxAspect: 1, location: 'rear' });
    const tight = chooseVent(ventConfigs(vp), vp, () => ({ w: 184, h: 600, d: 400 }))!;
    expect(['left', 'right']).toContain(tight.placement.open[0]);
    expect(tight.placement.outerW).toBeCloseTo(180, 9);
    const roomy = chooseVent(ventConfigs(vp), vp, () => ({ w: 300, h: 600, d: 400 }))!;
    expect(roomy.placement.open).toEqual([null]);
  });

  it('side clearance: airway centre to the nearest panel', () => {
    const vp = vented({ shape: 'rect', areaCm2: 289, wall: 10, maxAspect: 1, location: 'rear' });
    const left = ventConfigs(vp).find((c) => c.against === 'left')!;
    // airway against the left panel: its centre is half the 170 mm airway from it
    expect(placeVent(vp, { w: 300, h: 600, d: 400 }, left).placement!.wallDist).toBeCloseTo(85, 9);
    const free = ventConfigs(vp).find((c) => c.against === null)!;
    // centred in 300 inside
    expect(placeVent(vp, { w: 300, h: 600, d: 400 }, free).placement!.wallDist).toBeCloseTo(150, 9);
  });
});

describe('symmetry', () => {
  const A50 = (Math.PI * 25 ** 2) / 100;
  const sym = (vent: Partial<VentSpec> = {}): Project => ({
    ...p,
    symmetric: true,
    enclosure: 'vented',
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

describe('vent preference', () => {
  it('a square vent is never given up for side clearance', () => {
    const vp: Project = {
      ...p,
      enclosure: 'vented',
      vent: { ...p.vent, shape: 'rect', count: 1, areaCm2: 150, length: 100, maxAspect: 4, location: 'front' },
    };
    const int = { w: 184, h: 444, d: 400 };
    const cfgs = ventConfigs(vp);
    const chosen = chooseVent(cfgs, vp, () => int)!;
    const flat = chooseVent(cfgs.filter((c) => c.shape.aspect === 2), vp, () => int)!;
    // a 2 : 1 vent would sit farther from the walls, but the square still wins
    expect(flat.placement.wallDist).toBeGreaterThan(chosen.placement.wallDist + 1);
    expect(chosen.placement.aspect).toBe(1);
  });
});

describe('goals and the front', () => {
  const g = (quantity: Goal['quantity'], kind: Goal['kind'], target?: number): Goal => ({ id: quantity + kind, on: true, quantity, kind, target });
  // Depth capped: a narrower box must then be taller.
  const minWD = { ...p, constraints: { ...p.constraints, d: { ref: 'ext' as const, max: 250 } }, goals: [g('w', 'min'), g('h', 'min')] };

  it('no active goal: no front', () => {
    const res = feasibleSet(p);
    expect(scoreFront(res.points, p).front).toEqual([]);
    const off = { ...p, goals: [{ ...g('w', 'min'), on: false }] };
    expect(scoreFront(res.points, off).front).toEqual([]);
  });

  it('min W and min H: nothing on the front is beaten on W, H and the built-in goals at once', () => {
    const res = feasibleSet(minWD);
    const front = scoreFront(res.points, minWD).front;
    expect(front.length).toBeGreaterThan(2);
    for (const i of front) {
      const a = res.points[i];
      const da = builtinDeficits(minWD, a);
      for (const b of res.points) {
        const db = builtinDeficits(minWD, b);
        const beats = b.ext.w <= a.ext.w - 5 && b.ext.h <= a.ext.h - 5 && db.every((v, k) => v <= da[k] - 5);
        expect(beats).toBe(false);
      }
    }
  });

  it('aim at: the pick for the goal is the box closest to the target', () => {
    const proj = { ...p, goals: [g('w', 'aim', 250)] };
    const res = feasibleSet(proj);
    const pick = scoreFront(res.points, proj).picks.find((x) => x.labels.includes('width on target'))!;
    expect(Math.abs(res.points[pick.i].ext.w - 250)).toBeLessThan(2.5);
  });

  it('built-in goals widen the front: size against clearance', () => {
    const proj = { ...p, goals: [g('d', 'min')] };
    const res = feasibleSet(proj);
    const ds = scoreFront(res.points, proj).front.map((i) => res.points[i].ext.d);
    expect(Math.max(...ds) - Math.min(...ds)).toBeGreaterThan(20);
  });

  it('driver back clearance counts up to 100 mm', () => {
    const res = feasibleSet(p);
    for (const pt of res.points) {
      const clearance = pt.int.d + 18 - 78;
      expect(builtinDeficits(p, pt)[0]).toBeCloseTo(Math.max(0, 100 - clearance));
    }
  });

  it('vented: a cell lists a less square vent only when it brings the tube end closer to 3 v', () => {
    const vp = vented({ shape: 'auto', count: 'auto', areaCm2: 40 });
    const res = feasibleSet(vp);
    let multi = 0;
    for (let k = 1; k < res.points.length; k++) {
      const a = res.points[k - 1];
      const b = res.points[k];
      if (a.ext.w !== b.ext.w || a.ext.h !== b.ext.h) continue;
      multi++;
      expect(b.rank!).toBeGreaterThan(a.rank!);
      expect(ventBackDeficit(b.vent!)).toBeLessThan(ventBackDeficit(a.vent!));
    }
    expect(multi).toBeGreaterThan(0);
  });

  it('a design picked from the front keeps its vent in the Design card', () => {
    const vp = { ...vented({ shape: 'auto', count: 'auto', areaCm2: 40 }), goals: [g('d', 'min'), g('h', 'min')] };
    const res = feasibleSet(vp);
    const { picks } = scoreFront(res.points, vp);
    expect(picks.length).toBeGreaterThan(0);
    for (const { i } of picks) {
      const pt = res.points[i];
      const r = exactSolve(vp, { w: pt.ext.w, h: pt.ext.h }, pt.ventKey)!;
      expect(r.ventKey).toBe(pt.ventKey);
      expect(r.box.ext.d).toBeCloseTo(pt.ext.d, 6);
    }
  });

  it('picks: the best front member on each goal is labelled, plus a balanced one', () => {
    const res = feasibleSet(minWD);
    const { front, picks } = scoreFront(res.points, minWD);
    const label = (l: string) => picks.find((x) => x.labels.includes(l))!;
    const ws = front.map((i) => res.points[i].ext.w);
    const hs = front.map((i) => res.points[i].ext.h);
    expect(res.points[label('narrowest').i].ext.w).toBeLessThan(Math.min(...ws) + 5);
    expect(res.points[label('lowest').i].ext.h).toBeLessThan(Math.min(...hs) + 5);
    expect(label('balanced')).toBeDefined();
    // every pick is on the front; one row per design
    expect(picks.every((x) => front.includes(x.i))).toBe(true);
    expect(new Set(picks.map((x) => x.i)).size).toBe(picks.length);
  });

  it('balanced weighs the built-in goals too', () => {
    const proj = { ...p, goals: [g('d', 'min')] };
    const res = feasibleSet(proj);
    // one goal, yet a balanced pick deeper than the shallowest
    const a = scoreFront(res.points, proj).picks;
    const bal = a.find((x) => x.labels.includes('balanced'))!;
    const sh = a.find((x) => x.labels.includes('shallowest'))!;
    expect(res.points[bal.i].ext.d).toBeGreaterThan(res.points[sh.i].ext.d);
  });

  it('built-in goals get no label', () => {
    const res = feasibleSet(minWD);
    const labels = scoreFront(res.points, minWD).picks.flatMap((x) => x.labels);
    expect(labels.every((l) => ['narrowest', 'lowest', 'balanced'].includes(l))).toBe(true);
  });

  it('tweeter goals: height, distance to top and to the nearest side', () => {
    const res = feasibleSet(p);
    const pt = res.points[0];
    expect(tweeterOf(p.drivers)!.id).toBe('tw');
    const [tw] = driverPositions(p.drivers, p.layout, p.material, p.clearances, pt.ext.w, pt.ext.h);
    expect(goalValue({ quantity: 'twTop' }, pt, p)).toBeCloseTo(tw.y);
    expect(goalValue({ quantity: 'twHeight' }, pt, p)).toBeCloseTo(pt.ext.h - tw.y);
    expect(goalValue({ quantity: 'twSide' }, pt, p)).toBeCloseTo(pt.ext.w / 2);
    // top mode: the tweeter sits at the top margin + half its flange
    expect(tw.y).toBeCloseTo(30 + 52);
  });

  it('aim at tweeter height: the front sits at that height', () => {
    const proj = { ...p, goals: [g('twHeight', 'aim', 400)] };
    const res = feasibleSet(proj);
    const pick = scoreFront(res.points, proj).picks.find((x) => x.labels.includes('tweeter height on target'))!;
    expect(Math.abs(goalValue({ quantity: 'twHeight' }, res.points[pick.i], proj) - 400)).toBeLessThan(2.5);
  });

  it('inner ratio: 0 for an exact match, in any order; the front comes close', () => {
    const r = Math.cbrt(2);
    const box = (w: number, h: number, d: number) => ({ int: { w, h, d } }) as never;
    expect(goalValue({ quantity: 'ratio' }, box(200 * r, 200 * r * r, 200), p)).toBeCloseTo(0, 9);
    expect(goalValue({ quantity: 'ratio', preset: 'golden' }, box(200 * r, 200 * r * r, 200), p)).toBeGreaterThan(5);
    const proj = { ...p, goals: [{ ...g('ratio', 'aim'), target: undefined }] };
    const res = feasibleSet(proj);
    const pick = scoreFront(res.points, proj).picks.find((x) => x.labels.includes('best inner ratio'))!;
    expect(goalValue({ quantity: 'ratio' }, res.points[pick.i], proj)).toBeLessThan(5);
  });
});

describe('keep tuning', () => {
  const spec = (v: Partial<VentSpec> = {}): VentSpec => ({ ...defaultVent(), areaCm2: 64, length: 156, count: 1, endCorrection: 0.732, keepTuning: true, ...v });
  const K = (s: VentSpec, n: 1 | 2 = s.count === 2 ? 2 : 1) => ventInertance(s, n);

  it('matches VituixCAD: 2 × 64 cm² vents at the same Fb need 378.08 mm', () => {
    // From the samples: 1 × 64 cm², 156 mm and 2 × 64 cm², 378.0779 mm give the same Fb (same Vb).
    const one = spec();
    expect(lengthForInertance(K(one), { ...one, areaCm2: 128 }, 2)).toBeCloseTo(378.0779, 3);
  });

  it('area ↔ length round trip', () => {
    const s = spec();
    const L = lengthForInertance(K(s), { ...s, areaCm2: 100 }, 1);
    expect(areaForInertance(K(s), L, 0.732, 1)).toBeCloseTo(100, 9);
  });

  it('a new area recomputes the length; a new length the area; tuning kept', () => {
    const s = spec();
    const a = editVent(s, { areaCm2: 100 })!;
    expect(a.areaCm2).toBe(100);
    expect(K(a) / K(s)).toBeCloseTo(1, 3);
    const l = editVent(s, { length: 200 })!;
    expect(l.length).toBe(200);
    expect(l.areaCm2).toBeGreaterThan(64);
    expect(K(l) / K(s)).toBeCloseTo(1, 3);
  });

  it('end correction and count recompute the length', () => {
    const s = spec();
    expect(editVent(s, { endCorrection: 0.85 })!.length).toBeLessThan(156);
    const two = editVent(s, { count: 2 })!;
    expect(two.length).toBeGreaterThan(156);
    expect(ventInertance(two, 2) / K(s)).toBeCloseTo(1, 3);
  });

  it('off: fields are independent', () => {
    expect(editVent(spec({ keepTuning: false }), { areaCm2: 100 })).toMatchObject({ areaCm2: 100, length: 156 });
  });

  it('refuses edits that need a length ≤ 0', () => {
    expect(editVent(spec(), { areaCm2: 1 })).toBeNull();
    expect(editVent(spec(), { length: 0 })).toBeNull();
  });

  it('count auto: two vents get the length that keeps the tuning', () => {
    const s = spec({ count: 'auto' });
    expect(ventLength(s, 1)).toBe(156);
    expect(ventInertance(s, 2, ventLength(s, 2)) / ventInertance(s, 1)).toBeCloseTo(1, 9);
    const cfgs = ventConfigs({ ...vented(), vent: s });
    expect(cfgs.find((c) => c.count === 2)!.length).toBeCloseTo(ventLength(s, 2), 9);
    expect(ventLength({ ...s, keepTuning: false }, 2)).toBe(156);
  });
});
