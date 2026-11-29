/**
 * Ad-free unlock UI (Section 6.4). Web build only — dynamically imported behind
 * the `web` target, so the portal bundle contains none of this. A small modal
 * that runs the purchase and, on success, removes ads for this device.
 */
import { isTestMode, purchaseAdFree } from './purchase';

export interface AdFreeUI {
  open(): void;
  dispose(): void;
}

export function createAdFreeUI(container: HTMLElement, opts: { onPurchased: () => void }): AdFreeUI {
  const root = document.createElement('div');
  root.className = 'overlay adfree hidden';
  root.innerHTML = `
    <div class="overlay-card">
      <h2 class="adfree-title">Remove ads</h2>
      <p class="adfree-sub">
        Play Cup Shuffle with no ad breaks — a one-time unlock on this device.
      </p>
      <button class="btn-primary adfree-buy" type="button">Unlock ad-free</button>
      <button class="btn-ghost adfree-close" type="button">Maybe later</button>
      <p class="adfree-note muted"></p>
    </div>`;
  container.appendChild(root);

  const buyBtn = root.querySelector<HTMLButtonElement>('.adfree-buy');
  const closeBtn = root.querySelector<HTMLButtonElement>('.adfree-close');
  const noteEl = root.querySelector<HTMLElement>('.adfree-note');

  const setNote = (text: string): void => {
    if (noteEl) noteEl.textContent = text;
  };

  const onClose = (): void => root.classList.add('hidden');
  const onBuy = async (): Promise<void> => {
    if (!buyBtn) return;
    buyBtn.disabled = true;
    setNote('Processing…');
    const ok = await purchaseAdFree();
    buyBtn.disabled = false;
    if (ok) {
      setNote('Ads removed — thank you!');
      opts.onPurchased();
      window.setTimeout(onClose, 1200);
    } else {
      setNote('Could not complete the purchase. Please try again.');
    }
  };

  closeBtn?.addEventListener('click', onClose);
  buyBtn?.addEventListener('click', () => void onBuy());

  return {
    open() {
      setNote(isTestMode() ? 'Test mode — this is a simulated purchase (no charge).' : '');
      root.classList.remove('hidden');
      buyBtn?.focus();
    },
    dispose() {
      root.remove();
    },
  };
}
