import { describe, expect, it } from 'vitest';
import { countedStroke, type ModelResult } from './ventModel';
import { jetFormsAt, jetHint, strokeAsSet } from './ventJet';
import { sampleProject } from './sample';
import { feasibleSet } from './solver';
import type { Project } from './types';

/** A model result with the given (Hz, m/s) points. */
const result = (pts: [number, number][]): ModelResult => ({
  points: pts.map(([hz, velocity]) => ({ hz, velocity, response: 1 })),
  peak: { velocity: Math.max(...pts.map((p) => p[1])), hz: 0 },
  f3: 0,
});

describe('vent stroke and jet hint', () => {
  it('stroke L₀ = v / (π·f): 17 m/s at 30 Hz is 180 mm', () => {
    const s = countedStroke(result([[30, 17]]), 1, 0);
    expect(s.stroke).toBeCloseTo((17 / (Math.PI * 30)) * 1000, 9);
    expect(s.stroke).toBeCloseTo(180.4, 1);
  });

  it('stroke is weighted below the corner like the counted velocity', () => {
    const r = result([
      [20, 20],
      [40, 12],
    ]);
    // Unweighted the 20 Hz point has the longest stroke; at 12 dB/oct below 40 Hz it counts a quarter.
    expect(countedStroke(r, 40, 0).hz).toBe(20);
    const w = countedStroke(r, 40, 12);
    expect(w.hz).toBe(40);
    expect(w.stroke).toBeCloseTo((12 / (Math.PI * 40)) * 1000, 9);
  });

  it('jet thresholds: 0.5 × Ø or D_h, π × the short side for flat vents (aspect ≥ 3) and slots', () => {
    expect(jetFormsAt({ section: { kind: 'round', dia: 90 } })).toBeCloseTo(45, 9);
    expect(jetFormsAt({ section: { kind: 'rect', w: 80, h: 80 } })).toBeCloseTo(40, 9);
    expect(jetFormsAt({ section: { kind: 'rect', w: 60, h: 30 } })).toBeCloseTo(20, 9);
    expect(jetFormsAt({ section: { kind: 'rect', w: 30, h: 90 } })).toBeCloseTo(Math.PI * 30, 9);
    expect(jetFormsAt({ section: { kind: 'rect', w: 100, h: 50 }, slot: true })).toBeCloseTo(Math.PI * 50, 9);
  });

  it('the example: the selected vent gives voltages that scale with stroke and area', () => {
    const p = sampleProject();
    const ref = strokeAsSet(p)!;
    expect(ref.inputV).toBeCloseTo(19.748, 3);
    const pl = feasibleSet(p).points[0].vent!;
    const j = jetHint(p, pl)!;
    const stroke = (ref.stroke * p.vent.areaCm2) / pl.areaCm2;
    expect(j.stroke).toBeCloseTo(stroke, 9);
    expect(j.formsV).toBeCloseTo((ref.inputV * jetFormsAt(pl)) / stroke, 9);
    expect(j.reachesV).toBeGreaterThanOrEqual(j.formsV);
    expect(j.surface).toBe(pl.location === 'front' ? 'back panel' : pl.endFaces === 'driver' ? 'driver' : 'front panel');
    // Twice the area: half the stroke, so twice the voltage.
    expect(jetHint(p, { ...pl, areaCm2: 2 * pl.areaCm2 })!.formsV).toBeCloseTo(2 * j.formsV, 9);
  });

  it('a typed VmaxR uses Fb from the linked file; without it there is no hint', () => {
    const p0 = sampleProject();
    const { model: _m, ...vent } = p0.vent;
    const p: Project = {
      ...p0,
      vent: {
        ...vent,
        velocityRef: { vmax: 17, areaCm2: vent.areaCm2, length: vent.length, count: 1, netVolumeL: p0.netVolumeL, inputV: vent.inputV, fileSig: vent.fileSig },
      },
    };
    expect(strokeAsSet(p)!.stroke).toBeCloseTo((17 / (Math.PI * vent.fb!)) * 1000, 9);
    expect(strokeAsSet({ ...p, basis: { ...p.basis!, linked: false } })).toBeNull();
  });
});
