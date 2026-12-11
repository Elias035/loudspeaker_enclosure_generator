import type { Project } from '../core/types';
import { velocityUse } from '../core/ventTuning';

/** Tooltip of the vent's first pipe resonance. */
export const F1_HINT =
  "First pipe resonance: the vent passes midrange from inside the box as a peak here. Keep it well above the woofer's low-pass, by more the shallower the filter.";

const VELOCITY_HINT =
  'Peak air velocity at max input. As a guide: up to the ideal (Rules) quiet, up to 20 m/s hi-fi, 20–30 general, 30–40 PA / SPL.';

/** `17.2 m/s (quiet)`: the air velocity and what it suits, coloured by how much to worry. */
export function VelocityHint({ project, velocity }: { project: Pick<Project, 'rules'>; velocity?: number }) {
  if (velocity === undefined) return <span className="muted">velocity unknown</span>;
  const use = velocityUse(project, velocity);
  return (
    <span title={VELOCITY_HINT}>
      {velocity.toFixed(1)} m/s <span className={`hint-${use.tone}`}>({use.label})</span>
    </span>
  );
}

/** `f₁ 529 Hz`, with what it means as the tooltip. */
export const F1Hint = ({ hz }: { hz: number }) => <span title={F1_HINT}>f₁ {Math.round(hz)} Hz</span>;
