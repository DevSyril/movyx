import { describe, expect, it } from 'vitest';
import { tokens } from '../tokens';

describe('theme tokens', () => {
  it('match PRD dark theme values', () => {
    expect(tokens.colorPrimary).toBe('#f5b13d');
    expect(tokens.colorBgBase).toBe('#0d0b0a');
    expect(tokens.colorBgContainer).toBe('#171412');
    expect(tokens.borderRadius).toBe(10);
    expect(tokens.fontFamily).toContain('system-ui');
  });
});
