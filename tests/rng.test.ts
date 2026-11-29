import { describe, expect, it } from 'vitest';
import {
  dailySeed,
  hashStringToInt,
  makeRng,
  mulberry32,
  randomSeed,
  roundSeed,
  utcDateKey,
} from '../src/game/rng';

describe('hashStringToInt', () => {
  it('is deterministic for the same input', () => {
    expect(hashStringToInt('cup-shuffle')).toBe(hashStringToInt('cup-shuffle'));
  });

  it('returns an unsigned 32-bit integer', () => {
    const h = hashStringToInt('abc');
    expect(Number.isInteger(h)).toBe(true);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThan(2 ** 32);
  });

  it('differs for small input changes', () => {
    expect(hashStringToInt('abc')).not.toBe(hashStringToInt('abd'));
  });
});

describe('mulberry32', () => {
  it('reproduces the same sequence for the same seed', () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it('produces values in [0, 1)', () => {
    const r = mulberry32(999);
    for (let i = 0; i < 1000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('diverges for different seeds', () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
});

describe('makeRng', () => {
  it('int() stays within [0, maxExclusive)', () => {
    const rng = makeRng(42);
    for (let i = 0; i < 1000; i++) {
      const v = rng.int(5);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(5);
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('int() rejects non-positive bounds', () => {
    const rng = makeRng(1);
    expect(() => rng.int(0)).toThrow();
    expect(() => rng.int(-3)).toThrow();
  });

  it('pick() returns a member and rejects empty arrays', () => {
    const rng = makeRng(7);
    const items = ['a', 'b', 'c'] as const;
    expect(items).toContain(rng.pick(items));
    expect(() => rng.pick([])).toThrow();
  });

  it('is reproducible end to end for the same seed', () => {
    const draw = (): number[] => {
      const rng = makeRng(2024);
      return [rng.int(10), rng.int(10), rng.bool() ? 1 : 0];
    };
    expect(draw()).toEqual(draw());
  });
});

describe('round + date seeds', () => {
  it('roundSeed depends only on (seed, round)', () => {
    expect(roundSeed('abc', 5)).toBe(roundSeed('abc', 5));
    expect(roundSeed('abc', 5)).not.toBe(roundSeed('abc', 6));
    expect(roundSeed('abc', 5)).not.toBe(roundSeed('abd', 5));
  });

  it('utcDateKey formats as YYYY-MM-DD in UTC', () => {
    expect(utcDateKey(new Date(Date.UTC(2026, 0, 3)))).toBe('2026-01-03');
  });

  it('dailySeed is stable per UTC day and short base36', () => {
    const d = new Date(Date.UTC(2026, 10, 29, 23, 59));
    expect(dailySeed(d)).toBe(dailySeed(d));
    expect(dailySeed(d)).toMatch(/^[0-9a-z]+$/);
    expect(dailySeed(new Date(Date.UTC(2026, 10, 29)))).not.toBe(
      dailySeed(new Date(Date.UTC(2026, 10, 30))),
    );
  });

  it('randomSeed is short base36', () => {
    const s = randomSeed();
    expect(s).toMatch(/^[0-9a-z]+$/);
    expect(s.length).toBe(6);
  });
});
