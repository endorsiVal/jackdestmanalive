/**
 * Freedom AI — Deployable Cloudflare Worker Local-First Edge Hybrid Gateway
 * + 0%-Margin At-Cost Proxy.
 *
 * Enables zero-BYOK At-Cost Pass ($8/mo) and Freedom Power ($50/mo) streaming directly
 * from https://jackdestmanalive.com/inference/ across all open & closed frontier models
 * while keeping every secret strictly server-side in Cloudflare Worker `env.*` bindings!
 *
 * Implements:
 *   1. Cryptographic Stripe Webhook verification (HMAC-SHA256 via WebCrypto)
 *   2. Exact Verve-specified Two-Bucket Cost Meter (rolling 4h Base + monthly Overage + hard cap, 0% margin)
 *   3. Server-side OpenRouter SSE streaming passthrough with strict CORS allowlist
 *   4. Stateless OAuth PKCE code-to-token exchange helper (`/api/oauth/github/exchange`, `/api/oauth/google/exchange`)
 *   5. Optional read-only Plaid / FDX Open-Banking link-token broker (`/api/connectors/fdx/link-token`)
 *   6. Strictly anonymous opt-in benchmark telemetry (`/api/benchmarks/submit`, `/api/benchmarks/summary`)
 *
 * Bindings (wrangler.toml / `wrangler secret put`):
 *   - KV namespaces: `USERS_KV` (required for subscriber proxy), `FREEDOM_KV` (optional for benchmark summary)
 *   - Secrets (proxy): `OPENROUTER_API_KEY`, `STRIPE_WEBHOOK_SECRET`, `APP_SIGNING_SECRET`
 *   - Optional secrets (OAuth PKCE): `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
 *   - Optional secrets (FDX / Plaid read-only): `PLAID_CLIENT_ID`, `PLAID_SECRET`, `PLAID_ENV`
 */

const ALLOWED_ORIGIN = 'https://jackdestmanalive.com';
const LOCALHOST_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

const TIERS = {
  pro: { baseCap: 650_000, overCap: 7_350_000, maxReq: 350_000, windowSec: 14_400 },
  premier: { baseCap: 4_000_000, overCap: 46_000_000, maxReq: 2_000_000, windowSec: 14_400 },
};

const OAUTH_ALLOWED_KEYS = new Set(['code', 'code_verifier', 'redirect_uri']);
const PKCE_VERIFIER_RE = /^[A-Za-z0-9\-._~]{43,128}$/;

const FDX_ALLOWED_KEYS = new Set(['client_user_id', 'products', 'country_codes', 'language', 'redirect_uri']);
const FDX_READ_ONLY_PRODUCTS = new Set(['transactions', 'balance', 'investments', 'liabilities']);
const FDX_COUNTRY_RE = /^[A-Z]{2}$/;
const FDX_LANG_RE = /^[a-z]{2}$/;
const OPAQUE_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const PLAID_ENV_HOSTS = {
  sandbox: 'https://sandbox.plaid.com',
  development: 'https://development.plaid.com',
  production: 'https://production.plaid.com',
};

const BENCH_ALLOWED_KEYS = new Set([
  'harnessVersion',
  'modelId',
  'taskPassRate',
  'medianTps',
  'compressionRatio',
]);
const HARNESS_VERSION_RE = /^[a-zA-Z0-9._-]{1,32}$/;
const MODEL_ID_RE = /^[a-zA-Z0-9._:/-]{1,80}$/;
const IPV4_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/;
const SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/;
const BENCH_KV_KEY = 'bench:summary:v1';
const BENCH_MAX_MODELS = 256;

// Ephemeral in-memory fallback aggregate when `env.FREEDOM_KV` is not bound
const ephemeralBenchStore = {
  totalSubmissions: 0,
  models: Object.create(null),
};

export function isAllowedOrigin(origin) {
  if (!origin || typeof origin !== 'string') return false;
  return origin === ALLOWED_ORIGIN || LOCALHOST_ORIGIN_RE.test(origin);
}

export function corsHeaders(req) {
  const origin = req.headers.get('Origin') || '';
  const allow = isAllowedOrigin(origin) ? origin : ALLOWED_ORIGIN;
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
  };
}

function jsonResponse(req, data, status = 200, extraHeaders = {}) {
  return Response.json(data, {
    status,
    headers: {
      ...corsHeaders(req),
      ...extraHeaders,
    },
  });
}

