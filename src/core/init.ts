import type { Project } from './types';

/**
 * The blank project "Initialize" starts from: no drivers, no constraints, every value empty / none / auto / 0,
 * except the few below that need a working value. Edit freely: this is the whole template.
 */
const INIT_PROJECT: Project = {
  name: '',
  enclosure: 'closed',
  vent: {
    shape: 'round',
    areaCm2: 0,
    length: 0,
    flangeGap: 0,
    count: 1, // auto and 2 work but make the search slow
    location: 'auto',
    arrangement: 'auto',
    maxAspect: 1, // Max squeeze (long : short)
    endCorrection: 0.732, // VituixCAD's default
    sizing: 'fixed', // vent size: as set
    // VmaxR (velocityRef) empty: auto vent size needs it
  },
  netVolumeL: 0,
  drivers: [],
  material: { panel: 0 }, // baffle empty = same as the panels
  layout: { gap: 0, marginTop: 0, marginBottom: 0, marginSide: 0, offsetX: 0, align: 'top' },
  clearances: { basket: 0 },
  bracing: { mode: 'percent', value: 0 },
  dimConstraints: { w: { on: false, mode: 'smallest' }, h: { on: false, mode: 'smallest' }, d: { on: false, mode: 'smallest' } },
  constraints: [],
  step: 5, // Search step
  symmetric: false,
  basis: null,
  rules: {}, // all rule defaults (Driver back (min) 20 mm, …), see rules.ts
};

/** A fresh copy of the init template. */
export const initProject = (): Project => structuredClone(INIT_PROJECT);
