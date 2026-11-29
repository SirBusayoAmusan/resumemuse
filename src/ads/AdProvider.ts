/**
 * The ad provider boundary (Section 6.1). All ad code goes through this one
 * interface so the same game ships to the dev build (Noop), a portal
 * (CrazyGames, Phase 9) or the own site (AdSense H5, Phase 8) without touching
 * game logic. Every method is best-effort and must never throw to the caller.
 */

export type BreakReason = 'between_rounds' | 'game_over';
export type RewardType = 'second_chance' | 'slow_motion_replay';
export type BreakResult = 'shown' | 'skipped' | 'error';
export type RewardResult = 'granted' | 'declined' | 'error';

export interface AdProvider {
  /** Short id for analytics (e.g. 'noop', 'crazygames'). */
  readonly name: string;
  init(): Promise<void>;
  /** A full-screen break at a natural boundary. Never mid-shuffle. */
  showBreak(reason: BreakReason): Promise<BreakResult>;
  /** An opt-in rewarded ad; resolves 'granted' only when the reward is earned. */
  showRewarded(reward: RewardType): Promise<RewardResult>;
  /** True when the player has the ad-free unlock (breaks are skipped). */
  isAdFree(): boolean;

  // Optional portal lifecycle hooks (CrazyGames). No-ops elsewhere.
  /** Signal that initial loading has finished. */
  loadingStop?(): void;
  /** Signal that active gameplay has begun (portal may use it for ad timing). */
  gameplayStart?(): void;
  /** Signal that active gameplay has paused/ended. */
  gameplayStop?(): void;
}
