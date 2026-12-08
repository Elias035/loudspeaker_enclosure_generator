import { describe, expect, it } from 'vitest';
import { initialState, parseState } from './storage';

describe('storage', () => {
  it('reads its own format and opens editable', () => {
    const s = parseState(JSON.stringify({ ...initialState(), viewing: undefined }));
    expect(s.viewing).toBeNull();
    expect(s.project.basis).toBeNull();
  });

  it('rejects older versions', () => {
    expect(() => parseState(JSON.stringify({ ...initialState(), version: 5 }))).toThrow('of this version');
  });
});
