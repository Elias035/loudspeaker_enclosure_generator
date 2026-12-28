import type { Pipe, Project, VentSpec } from './types';
import { rule, ruleOn } from './rules';
import { countedVelocity, simulate } from './ventModel';
import { nearestPipe, pipeArea, pipeLabel, pipesOf } from './pipes';

/**
 * Vent sizes on the tuning curve, with their air velocity at max input and first pipe resonance (shown as hints;
 * fit is the solver's). Definitions and sources: docs/VENT_REQUIREMENTS.md. All lengths mm, areas mm² unless the name says otherwise.
 *
 * VituixCAD's vent model (fits every sample file exactly): Fb ∝ √(S / (Vb · (L + k·D₁))), with S the total area,
 * L the length, D₁ the Ø of one vent and k the end correction (both ends together, in units of D₁). So every vent
 * with the same K = (L + k·D₁) / S has the same Fb in the same box, whatever the count.
 */

/** Speed of sound in air at 20 °C, mm/s. Fixed (not a rule): the tuning curve doesn't depend on it. */
export const SOUND_SPEED = 343_000;

/** VituixCAD's default end correction: flanged end 0.85 r + free end 0.61 r ≈ 0.732 D. */
export const DEFAULT_END_CORRECTION = 0.732;

/** Sizes tried along the tuning curve with Vent size free (log-spaced over the passing range). */
const FREE_SIZES = 5;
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

/** Counts the requirements allow, preferred first (one vent is simpler). A slot is always one vent. */
export const ventCounts = (spec: VentSpec): (1 | 2)[] =>
  spec.shape === 'slot' ? [1] : spec.count === 'auto' ? [1, 2] : [spec.count];

/** Tuning constant K = (L + k·D₁) / S of the vent as set, mm per mm² (0 when the vent has no area). */
export function tuningK(spec: VentSpec): number {
  const S = spec.areaCm2 * 100;
  if (!(S > 0)) return 0;
  return effectiveLength(spec.length, S, refCount(spec), spec.endCorrection) / S;
}

/** Length of `count` vents with total area `areaMm2` that keeps the tuning K, mm. */
export const lengthOnCurve = (K: number, areaMm2: number, count: number, k: number): number =>
  K * areaMm2 - k * diaOf(areaMm2 / count);

/** A velocity and where it is, m/s and Hz. */
export interface VelocityAt {
  velocity: number;
  hz: number;
}

export type VelocityState =
  | { kind: 'none' }
  /** Typed VmaxR applies: the peak velocity of the vent as set at max input, m/s (scaled to the file's current input). */
  | { kind: 'ok'; source: 'typed'; vmax: number }
  /**
   * The app's vent model applies. vmax: the velocity the vent is sized for, the counted one when Vent velocity in
   * band is on, else the peak. All at the file's current input.
   */
  | { kind: 'ok'; source: 'model'; vmax: number; peak: VelocityAt; counted: VelocityAt; f3: number; inBand: boolean; slope: number }
  /** VmaxR was read for another vent or volume. */
  | { kind: 'stale'; why: string };

const same = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

/** Why a velocity read for `r` doesn't apply to the vent as set, if it doesn't. */
function staleWhy(
  r: { areaCm2: number; length: number; count: 1 | 2; netVolumeL: number; fileSig?: string },
  p: Pick<Project, 'vent' | 'netVolumeL'>,
  what: string,
): string | undefined {
  const v = p.vent;
  if (!same(r.areaCm2, v.areaCm2) || !same(r.length, v.length) || r.count !== refCount(v)) {
    return `${what} for ${r.count > 1 ? `${r.count} × ` : ''}${fmt(r.areaCm2 / r.count)} cm², ${fmt(r.length)} mm`;
  }
  if (!same(r.netVolumeL, p.netVolumeL)) return `${what} for ${fmt(r.netVolumeL)} L`;
  if ((r.fileSig ?? '') !== (v.fileSig ?? '')) return `${what} for another version of the .vxe file (driver, Q, filters …)`;
  return undefined;
}

