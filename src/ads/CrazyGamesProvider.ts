/**
 * CrazyGamesProvider (Section 6.1 / Phase 9): ads via the CrazyGames HTML5 SDK
 * (v3). ONLY the portal's SDK ads — no external ad network, no external login,
 * no purchases (there is no ad-free unlock on the portal).
 *
 * The SDK script is loaded dynamically so it is present only in the portal
 * build. Every SDK call is defensive: if the SDK is missing or errors (e.g. in
 * local testing, where it can't load), the game simply runs with ads disabled.
 *
 * NOTE: the exact v3 SDK surface used here (window.CrazyGames.SDK.init,
 * SDK.ad.requestAd('midgame'|'rewarded', { adFinished, adError }), and
 * SDK.game.{sdkGameLoadingStart,sdkGameLoadingStop,gameplayStart,gameplayStop})
 * must be confirmed against the current official CrazyGames docs during the
 * portal developer-tool QA before Full Launch.
 */
import type {
  AdProvider,
  BreakReason,
  BreakResult,
  RewardResult,
  RewardType,
} from './AdProvider';

type AdType = 'midgame' | 'rewarded';

interface CrazyAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

interface CrazySdk {
  init(): Promise<void>;
  environment?: string;
  ad: { requestAd(type: AdType, callbacks: CrazyAdCallbacks): void };
  game: {
    gameplayStart(): void;
    gameplayStop(): void;
    sdkGameLoadingStart(): void;
    sdkGameLoadingStop(): void;
  };
}

const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
const AD_TIMEOUT_MS = 60_000;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const el = document.createElement('script');
    el.src = src;
    el.async = true;
    el.onload = (): void => resolve();
    el.onerror = (): void => reject(new Error('CrazyGames SDK failed to load'));
    document.head.appendChild(el);
  });
}

export class CrazyGamesProvider implements AdProvider {
  readonly name = 'crazygames';
  private sdk: CrazySdk | null = null;
  private ready = false;

  async init(): Promise<void> {
    try {
      // The SDK is served by the portal; off-portal (e.g. localhost) skip it so
      // the game runs cleanly with ads disabled and no failed-load noise.
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      if (host === 'localhost' || host === '127.0.0.1' || host === '') return;

      await loadScript(SDK_URL);
      const sdk = (window as unknown as { CrazyGames?: { SDK?: CrazySdk } }).CrazyGames?.SDK;
      if (!sdk) return;
      this.sdk = sdk;
      try {
        sdk.game.sdkGameLoadingStart();
      } catch {
        // loading-start is advisory; ignore.
      }
      await sdk.init();
      this.ready = true;
    } catch {
      // SDK unavailable (e.g. local testing) — the game runs with ads disabled.
      this.sdk = null;
      this.ready = false;
    }
  }

  /** The portal build has no ad-free purchase. */
  isAdFree(): boolean {
    return false;
  }

  loadingStop(): void {
    try {
      this.sdk?.game.sdkGameLoadingStop();
    } catch {
      // advisory
    }
  }

  gameplayStart(): void {
    try {
      this.sdk?.game.gameplayStart();
    } catch {
      // advisory
    }
  }

  gameplayStop(): void {
    try {
      this.sdk?.game.gameplayStop();
    } catch {
      // advisory
    }
  }

  async showBreak(reason: BreakReason): Promise<BreakResult> {
    void reason;
    const outcome = await this.requestAd('midgame');
    return outcome === 'finished' ? 'shown' : 'error';
  }

  async showRewarded(reward: RewardType): Promise<RewardResult> {
    void reward;
    const outcome = await this.requestAd('rewarded');
    return outcome === 'finished' ? 'granted' : 'declined';
  }

  private requestAd(type: AdType): Promise<'finished' | 'error'> {
    return new Promise((resolve) => {
      if (!this.ready || !this.sdk) {
        resolve('error');
        return;
      }
      let settled = false;
      const done = (result: 'finished' | 'error'): void => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(result);
      };
      const timer = window.setTimeout(() => done('error'), AD_TIMEOUT_MS);
      try {
        this.sdk.ad.requestAd(type, {
          adFinished: () => done('finished'),
          adError: () => done('error'),
        });
      } catch {
        done('error');
      }
    });
  }
}
