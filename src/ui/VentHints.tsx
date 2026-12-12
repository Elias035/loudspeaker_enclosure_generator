import type { Project } from '../core/types';
import { velocityState, velocityUse } from '../core/ventTuning';

/** Tooltip of the vent's first pipe resonance. */
export const F1_HINT =
  "First pipe resonance: the vent passes midrange from inside the box as a peak here. Keep it well above the woofer's low-pass, by more the shallower the filter.";

const GUIDE = 'As a guide: up to the ideal (Rules) quiet, up to 20 m/s hi-fi, 20–30 general, 30–40 PA / SPL.';
const PEAK_HINT = `Peak air velocity at max input, over all frequencies (VituixCAD's VmaxR). ${GUIDE}`;
const IN_BAND_HINT = `Air velocity at max input, in band: velocity below f3 counts less (Rules: Vent velocity in band), so bass that is hardly played doesn't size the vent. The peak over all frequencies is under Vent → details (Enclosure card). ${GUIDE}`;

/**
 * `19.0 m/s in band (hi-fi)` or `27.6 m/s peak (general)`: the air velocity, which one it is (in band only from the
 * app's vent model with the rule on), and what it suits, coloured by how much to worry.
 */
export function VelocityHint({ project, velocity }: { project: Project; velocity?: number }) {
  if (velocity === undefined)
    return (
      <span className="hint-missing" title="The vent's air velocity needs VmaxR or the vent model: see Vent in the Enclosure card.">
        velocity unknown
      </span>
    );
  const use = velocityUse(project, velocity);
  const vs = velocityState(project);
  const inBand = vs.kind === 'ok' && vs.source === 'model' && vs.inBand;
  return (
    <span title={inBand ? IN_BAND_HINT : PEAK_HINT}>
      {velocity.toFixed(1)} m/s {inBand ? 'in band' : 'peak'} <span className={`hint-${use.tone}`}>({use.label})</span>
    </span>
  );
}

/** `f₁ 529 Hz`, with what it means as the tooltip. */
export const F1Hint = ({ hz }: { hz: number }) => <span title={F1_HINT}>f₁ {Math.round(hz)} Hz</span>;
