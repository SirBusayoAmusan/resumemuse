/**
 * Game-over overlay with an INSTANT retry (Section 3.5 — never make the player
 * wait). Copy is encouraging, never a taunt (Section 1 hard rule). The mascot
 * reaction is layered on in Phase 3; this is the functional shell.
 */

export interface GameOverInfo {
  streak: number;
  bestStreak: number;
  round: number;
  nearMiss: boolean;
}

export interface GameOverOverlay {
  show(info: GameOverInfo): Promise<void>;
  hide(): void;
  dispose(): void;
}

function encouragement(info: GameOverInfo): string {
  if (info.nearMiss) return 'So close!';
  if (info.streak >= 10) return 'Great run!';
  if (info.streak >= 3) return 'Nice streak!';
  return 'Good try!';
}

export function createGameOverOverlay(container: HTMLElement): GameOverOverlay {
  const root = document.createElement('div');
  root.className = 'overlay gameover hidden';
  root.innerHTML = `
    <div class="overlay-card">
      <h2 class="go-title"></h2>
      <p class="go-sub"></p>
      <div class="go-stats">
        <div><span class="go-big go-streak">0</span><span class="go-cap">streak</span></div>
        <div><span class="go-big go-best">0</span><span class="go-cap">best</span></div>
      </div>
      <button class="btn-primary go-retry" type="button">Play again</button>
    </div>
  `;
  container.appendChild(root);

  const titleEl = root.querySelector<HTMLElement>('.go-title');
  const subEl = root.querySelector<HTMLElement>('.go-sub');
  const streakEl = root.querySelector<HTMLElement>('.go-streak');
  const bestEl = root.querySelector<HTMLElement>('.go-best');
  const retryBtn = root.querySelector<HTMLButtonElement>('.go-retry');

  let resolveShown: (() => void) | null = null;

  const onRetry = (): void => {
    const resolve = resolveShown;
    resolveShown = null;
    root.classList.add('hidden');
    resolve?.();
  };
  retryBtn?.addEventListener('click', onRetry);

  return {
    show(info) {
      if (titleEl) titleEl.textContent = encouragement(info);
      if (subEl) {
        subEl.textContent =
          info.streak > 0
            ? `You tracked it through ${String(info.streak)} ${info.streak === 1 ? 'round' : 'rounds'}.`
            : 'Watch the cups and tap where the ball is.';
      }
      if (streakEl) streakEl.textContent = String(info.streak);
      if (bestEl) bestEl.textContent = String(info.bestStreak);
      root.classList.remove('hidden');
      // Focus so Enter/Space retries immediately (keyboard parity).
      retryBtn?.focus();
      return new Promise<void>((resolve) => {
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
