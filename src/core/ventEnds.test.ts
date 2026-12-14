import { describe, expect, it } from 'vitest';
import { endRadii, roundedEndsLength } from './ventEnds';
import { effectiveLength } from './ventTuning';
import type { VentSection } from './types';

const square: VentSection = { kind: 'rect', w: 80, h: 80 };
const round90: VentSection = { kind: 'round', dia: 90.27 };

describe('rounded vent ends: length to add (docs/plans test values)', () => {
  const cases: [string, VentSection, number, number, number][] = [
    ['square 80 × 80, outer 12.7', square, 12.7, 0, 3.89],
    ['square 80 × 80, both 12.7', square, 12.7, 12.7, 6.19],
    ['square 80 × 80, both 40', square, 40, 40, 30.88],
    ['round Ø90.27, outer 12.7', round90, 12.7, 0, 3.74],
    ['round Ø90.27, inner = a', round90, 0, 45.135, 15.27],
    ['rectangle 2:1, D_h/2 = 20, inner 20 (f = 1.375)', { kind: 'rect', w: 60, h: 30 }, 0, 20, 9.31],
  ];
  for (const [name, section, ro, ri, want] of cases)
    it(name, () => {
      const r = roundedEndsLength(section, ro, ri);
      expect(r.added).toBeCloseTo(want, 2);
      expect(r.approximate).toBe(false);
    });

  it('beyond the flanged table: the last segment extended, marked approximate', () => {
    const r = roundedEndsLength({ kind: 'round', dia: 60 }, 70, 0);
    expect(r.added).toBeCloseTo(37.75, 2);
    expect(r.approximate).toBe(true);
  });

  it('sharp ends add nothing; a tall rectangle is the same as a wide one', () => {
    expect(roundedEndsLength(square, 0, 0)).toEqual({ added: 0, approximate: false });
    expect(roundedEndsLength({ kind: 'rect', w: 30, h: 60 }, 5, 7).added).toBeCloseTo(roundedEndsLength({ kind: 'rect', w: 60, h: 30 }, 5, 7).added, 12);
  });

  it("uncompensated, the example's vent (64 cm² × 120 mm) would tune higher as the plan says", () => {
    const Leff = effectiveLength(120, 6400, 1, 0.732);
    expect(Leff).toBeCloseTo(186, 0);
    const rise = (added: number) => Math.sqrt(Leff / (Leff - added)) - 1;
    expect(rise(roundedEndsLength(square, 12.7, 0).added)).toBeCloseTo(0.011, 3);
    expect(rise(roundedEndsLength(square, 12.7, 12.7).added)).toBeCloseTo(0.017, 3);
    expect(rise(roundedEndsLength(square, 40, 40).added)).toBeCloseTo(0.095, 3);
  });

  it('slots have no rounded ends; empty or negative radii are sharp', () => {
    expect(endRadii({ shape: 'slot', endRadiusOuter: 10, endRadiusInner: 10 })).toEqual({ outer: 0, inner: 0 });
    expect(endRadii({ shape: 'rect', endRadiusOuter: -1 })).toEqual({ outer: 0, inner: 0 });
    expect(endRadii({ shape: 'round', endRadiusOuter: 12.7, endRadiusInner: 5 })).toEqual({ outer: 12.7, inner: 5 });
  });
});
