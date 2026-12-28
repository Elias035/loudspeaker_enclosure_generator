import { describe, expect, it } from 'vitest';
import { effectiveLength, lengthOnCurve, pipeResonance, tuningK, velocityState, velocityUse, ventSizing, SOUND_SPEED } from './ventTuning';
import { sampleProject } from './sample';
import { feasibleSet } from './solver';
import { applyVxe, parseVxe, ventModelFor } from './vxeFile';
import { parseDriverDb } from './driverDb';
import type { Project, VentSpec } from './types';

const files = import.meta.glob<string>('./testdata/vxe/*.vxe', { query: '?raw', import: 'default', eager: true });
const read = (name: string) => Object.entries(files).find(([k]) => k.endsWith(`/${name}.vxe`))![1];

/** VituixCAD's default vent: 1 × 64 cm², 156 mm, k 0.732, 90 L (as in the sample files). */
const base = (vent: Partial<VentSpec> = {}): Project => {
  const p = sampleProject();
  const { velocityRef: _v, inputV: _i, model: _m, fileSig: _s, ...plain } = p.vent;
  return {
    ...p,
    netVolumeL: 90,
    vent: { ...plain, areaCm2: 64, length: 156, count: 1, endCorrection: 0.732, sizing: 'fixed', ...vent },
  };
};
const D64 = Math.sqrt((4 * 6400) / Math.PI);
const ref = (vmax: number, extra = {}) => ({ velocityRef: { vmax, areaCm2: 64, length: 156, count: 1 as const, netVolumeL: 90, ...extra } });

const MODEL_DIR = './testdata/vxe-model/';
const modelFiles = import.meta.glob<string>(['./testdata/vxe-model/Dayton Audio RSS265HF-4 Bass reflex.vxe', './testdata/vxe-model/VituixCAD_Drivers.txt'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** RSS265HF-4 ×2 (VmaxR 40.7 m/s at 21.5 Hz, f3 25.9 Hz) with the app's vent model, as App sets it when linked. */
function modelled(): Project {
  const v = parseVxe(modelFiles[`${MODEL_DIR}Dayton Audio RSS265HF-4 Bass reflex.vxe`]);
  const r = ventModelFor(v, parseDriverDb(modelFiles[`${MODEL_DIR}VituixCAD_Drivers.txt`]));
  if (!('model' in r)) throw new Error(r.why);
  const p = applyVxe(base(), v, true);
  return { ...p, vent: { ...p.vent, model: r.model } };
}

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
    expect(velocityState(base(ref(25.1)))).toEqual({ kind: 'ok', source: 'typed', vmax: 25.1 });
    expect(velocityState(base({ ...ref(25.1), areaCm2: 70 })).kind).toBe('stale');
    expect(velocityState(base({ ...ref(25.1), length: 160 })).kind).toBe('stale');
    expect(velocityState({ ...base(ref(25.1)), netVolumeL: 80 }).kind).toBe('stale');
  });

  it('scales with the input voltage (VituixCAD: 2.83 V → 2.5 m/s, 27.928 V → 25.1 m/s)', () => {
    const s = velocityState(base({ ...ref(2.5, { inputV: 2.83 }), inputV: 27.928 }));
    expect(s.kind).toBe('ok');
    expect((s as { vmax: number }).vmax).toBeCloseTo(25.1, 0);
  });

  it('the vent model takes the place of VmaxR, counting velocity below f3 less (rule on by default)', () => {
    const p = modelled();
    const s = velocityState(p);
    if (s.kind !== 'ok' || s.source !== 'model') throw new Error(`not from the model: ${JSON.stringify(s)}`);
    expect(s.peak.velocity).toBeCloseTo(40.7, 0);
    expect(s.peak.hz).toBeLessThan(s.f3);
    expect(s.vmax).toBe(s.counted.velocity);
    expect(s.counted.velocity).toBeLessThan(s.peak.velocity * 0.95);
    expect(s.counted.hz).toBeGreaterThan(s.peak.hz);
    // Off: the peak, as VituixCAD. Slope 0: everything counts fully.
    expect(velocityState({ ...p, rules: { ventVelocityInBand: 0 } })).toMatchObject({ vmax: s.peak.velocity, inBand: false });
    expect((velocityState({ ...p, rules: { ventVelocitySlope: 0 } }) as { vmax: number }).vmax).toBeCloseTo(s.peak.velocity, 9);
  });

  it('the vent model scales with the input voltage and stops applying when the vent or volume changes', () => {
    const p = modelled();
    const s = velocityState(p) as { vmax: number };
    const half = velocityState({ ...p, vent: { ...p.vent, inputV: p.vent.inputV! / 2 } }) as { vmax: number };
    expect(half.vmax).toBeCloseTo(s.vmax / 2, 9);
    expect(velocityState({ ...p, netVolumeL: p.netVolumeL + 1 }).kind).toBe('none');
    expect(velocityState({ ...p, vent: { ...p.vent, length: p.vent.length + 1 } }).kind).toBe('none');
    // A typed VmaxR for the vent as set is used then.
    const typed = { ...p, netVolumeL: 90, vent: { ...p.vent, ...ref(25.1, { areaCm2: p.vent.areaCm2, length: p.vent.length, fileSig: p.vent.fileSig, inputV: p.vent.inputV }) } };
    expect(velocityState(typed)).toMatchObject({ kind: 'ok', source: 'typed', vmax: 25.1 });
  });

  it('a free vent size uses the counted velocity', () => {
    const p = modelled();
    const on = ventSizing({ ...p, vent: { ...p.vent, sizing: 'free' } });
    const off = ventSizing({ ...p, vent: { ...p.vent, sizing: 'free' }, rules: { ventVelocityInBand: 0 } });
    expect(on.range!.lo).toBeLessThan(off.range!.lo);
  });

  it('.vxe sets the end correction and the input voltage', () => {
    const p = applyVxe(base(), parseVxe(read('Bass reflex - End correction 0.85')));
    expect(p.vent.endCorrection).toBe(0.85);
    expect(p.vent.inputV).toBe(2.83);
  });
});

