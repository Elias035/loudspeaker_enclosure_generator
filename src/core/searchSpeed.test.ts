import { expect, it } from 'vitest';
import { initProject } from './init';
import { feasibleSet } from './solver';
import type { Project } from './types';

/**
 * A large driver in a large box with no dimension fixed: thousands of boxes, hundreds of vents, few of which fit. The
 * search once took 40 s on this project, and since it runs before the first render, the app didn't open.
 */
it('searches a wide-open bass reflex project quickly', { timeout: 60000 }, () => {
  const base = initProject();
  const vent = {
    ...base.vent,
    shape: 'rect' as const,
    areaCm2: 160,
    length: 696.84,
    flangeGap: 0,
    count: 1 as const,
    refCount: 1 as const,
    location: 'front' as const,
    arrangement: 'auto' as const,
    maxAspect: 4,
    endCorrection: 0.732,
    sizing: 'free' as const,
    fb: 21.15,
    inputV: 56.5,
    fileSig: 'x',
  };
  const p: Project = {
    ...base,
    enclosure: 'bassReflex',
    netVolumeL: 127.476,
    symmetric: false,
    drivers: [
      { id: 'a', name: 'MX15-22', shape: 'cone', mountDepth: 221, flangeDia: 391.7, cutoutDia: 357, basketDia: 356, magnetDia: 180, magnetDepth: 88 },
    ],
    material: { panel: 18 },
    layout: { gap: 0, marginTop: 0, marginBottom: 0, marginSide: 0, offsetX: 0, align: 'auto' },
    clearances: { basket: 0 },
    basis: { file: 'x.vxe', linked: true },
    vent: {
      ...vent,
      model: {
        driverName: 'MX15-22',
        ts: { re: 3.99, bl: 20.6, sd: 819.8, mms: 348, cms: 0.1538, rms: 10.735 },
        count: 1,
        wiring: 'series',
        mmeG: 0,
        rsOhm: 0,
        fb: 21.15,
        qa: 25,
        ql: 15,
        qp: 80,
        areaCm2: 160,
        length: 696.84,
        ventCount: 1,
        endCorrection: 0.732,
        netVolumeL: 127.476,
        inputV: 56.5,
        fileSig: 'x',
      },
    },
  };
  const t0 = performance.now();
  const r = feasibleSet(p);
  expect(r.points.length).toBeGreaterThan(5000);
  // Around 3 s alone (27,000 boxes, most with a folded vent), up to 10 s beside the other tests; the rest is margin.
  expect(performance.now() - t0).toBeLessThan(20000);
});