/**
 * The air velocity of the vent as set at max input: from the app's vent model while it matches the vent as set,
 * else from the typed VmaxR while that does. Scaled to the file's current input voltage (the model is linear).
 */
export function velocityState(p: Pick<Project, 'vent' | 'netVolumeL' | 'rules'>): VelocityState {
  const v = p.vent;
  const m = v.model;
  if (m && !staleWhy({ ...m, count: m.ventCount }, p, 'made')) {
    const scale = v.inputV ? v.inputV / m.inputV : 1;
    const out = simulate(m);
    const inBand = ruleOn(p, 'ventVelocityInBand');
    const slope = rule(p, 'ventVelocitySlope');
    const c = countedVelocity(out, out.f3, slope);
    const peak = { velocity: out.peak.velocity * scale, hz: out.peak.hz };
    const counted = { velocity: c.velocity * scale, hz: c.hz };
    return { kind: 'ok', source: 'model', vmax: inBand ? counted.velocity : peak.velocity, peak, counted, f3: out.f3, inBand, slope };
  }
  const r = v.velocityRef;
  if (!r || !(r.vmax > 0)) return { kind: 'none' };
  const why = staleWhy(r, p, 'read');
  if (why) return { kind: 'stale', why };
  // VituixCAD's model is linear: velocity is proportional to the input voltage.
  const scale = r.inputV && v.inputV ? v.inputV / r.inputV : 1;
  return { kind: 'ok', source: 'typed', vmax: r.vmax * scale };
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
  /** Round vents: the standard pipe (its own wall). */
  pipe?: Pipe;
}

export interface VentSizing {
  /** How sizes are chosen: as asked, except that 'free' falls back to 'fixed' when it can't run. */
  mode: 'fixed' | 'free';
  velocity: VelocityState;
  /** The vent as set (VituixCAD's), with its velocity and resonance. */
  asSet: VentSize;
  /** Free: the area range from the max air velocity to the ideal one (rules), cm² (lo ≤ hi). */
  range?: { lo: number; hi: number };
  /** Sizes for the solver, preferred (largest, slowest) first. */
  sizes: VentSize[];
  /** Why no size can be tried. Empty when some can. */
  issues: string[];
  /** Why a free size fell back to the vent as set, when it did. */
  notes: string[];
  /** Round, as set: the standard pipe built in place of the area as set, when that isn't a pipe's. */
  pipeNote?: string;
}

const fmt = (v: number, digits = 1) => String(Number(v.toFixed(digits)));

/** How high an air velocity is (the guide in docs/VENT_REQUIREMENTS.md, fixed levels), and how much to worry about it. */
export function velocityUse(v: number): { label: string; tone: 'ok' | 'mild' | 'caution' | 'warn' | 'bad' } {
  if (v <= 20 + EPS) return { label: 'low', tone: 'ok' };
  if (v <= 25 + EPS) return { label: 'medium', tone: 'mild' };
  if (v <= 30 + EPS) return { label: 'medium-high', tone: 'caution' };
  if (v <= 40 + EPS) return { label: 'high', tone: 'warn' };
  return { label: 'extreme', tone: 'bad' };
}

