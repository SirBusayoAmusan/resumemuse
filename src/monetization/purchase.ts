/**
 * Client side of the ad-free unlock (Section 6.4). Web build only — this module
 * is dynamically imported behind the `web` target so it is NEVER in the portal
 * bundle. The client never mints or validates tokens itself: it asks the
 * serverless endpoint, which holds the signing secret.
 *
 * Test mode (dev, or `?mockpay=1`) simulates a purchase with no real charge so
 * the end-to-end "test purchase removes ads and persists" flow is exercisable.
 */
import { setAdFree } from './entitlement';

const TOKEN_KEY = 'cupshuffle.adfree.token';
const ENDPOINT = '/api/entitlement';

function mockMode(): boolean {
  try {
    if (import.meta.env.DEV) return true;
    return new URLSearchParams(window.location.search).has('mockpay');
  } catch {
    return false;
  }
}

function readToken(): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function storeToken(token: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Storage blocked — the unlock won't persist this session.
  }
}

/**
 * Re-confirm a stored entitlement with the server on load. Offline or in test
 * mode, the locally-cached flag is trusted so ad-free persists.
 */
export async function verifyEntitlement(): Promise<boolean> {
  const token = readToken();
  if (!token) return false;
  if (mockMode()) {
    setAdFree(true);
    return true;
  }
  try {
    const res = await fetch(`${ENDPOINT}?action=verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (res.ok) {
      const data = (await res.json()) as { adFree?: boolean };
      setAdFree(Boolean(data.adFree));
      return Boolean(data.adFree);
    }
  } catch {
    // Offline — keep whatever was cached (ad-free persists for paid users).
  }
  return false;
}

/** Run the purchase. Returns true when the unlock is granted. */
export async function purchaseAdFree(): Promise<boolean> {
  if (mockMode()) {
    // Simulated test purchase — no real charge. Proves the flow + persistence.
    storeToken('mock.test');
    setAdFree(true);
    return true;
  }
  try {
    // A real provider's checkout runs first; here we confirm + mint server-side.
    const res = await fetch(`${ENDPOINT}?action=purchase`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (res.ok) {
      const data = (await res.json()) as { ok?: boolean; token?: string };
      if (data.ok && data.token) {
        storeToken(data.token);
        setAdFree(true);
        return true;
      }
    }
  } catch {
    // Network/payment failure — caller shows a retry message.
  }
  return false;
}

export function isTestMode(): boolean {
  return mockMode();
}
