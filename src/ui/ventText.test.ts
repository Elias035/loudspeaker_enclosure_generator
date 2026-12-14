import { describe, expect, it } from 'vitest';
import { jetAt } from './ventText';

describe('jet hint wording', () => {
  it('a threshold already passed reads `at the set input`', () => {
    const j = { formsV: 9.81, reachesV: 15.2, inputV: 12, surface: 'back panel' as const, stroke: 100 };
    expect(jetAt(j, j.formsV)).toBe('at the set input');
    expect(jetAt(j, j.reachesV)).toBe('above 15 V');
    expect(jetAt({ ...j, inputV: 5 }, j.formsV)).toBe('above 9.8 V');
  });
});