/** The vent sizes the solver may build. */
export function ventSizing(p: Project): VentSizing {
  const spec = p.vent;
  const k = spec.endCorrection;
  const K = tuningK(spec);
  const Sref = spec.areaCm2 * 100;
  const vel = velocityState(p);
  const vAt = (S: number) => (vel.kind === 'ok' ? (vel.vmax * Sref) / S : undefined);
  const counts = ventCounts(spec);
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

  const round = spec.shape === 'round';
  const pipes = round ? pipesOf(p) : [];
  if (round && pipes.length === 0) {
    out.issues.push('No standard pipes for a round vent: add some (Rules, standard pipes).');
    return out;
  }

  const fixed = (): VentSizing => {
    if (round) {
      // The standard pipe nearest the area as set, for every allowed count, with its length on the curve (same Fb).
      const sizes = counts
        .map((count) => {
          const pipe = nearestPipe(pipes, Sref / count)!;
          return ventSizeAt(p, (count * pipeArea(pipe)) / 100, count, pipe);
        })
        .filter((s) => s.length > 0);
      if (sizes.length === 0) out.issues.push('The standard pipe nearest the vent as set would have no positive length.');
      const others = sizes.filter((s) => Math.abs(s.areaCm2 / spec.areaCm2 - 1) > 0.005);
      const pipeNote = `Round vents are standard pipes: ${others.map((s) => `${s.count > 1 ? '2 × ' : ''}${pipeLabel(s.pipe!)} (${fmt(s.areaCm2)} cm², ${fmt(s.length, 0)} mm)`).join(' or ')} instead of ${fmt(spec.areaCm2)} cm², with the same Fb.`;
      return { ...out, mode: 'fixed', sizes, ...(others.length ? { pipeNote } : {}) };
    }
    // As set: the given total area for every allowed count, each with its length on the curve (same Fb).
    const sizes = counts
      .map((count) => ({ ...asSet, count, length: lengthFor(Sref, count) }))
      .filter((s) => s.length > 0);
    if (sizes.length === 0) out.issues.push('The vent as set has no positive length.');
    return { ...out, mode: 'fixed', sizes };
  };

  if (spec.sizing !== 'free') return fixed();
  if (vel.kind !== 'ok') {
    out.notes.push(
      vel.kind === 'stale'
        ? `A free size needs VmaxR for the vent as set (the one entered was ${vel.why}).`
        : 'A free size needs VmaxR from VituixCAD.',
    );
    return fixed();
  }

  // Velocity: v = vmax · Sref / S. The max velocity sets the smallest vent; below the ideal velocity a larger vent
  // gains nothing (it is only longer and resonates lower), so the ideal sets the largest.
  const sLo = (vel.vmax * Sref) / rule(p, 'ventVelocityMax');
  const hi = Math.max((vel.vmax * Sref) / rule(p, 'ventVelocityIdeal'), sLo);
  const sizes: VentSize[] = [];
  if (round) {
    // Every standard pipe in the range, and the next one above it (slower than the ideal).
    for (const count of counts) {
      const areas = pipes.map((pipe) => ({ pipe, S: count * pipeArea(pipe) }));
      const above = areas.find((a) => a.S > hi * (1 + 1e-9));
      for (const { pipe, S } of areas) {
        if (S < sLo * (1 - 1e-9) || (S > hi * (1 + 1e-9) && pipe !== above?.pipe)) continue;
        const s = ventSizeAt(p, S / 100, count, pipe);
        if (s.length > 0) sizes.push(s);
      }
    }
    sizes.sort((a, b) => b.areaCm2 - a.areaCm2);
    if (sizes.length === 0) out.issues.push(`No standard pipe between ${fmt(sLo / 100)} and ${fmt(hi / 100)} cm². Add pipes (Rules, standard pipes), or change the air velocity rules.`);
  } else {
    const n = hi / sLo < 1.01 ? 1 : FREE_SIZES;
    const areas = Array.from({ length: n }, (_, i) => (n === 1 ? hi : hi * Math.pow(sLo / hi, i / (n - 1))));
    for (const S of areas) {
      for (const count of counts) {
        const s = ventSizeAt(p, S / 100, count);
        if (s.length > 0) sizes.push(s);
      }
    }
  }
  if (sizes.length === 0 && out.issues.length === 0) out.issues.push('No vent with this tuning has a positive length.');
  return { ...out, mode: 'free', range: { lo: sLo / 100, hi: hi / 100 }, sizes };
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
    ...(pipe ? { pipe } : {}),
  };
}