async function readStrictJsonBody(request, maxBytes = 4096) {
  const contentLen = request.headers.get('Content-Length');
  if (contentLen !== null) {
    const declared = Number(contentLen);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, status: 413, error: `Payload exceeds maximum size (${maxBytes} bytes)` };
    }
  }

  let rawText;
  try {
    rawText = await request.text();
  } catch {
    return { ok: false, status: 400, error: 'Failed to read request body' };
  }

  const byteLen = new TextEncoder().encode(rawText).byteLength;
  if (byteLen > maxBytes) {
    return { ok: false, status: 413, error: `Payload exceeds maximum size (${maxBytes} bytes)` };
  }
  if (!rawText.trim()) {
    return { ok: true, data: {} };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON body' };
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, status: 400, error: 'JSON body must be a plain object' };
  }

  return { ok: true, data: parsed };
}

function findUnexpectedKeys(obj, allowedSet) {
  const unexpected = [];
  for (const key of Object.keys(obj)) {
    if (!allowedSet.has(key)) unexpected.push(key);
  }
  return unexpected;
}

function isAllowedRedirectUri(uri) {
  if (typeof uri !== 'string' || uri.length === 0 || uri.length > 512) return false;
  try {
    const parsed = new URL(uri);
    return isAllowedOrigin(parsed.origin);
  } catch {
    return false;
  }
}

export function validateBenchmarkPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Benchmark payload must be a JSON object' };
  }

  const unexpected = findUnexpectedKeys(body, BENCH_ALLOWED_KEYS);
  if (unexpected.length > 0) {
    return {
      ok: false,
      error: 'Unexpected or non-anonymous fields rejected (strict anonymous schema)',
      rejectedFields: unexpected,
    };
  }

  for (const reqKey of BENCH_ALLOWED_KEYS) {
    if (!(reqKey in body)) {
      return { ok: false, error: `Missing required field: ${reqKey}` };
    }
  }

  const { harnessVersion, modelId, taskPassRate, medianTps, compressionRatio } = body;

  if (typeof harnessVersion !== 'string' || !HARNESS_VERSION_RE.test(harnessVersion)) {
    return { ok: false, error: 'Invalid harnessVersion (expected 1-32 alphanumeric/._- chars)' };
  }
  if (
    typeof modelId !== 'string'
    || !MODEL_ID_RE.test(modelId)
    || modelId.includes('@')
    || IPV4_RE.test(modelId)
    || SSN_RE.test(modelId)
  ) {
    return { ok: false, error: 'Invalid modelId (strict non-PII identifier 1-80 chars)' };
  }
  if (typeof taskPassRate !== 'number' || !Number.isFinite(taskPassRate) || taskPassRate < 0 || taskPassRate > 1) {
    return { ok: false, error: 'taskPassRate must be a finite number in [0, 1]' };
  }
  if (typeof medianTps !== 'number' || !Number.isFinite(medianTps) || medianTps < 0.01 || medianTps > 10000) {
    return { ok: false, error: 'medianTps must be a finite number in [0.01, 10000]' };
  }
  if (typeof compressionRatio !== 'number' || !Number.isFinite(compressionRatio) || compressionRatio < 0.5 || compressionRatio > 32) {
    return { ok: false, error: 'compressionRatio must be a finite number in [0.5, 32]' };
  }

  return {
    ok: true,
    value: {
      harnessVersion,
      modelId,
      taskPassRate,
      medianTps,
      compressionRatio,
    },
  };
}

function mergeBenchmarkAggregate(store, sample) {
  const models = store.models || Object.create(null);
  let entry = models[sample.modelId];

  if (!entry) {
    if (Object.keys(models).length >= BENCH_MAX_MODELS) {
      return { ok: false, error: 'Benchmark model registry capacity reached' };
    }
    entry = {
      modelId: sample.modelId,
      harnessVersion: sample.harnessVersion,
      samples: 0,
      sumTaskPassRate: 0,
      sumMedianTps: 0,
      minMedianTps: sample.medianTps,
      maxMedianTps: sample.medianTps,
      sumCompressionRatio: 0,
    };
    models[sample.modelId] = entry;
  }

  entry.harnessVersion = sample.harnessVersion;
  entry.samples += 1;
  entry.sumTaskPassRate += sample.taskPassRate;
  entry.sumMedianTps += sample.medianTps;
  entry.minMedianTps = Math.min(entry.minMedianTps, sample.medianTps);
  entry.maxMedianTps = Math.max(entry.maxMedianTps, sample.medianTps);
  entry.sumCompressionRatio += sample.compressionRatio;

  store.totalSubmissions = (store.totalSubmissions || 0) + 1;
  store.models = models;
  return { ok: true, entry };
}

