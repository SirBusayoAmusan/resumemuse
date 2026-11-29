/**
 * Choose the ad provider for the current build target (Section 4):
 *  - crazygames → the portal SDK (CrazyGamesProvider); no external ads.
 *  - web / none → NoopProvider (fake ad). The AdSense H5 provider for the web
 *    build lands later, behind FEATURE_ADSENSE_H5.
 */
import type { AdProvider } from './AdProvider';
import { NoopProvider } from './NoopProvider';
import { CrazyGamesProvider } from './CrazyGamesProvider';
import { CONFIG } from '../config';

export function createAdProvider(container: HTMLElement): AdProvider {
  if (CONFIG.target === 'crazygames') {
    return new CrazyGamesProvider();
  }
  return new NoopProvider({ container });
}
