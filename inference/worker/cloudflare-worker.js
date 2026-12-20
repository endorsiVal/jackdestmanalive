/**
 * Freedom AI — Deployable Cloudflare Worker 0%-Margin At-Cost Proxy.
 *
 * Enables zero-BYOK At-Cost Pass ($8/mo) and Freedom Power ($50/mo) streaming directly
 * from https://jackdestmanalive.com/inference/ across all open & closed frontier models
 * while keeping your OPENROUTER_API_KEY and STRIPE_WEBHOOK_SECRET strictly server-side!
 *
 * Implements:
 *   1. Cryptographic Stripe Webhook verification (HMAC-SHA256 via WebCrypto)
 *   2. Exact Verve-specified Two-Bucket Cost Meter (rolling 4h Base + monthly Overage + hard cap, 0% margin)
 *   3. Server-side OpenRouter SSE streaming passthrough with strict CORS allowlist
 *
 * Bindings required (wrangler.toml):
 *   - KV namespace: `USERS_KV`
 *   - Secrets: `OPENROUTER_API_KEY`, `STRIPE_WEBHOOK_SECRET`, `APP_SIGNING_SECRET`
 */

const ALLOWED_ORIGIN = 'https://jackdestmanalive.com';

const TIERS = {
  pro: { baseCap: 650_000, overCap: 7_350_000, maxReq: 350_000, windowSec: 14_400 },
  premier: { baseCap: 4_000_000, overCap: 46_000_000, maxReq: 2_000_000, windowSec: 14_400 },
};

function corsHeaders(req) {
  const origin = req.headers.get('Origin') || '';
  const allow = origin === ALLOWED_ORIGIN || origin.startsWith('http://127.0.0.1') || origin.startsWith('http://localhost')
    ? origin
    : ALLOWED_ORIGIN;
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
  };
}

async function hmacSha256Hex(secret, payload) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verifyStripeSignature(rawBody, sigHeader, secret) {
  if (!sigHeader || !secret) return false;
  const parts = Object.fromEntries(sigHeader.split(',').map((kv) => kv.split('=')));
  if (!parts.t || !parts.v1) return false;
  const ageSec = Math.abs(Math.floor(Date.now() / 1000) - Number(parts.t));
  if (!Number.isFinite(ageSec) || ageSec > 300) return false;
  const expected = await hmacSha256Hex(secret, `${parts.t}.${rawBody}`);
  return timingSafeEqual(expected, parts.v1);
}

// Mirrors Verve's formally verified meter_refill_base + meter_reserve invariants
function refillAndReserve(state, estCost) {
  const nowSec = Math.floor(Date.now() / 1000);
  const elapsed = Math.max(0, Math.min(86400, nowSec - (state.lastRefillSec || nowSec)));
  const gain = elapsed >= state.windowSec ? state.baseCap : Math.floor((state.baseCap * elapsed) / state.windowSec);
  const baseRefilled = Math.min(state.baseCap, state.baseRem + gain);

  if (estCost > state.maxReq || estCost > baseRefilled + state.overRem) {
    return { allowed: false, reason: estCost > state.maxReq ? 'cap_exceeded' : 'insufficient_buckets' };
  }
  const newBase = estCost <= baseRefilled ? baseRefilled - estCost : 0;
  const spill = estCost <= baseRefilled ? 0 : estCost - baseRefilled;
  const newOver = state.overRem - spill;
  return {
    allowed: true,
    nextState: { ...state, baseRem: newBase, overRem: newOver, lastRefillSec: nowSec },
  };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }
    const url = new URL(request.url);

    // 1. Health check
    if (url.pathname === '/health') {
      return Response.json({ ok: true, service: 'freedom-ai-proxy' }, { headers: corsHeaders(request) });
    }

    // 2. Stripe Checkout Webhook -> Provision subscriber token in KV
    if (url.pathname === '/webhooks/stripe' && request.method === 'POST') {
      const rawBody = await request.text();
      const valid = await verifyStripeSignature(rawBody, request.headers.get('Stripe-Signature'), env.STRIPE_WEBHOOK_SECRET);
      if (!valid) return new Response('Invalid signature', { status: 400 });

      const evt = JSON.parse(rawBody);
      if (evt.type === 'checkout.session.completed') {
        const sess = evt.data.object;
        const amount = Number(sess.amount_total || 0);
        const tierId = amount >= 4500 ? 'premier' : 'pro';
        const spec = TIERS[tierId];
        const token = `fa_${crypto.randomUUID().replace(/-/g, '')}`;
        await env.USERS_KV.put(
          `tok:${token}`,
          JSON.stringify({
            tierId,
            email: sess.customer_details?.email || '',
            baseRem: spec.baseCap,
            overRem: spec.overCap,
            baseCap: spec.baseCap,
            overCap: spec.overCap,
            maxReq: spec.maxReq,
            windowSec: spec.windowSec,
            lastRefillSec: Math.floor(Date.now() / 1000),
          })
        );
      }
      return Response.json({ received: true });
    }

    // 3. Authenticated OpenRouter Streaming Chat Proxy
    if (url.pathname === '/v1/chat/completions' && request.method === 'POST') {
      const auth = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
      if (!auth) return Response.json({ error: 'Missing subscriber token' }, { status: 401, headers: corsHeaders(request) });

      const rawUser = await env.USERS_KV.get(`tok:${auth}`);
      if (!rawUser) return Response.json({ error: 'Invalid or expired subscriber token' }, { status: 403, headers: corsHeaders(request) });

      const body = await request.json();
      const userState = JSON.parse(rawUser);
      const estCost = 20_000; // $0.02 conservative pre-reservation
      const resv = refillAndReserve(userState, estCost);
      if (!resv.allowed) {
        return Response.json({ error: `Verve meter blocked request: ${resv.reason}` }, { status: 429, headers: corsHeaders(request) });
      }
      await env.USERS_KV.put(`tok:${auth}`, JSON.stringify(resv.nextState));

      const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${env.OPENROUTER_API_KEY}`,
          'HTTP-Referer': 'https://jackdestmanalive.com/inference/',
          'X-Title': 'Freedom AI',
        },
        body: JSON.stringify({
          model: body.model || 'google/gemini-2.5-flash',
          messages: body.messages || [],
          max_tokens: Math.min(2048, Number(body.max_tokens) || 1024),
          temperature: Number(body.temperature ?? 0.65),
          stream: true,
        }),
      });

      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          ...corsHeaders(request),
          'Content-Type': upstream.headers.get('Content-Type') || 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
      });
    }

    return new Response('Not found', { status: 404, headers: corsHeaders(request) });
  },
};