function formatModelSummary(entry) {
  const n = Math.max(1, entry.samples);
  return {
    modelId: entry.modelId,
    harnessVersion: entry.harnessVersion,
    samples: entry.samples,
    avgTaskPassRate: +(entry.sumTaskPassRate / n).toFixed(4),
    avgMedianTps: +(entry.sumMedianTps / n).toFixed(2),
    minMedianTps: +entry.minMedianTps.toFixed(2),
    maxMedianTps: +entry.maxMedianTps.toFixed(2),
    avgCompressionRatio: +(entry.sumCompressionRatio / n).toFixed(3),
  };
}

async function handleOAuthExchange(request, env, provider) {
  const parsed = await readStrictJsonBody(request, 4096);
  if (!parsed.ok) {
    return jsonResponse(request, { error: parsed.error }, parsed.status, { 'Cache-Control': 'no-store' });
  }

  const body = parsed.data;
  const unexpected = findUnexpectedKeys(body, OAUTH_ALLOWED_KEYS);
  if (unexpected.length > 0) {
    return jsonResponse(
      request,
      { error: 'Unexpected fields in OAuth exchange request', rejectedFields: unexpected },
      400,
      { 'Cache-Control': 'no-store' }
    );
  }

  const isGitHub = provider === 'github';
  const clientId = isGitHub ? env.GITHUB_CLIENT_ID : env.GOOGLE_CLIENT_ID;
  const clientSecret = isGitHub ? env.GITHUB_CLIENT_SECRET : env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    const requiredSecrets = isGitHub
      ? ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET']
      : ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'];
    return jsonResponse(
      request,
      {
        error: 'oauth_not_configured',
        provider,
        configured: false,
        message: `${isGitHub ? 'GitHub' : 'Google'} OAuth PKCE exchange is not configured on this edge worker yet.`,
        setup: {
          requiredSecrets,
          commands: requiredSecrets.map((s) => `wrangler secret put ${s}`),
          callbackOrigin: ALLOWED_ORIGIN,
        },
      },
      501,
      { 'Cache-Control': 'no-store' }
    );
  }

  const { code, code_verifier: codeVerifier, redirect_uri: redirectUri } = body;
  if (typeof code !== 'string' || code.length < 4 || code.length > 2048) {
    return jsonResponse(request, { error: 'Missing or invalid authorization code' }, 400, { 'Cache-Control': 'no-store' });
  }
  if (typeof codeVerifier !== 'string' || !PKCE_VERIFIER_RE.test(codeVerifier)) {
    return jsonResponse(
      request,
      { error: 'Missing or invalid PKCE code_verifier (RFC 7636: 43-128 unreserved chars)' },
      400,
      { 'Cache-Control': 'no-store' }
    );
  }
  if (!isGitHub && !redirectUri) {
    return jsonResponse(request, { error: 'redirect_uri is required for Google OAuth PKCE exchange' }, 400, { 'Cache-Control': 'no-store' });
  }
  if (redirectUri !== undefined && !isAllowedRedirectUri(redirectUri)) {
    return jsonResponse(request, { error: 'redirect_uri origin is not in the strict CORS allowlist' }, 400, { 'Cache-Control': 'no-store' });
  }

  const form = new URLSearchParams();
  form.set('client_id', clientId);
  form.set('client_secret', clientSecret);
  form.set('code', code);
  form.set('code_verifier', codeVerifier);
  if (redirectUri) form.set('redirect_uri', redirectUri);
  if (!isGitHub) form.set('grant_type', 'authorization_code');

  const tokenUrl = isGitHub
    ? 'https://github.com/login/oauth/access_token'
    : 'https://oauth2.googleapis.com/token';

  const upstream = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Accept': 'application/json',
    },
    body: form.toString(),
  });

  let tokenData;
  try {
    tokenData = await upstream.json();
  } catch {
    return jsonResponse(request, { error: 'Upstream OAuth provider returned non-JSON response' }, 502, { 'Cache-Control': 'no-store' });
  }

  if (!upstream.ok || tokenData.error) {
    return jsonResponse(
      request,
      {
        error: tokenData.error || 'oauth_exchange_failed',
        error_description: tokenData.error_description || 'Token exchange rejected by provider',
      },
      upstream.ok ? 400 : upstream.status,
      { 'Cache-Control': 'no-store' }
    );
  }

  // Strictly stateless: return sanitized token fields directly to the browser without storing anything
  const sanitized = {
    provider,
    access_token: tokenData.access_token,
    token_type: tokenData.token_type || 'bearer',
    scope: tokenData.scope || '',
  };
  if (typeof tokenData.expires_in === 'number') sanitized.expires_in = tokenData.expires_in;
  if (typeof tokenData.refresh_token === 'string') sanitized.refresh_token = tokenData.refresh_token;

  return jsonResponse(request, sanitized, 200, { 'Cache-Control': 'no-store' });
}

