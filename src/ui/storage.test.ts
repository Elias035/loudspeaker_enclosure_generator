import { describe, expect, it } from 'vitest';
import { initialState, parseState } from './storage';

describe('storage', () => {
  it('reads its own format and opens editable', () => {
    const s = parseState(JSON.stringify({ ...initialState(), viewing: undefined }));
    expect(s.viewing).toBeNull();
    expect(s.project.basis).toEqual({ file: 'Dayton Audio RS270-4 Bass reflex.vxe', linked: true });
  });

  it('rejects older versions', () => {
    expect(() => parseState(JSON.stringify({ ...initialState(), version: 9 }))).toThrow('of this version');
  });
});
