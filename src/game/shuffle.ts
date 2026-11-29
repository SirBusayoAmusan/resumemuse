/**
 * Deterministic shuffle generator (Section 3.3). Given `(seed, round)` it
 * produces the cup count, the ball's start position, an ordered list of swaps
 * with durations, and the final ball position — all reproducible everywhere.
 *
 * No graphics here; this is the pure engine the renderer and clip loop consume.
 */
import {
  DIFFICULTY,
  difficultyForRound,
  type SwapPattern,
} from './difficulty';
import { makeRng, roundSeed, type Rng } from './rng';

/** Swap two cups (adjacent neighbours, or a non-adjacent "cross"). */
export interface PairMove {
  kind: 'adjacent' | 'cross';
  a: number;
  b: number;
}

/** Rotate three cups in a 3-cycle. `cw`: p0→p1→p2→p0; `ccw` is the reverse. */
export interface RotateMove {
  kind: 'rotate';
  positions: [number, number, number];
  direction: 'cw' | 'ccw';
}

export type SwapMove = PairMove | RotateMove;

export interface SwapStep {
  /** 0-based position in the ordered sequence. */
  index: number;
  move: SwapMove;
  durationSec: number;
  /**
   * A visual feint during this step: the cup at `position` lifts halfway and
   * drops. Never the ball's cup (fairness, Section 3.4). `null` when none.
   */
  fakeOut: { position: number } | null;
}

export interface ShuffleRound {
  seed: string;
  round: number;
  cups: number;
  ballStart: number;
  ballFinal: number;
  steps: SwapStep[];
  /** Slow camera sway / glints enabled (Section 3.4). Render-only hint. */
  visualStressors: boolean;
}

/**
 * Where a cup currently at `pos` ends up after `move`. The single source of
 * truth for how a move permutes positions — the renderer animates toward this.
 */
export function applyMoveToPosition(move: SwapMove, pos: number): number {
  if (move.kind === 'rotate') {
    const [p0, p1, p2] = move.positions;
    if (move.direction === 'cw') {
      if (pos === p0) return p1;
      if (pos === p1) return p2;
      if (pos === p2) return p0;
    } else {
      if (pos === p0) return p2;
      if (pos === p2) return p1;
      if (pos === p1) return p0;
    }
    return pos;
  }
  if (pos === move.a) return move.b;
  if (pos === move.b) return move.a;
  return pos;
}

/** All ordered non-adjacent position pairs (a < b, b - a >= 2). */
function nonAdjacentPairs(cups: number): Array<[number, number]> {
  const pairs: Array<[number, number]> = [];
  for (let a = 0; a < cups; a++) {
    for (let b = a + 2; b < cups; b++) {
      pairs.push([a, b]);
    }
  }
  return pairs;
}

/** Three distinct positions (partial Fisher-Yates), in draw order. */
function triplePositions(rng: Rng, cups: number): [number, number, number] {
  const pool = Array.from({ length: cups }, (_, i) => i);
  for (let i = 0; i < 3; i++) {
    const j = i + rng.int(cups - i);
    const tmp = pool[i] as number;
    pool[i] = pool[j] as number;
    pool[j] = tmp;
  }
  return [pool[0] as number, pool[1] as number, pool[2] as number];
}

function buildMove(rng: Rng, pattern: SwapPattern, cups: number): SwapMove {
  if (pattern === 'adjacent') {
    const i = rng.int(cups - 1);
    return { kind: 'adjacent', a: i, b: i + 1 };
  }
  if (pattern === 'cross') {
    const [a, b] = rng.pick(nonAdjacentPairs(cups));
    return { kind: 'cross', a, b };
  }
  return {
    kind: 'rotate',
    positions: triplePositions(rng, cups),
    direction: rng.bool() ? 'cw' : 'ccw',
  };
}

/** Pick a fake-out cup, never one holding the ball before or after the swap. */
function pickFakeOut(rng: Rng, cups: number, exclude: ReadonlySet<number>): number | null {
  const candidates: number[] = [];
  for (let i = 0; i < cups; i++) {
    if (!exclude.has(i)) {
      candidates.push(i);
    }
  }
  return candidates.length === 0 ? null : rng.pick(candidates);
}

/**
 * Generate the full, deterministic shuffle for one round.
 * Validates `round` (throws on non-positive / non-integer).
 */
export function generateRound(seed: string, round: number): ShuffleRound {
  const diff = difficultyForRound(round); // also validates `round`
  const rng = makeRng(roundSeed(seed, round));
  const cups = diff.cups;

  const ballStart = rng.int(cups);
  let ball = ballStart;

  const steps: SwapStep[] = [];
  for (let i = 0; i < diff.swapCount; i++) {
    const isFinal = i === diff.swapCount - 1;
    const pattern = rng.pick(diff.patterns);
    const move = buildMove(rng, pattern, cups);

    const preBall = ball;
    ball = applyMoveToPosition(move, ball);

    let fakeOut: { position: number } | null = null;
    if (diff.fakeOutsEnabled && !isFinal && rng.bool(DIFFICULTY.fakeOutProbability)) {
      const position = pickFakeOut(rng, cups, new Set([preBall, ball]));
      if (position !== null) {
        fakeOut = { position };
      }
    }

    steps.push({ index: i, move, durationSec: diff.swapSeconds, fakeOut });
  }

  return {
    seed,
    round,
    cups,
    ballStart,
    ballFinal: ball,
    steps,
    visualStressors: diff.visualStressors,
  };
}
