import { describe, expect, it } from 'vitest';
import { DriverFileError, parseDriverFile } from './driverFile';
import { driverDisplacement } from './volume';
import type { Driver } from './types';

let n = 0;
const id = () => `id${n++}`;
const file = (drivers: unknown[]) => JSON.stringify({ format: 'enclosure-generator/driver', version: 1, drivers });
const woofer = { manufacturer: 'Acme', model: 'W6', shape: 'cone', flangeDia: 171, cutoutDia: 146, mountDepth: 75 };
const problems = (json: string): string[] => {
  try {
    parseDriverFile(json, id);
  } catch (e) {
    if (e instanceof DriverFileError) return e.problems;
    throw e;
  }
  return [];
};

describe('driver file', () => {
  it('reads a minimal driver; null optionals are left out', () => {
    const [d] = parseDriverFile(file([{ ...woofer, basketDia: null, notes: ' cutout estimated ' }]), id);
    expect(d.driver).toMatchObject({ name: 'Acme W6', shape: 'cone', flangeDia: 171, cutoutDia: 146, mountDepth: 75 });
    expect('basketDia' in d.driver).toBe(false);
    expect(d.notes).toBe('cutout estimated');
  });

  it('reads every example in docs/drivers_claude', () => {
    const files = import.meta.glob<string>('../../docs/drivers_claude/*.json', { query: '?raw', import: 'default', eager: true });
    expect(Object.keys(files).length).toBeGreaterThanOrEqual(6);
    for (const [f, json] of Object.entries(files)) expect(problems(json), f).toEqual([]);
  });

  it('rejects a wrong wrapper', () => {
    expect(problems('{')[0]).toMatch(/not valid JSON/);
    expect(problems(JSON.stringify({ format: 'x', version: 1, drivers: [woofer] }))[0]).toMatch(/format/);
    expect(problems(JSON.stringify({ format: 'enclosure-generator/driver', version: 2, drivers: [woofer] }))[0]).toMatch(/version/);
    expect(problems(file([]))[0]).toMatch(/non-empty/);
  });

  it('lists every problem, naming the driver', () => {
    const p = problems(file([{ ...woofer, mountingDepth: 75, mountDepth: undefined, shape: 'woofer' }]));
    expect(p.some((s) => s.includes('(W6)') && s.includes('unknown field "mountingDepth"'))).toBe(true);
    expect(p.some((s) => s.includes('"shape"'))).toBe(true);
    expect(p.some((s) => s.includes('"mountDepth" must be a number'))).toBe(true);
  });

  it('reads a rectangular flange and a box body', () => {
    const amt = { manufacturer: 'Acme', model: 'AMT', shape: 'box', flangeW: 95, flangeH: 130, flangeCornerR: 4, cutoutW: 68, cutoutH: 113, mountDepth: 21.5 };
    const [d] = parseDriverFile(file([amt]), id);
    expect(d.driver).toMatchObject({ shape: 'box', flange: 'rect', flangeW: 95, flangeH: 130, flangeCornerR: 4, cutoutW: 68, cutoutH: 113 });
    expect('flangeDia' in d.driver).toBe(false);
    // A square faceplate on a round dome tweeter.
    const dome = { ...woofer, shape: 'cylinder', flangeDia: undefined, flangeW: 104, flangeH: 104, cutoutDia: 75 };
    expect(parseDriverFile(file([dome]), id)[0].driver).toMatchObject({ flange: 'rect', flangeW: 104, cutoutDia: 75 });
  });

  it('rejects mixed or missing rectangle fields', () => {
    const amt = { manufacturer: 'Acme', model: 'AMT', shape: 'box', flangeW: 95, flangeH: 130, cutoutW: 68, cutoutH: 113, mountDepth: 21.5 };
    expect(problems(file([{ ...amt, flangeDia: 130 }])).join()).toMatch(/not both/);
    expect(problems(file([{ ...amt, flangeH: undefined }])).join()).toMatch(/both "flangeW" and "flangeH"/);
    expect(problems(file([{ ...amt, cutoutW: undefined }])).join()).toMatch(/needs "cutoutW" and "cutoutH"/);
    expect(problems(file([{ ...amt, cutoutDia: 68 }])).join()).toMatch(/"cutoutDia" is for shape/);
    expect(problems(file([{ ...woofer, cutoutW: 68 }])).join()).toMatch(/"cutoutW" is for shape "box"/);
    expect(problems(file([{ ...woofer, flangeCornerR: 5 }])).join()).toMatch(/rectangular flange/);
    expect(problems(file([{ ...amt, cutoutH: 130 }])).join()).toMatch(/flange covers/);
    expect(problems(file([{ ...amt, bodyW: 70 }])).join()).toMatch(/pass through/);
    expect(problems(file([{ ...amt, flangeCornerR: 50 }])).join()).toMatch(/half the flange/);
    // A box cutout in a round flange must fit inside the circle: 68 × 113 has a 131.9 diagonal.
    expect(problems(file([{ ...amt, flangeW: undefined, flangeH: undefined, flangeDia: 130 }])).join()).toMatch(/flange covers/);
    expect(problems(file([{ ...amt, displacementL: 0.5 }])).join()).toMatch(/box around/);
  });

  it('catches datasheet mix-ups', () => {
    // Inches instead of mm.
    expect(problems(file([{ ...woofer, flangeDia: 6.7, cutoutDia: 5.7, mountDepth: 3 }])).join()).toMatch(/inches/);
    // Bolt circle taken as the cutout's neighbour: cutout ≥ flange.
    expect(problems(file([{ ...woofer, cutoutDia: 171 }])).join()).toMatch(/flange covers/);
    expect(problems(file([{ ...woofer, basketDia: 150 }])).join()).toMatch(/pass through/);
    expect(problems(file([{ ...woofer, magnetDepth: 80 }])).join()).toMatch(/magnetDepth/);
    expect(problems(file([{ ...woofer, shape: 'cylinder', magnetDia: 90 }])).join()).toMatch(/cone/);
    // Dayton's Vd (74.8 cm³) entered as litres.
    expect(problems(file([{ ...woofer, displacementL: 74.8 }])).join()).toMatch(/Vd/);
    expect(problems(file([{ ...woofer, displacementL: 0.5 }]))).toEqual([]);
  });
});

