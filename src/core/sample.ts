import type { Project, VentSpec } from './types';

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
});

/** Closed 2-way: generic 1" dome tweeter over a generic 6.5" woofer, 12 L net, 18 mm MDF. */
export function sampleProject(): Project {
  return {
    name: '',
    enclosure: 'closed',
    vent: defaultVent(),
    netVolumeL: 12,
    drivers: [
      { id: 'tw', name: '1" tweeter', cutoutDia: 75, flangeDia: 104, mountDepth: 33, displacementL: 0.05 },
      { id: 'wf', name: '6.5" woofer', shape: 'cone', cutoutDia: 145, flangeDia: 166, mountDepth: 78, displacementL: 0.5 },
    ],
    material: { panel: 18 },
    layout: { gap: 10, marginTop: 30, marginBottom: 30, marginSide: 25, offsetX: 0, align: 'top' },
    clearances: { basket: 5, rear: 10 },
    bracing: { mode: 'percent', value: 5 },
    constraints: { w: { ref: 'ext' }, h: { ref: 'ext' }, d: { ref: 'ext' } },
    step: 5,
    symmetric: false,
    goals: [],
  };
}
