import { describe, expect, it } from 'vitest';
import { HOOKS, hookById } from '../src/clip/hooks';

describe('clip hooks', () => {
  it('has unique, non-empty ids and text', () => {
    const ids = new Set(HOOKS.map((h) => h.id));
    expect(ids.size).toBe(HOOKS.length);
    for (const h of HOOKS) {
      expect(h.id.length).toBeGreaterThan(0);
      expect(h.text.length).toBeGreaterThan(0);
    }
  });

  it('resolves by id, falling back to the first hook', () => {
    expect(hookById('h3')).toBe(HOOKS[2]);
    expect(hookById(null)).toBe(HOOKS[0]);
    expect(hookById('nope')).toBe(HOOKS[0]);
  });
});
