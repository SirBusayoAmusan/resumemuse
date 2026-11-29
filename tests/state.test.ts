import { describe, expect, it } from 'vitest';
import {
  guess,
  keepGoing,
  loadBestStreak,
  nextRound,
  retry,
  saveBestStreak,
  startGame,
} from '../src/game/state';

/** A neighbour of `ball` that is in range and not the ball (for near-miss). */
function adjacentWrong(ball: number, cups: number): number {
  return ball > 0 ? ball - 1 : Math.min(ball + 1, cups - 1);
}

/** A guess that is neither correct nor adjacent, when the board allows one. */
function farWrong(ball: number, cups: number): number | null {
  for (let i = 0; i < cups; i++) {
    if (i !== ball && Math.abs(i - ball) !== 1) return i;
  }
  return null;
}

describe('startGame', () => {
  it('defaults to a fresh endless run', () => {
    const s = startGame();
    expect(s.mode).toBe('endless');
    expect(s.round).toBe(1);
    expect(s.streak).toBe(0);
    expect(s.phase).toBe('playing');
    expect(s.current.round).toBe(1);
  });

  it('starts a Seed Challenge at an exact seed and round', () => {
    const s = startGame({ mode: 'seed', seed: 'abc', startRound: 4 });
    expect(s.seed).toBe('abc');
    expect(s.startRound).toBe(4);
    expect(s.round).toBe(4);
    expect(s.current).toEqual(startGame({ mode: 'seed', seed: 'abc', startRound: 4 }).current);
  });

  it('normalises invalid start rounds to 1', () => {
    expect(startGame({ seed: 'z', startRound: 0 }).round).toBe(1);
    expect(startGame({ seed: 'z', startRound: -5 }).round).toBe(1);
    expect(startGame({ seed: 'z', startRound: 2.5 }).round).toBe(1);
  });
});

describe('guess', () => {
  it('correct guess reveals and grows the streak + best', () => {
    const s = startGame({ mode: 'seed', seed: 'abc', startRound: 1 });
    const after = guess(s, s.current.ballFinal);
    expect(after.phase).toBe('revealed');
    expect(after.streak).toBe(1);
    expect(after.bestStreak).toBe(1);
    expect(after.lastGuess).toEqual({ position: s.current.ballFinal, correct: true, nearMiss: false });
  });

  it('wrong guess ends the game', () => {
    const s = startGame({ mode: 'seed', seed: 'abc', startRound: 1 });
    const wrong = (s.current.ballFinal + 1) % s.current.cups;
    const after = guess(s, wrong);
    expect(after.phase).toBe('gameover');
    expect(after.lastGuess?.correct).toBe(false);
  });

  it('flags a near miss on an adjacent wrong guess', () => {
    const s = startGame({ mode: 'seed', seed: 'abc', startRound: 1 });
    const near = adjacentWrong(s.current.ballFinal, s.current.cups);
    const after = guess(s, near);
    expect(after.lastGuess?.correct).toBe(false);
    expect(after.lastGuess?.nearMiss).toBe(true);
  });

  it('does not flag a near miss on a far wrong guess', () => {
    // Round 8 uses 4 cups, so a non-adjacent wrong guess always exists.
    const s = startGame({ mode: 'seed', seed: 'abc', startRound: 8 });
    const far = farWrong(s.current.ballFinal, s.current.cups);
    expect(far).not.toBeNull();
    const after = guess(s, far as number);
    expect(after.lastGuess?.nearMiss).toBe(false);
  });

  it('is a no-op when not playing', () => {
    const s = startGame({ mode: 'seed', seed: 'abc', startRound: 1 });
    const over = guess(s, (s.current.ballFinal + 1) % s.current.cups);
    expect(guess(over, over.current.ballFinal)).toBe(over);
  });
});

describe('progression', () => {
  it('nextRound advances and regenerates, only from revealed', () => {
    const s = startGame({ mode: 'seed', seed: 'abc', startRound: 1 });
    const revealed = guess(s, s.current.ballFinal);
    const next = nextRound(revealed);
    expect(next.round).toBe(2);
    expect(next.phase).toBe('playing');
    expect(next.current.round).toBe(2);
    expect(next.lastGuess).toBeNull();
    // Ignored when not revealed.
    expect(nextRound(s)).toBe(s);
  });

  it('keepGoing continues the same seed as an endless run', () => {
    const s = startGame({ mode: 'seed', seed: 'abc', startRound: 3 });
    const revealed = guess(s, s.current.ballFinal);
    const cont = keepGoing(revealed);
    expect(cont.mode).toBe('endless');
    expect(cont.seed).toBe('abc');
    expect(cont.round).toBe(4);
    expect(cont.phase).toBe('playing');
  });
});

describe('retry (instant)', () => {
  it('endless retry starts a fresh run and keeps best streak', () => {
    let s = startGame({ mode: 'endless', seed: 'abc', startRound: 1 });
    s = guess(s, s.current.ballFinal); // streak 1, best 1
    s = { ...s, phase: 'gameover' };
    const again = retry(s);
    expect(again.mode).toBe('endless');
    expect(again.round).toBe(1);
    expect(again.streak).toBe(0);
    expect(again.bestStreak).toBe(1);
    expect(again.phase).toBe('playing');
  });

  it('seed retry replays the exact challenge', () => {
    const s = startGame({ mode: 'seed', seed: 'abc', startRound: 5, bestStreak: 2 });
    const again = retry({ ...s, phase: 'gameover' });
    expect(again.mode).toBe('seed');
    expect(again.seed).toBe('abc');
    expect(again.round).toBe(5);
    expect(again.bestStreak).toBe(2);
    expect(again.current).toEqual(s.current);
  });
});

describe('best-streak persistence', () => {
  it('reads 0 and never throws without localStorage (node)', () => {
    expect(loadBestStreak()).toBe(0);
    expect(() => saveBestStreak(9)).not.toThrow();
  });
});
