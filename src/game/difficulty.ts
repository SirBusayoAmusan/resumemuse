/**
 * Difficulty curve (Section 3.4). Every tunable lives here as a named constant
 * so the curve can be retuned from `round_end` analytics data, not by feel.
 *
 * Pure functions of the round number only — no RNG, no state.
 */

export type SwapPattern = 'adjacent' | 'cross' | 'rotate';

/** All difficulty knobs. Starting heuristics — replace with measured data. */
export const DIFFICULTY = {
  /** Cup count tiers, applied by highest matching `fromRound`. */
  cupTiers: [
    { fromRound: 1, cups: 3 },
    { fromRound: 8, cups: 4 },
    { fromRound: 15, cups: 5 },
  ],
  /** swaps = min(max, base + floor(round * slope)). */
  swapCountBase: 3,
  swapCountSlope: 0.8,
  swapCountMax: 20,
  /** seconds per swap = max(min, base * decay^round). */
  swapSecondsBase: 0.9,
  swapSecondsDecay: 0.93,
  swapSecondsMin: 0.18,
  /** Pattern unlocks. Adjacent is always available; cross + rotate come early
   * so the shuffle mixes directions instead of reading as straight lanes. */
  crossFromRound: 2,
  rotateFromRound: 5,
  /** Juice / misdirection unlocks. */
  fakeOutFromRound: 10,
  stressorsFromRound: 12,
  /** Chance a non-final swap carries a fake-out, once enabled. */
  fakeOutProbability: 0.35,
  /** Rounds per level (for the "Level N" progression). */
  roundsPerLevel: 5,
  /** Decision timer: seconds = max(min, base - round*step). Floored at 5s. */
  decisionBase: 12,
  decisionStep: 0.5,
  decisionMin: 5,
} as const;

/** Which level a round belongs to (1-based). */
export function levelForRound(round: number): number {
  assertValidRound(round);
  return Math.floor((round - 1) / DIFFICULTY.roundsPerLevel) + 1;
}

/** Seconds the player gets to decide after the shuffle — shrinks, floored at 5s. */
export function decisionSecondsForRound(round: number): number {
  assertValidRound(round);
  return Math.max(DIFFICULTY.decisionMin, DIFFICULTY.decisionBase - round * DIFFICULTY.decisionStep);
}

export interface RoundDifficulty {
  round: number;
  cups: number;
  swapCount: number;
  swapSeconds: number;
  patterns: SwapPattern[];
  fakeOutsEnabled: boolean;
  visualStressors: boolean;
}

export function assertValidRound(round: number): void {
  if (!Number.isInteger(round) || round < 1) {
    throw new RangeError(`round must be a positive integer, received ${String(round)}`);
  }
}

export function cupsForRound(round: number): number {
  assertValidRound(round);
  let cups: number = DIFFICULTY.cupTiers[0].cups;
  for (const tier of DIFFICULTY.cupTiers) {
    if (round >= tier.fromRound) {
      cups = tier.cups;
    }
  }
  return cups;
}

export function swapCountForRound(round: number): number {
  assertValidRound(round);
  return Math.min(
    DIFFICULTY.swapCountMax,
    DIFFICULTY.swapCountBase + Math.floor(round * DIFFICULTY.swapCountSlope),
  );
}

export function swapSecondsForRound(round: number): number {
  assertValidRound(round);
  return Math.max(
    DIFFICULTY.swapSecondsMin,
    DIFFICULTY.swapSecondsBase * Math.pow(DIFFICULTY.swapSecondsDecay, round),
  );
}

export function allowedPatterns(round: number): SwapPattern[] {
  assertValidRound(round);
  const patterns: SwapPattern[] = ['adjacent'];
  if (round >= DIFFICULTY.crossFromRound) {
    patterns.push('cross');
  }
  if (round >= DIFFICULTY.rotateFromRound) {
    patterns.push('rotate');
  }
  return patterns;
}

export function fakeOutsEnabled(round: number): boolean {
  assertValidRound(round);
  return round >= DIFFICULTY.fakeOutFromRound;
}

export function visualStressorsEnabled(round: number): boolean {
  assertValidRound(round);
  return round >= DIFFICULTY.stressorsFromRound;
}

export function difficultyForRound(round: number): RoundDifficulty {
  return {
    round,
    cups: cupsForRound(round),
    swapCount: swapCountForRound(round),
    swapSeconds: swapSecondsForRound(round),
    patterns: allowedPatterns(round),
    fakeOutsEnabled: fakeOutsEnabled(round),
    visualStressors: visualStressorsEnabled(round),
  };
}
