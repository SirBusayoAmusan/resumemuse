/**
 * Serverless entitlement endpoint (Section 6.4 — server-side verification).
 * Own-site only. Provider-agnostic: a payment provider ADAPTER verifies that a
 * purchase is real, then the server mints a signed entitlement token. The exact
 * provider (Paystack / Flutterwave / Lemon Squeezy / …) is chosen later, once
 * verified for the owner's country — it drops in as one adapter below. Until
 * then the `mock` adapter accepts an explicit test purchase so the end-to-end
 * flow is exercisable without a real charge.
 *
 * Routes (POST /api/entitlement?action=...):
 *   purchase  — adapter verifies the purchase, server returns a signed token.
 *   verify    — check a token's signature; returns { adFree }.
 *   webhook   — real providers verify their signature here and mint/persist.
 *
 * Env: PAYMENTS_SIGNING_SECRET (required in prod), PAYMENTS_PROVIDER (default mock).
 */
import { signEntitlement, verifyEntitlement } from './_lib/token.js';

const SECRET = process.env.PAYMENTS_SIGNING_SECRET || 'dev-insecure-secret-change-me';
const PROVIDER = process.env.PAYMENTS_PROVIDER || 'mock';

/**
 * Payment provider adapters. Each must verify a purchase is genuine BEFORE a
 * token is issued. Real adapters use the provider's secret key + signature;
 * they are intentionally left as documented stubs until a provider is verified.
 */
const providers = {
  mock: {
    // Test mode: accept an explicit { test: true } purchase (no real charge).
    verifyPurchase(body) {
      return { valid: body?.test === true, reference: `mock-${Date.now()}` };
    },
    verifyWebhook() {
      return { valid: false };
    },
  },
  // paystack:   verifyPurchase(body) -> GET https://api.paystack.co/transaction/verify/:ref with secret key
  //             verifyWebhook(req)   -> check x-paystack-signature (HMAC-SHA512 of raw body with secret)
  // flutterwave: verify transaction via API; webhook verif-hash header
  // lemonsqueezy: hosted checkout; webhook X-Signature (HMAC-SHA256 of raw body)
};

function readJson(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(obj));
}

export default async function handler(req, res) {
  const action = new URL(req.url, 'http://localhost').searchParams.get('action');
  const provider = providers[PROVIDER] || providers.mock;

  if (req.method !== 'POST') {
    return send(res, 405, { ok: false, error: 'method_not_allowed' });
  }

  const body = await readJson(req);

  if (action === 'purchase') {
    const result = provider.verifyPurchase(body);
    if (!result?.valid) {
      return send(res, 402, { ok: false, error: 'payment_not_verified' });
    }
    const token = signEntitlement(SECRET, { ref: result.reference, provider: PROVIDER });
    return send(res, 200, { ok: true, token });
  }

  if (action === 'verify') {
    const { valid } = verifyEntitlement(SECRET, body?.token);
    return send(res, 200, { adFree: valid });
  }

  if (action === 'webhook') {
    const result = provider.verifyWebhook(req, body);
    // Real adapters persist/mint here; mock has no webhook.
    return send(res, result?.valid ? 200 : 200, { ok: true });
  }

  return send(res, 400, { ok: false, error: 'bad_request' });
}
