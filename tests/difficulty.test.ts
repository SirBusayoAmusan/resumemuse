import { describe, expect, it } from 'vitest';
import {
  DIFFICULTY,
  allowedPatterns,
  assertValidRound,
  cupsForRound,
  decisionSecondsForRound,
  difficultyForRound,
  fakeOutsEnabled,
  levelForRound,
  swapCountForRound,
  swapSecondsForRound,
  visualStressorsEnabled,
} from '../src/game/difficulty';

describe('assertValidRound', () => {
  it('rejects non-positive and non-integer rounds', () => {
    expect(() => assertValidRound(0)).toThrow();
    expect(() => assertValidRound(-1)).toThrow();
    expect(() => assertValidRound(1.5)).toThrow();
    expect(() => assertValidRound(Number.NaN)).toThrow();
  });

  it('accepts positive integers', () => {
    expect(() => assertValidRound(1)).not.toThrow();
    expect(() => assertValidRound(100)).not.toThrow();
  });
});

describe('cupsForRound (Section 3.4 tiers)', () => {
  it('uses 3 cups for rounds 1-7', () => {
    for (const r of [1, 2, 7]) expect(cupsForRound(r)).toBe(3);
  });
  it('uses 4 cups for rounds 8-14', () => {
    for (const r of [8, 10, 14]) expect(cupsForRound(r)).toBe(4);
  });
  it('uses 5 cups from round 15', () => {
    for (const r of [15, 30, 100]) expect(cupsForRound(r)).toBe(5);
  });
});

describe('swapCountForRound', () => {
  it('matches base + floor(round * slope)', () => {
    expect(swapCountForRound(1)).toBe(3);
    expect(swapCountForRound(2)).toBe(4);
    expect(swapCountForRound(10)).toBe(11);
  });
  it('is capped at the max', () => {
    expect(swapCountForRound(100)).toBe(DIFFICULTY.swapCountMax);
    for (const r of [1, 5, 20, 50, 200]) {
      expect(swapCountForRound(r)).toBeLessThanOrEqual(DIFFICULTY.swapCountMax);
    }
  });
});

describe('swapSecondsForRound', () => {
  it('matches base * decay^round', () => {
    expect(swapSecondsForRound(1)).toBeCloseTo(0.9 * 0.93, 10);
  });
  it('decreases with round and never drops below the floor', () => {
    let prevOrEqual = Infinity;
    for (let r = 1; r <= 60; r++) {
      const s = swapSecondsForRound(r);
      expect(s).toBeGreaterThanOrEqual(DIFFICULTY.swapSecondsMin);
      expect(s).toBeLessThanOrEqual(prevOrEqual);
      prevOrEqual = s;
    }
    expect(swapSecondsForRound(60)).toBe(DIFFICULTY.swapSecondsMin);
  });
});

describe('pattern + stressor unlocks', () => {
  it('adjacent only on round 1', () => {
    expect(allowedPatterns(1)).toEqual(['adjacent']);
  });
  it('adds cross from round 2, rotate from round 5', () => {
    expect(allowedPatterns(2)).toEqual(['adjacent', 'cross']);
    expect(allowedPatterns(4)).not.toContain('rotate');
    expect(allowedPatterns(5)).toContain('rotate');
    expect(allowedPatterns(6)).toEqual(['adjacent', 'cross', 'rotate']);
  });
  it('fake-outs from round 10', () => {
    expect(fakeOutsEnabled(9)).toBe(false);
    expect(fakeOutsEnabled(10)).toBe(true);
  });
  it('visual stressors from round 12', () => {
    expect(visualStressorsEnabled(11)).toBe(false);
    expect(visualStressorsEnabled(12)).toBe(true);
  });
});

describe('levels and decision timer', () => {
  it('groups rounds into levels of 5', () => {
    expect(levelForRound(1)).toBe(1);
    expect(levelForRound(5)).toBe(1);
    expect(levelForRound(6)).toBe(2);
    expect(levelForRound(11)).toBe(3);
  });
  it('decision time shrinks with round and never below 5s', () => {
    expect(decisionSecondsForRound(1)).toBeCloseTo(11.5, 5);
    let prev = Infinity;
    for (let r = 1; r <= 40; r++) {
      const s = decisionSecondsForRound(r);
      expect(s).toBeGreaterThanOrEqual(5);
      expect(s).toBeLessThanOrEqual(prev);
      prev = s;
    }
    expect(decisionSecondsForRound(40)).toBe(5);
  });
});

describe('difficultyForRound', () => {
  it('bundles the per-round values consistently', () => {
    const d = difficultyForRound(10);
    expect(d).toEqual({
      round: 10,
      cups: cupsForRound(10),
      swapCount: swapCountForRound(10),
      swapSeconds: swapSecondsForRound(10),
      patterns: allowedPatterns(10),
      fakeOutsEnabled: true,
      visualStressors: false,
    });
  });
});
