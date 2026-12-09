import type { Project, VentSpec } from './types';
import example from './example.json';

export const defaultVent = (): VentSpec => ({
  shape: 'auto',
  areaCm2: 20,
  length: 150,
  wall: 3,
  flangeGap: 10,
  count: 'auto',
  location: 'auto',
  arrangement: 'auto',
  maxAspect: 4,
  endCorrection: 0.732,
  sizing: 'fixed',
});

/** The example project file (current inputs plus saved designs), as exported by the app. */
export const exampleFile = (): { project: Project; saved: unknown[] } => structuredClone(example) as never;

/** Bass reflex 3-way: Scan-Speak H2606 tweeter, Dayton RS52FN mid, 2 × Dayton RS270P woofers, 90 L net. */
export const sampleProject = (): Project => exampleFile().project;
