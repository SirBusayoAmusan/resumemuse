/**
 * NoopProvider (Section 6.1): the development/default ad provider. It shows a
 * clearly-labelled FAKE ad overlay so placement and timing can be tested
 * without any ad network. Rewarded ads grant on completion and decline on skip;
 * if the player is ad-free, breaks are skipped and rewards are granted free.
 */
import type {
  AdProvider,
  BreakReason,
  BreakResult,
  RewardResult,
  RewardType,
} from './AdProvider';
import { isAdFree } from '../monetization/entitlement';

export interface NoopConfig {
  container: HTMLElement;
  breakMs?: number;
  rewardMs?: number;
}

export class NoopProvider implements AdProvider {
  readonly name = 'noop';
  private readonly container: HTMLElement;
  private readonly breakMs: number;
  private readonly rewardMs: number;

  constructor(cfg: NoopConfig) {
    this.container = cfg.container;
    this.breakMs = cfg.breakMs ?? 1200;
    this.rewardMs = cfg.rewardMs ?? 1800;
  }

  init(): Promise<void> {
    return Promise.resolve();
  }

  isAdFree(): boolean {
    return isAdFree();
  }

  async showBreak(reason: BreakReason): Promise<BreakResult> {
    if (this.isAdFree()) return 'skipped';
    try {
      const label = reason === 'game_over' ? 'Ad break' : 'Quick ad';
      await this.fakeAd(label, this.breakMs, false);
      return 'shown';
    } catch {
      return 'error';
    }
  }

  async showRewarded(reward: RewardType): Promise<RewardResult> {
    const label = reward === 'second_chance' ? 'Second chance' : 'Slow-mo replay';
    if (this.isAdFree()) return 'granted'; // paid player gets the bonus free
    try {
      const outcome = await this.fakeAd(`Rewarded · ${label}`, this.rewardMs, true);
      return outcome === 'completed' ? 'granted' : 'declined';
    } catch {
      return 'error';
    }
  }

  private fakeAd(label: string, ms: number, rewarded: boolean): Promise<'completed' | 'skipped'> {
    return new Promise((resolve) => {
      const root = document.createElement('div');
      root.className = 'fake-ad';
      root.innerHTML = `
        <div class="fake-ad-card">
          <div class="fake-ad-tag">Advertisement (demo)</div>
          <div class="fake-ad-label"></div>
          <div class="fake-ad-bar"><div class="fake-ad-fill"></div></div>
          <button class="btn-ghost fake-ad-skip" type="button"></button>
        </div>`;
      const labelEl = root.querySelector<HTMLElement>('.fake-ad-label');
      if (labelEl) labelEl.textContent = label;
      const skip = root.querySelector<HTMLButtonElement>('.fake-ad-skip');
      if (skip) skip.textContent = rewarded ? 'Skip (no reward)' : 'Skip';
      this.container.appendChild(root);

      const fill = root.querySelector<HTMLElement>('.fake-ad-fill');
      requestAnimationFrame(() => {
        if (fill) {
          fill.style.transition = `width ${String(ms)}ms linear`;
          fill.style.width = '100%';
        }
      });

      let done = false;
      const finish = (res: 'completed' | 'skipped'): void => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        root.remove();
        resolve(res);
      };
      const timer = window.setTimeout(() => finish('completed'), ms);
      skip?.addEventListener('click', () => finish('skipped'));
    });
  }
}
