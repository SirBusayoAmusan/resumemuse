import { describe, expect, it } from 'vitest';
import { AdPolicy, DEFAULT_AD_POLICY } from '../src/ads/adPolicy';

describe('AdPolicy frequency caps (Section 6.3)', () => {
  it('shows no ad within the first 2 completed rounds of a visit', () => {
    const p = new AdPolicy();
    expect(p.canShowBreak('game_over', 10_000)).toBe(false);
    p.noteRoundCompleted(); // 1
    expect(p.canShowBreak('game_over', 10_000)).toBe(false);
    p.noteRoundCompleted(); // 2
    expect(p.canShowBreak('game_over', 10_000)).toBe(true);
  });

  it('allows a between-rounds break only every N rounds', () => {
    const p = new AdPolicy({ cooldownMs: 0 });
    for (let i = 0; i < DEFAULT_AD_POLICY.everyNRounds; i++) p.noteRoundCompleted();
    // After N completed rounds with no break yet, a between-rounds break is due.
    expect(p.canShowBreak('between_rounds', 1_000)).toBe(true);
    p.noteBreakShown(1_000);
    // Immediately after, not enough rounds have passed.
    p.noteRoundCompleted();
    expect(p.canShowBreak('between_rounds', 2_000)).toBe(false);
  });

  it('enforces the non-rewarded cooldown window', () => {
    const p = new AdPolicy();
    p.noteRoundCompleted();
    p.noteRoundCompleted();
    expect(p.canShowBreak('game_over', 0)).toBe(true);
    p.noteBreakShown(0);
    // Within the cooldown: blocked.
    expect(p.canShowBreak('game_over', DEFAULT_AD_POLICY.cooldownMs - 1)).toBe(false);
    // After the cooldown: allowed again.
    expect(p.canShowBreak('game_over', DEFAULT_AD_POLICY.cooldownMs)).toBe(true);
  });

  it('game_over ignores the every-N-rounds rule but respects the minimum + cooldown', () => {
    const p = new AdPolicy({ cooldownMs: 0 });
    p.noteRoundCompleted();
    p.noteRoundCompleted();
    // Only 2 rounds, 0 since a (non-existent) break — between_rounds would be
    // blocked by every-N, but game_over is allowed.
    expect(p.canShowBreak('between_rounds', 5_000)).toBe(false);
    expect(p.canShowBreak('game_over', 5_000)).toBe(true);
  });
});
