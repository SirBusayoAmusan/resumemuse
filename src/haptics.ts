/**
 * Haptics (Section 3.5): `navigator.vibrate` where supported, gated by the
 * player's haptics preference and silently a no-op everywhere else.
 */
import type { PreferencesStore } from './settings/preferences';

export interface Haptics {
  buzz(pattern: number | number[]): void;
}

export const HAPTIC = {
  select: 12,
  correct: [22] as number[],
  wrong: [40, 30, 40] as number[],
} as const;

export function createHaptics(prefs: PreferencesStore): Haptics {
  const supported = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  return {
    buzz(pattern) {
      if (!supported || !prefs.get().haptics) return;
      try {
        navigator.vibrate(pattern);
      } catch {
        // Some browsers throw if called without a user gesture — ignore.
      }
    },
  };
}
