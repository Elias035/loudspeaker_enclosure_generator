import { describe, expect, it } from 'vitest';
import { effectiveLength, lengthOnCurve, pipeResonance, tuningK, velocityState, ventSizing, SOUND_SPEED } from './ventTuning';
import { sampleProject } from './sample';
import { feasibleSet } from './solver';
import { applyVxe, parseVxe } from './vxeFile';
import type { Project, VentSpec } from './types';

const files = import.meta.glob<string>('../../samples/VituixCAD/vxe_files/*.vxe', { query: '?raw', import: 'default', eager: true });
const read = (name: string) => Object.entries(files).find(([k]) => k.endsWith(`/${name}.vxe`))![1];

/** VituixCAD's default vent: 1 × 64 cm², 156 mm, k 0.732, 90 L (as in the sample files). */
const base = (vent: Partial<VentSpec> = {}): Project => {
  const p = sampleProject();
  const { maxVelocity: _m, minResonance: _r, velocityRef: _v, inputV: _i, ...plain } = p.vent;
  return {
    ...p,
    netVolumeL: 90,
    vent: { ...plain, areaCm2: 64, length: 156, count: 1, endCorrection: 0.732, sizing: 'fixed', ...vent },
  };
};
const D64 = Math.sqrt((4 * 6400) / Math.PI);
const ref = (vmax: number, extra = {}) => ({ velocityRef: { vmax, areaCm2: 64, length: 156, count: 1 as const, netVolumeL: 90, ...extra } });

describe('tuning curve', () => {
  it("2 × 64 cm² vents with VituixCAD's Fb of 1 × 64 cm², 156 mm: 378.08 mm (sample file)", () => {
    const K = tuningK(base().vent);
    expect(K).toBeCloseTo((156 + 0.732 * D64) / 6400, 12);
    const want = Number(/<txtVentRLen>([\d.]+)</.exec(read('Bass reflex - Fb locked to default - 2 vents'))![1]) * 10;
    expect(lengthOnCurve(K, 12800, 2, 0.732)).toBeCloseTo(want, 6);
  });

  it('first pipe resonance: half a wavelength over L + k·D', () => {
    const eff = effectiveLength(156, 6400, 1, 0.732);
    expect(eff).toBeCloseTo(156 + 0.732 * D64, 9);
    expect(pipeResonance(eff)).toBeCloseTo(SOUND_SPEED / (2 * eff), 9);
    expect(pipeResonance(eff)).toBeCloseTo(772.25, 1);
  });
});

describe('air velocity', () => {
  it('VmaxR applies only to the vent and volume it was read for', () => {
    expect(velocityState(base()).kind).toBe('none');
    expect(velocityState(base(ref(25.1)))).toEqual({ kind: 'ok', vmax: 25.1 });
    expect(velocityState(base({ ...ref(25.1), areaCm2: 70 })).kind).toBe('stale');
    expect(velocityState(base({ ...ref(25.1), length: 160 })).kind).toBe('stale');
    expect(velocityState({ ...base(ref(25.1)), netVolumeL: 80 }).kind).toBe('stale');
  });

  it('scales with the input voltage (VituixCAD: 2.83 V → 2.5 m/s, 27.928 V → 25.1 m/s)', () => {
    const s = velocityState(base({ ...ref(2.5, { inputV: 2.83 }), inputV: 27.928 }));
    expect(s.kind).toBe('ok');
    expect((s as { vmax: number }).vmax).toBeCloseTo(25.1, 0);
  });

  it('.vxe sets the end correction and the input voltage', () => {
    const p = applyVxe(base(), parseVxe(read('Bass reflex - End correction 0.85')));
    expect(p.vent.endCorrection).toBe(0.85);
    expect(p.vent.inputV).toBe(2.83);
  });
});

