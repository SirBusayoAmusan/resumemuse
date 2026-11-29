/**
 * Entitlement token: an HMAC-signed string the SERVER mints after a payment is
 * verified. The signing secret never leaves the server, so a client cannot
 * forge a valid token — it can only store one the server issued and ask the
 * server to verify it. (Section 6.4 — "cannot be bypassed trivially".)
 *
 * Shared by the serverless function and the unit tests.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

/** Mint a signed `adfree` entitlement token. */
export function signEntitlement(secret, extra = {}) {
  const body = {
    p: 'adfree',
    iat: Date.now(),
    nonce: randomBytes(8).toString('hex'),
    ...extra,
  };
  const data = b64url(JSON.stringify(body));
  const sig = createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

/** Verify a token's signature and shape. Returns { valid, payload? }. */
export function verifyEntitlement(secret, token) {
  if (typeof token !== 'string' || !token.includes('.')) return { valid: false };
  const [data, sig] = token.split('.');
  if (!data || !sig) return { valid: false };

  const expected = createHmac('sha256', secret).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { valid: false };

  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (payload?.p !== 'adfree') return { valid: false };
    return { valid: true, payload };
  } catch {
    return { valid: false };
  }
}
