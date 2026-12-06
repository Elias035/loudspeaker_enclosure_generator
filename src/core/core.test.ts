import { describe, expect, it } from 'vitest';
import { baffleRequirements, driverPositions } from './layout';
import { computeRanges } from './bounds';
import { volumeBreakdown, driverDisplacement, DISPLACEMENT_FILL_FACTOR } from './volume';
import { exactSolve, feasibleSet, internalLitres } from './solver';
import { sampleProject } from './sample';
import type { Driver, Project } from './types';

const woofer: Driver = { id: 'w', name: 'W', cutoutDia: 145, flangeDia: 166, mountDepth: 78, displacementL: 0.5 };
const tweeter: Driver = { id: 't', name: 'T', cutoutDia: 75, flangeDia: 104, mountDepth: 33, displacementL: 0.05 };
const mid: Driver = { id: 'm', name: 'M', cutoutDia: 93, flangeDia: 120, mountDepth: 60, displacementL: 0.2 };

const p = sampleProject();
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
    expect(d.litres).toBeCloseTo((Math.PI * 72.5 ** 2 * 60 * DISPLACEMENT_FILL_FACTOR) / 1e6);
  });

  it('bracing in litres', () => {
    expect(volumeBreakdown({ ...p, bracing: { mode: 'litres', value: 0.3 } }).bracing).toBe(0.3);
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
