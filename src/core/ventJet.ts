import type { Project, VentPlacement } from './types';
import { velocityState } from './ventTuning';
import { countedStroke, simulate } from './ventModel';

/**
 * Jet at the vent's inner end (information only: it never rejects a vent or changes the solver's choice). The air in
 * the vent oscillates; the slug pushed out per half-cycle travels the stroke L₀ = 2ξ = v / (π·f). From the jet
 * formation criterion of Holman et al. (AIAA J. 43(10), 2005), L₀ / (π·d) > K, a jet forms when
 * - round vents, and rectangular vents with aspect < 3: L₀ > 0.50 · d, d = Ø (round) or D_h (K = 0.16);
 * - rectangular vents with aspect ≥ 3, and slots: L₀ > π · w, w = the short side (K = 1: the onset);
 * and it reaches the surface in front of the inner end when L₀ > the free space there. An unverified estimate: see
 * docs/VENT_REQUIREMENTS.md.
 */

/** Largest stroke of the vent as set at the set input, mm, and that input, V; null when it can't be known. */
export function strokeAsSet(p: Project): { stroke: number; inputV: number } | null {
  const vs = velocityState(p);
  if (vs.kind !== 'ok') return null;
  const v = p.vent;
  if (vs.source === 'model') {
    // Weighted in band like the velocity that sizes the vent (w = 1 with the rule off).
    const m = v.model!;
    const out = simulate(m);
    const s = countedStroke(out, out.f3, vs.inBand ? vs.slope : 0);
    const scale = v.inputV ? v.inputV / m.inputV : 1;
    return { stroke: s.stroke * scale, inputV: v.inputV ?? m.inputV };
  }
  // A typed VmaxR has no frequency: take it at Fb, when a linked file gives Fb.
  const fb = p.basis?.linked ? v.fb : undefined;
  if (!fb || !v.inputV) return null;
  return { stroke: (vs.vmax / (Math.PI * fb)) * 1000, inputV: v.inputV };
}

/** Stroke above which a jet forms at the end of a vent of this section, mm. */
export function jetFormsAt(pl: Pick<VentPlacement, 'section' | 'slot'>): number {
  const s = pl.section;
  if (s.kind === 'round') return 0.5 * s.dia;
  const short = Math.min(s.w, s.h);
  const long = Math.max(s.w, s.h);
  if (pl.slot || long / short >= 3) return Math.PI * short;
  return 0.5 * ((2 * s.w * s.h) / (s.w + s.h));
}

type FacedPanel = 'back panel' | 'front panel' | 'top panel' | 'bottom panel' | 'side panel';

/** The panel a vent's inner end faces: a U-turn the one it is mounted in, a 90° bend the one leg 2 runs towards. */
export function facedPanel(pl: Pick<VentPlacement, 'location' | 'fold'>): FacedPanel {
  if (pl.fold?.angle === 90) {
    const d = pl.fold.dirs[0];
    return d === 'up' ? 'top panel' : d === 'down' ? 'bottom panel' : 'side panel';
  }
  return (pl.location === 'front') !== !!pl.fold ? 'back panel' : 'front panel';
}

export interface JetHint {
  /** Input voltage above which a jet forms, V. */
  formsV: number;
  /** Input voltage above which it reaches the surface in front of the inner end, V (never below `formsV`). */
  reachesV: number;
  /** The set input, V. */
  inputV: number;
  /** What the inner end faces. */
  surface: FacedPanel | 'driver';
  /** Stroke at the set input, mm. */
  stroke: number;
}

/**
 * The jet at a placed vent's inner end, as input levels: the model is linear, so each threshold is a voltage,
 * Eg × threshold / L₀. Other vent sizes on the tuning curve: L₀ scales like the velocity, L₀_ref · S_ref / S.
 */
export function jetHint(p: Project, pl: VentPlacement): JetHint | null {
  const ref = strokeAsSet(p);
  if (!ref || !(ref.stroke > 0) || !(pl.areaCm2 > 0)) return null;
  const stroke = (ref.stroke * p.vent.areaCm2) / pl.areaCm2;
  const formsV = (ref.inputV * jetFormsAt(pl)) / stroke;
  const reachesV = Math.max(formsV, (ref.inputV * pl.endClearance) / stroke);
  const surface = pl.endFaces === 'driver' ? 'driver' : facedPanel(pl);
  return { formsV, reachesV, inputV: ref.inputV, surface, stroke };
}
