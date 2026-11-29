/**
 * Seeded pseudo-random number generation (Section 3.3).
 *
 * mulberry32 gives a fast, deterministic 32-bit PRNG. String seeds are hashed
 * to a 32-bit integer so links can carry short, tidy base36 seeds. The whole
 * game's randomness flows through `makeRng`, which is the key to making
 * `(seed, round)` reproduce an identical shuffle everywhere.
 */

/** xmur3-style string hash → unsigned 32-bit integer. Stable and portable. */
export function hashStringToInt(input: string): number {
  let h = 1779033703 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    h = Math.imul(h ^ input.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

/** mulberry32 PRNG: returns a function producing floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return function next(): number {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Rng {
  /** Next float in [0, 1). */
  next(): number;
  /** Integer in [0, maxExclusive). */
  int(maxExclusive: number): number;
  /** Uniformly pick an element. Throws on empty input. */
  pick<T>(items: readonly T[]): T;
  /** True with the given probability (default 0.5). */
  bool(probability?: number): boolean;
}

export function makeRng(seedInt: number): Rng {
  const gen = mulberry32(seedInt | 0);
  const int = (maxExclusive: number): number => {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
      throw new RangeError(`int(maxExclusive) needs a positive integer, received ${String(maxExclusive)}`);
    }
    return Math.floor(gen() * maxExclusive);
  };
  return {
    next: gen,
    int,
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) {
        throw new RangeError('pick() called with an empty array');
      }
      return items[int(items.length)] as T;
    },
    bool(probability = 0.5): boolean {
      return gen() < probability;
    },
  };
}

/**
 * Derive an integer seed for one round. Depends ONLY on (seed, round), so the
 * sequence for round N is independent of how the player reached it.
 */
export function roundSeed(seed: string, round: number): number {
  return hashStringToInt(`${seed}#${round}`);
}

/** Short base36 seed for a fresh run (non-deterministic by design). */
export function randomSeed(length = 6): string {
  let out = '';
  while (out.length < length) {
    out += Math.floor(Math.random() * 0x7fffffff).toString(36);
  }
  return out.slice(0, length);
}

/** UTC date key `YYYY-MM-DD` — the basis for the Daily seed (Phase 2). */
export function utcDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Deterministic seed for the given UTC day. Built now (Section 3.2) so Daily
 * mode is a small, flag-gated addition later.
 */
export function dailySeed(date: Date = new Date()): string {
  return hashStringToInt(`daily:${utcDateKey(date)}`).toString(36);
}
