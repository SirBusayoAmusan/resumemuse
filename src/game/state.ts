/**
 * Round / streak state machine (Section 3.1, 3.2). Pure, graphics-free reducers
 * returning new state objects, so the renderer and React/DOM layers can treat
 * it as a store. Best-streak persistence is isolated in storage helpers that
 * wrap `localStorage` in try/catch and tolerate blocked/empty storage.
 */
import { dailySeed, randomSeed } from './rng';
import { generateRound, type ShuffleRound } from './shuffle';

export type Mode = 'seed' | 'endless' | 'daily';
export type Phase = 'playing' | 'revealed' | 'gameover';

export interface GuessResult {
  position: number;
  correct: boolean;
  /** Wrong, but the chosen cup was next to the ball (Section 3.5 "So close!"). */
  nearMiss: boolean;
}

export interface GameState {
  mode: Mode;
  seed: string;
  /** The round a run begins on (1 for endless/daily; challenge round for seed). */
  startRound: number;
  round: number;
  streak: number;
  bestStreak: number;
  phase: Phase;
  current: ShuffleRound;
  lastGuess: GuessResult | null;
}

export interface StartOptions {
  mode?: Mode;
  seed?: string;
  startRound?: number;
  bestStreak?: number;
}

function resolveSeed(mode: Mode, seed: string | undefined): string {
  if (seed !== undefined && seed.length > 0) return seed;
  return mode === 'daily' ? dailySeed() : randomSeed();
}

function normaliseStartRound(startRound: number | undefined): number {
  if (startRound === undefined || !Number.isInteger(startRound) || startRound < 1) {
    return 1;
  }
  return startRound;
}

/** Begin a fresh run. Seed Challenge replays an exact `(seed, startRound)`. */
export function startGame(options: StartOptions = {}): GameState {
  const mode = options.mode ?? 'endless';
  const seed = resolveSeed(mode, options.seed);
  const startRound = normaliseStartRound(options.startRound);
  return {
    mode,
    seed,
    startRound,
    round: startRound,
    streak: 0,
    bestStreak: options.bestStreak ?? 0,
    phase: 'playing',
    current: generateRound(seed, startRound),
    lastGuess: null,
  };
}

/** Submit a guess. No-op unless currently playing. */
export function guess(state: GameState, position: number): GameState {
  if (state.phase !== 'playing') return state;

  const ball = state.current.ballFinal;
  const correct = position === ball;
  // position < 0 is a timeout (no pick) — not a near miss.
  const nearMiss = !correct && position >= 0 && Math.abs(position - ball) === 1;
  const result: GuessResult = { position, correct, nearMiss };

  if (correct) {
    const streak = state.streak + 1;
    return {
      ...state,
      phase: 'revealed',
      streak,
      bestStreak: Math.max(state.bestStreak, streak),
      lastGuess: result,
    };
  }

  return { ...state, phase: 'gameover', lastGuess: result };
}

/** Advance to the next round after a correct guess. */
export function nextRound(state: GameState): GameState {
  if (state.phase !== 'revealed') return state;
  const round = state.round + 1;
  return {
    ...state,
    round,
    phase: 'playing',
    current: generateRound(state.seed, round),
    lastGuess: null,
  };
}

/**
 * "Keep going" after a Seed Challenge round: continue on the same seed but as an
 * Endless run, so a later retry starts a fresh endless run (Section 3.2).
 */
export function keepGoing(state: GameState): GameState {
  if (state.phase !== 'revealed') return state;
  return nextRound({ ...state, mode: 'endless' });
}

/**
 * Second chance (Section 6.3 rewarded): from game over, continue to the next
 * round keeping the streak, as if the failed round were forgiven.
 */
export function reviveToNextRound(state: GameState): GameState {
  const round = state.round + 1;
  return {
    ...state,
    round,
    phase: 'playing',
    current: generateRound(state.seed, round),
    lastGuess: null,
  };
}

/** Instant retry from game over (Section 3.5 — never make the player wait). */
export function retry(state: GameState): GameState {
  const bestStreak = state.bestStreak;
  if (state.mode === 'seed') {
    return startGame({ mode: 'seed', seed: state.seed, startRound: state.startRound, bestStreak });
  }
  if (state.mode === 'daily') {
    return startGame({ mode: 'daily', seed: state.seed, startRound: 1, bestStreak });
  }
  // Endless: a brand-new random run.
  return startGame({ mode: 'endless', startRound: 1, bestStreak });
}

// --- Best-streak persistence (tolerant of blocked/empty storage) ---

const BEST_STREAK_KEY = 'cupshuffle.bestStreak';

export function loadBestStreak(): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const raw = localStorage.getItem(BEST_STREAK_KEY);
    if (raw === null) return 0;
    const value = Number.parseInt(raw, 10);
    return Number.isFinite(value) && value >= 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function saveBestStreak(value: number): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(BEST_STREAK_KEY, String(Math.max(0, Math.floor(value))));
  } catch {
    // Storage blocked (private mode) or full — ignore, game continues.
  }
}
