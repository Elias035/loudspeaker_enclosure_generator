import { describe, expect, it } from 'vitest';
import { applyVxe, driverMatches, parseVxe, VxeFileError } from './vxeFile';
import { sampleProject } from './sample';

const DIR = '../../samples/VituixCAD/vxe_files/';
const files = import.meta.glob<string>('../../samples/VituixCAD/vxe_files/*.vxe', { query: '?raw', import: 'default', eager: true });
const read = (name: string) => files[`${DIR}${name}.vxe`];
const all = Object.values(files);

describe('parseVxe', () => {
  it('reads every sample', () => {
    expect(all.length).toBeGreaterThan(0);
    for (const [name, text] of Object.entries(files)) expect(() => parseVxe(text), name).not.toThrow();
  });

  it('reads the default bassReflex file', () => {
    const v = parseVxe(read('Bass reflex - all default'));
    expect(v).toMatchObject({ type: 'bassReflex', vb: 90, qa: 25, ql: 10 });
    expect(v.vent).toEqual({ lengthCm: 15.6, areaCm2: expect.closeTo(64, 9), count: 1, endCorrection: 0.732, qp: 80 });
    expect(v.fb).toBeCloseTo(30.239, 3);
    expect(v.driver).toEqual({ name: 'Dayton Audio RS270-4', model: 'RS270-4', count: '2 drivers' });
  });

  it('reads a closed file without a vent', () => {
    const v = parseVxe(read('Closed - all default'));
    expect(v.type).toBe('closed');
    expect(v.vent).toBeUndefined();
  });

  it('matches VituixCAD tuning: Fb²·Vb·(L + k·D₁)/(N·S₁) is the same for every Qa = 25 bassReflex sample', () => {
    const ks = all
      .map(parseVxe)
      .filter((v) => v.vent && v.qa === 25)
      .map(({ fb, vb, vent }) => {
        const { lengthCm: L, areaCm2: S, count: N, endCorrection: k } = vent!;
        const D = Math.sqrt((4 * S) / Math.PI);
        return (fb * fb * vb * (L + k * D)) / (N * S);
      });
    expect(ks.length).toBeGreaterThanOrEqual(5);
    for (const k of ks) expect(k / ks[0]).toBeCloseTo(1, 9);
  });

  it('lists problems', () => {
    expect(() => parseVxe('<html/>')).toThrow(VxeFileError);
    const bad = read('Bass reflex - all default')
      .replace('Bass reflex', 'Bandpass')
      .replace('<txtBoxRVb>90<', '<txtBoxRVb>abc<');
    try {
      parseVxe(bad);
      expect.unreachable();
    } catch (e) {
      expect((e as VxeFileError).problems).toEqual([
        'enclosure type "Bandpass" is not supported (only Closed and Bass reflex)',
        'net volume (txtBoxRVb) is not a positive number: "abc"',
      ]);
    }
  });
});

describe('applyVxe', () => {
  const p = sampleProject();

  it('sets the total area, length in mm and the count as set; keeps the rest', () => {
    const out = applyVxe(p, parseVxe(read('Bass reflex - Fb locked to default - 2 vents')));
    expect(out.enclosure).toBe('bassReflex');
    expect(out.netVolumeL).toBe(90);
    expect(out.vent.areaCm2).toBeCloseTo(128, 9);
    expect(out.vent.length).toBeCloseTo(378.08, 2);
    expect(out.vent.refCount).toBe(2);
    // The count to build stays the user's choice: every count gets its length on the tuning curve.
    expect(out.vent.count).toBe(p.vent.count);
    // On the first import the count to build follows the file.
    expect(applyVxe(p, parseVxe(read('Bass reflex - Fb locked to default - 2 vents')), true).vent.count).toBe(2);
    expect(out.vent.shape).toBe(p.vent.shape);
    expect(out.drivers).toBe(p.drivers);
  });

  it('closed: keeps the vent settings', () => {
    const out = applyVxe(p, parseVxe(read('Closed - all default')));
    expect(out.enclosure).toBe('closed');
    expect(out.vent).toBe(p.vent);
  });

  it('refuses more than two vents', () => {
    const three = read('Bass reflex - all default').replace('<txtVentRNbr>1<', '<txtVentRNbr>3<');
    expect(() => applyVxe(p, parseVxe(three))).toThrow('3 vents: the app supports 1 or 2');
  });
});

describe('driverMatches', () => {
  const v = parseVxe(read('Bass reflex - all default'));
  const named = (name: string) => [{ ...sampleProject().drivers[0], name }];
  it('finds the model in a driver name, case ignored', () => {
    expect(driverMatches(named('2 × dayton rs270-4 woofer'), v)).toBe(true);
    expect(driverMatches(named('RS270P'), v)).toBe(false);
  });
});

describe('signature', () => {
  it('changes with anything acoustic, not with the input level', () => {
    const a = read('Bass reflex - all default');
    const sig = parseVxe(a).signature;
    expect(parseVxe(a.replace('<txtEg>2.83<', '<txtEg>27.928<').replace('<txtPg>1.02678<', '<txtPg>100<')).signature).toBe(sig);
    expect(parseVxe(a.replace('<txtBoxRQa>25<', '<txtBoxRQa>10<')).signature).not.toBe(sig);
    expect(parseVxe(a.replace('<DrvModel>RS270-4<', '<DrvModel>RS225-4<')).signature).not.toBe(sig);
    expect(parseVxe(a.replace('<chkHP>False<', '<chkHP>True<')).signature).not.toBe(sig);
  });
});
