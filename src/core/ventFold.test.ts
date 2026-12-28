import { describe, expect, it } from 'vitest';
import { bendDeltaL, foldedLength, type Bend } from './ventFold';
import { effectiveLength } from './ventTuning';

describe('folded vents: ΔL per bend (docs/plans/FOLDED_VENT_PLAN.md test values)', () => {
  const cases: [string, Bend, number, boolean][] = [
    ['corner, w 40', { kind: 'corner', width: 40 }, -17.652, false],
    ['corner, w 40, chamfer 20', { kind: 'corner', width: 40, chamfer: 20 }, -17.26, false],
    ['corner, w 40, chamfer 40', { kind: 'corner', width: 40, chamfer: 40 }, -11.176, false],
    ['corner, w 40, chamfer 60: held at c = w', { kind: 'corner', width: 40, chamfer: 60 }, -11.176, true],
    ['turn, w 40, gap 40, divider 18', { kind: 'turn', width: 40, gap: 40, divider: 18 }, -36.532, false],
    ['turn, w 40, gap 60, divider 18', { kind: 'turn', width: 40, gap: 60, divider: 18 }, -62.214, false],
    ['turn, w 50, gap 50, divider 12', { kind: 'turn', width: 50, gap: 50, divider: 12 }, -47.137, false],
    ['turn, w 30, gap 45, divider 6', { kind: 'turn', width: 30, gap: 45, divider: 6 }, -46.194, false],
    ['turn, w 60, gap 60, divider 1: the 0.05 row', { kind: 'turn', width: 60, gap: 60, divider: 1 }, -58.726, false],
    ['turn, w 40, gap 40, divider 100: extended', { kind: 'turn', width: 40, gap: 40, divider: 100 }, -35.216, false],
    ['turn, w 40, gap 160, divider 18: g/w > 3', { kind: 'turn', width: 40, gap: 160, divider: 18 }, -164.243, true],
    ['turn, w 40, gap 40, divider 18, chamfer 20', { kind: 'turn', width: 40, gap: 40, divider: 18, chamfer: 20 }, -35.748, false],
    ['elbow 90°, Ø104.6, mitre', { kind: 'elbow', dia: 104.6, angle: 90, radius: 0 }, -41.003, false],
    ['elbow 90°, Ø104.6, R 78.45', { kind: 'elbow', dia: 104.6, angle: 90, radius: 78.45 }, -45.396, false],
    ['elbow 90°, Ø104.6, R 104.6', { kind: 'elbow', dia: 104.6, angle: 90, radius: 104.6 }, -54.078, false],
    ['elbow 90°, Ø85.6, R 400: formula', { kind: 'elbow', dia: 85.6, angle: 90, radius: 400 }, -173.485, false],
    ['elbow 45°, Ø104.6, mitre', { kind: 'elbow', dia: 104.6, angle: 45, radius: 0 }, -8.263, false],
    ['elbow 45°, Ø104.6, R 104.6', { kind: 'elbow', dia: 104.6, angle: 45, radius: 104.6 }, -8.263, false],
  ];
  for (const [name, bend, want, approximate] of cases)
    it(name, () => {
      const r = bendDeltaL(bend);
      expect(r.dL).toBeCloseTo(want, 3);
      expect(r.approximate).toBe(approximate);
    });

  it('foldedLength adds the bends: corner + turn = +54.184 mm', () => {
    const r = foldedLength([
      { kind: 'corner', width: 40 },
      { kind: 'turn', width: 40, gap: 40, divider: 18 },
    ]);
    expect(r.added).toBeCloseTo(54.184, 3);
    expect(r.approximate).toBe(false);
    expect(foldedLength([])).toEqual({ added: 0, approximate: false });
    expect(foldedLength([{ kind: 'corner', width: 40 }, { kind: 'turn', width: 40, gap: 160, divider: 18 }]).approximate).toBe(true);
  });

  it('beyond the elbow tables, the formula carries on from their ends', () => {
    expect(bendDeltaL({ kind: 'elbow', dia: 1, angle: 90, radius: 3.0001 }).dL).toBeCloseTo(-1.321, 2);
    expect(bendDeltaL({ kind: 'elbow', dia: 1, angle: 45, radius: 2.0001 }).dL).toBeCloseTo(-0.109, 2);
  });

  it('beyond the turn table: a gap under 0.5 w holds that column, approximate; a corner block beyond w too', () => {
    const small = bendDeltaL({ kind: 'turn', width: 40, gap: 10, divider: 18 });
    const half = bendDeltaL({ kind: 'turn', width: 40, gap: 20, divider: 18 });
    expect(small.approximate).toBe(true);
    expect(small.dL - half.dL).toBeCloseTo(10, 9); // C_tip held, so ΔL gains the 10 mm of centre line it lost
    const block = bendDeltaL({ kind: 'turn', width: 40, gap: 40, divider: 18, chamfer: 60 });
    expect(block.approximate).toBe(true);
    expect(block.dL).toBeCloseTo(bendDeltaL({ kind: 'turn', width: 40, gap: 40, divider: 18, chamfer: 40 }).dL, 9);
  });

  it('sharp bends: no or a negative chamfer or radius; a bend of no size adds nothing', () => {
    expect(bendDeltaL({ kind: 'corner', width: 40, chamfer: -5 })).toEqual(bendDeltaL({ kind: 'corner', width: 40 }));
    expect(bendDeltaL({ kind: 'turn', width: 40, gap: 40, divider: 18, chamfer: 0 })).toEqual(bendDeltaL({ kind: 'turn', width: 40, gap: 40, divider: 18 }));
    expect(bendDeltaL({ kind: 'elbow', dia: 104.6, angle: 90, radius: -1 })).toEqual(bendDeltaL({ kind: 'elbow', dia: 104.6, angle: 90, radius: 0 }));
    expect(bendDeltaL({ kind: 'corner', width: 0 })).toEqual({ dL: 0, approximate: false });
  });

  it("the plan's worked example: 93.4 cm² × 244 mm as a 40 mm channel folded flatwise", () => {
    const Leff = effectiveLength(244, 9340, 1, 0.732);
    expect(Leff).toBeCloseTo(323.8, 1);
    const cornerB: Bend = { kind: 'corner', width: 40 };
    const turnB: Bend = { kind: 'turn', width: 40, gap: 40, divider: 18 };
    expect(244 + foldedLength([cornerB]).added).toBeCloseTo(261.7, 1);
    expect(244 + foldedLength([turnB]).added).toBeCloseTo(280.5, 1);
    expect(244 + foldedLength([cornerB, turnB]).added).toBeCloseTo(298.2, 1);
    // Uncompensated, Fb would rise by about −ΔL / (2·L_eff).
    expect(-bendDeltaL(cornerB).dL / (2 * Leff)).toBeCloseTo(0.027, 3);
    expect(-bendDeltaL(turnB).dL / (2 * Leff)).toBeCloseTo(0.056, 3);
  });
});
