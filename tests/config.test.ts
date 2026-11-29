import { describe, expect, it } from 'vitest';
import { BUILD_TARGET, CONFIG, FEATURES } from '../src/config';

describe('config (Phase 0 smoke)', () => {
  it('exposes a working title', () => {
    expect(CONFIG.title.length).toBeGreaterThan(0);
  });

  it('resolves a valid build target', () => {
    expect(['web', 'crazygames', 'none']).toContain(BUILD_TARGET);
  });

  it('keeps Daily behind a flag by default', () => {
    expect(FEATURES.FEATURE_DAILY).toBe(false);
  });

  it('keeps AdSense H5 behind a flag by default', () => {
    expect(FEATURES.FEATURE_ADSENSE_H5).toBe(false);
  });

  it('never enables the ad-free unlock in the portal build', () => {
    if (BUILD_TARGET === 'crazygames') {
      expect(FEATURES.FEATURE_ADFREE_UNLOCK).toBe(false);
    }
  });
});
