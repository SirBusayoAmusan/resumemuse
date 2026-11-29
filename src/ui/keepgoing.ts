/**
 * "Keep going" moment (Section 3.2): after a player solves a Seed Challenge
 * round, invite them to continue into Endless on the same seed. Also a natural
 * place to share the challenge they just beat.
 */

export interface KeepGoingInfo {
  streak: number;
  round: number;
}

export interface KeepGoingHandlers {
  onCopy: () => Promise<boolean>;
}

export interface KeepGoingOverlay {
  show(info: KeepGoingInfo): Promise<void>;
  dispose(): void;
}

export function createKeepGoingOverlay(
  container: HTMLElement,
  handlers: KeepGoingHandlers,
): KeepGoingOverlay {
  const root = document.createElement('div');
  root.className = 'overlay keepgoing hidden';
  root.innerHTML = `
    <div class="overlay-card">
      <h2 class="kg-title">Nice — you found it!</h2>
      <p class="kg-sub"></p>
      <button class="btn-primary kg-continue" type="button">Keep going</button>
      <button class="btn-ghost kg-copy" type="button">Copy link to this shuffle</button>
    </div>
  `;
  container.appendChild(root);

  const subEl = root.querySelector<HTMLElement>('.kg-sub');
  const continueBtn = root.querySelector<HTMLButtonElement>('.kg-continue');
  const copyBtn = root.querySelector<HTMLButtonElement>('.kg-copy');

  let resolveShown: (() => void) | null = null;

  const onContinue = (): void => {
    const resolve = resolveShown;
    resolveShown = null;
    root.classList.add('hidden');
    resolve?.();
  };
  const onCopy = async (): Promise<void> => {
    const ok = await handlers.onCopy();
    if (copyBtn) {
      copyBtn.textContent = ok ? 'Link copied!' : 'Copy failed';
      window.setTimeout(() => {
        copyBtn.textContent = 'Copy link to this shuffle';
      }, 1600);
    }
  };

  continueBtn?.addEventListener('click', onContinue);
  copyBtn?.addEventListener('click', () => void onCopy());

  return {
    show(info) {
      if (subEl) {
        subEl.textContent = `You solved the round ${String(info.round)} shuffle. Keep the streak alive?`;
      }
      root.classList.remove('hidden');
      continueBtn?.focus();
      return new Promise<void>((resolve) => {
        resolveShown = resolve;
      });
    },
    dispose() {
      continueBtn?.removeEventListener('click', onContinue);
      root.remove();
    },
  };
}
