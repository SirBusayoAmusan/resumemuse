/**
 * Game-over overlay with an INSTANT retry (Section 3.5) plus the share loop
 * (Section 8): a no-spoiler share card preview, a Share button (Web Share with
 * fallbacks) and a "Copy link to this shuffle" button. Copy is encouraging,
 * never a taunt (Section 1 rule).
 */
import { renderShareCard } from './shareCard';

export interface GameOverInfo {
  title: string;
  streak: number;
  bestStreak: number;
  round: number;
  seed: string;
  url: string;
  nearMiss: boolean;
  /** Offer a rewarded "second chance" (opt-in). */
  offerSecondChance: boolean;
  /** Offer the ad-free unlock (web build only, when not already ad-free). */
  offerAdFree: boolean;
}

export type GameOverResult = 'retry' | 'revive';

export interface ShareOutcome {
  result: 'shared' | 'copied' | 'downloaded' | 'cancelled' | 'error';
}

export interface GameOverHandlers {
  onShare: (info: GameOverInfo, canvas: HTMLCanvasElement) => Promise<ShareOutcome>;
  onCopy: (info: GameOverInfo) => Promise<boolean>;
  /** Run the rewarded second-chance ad; resolves true if the reward is granted. */
  onSecondChance: (info: GameOverInfo) => Promise<boolean>;
  /** Open the ad-free unlock flow (web build only). */
  onRemoveAds: (info: GameOverInfo) => void;
}

export interface GameOverOverlay {
  show(info: GameOverInfo): Promise<GameOverResult>;
  hide(): void;
  dispose(): void;
}

function encouragement(info: GameOverInfo): string {
  if (info.nearMiss) return 'So close!';
  if (info.streak >= 10) return 'Great run!';
  if (info.streak >= 3) return 'Nice streak!';
  return 'Good try!';
}

function flash(btn: HTMLButtonElement | null, msg: string, revertTo: string): void {
  if (!btn) return;
  btn.textContent = msg;
  window.setTimeout(() => {
    btn.textContent = revertTo;
  }, 1600);
}

export function createGameOverOverlay(
  container: HTMLElement,
  handlers: GameOverHandlers,
): GameOverOverlay {
  const root = document.createElement('div');
  root.className = 'overlay gameover hidden';
  root.innerHTML = `
    <div class="overlay-card">
      <h2 class="go-title"></h2>
      <p class="go-sub"></p>
      <div class="go-card-preview"></div>
      <div class="go-stats">
        <div><span class="go-big go-streak">0</span><span class="go-cap">streak</span></div>
        <div><span class="go-big go-best">0</span><span class="go-cap">best</span></div>
      </div>
      <button class="btn-reward go-second-chance hidden" type="button">↺ Second chance — watch a short ad</button>
      <button class="btn-primary go-retry" type="button">Play again</button>
      <div class="go-actions">
        <button class="btn-ghost go-share" type="button">Share</button>
        <button class="btn-ghost go-copy" type="button">Copy link</button>
      </div>
      ${
        __BUILD_TARGET__ === 'web'
          ? '<button class="go-adfree hidden" type="button">Remove ads</button>'
          : ''
      }
    </div>
  `;
  container.appendChild(root);

  const titleEl = root.querySelector<HTMLElement>('.go-title');
  const subEl = root.querySelector<HTMLElement>('.go-sub');
  const previewEl = root.querySelector<HTMLElement>('.go-card-preview');
  const streakEl = root.querySelector<HTMLElement>('.go-streak');
  const bestEl = root.querySelector<HTMLElement>('.go-best');
  const retryBtn = root.querySelector<HTMLButtonElement>('.go-retry');
  const shareBtn = root.querySelector<HTMLButtonElement>('.go-share');
  const copyBtn = root.querySelector<HTMLButtonElement>('.go-copy');
  const secondChanceBtn = root.querySelector<HTMLButtonElement>('.go-second-chance');
  const adFreeBtn = root.querySelector<HTMLButtonElement>('.go-adfree');

  let resolveShown: ((result: GameOverResult) => void) | null = null;
  let current: GameOverInfo | null = null;
  let canvas: HTMLCanvasElement | null = null;

  const settle = (result: GameOverResult): void => {
    const resolve = resolveShown;
    resolveShown = null;
    root.classList.add('hidden');
    resolve?.(result);
  };

  const onRetry = (): void => settle('retry');

  const onSecondChance = async (): Promise<void> => {
    if (!current || !secondChanceBtn) return;
    secondChanceBtn.disabled = true;
    secondChanceBtn.textContent = 'Loading ad…';
    const granted = await handlers.onSecondChance(current);
    secondChanceBtn.disabled = false;
    secondChanceBtn.textContent = '↺ Second chance — watch a short ad';
    if (granted) settle('revive');
  };

  const onShare = async (): Promise<void> => {
    if (!current || !canvas) return;
    const { result } = await handlers.onShare(current, canvas);
    if (result === 'copied') flash(shareBtn, 'Link copied!', 'Share');
    else if (result === 'downloaded') flash(shareBtn, 'Image saved!', 'Share');
    else if (result === 'error') flash(shareBtn, 'Try copy link', 'Share');
  };

  const onCopy = async (): Promise<void> => {
    if (!current) return;
    const ok = await handlers.onCopy(current);
    flash(copyBtn, ok ? 'Link copied!' : 'Copy failed', 'Copy link');
  };

  const onRemoveAds = (): void => {
    if (current) handlers.onRemoveAds(current);
  };

  retryBtn?.addEventListener('click', onRetry);
  shareBtn?.addEventListener('click', () => void onShare());
  copyBtn?.addEventListener('click', () => void onCopy());
  secondChanceBtn?.addEventListener('click', () => void onSecondChance());
  adFreeBtn?.addEventListener('click', onRemoveAds);

  return {
    show(info) {
      current = info;
      if (secondChanceBtn) {
        secondChanceBtn.classList.toggle('hidden', !info.offerSecondChance);
        secondChanceBtn.disabled = false;
        secondChanceBtn.textContent = '↺ Second chance — watch a short ad';
      }
      adFreeBtn?.classList.toggle('hidden', !info.offerAdFree);
      if (titleEl) titleEl.textContent = encouragement(info);
      if (subEl) {
        subEl.textContent =
          info.streak > 0
            ? `You tracked it through ${String(info.streak)} ${info.streak === 1 ? 'round' : 'rounds'}.`
            : 'Watch the cups and tap where the ball is.';
      }
      if (streakEl) streakEl.textContent = String(info.streak);
      if (bestEl) bestEl.textContent = String(info.bestStreak);

      // Render the no-spoiler share card into the preview.
      if (previewEl) {
        previewEl.textContent = '';
        canvas = renderShareCard({ title: info.title, streak: info.streak, round: info.round });
        canvas.className = 'share-card-img';
        previewEl.appendChild(canvas);
      }

      root.classList.remove('hidden');
      retryBtn?.focus();
      return new Promise<GameOverResult>((resolve) => {
        resolveShown = resolve;
      });
    },
    hide() {
      root.classList.add('hidden');
    },
    dispose() {
      retryBtn?.removeEventListener('click', onRetry);
      root.remove();
    },
  };
}
