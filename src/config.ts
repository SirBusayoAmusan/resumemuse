/**
 * Central configuration: the ONE place the working title, build target and
 * feature flags live. Rename the product here (Section 0 of the build schema).
 *
 * Keep this file free of game logic — it is imported everywhere, so it must
 * stay tiny and side-effect-free.
 */

/** Build flavours. See Section 4 "Build targets". */
export type BuildTarget = 'web' | 'crazygames' | 'none';

const RAW_TARGET: string =
  // Prefer the define'd constant (set at build time); fall back to env, then 'none'.
  (typeof __BUILD_TARGET__ !== 'undefined' ? __BUILD_TARGET__ : undefined) ??
  import.meta.env?.VITE_TARGET ??
  'none';

function normaliseTarget(value: string): BuildTarget {
  switch (value) {
    case 'web':
    case 'crazygames':
    case 'none':
      return value;
    default:
      // Unknown target: fail safe to the development/no-ads build.
      return 'none';
  }
}

export const BUILD_TARGET: BuildTarget = normaliseTarget(RAW_TARGET);

/**
 * Feature flags. Defaults follow the build schema:
 *  - Daily mode is phase 2, behind a flag (off).
 *  - AdSense H5 is an application-gated product, off until approved.
 *  - The ad-free unlock is own-site only and never in the portal build.
 */
export const FEATURES = {
  /** Section 3.2 / Section 9 Phase 2: daily shuffle. */
  FEATURE_DAILY: false,
  /** Section 6.2: AdSense H5 Games Ads, behind application approval. */
  FEATURE_ADSENSE_H5: false,
  /** Section 6.4: ad-free unlock UI — own-site builds only, never the portal. */
  FEATURE_ADFREE_UNLOCK: BUILD_TARGET === 'web',
} as const;

export type FeatureFlag = keyof typeof FEATURES;

export const CONFIG = {
  /**
   * WORKING TITLE — placeholder, rename later (Section 0). This is the single
   * source of truth for the product name across UI, share cards and metadata.
   */
  title: 'Cup Shuffle',
  target: BUILD_TARGET,
  features: FEATURES,
} as const;

export type AppConfig = typeof CONFIG;
