import { describe, expect, it } from 'vitest';
import { buildShuffleUrl, isValidSeed, parseShuffleParams } from '../src/share/link';

const BASE = 'https://cupshuffle.example/';

describe('isValidSeed', () => {
  it('accepts short base36 seeds', () => {
    expect(isValidSeed('abc123')).toBe(true);
    expect(isValidSeed('0')).toBe(true);
  });
  it('rejects junk and overly long seeds', () => {
    expect(isValidSeed('')).toBe(false);
    expect(isValidSeed('has space')).toBe(false);
    expect(isValidSeed('a'.repeat(25))).toBe(false);
    expect(isValidSeed('bad/seed')).toBe(false);
  });
});

describe('buildShuffleUrl', () => {
  it('encodes seed and round compactly', () => {
    expect(buildShuffleUrl('abc', 7, { base: BASE })).toBe('https://cupshuffle.example/?s=abc&r=7');
  });
  it('clamps round to >= 1', () => {
    expect(buildShuffleUrl('abc', 0, { base: BASE })).toContain('r=1');
  });
  it('adds clip attribution when provided', () => {
    const url = buildShuffleUrl('abc', 3, { base: BASE, clipId: 'c012' });
    expect(url).toContain('utm_content=c012');
    expect(url).toContain('utm_source=clip');
  });
});

describe('parseShuffleParams', () => {
  it('round-trips a built link', () => {
    const url = new URL(buildShuffleUrl('xyz9', 12, { base: BASE }));
    expect(parseShuffleParams(url.search)).toEqual({ seed: 'xyz9', startRound: 12 });
  });
  it('ignores a malformed seed', () => {
    expect(parseShuffleParams('?s=bad%20seed&r=3')).toEqual({ startRound: 3 });
  });
  it('ignores a non-positive or non-numeric round', () => {
    expect(parseShuffleParams('?s=abc&r=0')).toEqual({ seed: 'abc' });
    expect(parseShuffleParams('?s=abc&r=xx')).toEqual({ seed: 'abc' });
  });
  it('returns empty for no params', () => {
    expect(parseShuffleParams('')).toEqual({});
  });
});
