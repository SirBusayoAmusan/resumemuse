/**
 * Ad placement rules (Section 6.3). Pure, deterministic bookkeeping so the
 * frequency caps can be unit-tested:
 *  - never within the first N completed rounds of a visit,
 *  - between-rounds breaks no more often than every M rounds,
 *  - at most one non-rewarded break per cooldown window,
 *  - (never mid-shuffle — enforced by WHERE the controller calls this).
 * State is per-visit and persists across runs within a session.
 */
import type { BreakReason } from './AdProvider';

export interface AdPolicyConfig {
  /** Between-rounds breaks only every this many rounds. */
  everyNRounds: number;
  /** No ads until this many rounds have completed this visit. */
  minCompletedRounds: number;
  /** Minimum gap between non-rewarded breaks. */
  cooldownMs: number;
}

export const DEFAULT_AD_POLICY: AdPolicyConfig = {
  everyNRounds: 4,
  minCompletedRounds: 2,
  cooldownMs: 90_000,
};

export class AdPolicy {
  private readonly cfg: AdPolicyConfig;
  private completedRounds = 0;
  private roundsSinceBreak = 0;
  private lastBreakMs = Number.NEGATIVE_INFINITY;

  constructor(cfg: Partial<AdPolicyConfig> = {}) {
    this.cfg = { ...DEFAULT_AD_POLICY, ...cfg };
  }

  /** Call once per completed round (correct or wrong). */
  noteRoundCompleted(): void {
    this.completedRounds += 1;
    this.roundsSinceBreak += 1;
  }

  /** Whether a non-rewarded break may be shown now. */
  canShowBreak(reason: BreakReason, nowMs: number): boolean {
    if (this.completedRounds < this.cfg.minCompletedRounds) return false;
    if (nowMs - this.lastBreakMs < this.cfg.cooldownMs) return false;
    if (reason === 'between_rounds' && this.roundsSinceBreak < this.cfg.everyNRounds) return false;
    return true;
  }

  /** Call after a break is actually shown. */
  noteBreakShown(nowMs: number): void {
    this.lastBreakMs = nowMs;
    this.roundsSinceBreak = 0;
  }

  get completed(): number {
    return this.completedRounds;
  }

  get sinceBreak(): number {
    return this.roundsSinceBreak;
  }
}
