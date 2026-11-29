import { describe, expect, it } from 'vitest';
import { signEntitlement, verifyEntitlement } from '../api/_lib/token.js';

const SECRET = 'test-secret-abc';

describe('entitlement token (server-side HMAC)', () => {
  it('verifies a token it signed', () => {
    const token = signEntitlement(SECRET, { ref: 'r1' });
    const result = verifyEntitlement(SECRET, token);
    expect(result.valid).toBe(true);
    expect(result.payload?.p).toBe('adfree');
    expect(result.payload?.ref).toBe('r1');
  });

  it('rejects a token signed with a different secret (no forgery)', () => {
    const token = signEntitlement('other-secret', {});
    expect(verifyEntitlement(SECRET, token).valid).toBe(false);
  });

  it('rejects a tampered payload', () => {
    const token = signEntitlement(SECRET, {});
    const [, sig] = token.split('.');
    const forged = `${Buffer.from(JSON.stringify({ p: 'adfree', iat: 1 })).toString('base64url')}.${sig}`;
    expect(verifyEntitlement(SECRET, forged).valid).toBe(false);
  });

  it('rejects malformed tokens', () => {
    expect(verifyEntitlement(SECRET, '').valid).toBe(false);
    expect(verifyEntitlement(SECRET, 'nope').valid).toBe(false);
    expect(verifyEntitlement(SECRET, 'a.b.c').valid).toBe(false);
  });
});