describe('vent sizing', () => {
  it('fixed: the vent as set, whatever its velocity', () => {
    const ok = ventSizing(base(ref(25.1)));
    expect(ok.mode).toBe('fixed');
    expect(ok.sizes).toHaveLength(1);
    expect(ok.sizes[0].velocity).toBeCloseTo(25.1, 9);
    expect(ok.issues).toEqual([]);
  });

  it('auto: from the max air velocity to the ideal one (rules), same tuning, largest first', () => {
    const p = base({ ...ref(25.1), sizing: 'free' });
    const s = ventSizing(p);
    const K = tuningK(p.vent);
    expect(s.mode).toBe('free');
    expect(s.range!.lo).toBeCloseTo((25.1 * 64) / 40, 9);
    expect(s.range!.hi).toBeCloseTo((25.1 * 64) / 17.2, 9);
    expect(s.sizes.length).toBe(5);
    for (const z of s.sizes) expect(effectiveLength(z.length, z.areaCm2 * 100, z.count, 0.732) / (z.areaCm2 * 100)).toBeCloseTo(K, 12);
    expect(s.sizes[0].velocity).toBeCloseTo(17.2, 9);
    expect(s.sizes[4].velocity).toBeCloseTo(40, 9);
    const custom = ventSizing({ ...p, rules: { ventVelocityMax: 20 } });
    expect(custom.range!.lo).toBeCloseTo((25.1 * 64) / 20, 9);
  });

  it('velocity hints: how high each velocity is', () => {
    expect([10, 20, 25, 27, 30, 35, 40, 45].map((v) => velocityUse(v).label)).toEqual(
      ['low', 'low', 'medium', 'medium-high', 'medium-high', 'high', 'high', 'extreme'],
    );
    expect(velocityUse(22).tone).toBe('mild');
    expect(velocityUse(27).tone).toBe('caution');
    expect(velocityUse(45).tone).toBe('bad');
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

  it('auto falls back to the vent as set without VmaxR', () => {
    const noRef = ventSizing(base({ sizing: 'free' }));
    expect(noRef.mode).toBe('fixed');
    expect(noRef.notes[0]).toMatch(/needs VmaxR/);
  });

  it('auto in the solver: every design is on the velocity range', () => {
    const p = base({ ...ref(25.1), sizing: 'free' });
    const res = feasibleSet(p);
    expect(res.points.length).toBeGreaterThan(0);
    for (const pt of res.points) {
      expect(pt.vent!.velocity!).toBeLessThanOrEqual(40 + 1e-9);
      expect(pt.vent!.velocity!).toBeGreaterThanOrEqual(17.2 - 1e-9);
    }
  });
});
