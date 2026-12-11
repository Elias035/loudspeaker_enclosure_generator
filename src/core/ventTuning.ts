import type { Pipe, Project, VentSpec } from './types';
import { rule } from './rules';
import { PIPES, pipeArea } from './pipes';

/**
 * Vent requirements: air velocity at max input, first pipe resonance, and (in the solver) fit. Definitions and
 * sources: docs/VENT_REQUIREMENTS.md. All lengths mm, areas mm² unless the name says otherwise.
 *
 * VituixCAD's vent model (fits every sample file exactly): Fb ∝ √(S / (Vb · (L + k·D₁))), with S the total area,
 * L the length, D₁ the Ø of one vent and k the end correction (both ends together, in units of D₁). So every vent
 * with the same K = (L + k·D₁) / S has the same Fb in the same box, whatever the count.
 */

/** Speed of sound in air at 20 °C, mm/s. Fixed (not a rule): the tuning curve doesn't depend on it. */
export const SOUND_SPEED = 343_000;

/** VituixCAD's default end correction: flanged end 0.85 r + free end 0.61 r ≈ 0.732 D. */
export const DEFAULT_END_CORRECTION = 0.732;

/** Sizes tried along the tuning curve in auto mode (log-spaced over the passing range). */
const AUTO_SIZES = 5;
const EPS = 1e-9;

/** Ø of a round airway with area `areaMm2`. */
const diaOf = (areaMm2: number): number => Math.sqrt((4 * areaMm2) / Math.PI);

/** Effective acoustic length L + k·D₁ of `count` vents with total area `areaMm2`, mm. */
export const effectiveLength = (length: number, areaMm2: number, count: number, k: number): number =>
  length + k * diaOf(areaMm2 / count);

/** First resonance of a tube open at both ends: half a wavelength over the effective length, Hz. */
export const pipeResonance = (effLength: number): number => SOUND_SPEED / (2 * effLength);

/** Count of the vent as set: the linked file's; manual: the count when it is 1 or 2, else one vent. */
export const refCount = (spec: VentSpec): 1 | 2 => spec.refCount ?? (spec.count === 'auto' ? 1 : spec.count);

/** Largest physical length that keeps f₁ ≥ `minHz` for `count` vents with total area `areaMm2`, mm. */
export const maxLengthFor = (minHz: number, areaMm2: number, count: number, k: number): number =>
  SOUND_SPEED / (2 * minHz) - k * diaOf(areaMm2 / count);

/** Tuning constant K = (L + k·D₁) / S of the vent as set, mm per mm² (0 when the vent has no area). */
export function tuningK(spec: VentSpec): number {
  const S = spec.areaCm2 * 100;
  if (!(S > 0)) return 0;
  return effectiveLength(spec.length, S, refCount(spec), spec.endCorrection) / S;
}

/** Length of `count` vents with total area `areaMm2` that keeps the tuning K, mm. */
export const lengthOnCurve = (K: number, areaMm2: number, count: number, k: number): number =>
  K * areaMm2 - k * diaOf(areaMm2 / count);

export type VelocityState =
  | { kind: 'none' }
  /** VmaxR applies: the peak velocity of the vent as set at max input, m/s (scaled to the file's current input). */
  | { kind: 'ok'; vmax: number }
  /** VmaxR was read for another vent or volume. */
  | { kind: 'stale'; why: string };

const same = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

/** Whether the entered VmaxR still applies to the vent as set, and its value at the current input voltage. */
export function velocityState(p: Pick<Project, 'vent' | 'netVolumeL'>): VelocityState {
  const v = p.vent;
  const r = v.velocityRef;
  if (!r || !(r.vmax > 0)) return { kind: 'none' };
  if (!same(r.areaCm2, v.areaCm2) || !same(r.length, v.length) || r.count !== refCount(v)) {
    return { kind: 'stale', why: `read for ${r.count > 1 ? `${r.count} × ` : ''}${fmt(r.areaCm2 / r.count)} cm², ${fmt(r.length)} mm` };
  }
  if (!same(r.netVolumeL, p.netVolumeL)) return { kind: 'stale', why: `read for ${fmt(r.netVolumeL)} L` };
  if ((r.fileSig ?? '') !== (v.fileSig ?? '')) return { kind: 'stale', why: 'read for another version of the .vxe file (driver, Q, filters …)' };
  // VituixCAD's model is linear: velocity is proportional to the input voltage.
  const scale = r.inputV && v.inputV ? v.inputV / r.inputV : 1;
  return { kind: 'ok', vmax: r.vmax * scale };
}

