import { describe, expect, it } from 'vitest';
import {
  allowedPatterns,
  cupsForRound,
  swapCountForRound,
  swapSecondsForRound,
} from '../src/game/difficulty';
import {
  applyMoveToPosition,
  generateRound,
  type ShuffleRound,
} from '../src/game/shuffle';

/**
 * INDEPENDENT reference: track cup LABELS through the slots (not the engine's
 * ball-position fold), then report where the ball's original cup ended up.
 * If this agrees with `ballFinal`, the engine tracked the ball correctly.
 */
function simulateBallPosition(round: ShuffleRound): number {
  const slots = Array.from({ length: round.cups }, (_, i) => i); // slots[pos] = cupLabel
  const ballLabel = slots[round.ballStart] as number;

  for (const step of round.steps) {
    const m = step.move;
    if (m.kind === 'rotate') {
      const [p0, p1, p2] = m.positions;
      const a = slots[p0] as number;
      const b = slots[p1] as number;
      const c = slots[p2] as number;
      if (m.direction === 'cw') {
        slots[p1] = a;
        slots[p2] = b;
        slots[p0] = c;
      } else {
        slots[p2] = a;
        slots[p1] = c;
        slots[p0] = b;
      }
    } else {
      const t = slots[m.a] as number;
      slots[m.a] = slots[m.b] as number;
      slots[m.b] = t;
    }
  }
  return slots.indexOf(ballLabel);
}

const SEEDS = ['abc', 'xyz9', 'k3', 'seed-two', 'zzz', '0', 'A'];

describe('determinism', () => {
  it('produces identical output for the same (seed, round)', () => {
    expect(generateRound('abc', 7)).toEqual(generateRound('abc', 7));
  });

  it('round N is independent of generation order', () => {
    const direct = generateRound('abc', 9);
    // Generate other rounds before/after; must not affect round 9.
    generateRound('abc', 1);
    generateRound('abc', 20);
    generateRound('other', 9);
    expect(generateRound('abc', 9)).toEqual(direct);
  });

  it('different seeds generally differ', () => {
    expect(generateRound('abc', 5)).not.toEqual(generateRound('abd', 5));
  });
});

describe('ball tracking is correct through every swap', () => {
  it('matches an independent label-tracking simulation', () => {
    for (const seed of SEEDS) {
      for (let round = 1; round <= 40; round++) {
        const r = generateRound(seed, round);
        expect(simulateBallPosition(r)).toBe(r.ballFinal);
      }
    }
  });

  it('matches re-folding the moves from ballStart', () => {
    for (const seed of SEEDS) {
      for (let round = 1; round <= 40; round++) {
        const r = generateRound(seed, round);
        let pos = r.ballStart;
        for (const step of r.steps) pos = applyMoveToPosition(step.move, pos);
        expect(pos).toBe(r.ballFinal);
      }
    }
  });
});

describe('structure matches the difficulty curve', () => {
  it('cup count, step count and durations follow the curve', () => {
    for (let round = 1; round <= 40; round++) {
      const r = generateRound('struct', round);
      expect(r.cups).toBe(cupsForRound(round));
      expect(r.steps.length).toBe(swapCountForRound(round));
      expect(r.ballStart).toBeGreaterThanOrEqual(0);
      expect(r.ballStart).toBeLessThan(r.cups);
      for (const step of r.steps) {
        expect(step.durationSec).toBeCloseTo(swapSecondsForRound(round), 10);
      }
    }
  });

  it('moves reference only valid, in-range positions', () => {
    for (const seed of SEEDS) {
      for (let round = 1; round <= 40; round++) {
        const r = generateRound(seed, round);
        r.steps.forEach((step, i) => {
          expect(step.index).toBe(i);
          const m = step.move;
          if (m.kind === 'rotate') {
            const set = new Set(m.positions);
            expect(set.size).toBe(3);
            for (const p of m.positions) {
              expect(p).toBeGreaterThanOrEqual(0);
              expect(p).toBeLessThan(r.cups);
            }
          } else if (m.kind === 'adjacent') {
            expect(m.b).toBe(m.a + 1);
            expect(m.a).toBeGreaterThanOrEqual(0);
            expect(m.b).toBeLessThan(r.cups);
          } else {
            expect(Math.abs(m.a - m.b)).toBeGreaterThanOrEqual(2);
            expect(m.a).toBeGreaterThanOrEqual(0);
            expect(m.b).toBeLessThan(r.cups);
          }
        });
      }
    }
  });
});

describe('pattern gating', () => {
  it('never uses a pattern before it is unlocked', () => {
    for (const seed of SEEDS) {
      for (let round = 1; round <= 40; round++) {
        const allowed = new Set(allowedPatterns(round));
        for (const step of generateRound(seed, round).steps) {
          expect(allowed.has(step.move.kind)).toBe(true);
        }
      }
    }
  });
});

describe('fake-out fairness (Section 3.4)', () => {
  it('no fake-outs before round 10', () => {
    for (const seed of SEEDS) {
      for (let round = 1; round <= 9; round++) {
        for (const step of generateRound(seed, round).steps) {
          expect(step.fakeOut).toBeNull();
        }
      }
    }
  });

  it('fake-outs never fall on the final step and never on the ball cup', () => {
    for (const seed of SEEDS) {
      for (let round = 10; round <= 40; round++) {
        const r = generateRound(seed, round);
        let pos = r.ballStart;
        r.steps.forEach((step, i) => {
          const preBall = pos;
          pos = applyMoveToPosition(step.move, pos);
          if (step.fakeOut !== null) {
            expect(i).not.toBe(r.steps.length - 1); // not the final step
            expect(step.fakeOut.position).toBeGreaterThanOrEqual(0);
            expect(step.fakeOut.position).toBeLessThan(r.cups);
            expect(step.fakeOut.position).not.toBe(preBall);
            expect(step.fakeOut.position).not.toBe(pos);
          }
        });
      }
    }
  });
});
