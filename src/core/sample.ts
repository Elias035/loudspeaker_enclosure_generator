import type { Project, VentSpec } from './types';
import rs270 from './examples/rs270-3way.json';
import mx15 from './examples/mx15-sub.json';
import rs225 from './examples/rs225-2way.json';
import nd105 from './examples/nd105-compact.json';
import driverDb from './examples/VituixCAD_Drivers.txt?raw';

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

export interface Example {
  id: string;
  title: string;
  /** What there is to see in it, one line. */
  shows: string;
  /** A fresh copy of the project. */
  project: () => Project;
}

/** The project in a file exported by the app (Export JSON). */
const projectOf = (file: { project: unknown }) => (): Project => structuredClone(file.project) as Project;

/** The projects Open example… offers. The first is the default: the one a first visit opens. */
export const EXAMPLES: Example[] = [
  {
    id: 'rs270-3way',
    title: '3-way, 2 × RS270-4',
    shows: 'Rectangular front vent with flared ends, fixed height',
    project: projectOf(rs270),
  },
  {
    id: 'mx15-sub',
    title: '15″ subwoofer, MX15-22',
    shows: 'Pipe vent with bends: a U-turn or 90°, depending on the height',
    project: projectOf(mx15),
  },
  {
    id: 'rs225-2way',
    title: '2-way, RS225-8 + AMT3-4',
    shows: 'Slot vent, straight or folded; rectangular tweeter',
    project: projectOf(rs225),
  },
  {
    id: 'nd105-compact',
    title: 'Compact 2-way, ND105-8 + DC28FT-8',
    shows: 'Rear pipe vent, inner dimensions close to the golden ratio, free driver position',
    project: projectOf(nd105),
  },
];

/** The default example. Bass reflex 3-way: Scan-Speak H2606 tweeter, Dayton RS52FN mid, 2 × Dayton RS270-4 woofers, 100 L net. */
export const sampleProject = (): Project => EXAMPLES[0].project();

/**
 * The files the examples are linked to, built into the app (src/core/examples/) so they work linked without choosing
 * them: each .vxe by its file name, and the rows of VituixCAD's driver database they need. Used while the linked file
 * has this name and the browser has no file of that name chosen (ui/vxeSource.ts, ui/driverDbSource.ts).
 */
export const EXAMPLE_VXES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./examples/*.vxe', { query: '?raw', import: 'default', eager: true })).map(([path, text]) => [
    path.slice(path.lastIndexOf('/') + 1),
    text,
  ]),
);
export const EXAMPLE_DRIVER_DB = { file: 'VituixCAD_Drivers.txt', text: driverDb };
