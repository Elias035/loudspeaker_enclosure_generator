import { describe, expect, it } from 'vitest';
import { EXAMPLE_DRIVER_DB, EXAMPLE_VXE, sampleProject } from './sample';
import { parseDriverDb } from './driverDb';
import { applyVxe, parseVxe, ventModelFor, vxeIssue } from './vxeFile';

describe('built-in example files', () => {
  const p = sampleProject();
  const v = parseVxe(EXAMPLE_VXE.text);

  it('are the files the example is linked to, and change nothing when read', () => {
    expect(p.basis).toEqual({ file: EXAMPLE_VXE.file, linked: true });
    expect(vxeIssue(v)).toBeNull();
    expect(applyVxe(p, v)).toEqual(p);
  });

  it('give the vent model the example stores', () => {
    const r = ventModelFor(v, parseDriverDb(EXAMPLE_DRIVER_DB.text));
    expect(r).toEqual({ model: p.vent.model });
  });

  it('have Power to Re = Eg² / total Re (2 × RS270-4 in series: 7.8 Ω)', () => {
    expect(v.pg).toBe(50);
    expect(v.eg! ** 2 / v.pg!).toBeCloseTo(2 * 3.9, 2);
  });
});
