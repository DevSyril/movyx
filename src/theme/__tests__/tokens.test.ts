import { describe, expect, it } from 'vitest';
import { tokens } from '../tokens';

describe('theme tokens', () => {
  it('match the Movyx dark identity', () => {
    expect(tokens.colorPrimary).toBe('#7c6cff');
    expect(tokens.colorBgBase).toBe('#000000');
    expect(tokens.colorBgContainer).toBe('#141414');
    expect(tokens.borderRadius).toBe(6);
    expect(tokens.fontFamily).toContain('Outfit');
  });
});
