/**
 * Ad-free entitlement (Section 6.4). Phase 6 ships only the local-flag STUB;
 * the real payment + server-side verification lands in Phase 10 and must not be
 * bypassable by flipping this flag. Storage-tolerant.
 */
const KEY = 'cupshuffle.adfree';

export function isAdFree(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** Dev/test + Phase 10 entry point to set the local flag. */
export function setAdFree(value: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (value) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked — entitlement simply won't persist this session.
  }
}
