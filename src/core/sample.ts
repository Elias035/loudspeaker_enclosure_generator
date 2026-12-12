import type { Project, VentSpec } from './types';
import example from './example/example.json';
import exampleVxe from './example/Dayton Audio RS270-4 Bass reflex.vxe?raw';
import exampleDriverDb from './example/VituixCAD_Drivers.txt?raw';

export const defaultVent = (): VentSpec => ({
  shape: 'round',
  areaCm2: 20,
  length: 150,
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

/** Bass reflex 3-way: Scan-Speak H2606 tweeter, Dayton RS52FN mid, 2 × Dayton RS270-4 woofers, 100 L net. */
export const sampleProject = (): Project => exampleFile().project;

/**
 * The files the example is linked to, built into the app (src/core/example/) so it works linked without choosing
 * them: its .vxe, and the one row of VituixCAD's driver database it needs. Used while the linked file has this
 * name and the browser has no file of that name chosen (ui/vxeSource.ts, ui/driverDbSource.ts).
 */
export const EXAMPLE_VXE = { file: 'Dayton Audio RS270-4 Bass reflex.vxe', text: exampleVxe };
export const EXAMPLE_DRIVER_DB = { file: 'VituixCAD_Drivers.txt', text: exampleDriverDb };