describe('vent sizing', () => {
  it('fixed: the vent as set, blocked when it breaks a requirement', () => {
    const ok = ventSizing(base(ref(25.1)));
    expect(ok.mode).toBe('fixed');
    expect(ok.sizes).toHaveLength(1);
    expect(ok.sizes[0].velocity).toBeCloseTo(25.1, 9);
    const slow = ventSizing(base({ ...ref(25.1), maxVelocity: 20 }));
    expect(slow.sizes).toHaveLength(0);
    expect(slow.issues[0]).toMatch(/air velocity 25.1 m\/s, max 20 m\/s/);
    const res = ventSizing(base({ minResonance: 800 }));
    // The resonance limit bounds the length: L + k·Ø ≤ c / (2 · 800 Hz).
    expect(res.issues[0]).toMatch(/length 156 mm, max 148 mm for a resonance ≥ 800 Hz \(f₁ 772 Hz\)/);
  });

  it('auto: every size has the same tuning and meets both requirements, largest first', () => {
    const p = base({ ...ref(25.1), sizing: 'auto', maxVelocity: 20, minResonance: 550 });
    const s = ventSizing(p);
    const K = tuningK(p.vent);
    expect(s.mode).toBe('auto');
    expect(s.range!.lo).toBeCloseTo((25.1 * 64) / 20, 9);
    expect(s.range!.hi).toBeCloseTo(SOUND_SPEED / (2 * K * 550) / 100, 9);
    expect(s.sizes.length).toBe(5);
    for (const z of s.sizes) {
      expect(effectiveLength(z.length, z.areaCm2 * 100, z.count, 0.732) / (z.areaCm2 * 100)).toBeCloseTo(K, 12);
      expect(z.velocity!).toBeLessThanOrEqual(20 + 1e-9);
      expect(z.resonanceHz).toBeGreaterThanOrEqual(550 - 1e-9);
    }
    expect(s.sizes[0].areaCm2).toBeGreaterThan(s.sizes[4].areaCm2);
  });

  it("auto: without a resonance limit the search stops at the ideal velocity (rule, VituixCAD's 17.2 m/s)", () => {
    const s = ventSizing(base({ ...ref(25.1), sizing: 'auto', maxVelocity: 20 }));
    expect(s.range!.hi).toBeCloseTo((25.1 * 64) / 17.2, 9);
    expect(s.sizes[0].velocity).toBeCloseTo(17.2, 9);
  });

  it('count auto: both counts at the same area share f₁ and velocity; the count as set keeps its length', () => {
    const s = ventSizing(base({ ...ref(25.1), count: 'auto', refCount: 1 }));
    expect(s.sizes.map((z) => z.count)).toEqual([1, 2]);
    expect(s.sizes[0].length).toBe(156);
    expect(s.sizes[1].length).toBeCloseTo(lengthOnCurve(tuningK(base().vent), 6400, 2, 0.732), 9);
    expect(s.sizes[1].resonanceHz).toBeCloseTo(s.sizes[0].resonanceHz, 9);
    expect(s.sizes[1].velocity).toBeCloseTo(25.1, 9);
  });

  it('a linked 2-vent file and a 1-vent file of the same tuning give the same choices', () => {
    const one = applyVxe(base({ count: 'auto' }), parseVxe(read('Bass reflex - all default')));
    const two = applyVxe(base({ count: 'auto' }), parseVxe(read('Bass reflex - Fb locked to default - 2 vents')));
    expect(two.vent.refCount).toBe(2);
    // Same tuning constant K, so each project's other count lands on the other's curve.
    const Ka = tuningK(one.vent);
    const Kb = tuningK(two.vent);
    expect(Kb).toBeCloseTo(Ka, 12);
    const a = ventSizing(one).sizes; // 64 cm² in total: 1 vent (156 mm as set), 2 vents
    const b = ventSizing(two).sizes; // 128 cm² in total: 1 vent, 2 vents (378.08 mm as set)
    expect(a.map((z) => z.count)).toEqual([1, 2]);
    expect(a[0].length).toBe(156);
    expect(a[1].length).toBeCloseTo(lengthOnCurve(Kb, 6400, 2, 0.732), 6);
    expect(b[0].length).toBeCloseTo(lengthOnCurve(Ka, 12800, 1, 0.732), 6);
    expect(b[1].length).toBeCloseTo(378.078, 2);
  });

  it('auto: says why when no size meets both, and falls back without VmaxR', () => {
    const none = ventSizing(base({ ...ref(25.1), sizing: 'auto', maxVelocity: 20, minResonance: 700 }));
    expect(none.sizes).toHaveLength(0);
    expect(none.issues[0]).toMatch(/velocity needs ≥ 80.3 cm², the resonance allows ≤/);
    const noRef = ventSizing(base({ sizing: 'auto', maxVelocity: 20 }));
    expect(noRef.mode).toBe('fixed');
    expect(noRef.notes[0]).toMatch(/needs VmaxR/);
  });

  it('auto in the solver: every design meets both requirements', () => {
    const p = base({ ...ref(25.1), sizing: 'auto', maxVelocity: 20, minResonance: 500 });
    const res = feasibleSet(p);
    expect(res.points.length).toBeGreaterThan(0);
    for (const pt of res.points) {
      expect(pt.vent!.velocity!).toBeLessThanOrEqual(20 + 1e-9);
      expect(pt.vent!.resonanceHz).toBeGreaterThanOrEqual(500 - 1e-9);
    }
  });
});
