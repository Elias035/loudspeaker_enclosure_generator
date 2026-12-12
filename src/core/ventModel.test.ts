import { describe, expect, it } from 'vitest';
import { parseVxe, ventModelFor } from './vxeFile';
import { driverTS, findDriver, parseDriverDb } from './driverDb';
import { countedVelocity, simulate, type VentModel } from './ventModel';

const DIR = './testdata/vxe-model/';
const vxes = import.meta.glob<string>('./testdata/vxe-model/*.vxe', { query: '?raw', import: 'default', eager: true });
const infos = import.meta.glob<string>('./testdata/vxe-model/*.txt', { query: '?raw', import: 'default', eager: true });
const db = parseDriverDb(infos[`${DIR}VituixCAD_Drivers.txt`]);

/** A number from VituixCAD's info text: `VmaxR 40.7 m/s @ 21.5 Hz` → [40.7, 21.5]. */
function info(text: string, label: string): number[] {
  const line = text.split(/\r?\n/).find((l) => l.startsWith(`${label} `));
  if (!line) throw new Error(`no ${label}`);
  return [...line.slice(label.length).matchAll(/[\d.]+(?:E-?\d+)?/g)].map((m) => Number(m[0]));
}

const near = (actual: number, expected: number, rel: number) =>
  expect(Math.abs(actual - expected) / expected, `${actual} vs ${expected}`).toBeLessThanOrEqual(rel);

const bassReflex = Object.keys(vxes)
  .map((path) => path.slice(DIR.length, -4))
  .filter((name) => !name.includes('Closed'));

describe('vent model against VituixCAD', () => {
  it('has the sample files', () => expect(bassReflex.length).toBe(12));

  for (const name of bassReflex) {
    it(name, () => {
      const r = ventModelFor(parseVxe(vxes[`${DIR}${name}.vxe`]), db);
      if (!('model' in r)) throw new Error(r.why);
      const text = infos[`${DIR}${name}.txt`];
      const out = simulate(r.model);
      const [vmax, hz] = info(text, 'VmaxR');
      near(out.peak.velocity, vmax, 0.01);
      near(out.peak.hz, hz, 0.02);
      near(out.f3, info(text, 'f3')[0], 0.03);
    });
  }
});

describe('ventModelFor', () => {
  const name = 'Dayton Audio RSS265HF-4 Bass reflex';
  const v = parseVxe(vxes[`${DIR}${name}.vxe`]);

  it('takes the vent, losses and input from the file', () => {
    const r = ventModelFor(v, db);
    expect('model' in r && r.model).toMatchObject({ count: 2, wiring: 'series', qa: 25, ql: 15, qp: 80, ventCount: 1, inputV: 59.161 });
  });

  it('says why when the driver is missing, the file is closed or uses a filter', () => {
    expect(ventModelFor(v, [])).toEqual({ why: 'Dayton Audio RSS265HF-4 is not in the driver database' });
    expect(ventModelFor(parseVxe(vxes[`${DIR}Fostex FE126En Closed.vxe`]), db)).toEqual({ why: 'not a bass reflex file' });
    const hp = parseVxe(vxes[`${DIR}${name}.vxe`].replace('<chkHP>False</chkHP>', '<chkHP>True</chkHP>'));
    expect(ventModelFor(hp, db)).toEqual({ why: "the file uses high-pass filter, which the app doesn't simulate" });
  });
});

describe('countedVelocity', () => {
  const r = ventModelFor(parseVxe(vxes[`${DIR}Dayton Audio RSS265HF-4 Bass reflex.vxe`]), db);
  const model = (r as { model: VentModel }).model;
  const out = simulate(model);

  it('is the peak at 0 dB/oct or with the corner below the peak', () => {
    expect(countedVelocity(out, out.f3, 0)).toEqual(out.peak);
    expect(countedVelocity(out, 5, 12)).toEqual(out.peak);
  });

  it('counts velocity below the corner less, and more so at a steeper slope', () => {
    // The peak (21.5 Hz) is below f3 (≈ 26 Hz).
    expect(out.peak.hz).toBeLessThan(out.f3);
    const c3 = countedVelocity(out, out.f3, 3);
    const c12 = countedVelocity(out, out.f3, 12);
    expect(c3.velocity).toBeLessThan(out.peak.velocity);
    expect(c12.velocity).toBeLessThan(c3.velocity);
    const c24 = countedVelocity(out, out.f3, 24);
    // Never less than the velocity at the corner itself.
    const atCorner = out.points.find((p) => p.hz >= out.f3)!.velocity;
    expect(c24.velocity).toBeGreaterThanOrEqual(atCorner * 0.999);
  });
});

describe('driverDb', () => {
  it('finds a driver by manufacturer and model, ignoring case', () => {
    expect(findDriver(db, 'dayton audio', 'rss265hf-4')?.model).toBe('RSS265HF-4');
    expect(findDriver(db, 'B&C Speakers', '18SW115')?.values.Re).toBe('5.3');
  });

  it('calculates missing T/S from the others', () => {
    // fs 50 Hz, Mms 10 g, Qms 5, Qes 0.5, Re 6 Ω → Cms 1.0132 mm/N, Rms 0.6283 Ns/m, BL 6.140 Tm.
    const values = { Re: '6', fs: '50', Qms: '5', Qes: '0.5', Mms: '10', Sd: '100', Rms: '', Cms: '', BL: '' };
    const ts = driverTS({ manufacturer: 'X', model: 'Y', values });
    near(ts.cms, 1.0132, 0.001);
    near(ts.rms, 0.6283, 0.001);
    near(ts.bl, 6.14, 0.001);
    // Cms from Vas when fs is missing: Vas = ρc²·Sd²·Cms, 1.4e5 Pa as VituixCAD.
    near(driverTS({ manufacturer: 'X', model: 'Y', values: { ...values, Vas: '14', fs: '', Rms: '1', BL: '5' } }).cms, 1, 0.001);
    expect(() => driverTS({ manufacturer: 'X', model: 'Y', values: { Re: '6' } })).toThrow(/missing Sd, Mms, Cms, Rms, BL/);
  });

  it('rejects a file without Manufacturer and Model columns', () => {
    expect(() => parseDriverDb('a\tb\n1\t2')).toThrow(/not a VituixCAD driver database/);
  });
});