/** One vent size to try: `count` vents, `areaCm2` in total. */
export interface VentSize {
  areaCm2: number;
  count: 1 | 2;
  /** Physical length, mm. */
  length: number;
  resonanceHz: number;
  /** Peak air velocity at max input, m/s (when VmaxR is known). */
  velocity?: number;
  /** Only this shape (Snap Ø: pipes are round, the other sizes rectangular). Empty: any. */
  shape?: 'round' | 'rect';
  /** A standard pipe (round, its own wall). */
  pipe?: Pipe;
}

export interface VentSizing {
  /** How sizes are chosen: as asked, except that 'auto' falls back to 'fixed' when it can't run. */
  mode: 'fixed' | 'auto';
  velocity: VelocityState;
  /** The vent as set (VituixCAD's), with its velocity and resonance. */
  asSet: VentSize;
  /** Auto: the area range that meets both requirements, cm² (lo ≤ hi), when there is one. */
  range?: { lo: number; hi: number };
  /** Sizes for the solver, preferred (largest, slowest) first, each meeting the velocity and resonance requirements. */
  sizes: VentSize[];
  /** Why no size can be tried. Empty when some can. */
  issues: string[];
  /** Why auto sizing fell back to the vent as set, when it did. */
  notes: string[];
}

const fmt = (v: number, digits = 1) => String(Number(v.toFixed(digits)));

/** Which requirement a size breaks, or null. The resonance limit is a bound on the length. */
export function sizeFailure(p: Project, s: VentSize): string | null {
  const { maxVelocity, minResonance, endCorrection } = p.vent;
  if (maxVelocity && s.velocity !== undefined && s.velocity > maxVelocity + EPS)
    return `air velocity ${fmt(s.velocity)} m/s, max ${fmt(maxVelocity)} m/s`;
  if (minResonance && s.resonanceHz < minResonance - EPS) {
    const max = maxLengthFor(minResonance, s.areaCm2 * 100, s.count, endCorrection);
    return `length ${fmt(s.length, 0)} mm, max ${fmt(max, 0)} mm for a resonance ≥ ${fmt(minResonance, 0)} Hz (f₁ ${fmt(s.resonanceHz, 0)} Hz)`;
  }
  return null;
}

