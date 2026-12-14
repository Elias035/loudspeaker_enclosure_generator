import { describe, expect, it } from 'vitest';
import { jetText } from './ventText';

describe('jet hint wording', () => {
  it('a threshold already passed reads `at the set input`', () => {
    const j = { formsV: 9.81, reachesV: 15.2, inputV: 12, surface: 'back panel' as const, stroke: 100 };
    expect(jetText(j)).toBe('forms at the set input, reaches the back panel above 15 V');
    expect(jetText({ ...j, inputV: 5 })).toBe('forms above 9.8 V, reaches the back panel above 15 V');
    expect(jetText({ ...j, inputV: 20, surface: 'driver' })).toBe('forms at the set input, reaches the driver at the set input');
  });
});
