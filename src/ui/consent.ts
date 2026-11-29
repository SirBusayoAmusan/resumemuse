/**
 * Consent banner (Section 6.5). Shown only where consent is required (the
 * analytics region heuristic / future CMP), before analytics or ads run. The
 * choice is persisted and ties straight into the analytics consent gate.
 * Buttons are balanced — no dark pattern.
 */
import { analytics } from '../analytics/track';

export type ConsentChoice = 'granted' | 'denied';
export type ConsentState = 'granted' | 'denied' | 'unknown';

export interface Consent {
  /** A choice has been made, or consent isn't required. */
  resolved(): boolean;
  /** Ads may be shown now (resolved and not pending). */
  canShowAds(): boolean;
  state(): ConsentState;
  dispose(): void;
}

const KEY = 'cupshuffle.consent';

function loadChoice(): ConsentChoice | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const v = localStorage.getItem(KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
}

function saveChoice(choice: ConsentChoice): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, choice);
  } catch {
    // Not persisted — applies for this session only.
  }
}

export function createConsent(container: HTMLElement, onResolved?: () => void): Consent {
  let current: ConsentState = analytics.getConsent();
  let banner: HTMLElement | null = null;

  const apply = (choice: ConsentChoice, persist: boolean): void => {
    current = choice;
    analytics.setConsent(choice);
    if (persist) saveChoice(choice);
    if (banner) {
      banner.remove();
      banner = null;
    }
    onResolved?.();
  };

  const showBanner = (): void => {
    banner = document.createElement('div');
    banner.className = 'consent';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Privacy choices');
    banner.innerHTML = `
      <p class="consent-text">We use privacy-friendly analytics and show ads to keep the game free.
      Is that okay? You can play either way.</p>
      <div class="consent-actions">
        <button class="btn-ghost consent-decline" type="button">No thanks</button>
        <button class="btn-primary consent-accept" type="button">Sounds good</button>
      </div>`;
    banner.querySelector('.consent-accept')?.addEventListener('click', () => apply('granted', true));
    banner.querySelector('.consent-decline')?.addEventListener('click', () => apply('denied', true));
    container.appendChild(banner);
  };

  const stored = loadChoice();
  if (stored) {
    apply(stored, false);
  } else if (!analytics.requiresConsent()) {
    // Analytics already granted itself; nothing to ask.
    current = analytics.getConsent();
    onResolved?.();
  } else {
    showBanner();
  }

  return {
    resolved: () => current !== 'unknown',
    canShowAds: () => current !== 'unknown',
    state: () => current,
    dispose: () => {
      banner?.remove();
      banner = null;
    },
  };
}