/** The vent sizes the solver may build, and what the requirements say about them. */
export function ventSizing(p: Project): VentSizing {
  const spec = p.vent;
  const k = spec.endCorrection;
  const K = tuningK(spec);
  const Sref = spec.areaCm2 * 100;
  const vel = velocityState(p);
  const vAt = (S: number) => (vel.kind === 'ok' ? (vel.vmax * Sref) / S : undefined);
  const counts: (1 | 2)[] = spec.count === 'auto' ? [1, 2] : [spec.count];
  const asSetCount = refCount(spec);
  // On the tuning curve the length depends on the count; the count as set keeps its own length exactly.
  const lengthFor = (S: number, count: 1 | 2) => (count === asSetCount && same(S, Sref) ? spec.length : lengthOnCurve(K, S, count, k));
  const asSet: VentSize = {
    areaCm2: spec.areaCm2,
    count: asSetCount,
    length: spec.length,
    resonanceHz: K > 0 ? pipeResonance(K * Sref) : Infinity,
    velocity: vAt(Sref),
  };
  const out: VentSizing = { mode: 'fixed', velocity: vel, asSet, sizes: [], issues: [], notes: [] };
  if (!(Sref > 0)) {
    out.issues.push('Vent area must be positive.');
    return out;
  }

  const fixed = (): VentSizing => {
    // As set: the given total area for every allowed count, each with its length on the curve (same Fb).
    const sizes = counts
      .map((count) => ({ ...asSet, count, length: lengthFor(Sref, count) }))
      .filter((s) => s.length > 0);
    const passing = sizes.filter((s) => !sizeFailure(p, s));
    if (passing.length === 0) {
      out.issues.push(`Vent as set: ${sizeFailure(p, sizes[0])}.${spec.sizing === 'fixed' ? ' Vent size auto may find one that passes.' : ''}`);
    }
    return { ...out, mode: 'fixed', sizes: passing };
  };

  if (spec.sizing !== 'auto') return fixed();
  if (vel.kind !== 'ok') {
    out.notes.push(
      vel.kind === 'stale'
        ? `Auto size needs VmaxR for the vent as set (the one entered was ${vel.why}).`
        : 'Auto size needs VmaxR from VituixCAD.',
    );
    return fixed();
  }
  if (!spec.maxVelocity) {
    out.notes.push('Auto size needs a max air velocity.');
    return fixed();
  }

  // Velocity: v = vmax · Sref / S, so S ≥ vmax · Sref / max. Below the ideal velocity a larger vent gains nothing.
  // Resonance: on the curve L + k·D₁ = K·S, so f₁ = c / (2·K·S) ≥ min ⇔ S ≤ c / (2·K·min).
  const sLo = (vel.vmax * Sref) / spec.maxVelocity;
  const sIdeal = (vel.vmax * Sref) / rule(p, 'ventVelocityIdeal');
  const sRes = spec.minResonance ? SOUND_SPEED / (2 * K * spec.minResonance) : Infinity;
  const hi = Math.min(Math.max(sIdeal, sLo), sRes);
  if (hi < sLo * (1 - 1e-9)) {
    out.mode = 'auto';
    out.issues.push(
      `No vent with this tuning meets both requirements: the air velocity needs ≥ ${fmt(sLo / 100)} cm², ` +
        `the resonance allows ≤ ${fmt(sRes / 100)} cm².`,
    );
    return out;
  }
  // Snap Ø: round vents are standard pipes only; the log-spaced sizes are then rectangular only.
  const snap = !!spec.snapRound && spec.shape !== 'rect';
  const sizes: VentSize[] = [];
  if (!snap || spec.shape !== 'round') {
    const n = hi / sLo < 1.01 ? 1 : AUTO_SIZES;
    const areas = Array.from({ length: n }, (_, i) => (n === 1 ? hi : hi * Math.pow(sLo / hi, i / (n - 1))));
    for (const S of areas) {
      for (const count of counts) {
        const s = ventSizeAt(p, S / 100, count);
        if (s.length > 0) sizes.push(snap ? { ...s, shape: 'rect' } : s);
      }
    }
  }
  if (snap) {
    for (const count of counts) {
      // Every pipe in the range, and the next one above it (slower than the ideal) when the resonance allows it.
      const areas = PIPES.map((pipe) => ({ pipe, S: count * pipeArea(pipe) }));
      const above = areas.find((a) => a.S > hi * (1 + 1e-9) && a.S <= sRes * (1 + 1e-9));
      for (const { pipe, S } of areas) {
        if (S < sLo * (1 - 1e-9) || (S > hi * (1 + 1e-9) && pipe !== above?.pipe)) continue;
        const s = ventSizeAt(p, S / 100, count, pipe);
        if (s.length > 0) sizes.push(s);
      }
    }
    sizes.sort((a, b) => b.areaCm2 - a.areaCm2);
    if (spec.shape === 'round' && sizes.length === 0) {
      out.issues.push(`No standard pipe between ${fmt(sLo / 100)} and ${fmt(hi / 100)} cm² (Snap Ø). Turn Snap Ø off, or allow rectangular vents.`);
    }
  }
  if (sizes.length === 0 && out.issues.length === 0) out.issues.push('No vent with this tuning has a positive length.');
  return { ...out, mode: 'auto', range: { lo: sLo / 100, hi: hi / 100 }, sizes };
}

/**
 * The vent of `count` tubes with total area `areaCm2` on the tuning curve (same Fb as the vent as set): its length,
 * f₁ and air velocity. The count as set at the area as set keeps its own length exactly.
 */
export function ventSizeAt(p: Project, areaCm2: number, count: 1 | 2, pipe?: Pipe): VentSize {
  const spec = p.vent;
  const k = spec.endCorrection;
  const K = tuningK(spec);
  const Sref = spec.areaCm2 * 100;
  const S = areaCm2 * 100;
  const vel = velocityState(p);
  const length = count === refCount(spec) && same(S, Sref) ? spec.length : lengthOnCurve(K, S, count, k);
  return {
    areaCm2,
    count,
    length,
    resonanceHz: K > 0 ? pipeResonance(K * S) : Infinity,
    velocity: vel.kind === 'ok' ? (vel.vmax * Sref) / S : undefined,
    ...(pipe ? { shape: 'round' as const, pipe } : {}),
  };
}