/** Scan-Speak's published "Cabinet Displacement Volume" against the estimate; see docs/DISPLACEMENT_CALIBRATION.md. */
describe('displacement estimate calibration', () => {
  const cone = (name: string, mountDepth: number, basketDia: number, magnetDia: number, magnetDepth: number): Driver => ({
    id: name, name, shape: 'cone', flangeDia: basketDia + 30, cutoutDia: basketDia, mountDepth, basketDia, magnetDia, magnetDepth,
  });
  const cases: [Driver, number][] = [
    [cone('15M/4624G00', 60.9, 114, 85, 27.5), 0.21],
    [cone('15W/8530K00', 71, 125, 110, 30), 0.36],
    [cone('18W/8531G00', 77.4, 156, 110, 33), 0.47],
    [cone('22W/8534G00', 84.5, 184.7, 109, 32), 0.55],
    [cone('22W/8857T00', 111, 194.1, 141.6, 54.5), 1.04],
    [cone('26W/8861T00', 124.2, 228.1, 141.6, 57), 1.31],
    [cone('26W/4558T00', 135.15, 239, 145, 59), 1.35],
    [cone('32W/4878T00', 150.6, 290.5, 200.5, 62.2), 2.65],
  ];
  it.each(cases)('%# within 12 %', (d, published) => {
    // Published figures are measured from the flange underside: no baffle.
    const est = driverDisplacement(d, 0).litres;
    expect(Math.abs(est / published - 1)).toBeLessThan(0.12);
  });

  it('dome tweeters as cylinders: a sealed back counts as solid (the whole body cylinder)', () => {
    const t = (mountDepth: number, dia: number): Driver => ({ id: 't', name: 't', flangeDia: 104, cutoutDia: dia, mountDepth });
    expect(driverDisplacement(t(30.3, 72), 0).litres).toBeCloseTo(0.123, 2); // published 0.13
    expect(driverDisplacement(t(33.6, 83.9), 0).litres).toBeCloseTo(0.186, 2); // published 0.12
  });
});