async function handleFdxLinkToken(request, env) {
  const parsed = await readStrictJsonBody(request, 2048);
  if (!parsed.ok) {
    return jsonResponse(request, { error: parsed.error }, parsed.status, { 'Cache-Control': 'no-store' });
  }

  const body = parsed.data;
  const unexpected = findUnexpectedKeys(body, FDX_ALLOWED_KEYS);
  if (unexpected.length > 0) {
    return jsonResponse(
      request,
      {
        error: 'Unexpected or forbidden fields rejected (zero bank credentials accepted)',
        rejectedFields: unexpected,
      },
      400,
      { 'Cache-Control': 'no-store' }
    );
  }

  if (!env.PLAID_CLIENT_ID || !env.PLAID_SECRET) {
    return jsonResponse(
      request,
      {
        error: 'fdx_broker_not_configured',
        configured: false,
        message: 'Optional Plaid / FDX Open-Banking read-only link-token broker is not configured on this worker.',
        recommendation: 'Use Freedom AI\'s 100% local, zero-password CSV/OFX bank statement parser directly in your browser so your financial files never leave your device.',
        setup: {
          requiredSecrets: ['PLAID_CLIENT_ID', 'PLAID_SECRET'],
          optionalVars: ['PLAID_ENV (sandbox | development | production)'],
          commands: [
            'wrangler secret put PLAID_CLIENT_ID',
            'wrangler secret put PLAID_SECRET',
          ],
        },
      },
      501,
      { 'Cache-Control': 'no-store' }
    );
  }

  const products = Array.isArray(body.products) && body.products.length > 0 ? body.products : ['transactions'];
  if (products.length > 4 || !products.every((p) => typeof p === 'string' && FDX_READ_ONLY_PRODUCTS.has(p))) {
    return jsonResponse(
      request,
      { error: 'Only read-only FDX/Plaid products are permitted (transactions, balance, investments, liabilities)' },
      400,
      { 'Cache-Control': 'no-store' }
    );
  }

  const countryCodes = Array.isArray(body.country_codes) && body.country_codes.length > 0 ? body.country_codes : ['US'];
  if (countryCodes.length > 5 || !countryCodes.every((c) => typeof c === 'string' && FDX_COUNTRY_RE.test(c))) {
    return jsonResponse(request, { error: 'country_codes must be ISO-3166-1 alpha-2 codes (e.g. ["US"])' }, 400, { 'Cache-Control': 'no-store' });
  }

  const language = body.language === undefined ? 'en' : body.language;
  if (typeof language !== 'string' || !FDX_LANG_RE.test(language)) {
    return jsonResponse(request, { error: 'language must be a 2-letter ISO-639-1 code' }, 400, { 'Cache-Control': 'no-store' });
  }

  if (body.redirect_uri !== undefined && !isAllowedRedirectUri(body.redirect_uri)) {
    return jsonResponse(request, { error: 'redirect_uri origin is not in the strict CORS allowlist' }, 400, { 'Cache-Control': 'no-store' });
  }

  let clientUserId;
  if (body.client_user_id === undefined) {
    clientUserId = `anon_${crypto.randomUUID().replace(/-/g, '')}`;
  } else if (typeof body.client_user_id === 'string' && OPAQUE_ID_RE.test(body.client_user_id)) {
    clientUserId = body.client_user_id;
  } else {
    return jsonResponse(request, { error: 'client_user_id must be an opaque non-PII ID (8-64 chars [a-zA-Z0-9_-])' }, 400, { 'Cache-Control': 'no-store' });
  }

  const envName = (env.PLAID_ENV || 'sandbox').toLowerCase();
  const plaidHost = PLAID_ENV_HOSTS[envName] || PLAID_ENV_HOSTS.sandbox;
  const payload = {
    client_id: env.PLAID_CLIENT_ID,
    secret: env.PLAID_SECRET,
    client_name: 'Freedom AI (Read-Only)',
    user: { client_user_id: clientUserId },
    products,
    country_codes: countryCodes,
    language,
  };
  if (body.redirect_uri) payload.redirect_uri = body.redirect_uri;

  const upstream = await fetch(`${plaidHost}/link/token/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  let data;
  try {
    data = await upstream.json();
  } catch {
    return jsonResponse(request, { error: 'Upstream FDX/Plaid broker returned non-JSON response' }, 502, { 'Cache-Control': 'no-store' });
  }

  if (!upstream.ok || data.error_code) {
    return jsonResponse(
      request,
      {
        error: data.error_code || 'fdx_link_token_failed',
        message: data.error_message || 'Failed to create read-only FDX link token',
      },
      upstream.ok ? 400 : upstream.status,
      { 'Cache-Control': 'no-store' }
    );
  }

  return jsonResponse(
    request,
    {
      ok: true,
      read_only: true,
      link_token: data.link_token,
      expiration: data.expiration,
      request_id: data.request_id,
    },
    200,
    { 'Cache-Control': 'no-store' }
  );
}

async function handleBenchmarkSubmit(request, env) {
  const parsed = await readStrictJsonBody(request, 1024);
  if (!parsed.ok) {
    return jsonResponse(request, { error: parsed.error }, parsed.status);
  }

  const checked = validateBenchmarkPayload(parsed.data);
  if (!checked.ok) {
    return jsonResponse(
      request,
      {
        error: checked.error,
        ...(checked.rejectedFields ? { rejectedFields: checked.rejectedFields } : {}),
      },
      400
    );
  }

  const sample = checked.value;
  const hasKv = Boolean(env.FREEDOM_KV && typeof env.FREEDOM_KV.get === 'function' && typeof env.FREEDOM_KV.put === 'function');

  if (hasKv) {
    let store = { totalSubmissions: 0, models: Object.create(null) };
    const raw = await env.FREEDOM_KV.get(BENCH_KV_KEY);
    if (raw) {
      try {
        const loaded = JSON.parse(raw);
        if (loaded && typeof loaded === 'object') {
          store = {
            totalSubmissions: Number(loaded.totalSubmissions || 0),
            models: loaded.models && typeof loaded.models === 'object' ? loaded.models : Object.create(null),
          };
        }
      } catch {}
    }

    const merged = mergeBenchmarkAggregate(store, sample);
    if (!merged.ok) return jsonResponse(request, { error: merged.error }, 429);

    await env.FREEDOM_KV.put(BENCH_KV_KEY, JSON.stringify(store));
    return jsonResponse(request, {
      ok: true,
      accepted: true,
      anonymous: true,
      storage: 'kv',
      totalSubmissions: store.totalSubmissions,
      modelSummary: formatModelSummary(merged.entry),
    });
  }

  const merged = mergeBenchmarkAggregate(ephemeralBenchStore, sample);
  if (!merged.ok) return jsonResponse(request, { error: merged.error }, 429);

  return jsonResponse(request, {
    ok: true,
    accepted: true,
    anonymous: true,
    storage: 'ephemeral',
    totalSubmissions: ephemeralBenchStore.totalSubmissions,
    modelSummary: formatModelSummary(merged.entry),
  });
}

async function handleBenchmarkSummary(request, env, url) {
  const filterModelId = url.searchParams.get('modelId');
  if (filterModelId !== null && (!MODEL_ID_RE.test(filterModelId) || filterModelId.includes('@'))) {
    return jsonResponse(request, { error: 'Invalid modelId query parameter' }, 400);
  }

  const hasKv = Boolean(env.FREEDOM_KV && typeof env.FREEDOM_KV.get === 'function');
  let store = ephemeralBenchStore;
  let storage = 'ephemeral';

  if (hasKv) {
    storage = 'kv';
    store = { totalSubmissions: 0, models: Object.create(null) };
    const raw = await env.FREEDOM_KV.get(BENCH_KV_KEY);
    if (raw) {
      try {
        const loaded = JSON.parse(raw);
        if (loaded && typeof loaded === 'object') {
          store = {
            totalSubmissions: Number(loaded.totalSubmissions || 0),
            models: loaded.models && typeof loaded.models === 'object' ? loaded.models : Object.create(null),
          };
        }
      } catch {}
    }
  }

  let entries = Object.values(store.models || {});
  if (filterModelId !== null) {
    entries = entries.filter((e) => e.modelId === filterModelId);
  }
  const models = entries
    .map(formatModelSummary)
    .sort((a, b) => b.samples - a.samples || a.modelId.localeCompare(b.modelId));

  return jsonResponse(request, {
    ok: true,
    anonymous: true,
    storage,
    totalSubmissions: store.totalSubmissions || 0,
    models,
  });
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
export function refillAndReserve(state, estCost) {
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
  async fetch(request, env = {}) {
    const safeEnv = env || {};
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }
    const url = new URL(request.url);

    // 1. Health check
    if (url.pathname === '/health') {
      return Response.json(
        {
          ok: true,
          service: 'freedom-ai-proxy',
          capabilities: {
            githubOAuth: Boolean(safeEnv.GITHUB_CLIENT_ID && safeEnv.GITHUB_CLIENT_SECRET),
            googleOAuth: Boolean(safeEnv.GOOGLE_CLIENT_ID && safeEnv.GOOGLE_CLIENT_SECRET),
            fdxLinkToken: Boolean(safeEnv.PLAID_CLIENT_ID && safeEnv.PLAID_SECRET),
            anonymousBenchmarks: true,
          },
        },
        { headers: corsHeaders(request) }
      );
    }

    // 2. Stripe Checkout Webhook -> Provision subscriber token in KV
    if (url.pathname === '/webhooks/stripe' && request.method === 'POST') {
      const rawBody = await request.text();
      const valid = await verifyStripeSignature(rawBody, request.headers.get('Stripe-Signature'), safeEnv.STRIPE_WEBHOOK_SECRET);
      if (!valid) return new Response('Invalid signature', { status: 400 });

      const evt = JSON.parse(rawBody);
      if (evt.type === 'checkout.session.completed') {
        const sess = evt.data.object;
        const amount = Number(sess.amount_total || 0);
        const tierId = amount >= 4500 ? 'premier' : 'pro';
        const spec = TIERS[tierId];
        const token = `fa_${crypto.randomUUID().replace(/-/g, '')}`;
        await safeEnv.USERS_KV.put(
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

      const rawUser = await safeEnv.USERS_KV.get(`tok:${auth}`);
      if (!rawUser) return Response.json({ error: 'Invalid or expired subscriber token' }, { status: 403, headers: corsHeaders(request) });

      const body = await request.json();
      const userState = JSON.parse(rawUser);
      const estCost = 20_000; // $0.02 conservative pre-reservation
      const resv = refillAndReserve(userState, estCost);
      if (!resv.allowed) {
        return Response.json({ error: `Verve meter blocked request: ${resv.reason}` }, { status: 429, headers: corsHeaders(request) });
      }
      await safeEnv.USERS_KV.put(`tok:${auth}`, JSON.stringify(resv.nextState));

      const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${safeEnv.OPENROUTER_API_KEY}`,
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

    // 4. Stateless OAuth PKCE code-to-token exchange helpers (GitHub & Google)
    if (url.pathname === '/api/oauth/github/exchange' && request.method === 'POST') {
      return handleOAuthExchange(request, safeEnv, 'github');
    }
    if (url.pathname === '/api/oauth/google/exchange' && request.method === 'POST') {
      return handleOAuthExchange(request, safeEnv, 'google');
    }

    // 5. Optional read-only Plaid / FDX Open-Banking link-token broker
    if (url.pathname === '/api/connectors/fdx/link-token' && request.method === 'POST') {
      return handleFdxLinkToken(request, safeEnv);
    }

    // 6. Strictly anonymous opt-in benchmark telemetry
    if (url.pathname === '/api/benchmarks/submit' && request.method === 'POST') {
      return handleBenchmarkSubmit(request, safeEnv);
    }
    if (url.pathname === '/api/benchmarks/summary' && request.method === 'GET') {
      return handleBenchmarkSummary(request, safeEnv, url);
    }

    return new Response('Not found', { status: 404, headers: corsHeaders(request) });
  },
};
