import { describe, expect, it } from 'vitest';
import { EXAMPLE_DRIVER_DB, EXAMPLE_VXES, EXAMPLES, sampleProject } from './sample';
import { parseDriverDb } from './driverDb';
import { applyVxe, driverMatches, parseVxe, ventModelFor, vxeIssue } from './vxeFile';
import { exactSolve, feasibleSet } from './solver';
import { constraintSteps } from './constraints';
import { keptOrNearest } from './freedoms';
import type { Dims, Project } from './types';

/** The design an example opens on: the first one its constraints keep, as the app selects it. */
function opensOn(p: Project) {
  const result = feasibleSet(p);
  const { i } = keptOrNearest({ result, steps: constraintSteps(result.points, p) }, undefined);
  if (i === null) return null;
  const given: Partial<Dims> = { ...result.points[i].ext };
  delete given[result.solvedDim];
  return exactSolve(p, given);
}

describe.each(EXAMPLES)('example: $title', ({ project }) => {
  const p = project();
  const v = parseVxe(EXAMPLE_VXES[p.basis!.file]);

  it('is linked to its built-in file, which changes nothing when read', () => {
    expect(p.basis!.linked).toBe(true);
    expect(vxeIssue(v)).toBeNull();
    expect(applyVxe(p, v)).toEqual(p);
    expect(driverMatches(p.drivers, v)).toBe(true);
  });

  it('stores the vent model the built-in files give', () => {
    if (!v.vent) expect(p.vent.model).toBeUndefined();
    else expect(ventModelFor(v, parseDriverDb(EXAMPLE_DRIVER_DB.text))).toEqual({ model: p.vent.model });
  });

  it('opens on a design that fits, quickly', () => {
    const t0 = performance.now();
    const e = opensOn(p);
    expect(performance.now() - t0).toBeLessThan(5000);
    expect(e).not.toBeNull();
    expect(e!.violations).toEqual([]);
    expect(e!.ventIssues).toEqual([]);
  });
});

it('the examples show what their descriptions say', () => {
  const vent = (id: string) => opensOn(EXAMPLES.find((e) => e.id === id)!.project())!.vent!;
  expect(vent('rs270-3way')).toMatchObject({ location: 'front', section: { kind: 'rect' }, flares: { outer: 18 } });
  expect(vent('mx15-sub')).toMatchObject({ location: 'rear', pipe: { od: 160 }, fold: { angle: 180 } });
  // Taller boxes, by the Height slider: a 90° bend.
  const mx15 = EXAMPLES.find((e) => e.id === 'mx15-sub')!.project();
  expect(new Set(feasibleSet(mx15).points.map((pt) => pt.vent?.fold?.angle))).toEqual(new Set([90, 180]));
  expect(vent('nd105-compact')).toMatchObject({ location: 'rear', section: { kind: 'round' } });
});

it('the default example has Power to Re = Eg² / total Re (2 × RS270-4 in series: 7.8 Ω)', () => {
  const v = parseVxe(EXAMPLE_VXES[sampleProject().basis!.file]);
  expect(v.pg).toBe(50);
  expect(v.eg! ** 2 / v.pg!).toBeCloseTo(2 * 3.9, 2);
});

it('no two examples share an id, and every built-in .vxe is used', () => {
  expect(new Set(EXAMPLES.map((e) => e.id)).size).toBe(EXAMPLES.length);
  expect(Object.keys(EXAMPLE_VXES).sort()).toEqual([...new Set(EXAMPLES.map((e) => e.project().basis!.file))].sort());
});
