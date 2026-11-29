/**
 * Seed-link helpers (Section 3.2 / Section 8). Links are deliberately short:
 * `?s=<base36 seed>&r=<round>` reproduces an exact shuffle on any device
 * (determinism lives in the Phase 1 engine). An optional `utm_content=<clipId>`
 * ties a clip to the plays it drives (used from Phase 5 onward).
 */

export interface ShuffleParams {
  seed?: string;
  startRound?: number;
}

const SEED_RE = /^[0-9a-z]{1,24}$/i;
const MAX_ROUND = 9999;

export function isValidSeed(seed: string): boolean {
  return SEED_RE.test(seed);
}

function defaultBase(): string {
  if (typeof window === 'undefined' || !window.location) return 'https://example.com/';
  return window.location.origin + window.location.pathname;
}

/** Build a shareable link to an exact shuffle. */
export function buildShuffleUrl(
  seed: string,
  round: number,
  options: { base?: string; clipId?: string } = {},
): string {
  const url = new URL(options.base ?? defaultBase());
  url.searchParams.set('s', seed);
  url.searchParams.set('r', String(Math.max(1, Math.floor(round))));
  if (options.clipId) {
    url.searchParams.set('utm_content', options.clipId);
    url.searchParams.set('utm_source', 'clip');
  }
  return url.toString();
}

/** Parse `?s=&r=` into engine inputs, ignoring anything malformed. */
export function parseShuffleParams(search: string): ShuffleParams {
  const params = new URLSearchParams(search);
  const seed = params.get('s');
  const rRaw = params.get('r');
  const result: ShuffleParams = {};
  if (seed !== null && isValidSeed(seed)) {
    result.seed = seed;
  }
  if (rRaw !== null) {
    const round = Number.parseInt(rRaw, 10);
    if (Number.isInteger(round) && round >= 1 && round <= MAX_ROUND) {
      result.startRound = round;
    }
  }
  return result;
}
