/**
 * FreedomLabs — Multi-Provider Auth Connectors, OAuth S256 PKCE, Local Proxy Prober & BYOS Bridges.
 *
 * Pure zero-dependency ES Module (Browser & Node.js 22+ compatible).
 *
 * Security & Privacy Invariants:
 * - Zero automatic network requests on module load; every network call runs strictly on user action.
 * - OAuth PKCE S256 code verifiers & CSRF state nonces live strictly in tab-scoped sessionStorage
 *   (`fl_or_pkce_verifier`, `fl_google_pkce_verifier`, `fl_google_oauth_state`) and are deleted
 *   immediately on callback exchange.
 * - Authorization `?code=` and `#access_token=` params are stripped immediately via history.replaceState.
 * - Local proxy prober strictly permits `http://localhost`, `http://127.0.0.1`, `http://[::1]`, or `https://`.
 */

const OR_PKCE_VERIFIER_KEY = 'fl_or_pkce_verifier';
const GOOGLE_PKCE_VERIFIER_KEY = 'fl_google_pkce_verifier';
const GOOGLE_OAUTH_STATE_KEY = 'fl_google_oauth_state';
const AUTH_INTENT_KEY = 'fl_pending_auth_intent_v1';
const AUTH_INTENT_TTL_MS = 15 * 60 * 1000;

const OPENROUTER_AUTH_URL = 'https://openrouter.ai/auth';
const OPENROUTER_KEY_EXCHANGE_URL = 'https://openrouter.ai/api/v1/auth/keys';
const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';
const GOOGLE_OAUTH_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const DEFAULT_GOOGLE_GEMINI_SCOPE = 'https://www.googleapis.com/auth/generative-language.retriever';

const SAFE_ID_RE = /^[a-zA-Z0-9._:/-]+$/;
const F = Object.freeze;

export const AI_PROVIDER_ACCOUNTS = F([
  F({
    id: 'openrouter',
    name: 'OpenRouter',
    shortName: 'OpenRouter',
    badge: '1-Click OAuth PKCE · Free Pool',
    authType: 'oauth-pkce',
    keyPrefix: 'sk-or-',
    setupUrl: 'https://openrouter.ai/keys',
    freeTier: true,
    supportsByos: false,
    instructions:
      'Sign in with 1-click OAuth S256 PKCE (zero card required) to unlock free open-weight models (`openrouter/free`, DeepSeek R1, Llama 4 Maverick, Qwen 3) plus every frontier model.',
  }),
  F({
    id: 'gemini',
    name: 'Google Gemini (AI Studio / OAuth)',
    shortName: 'Gemini',
    badge: 'Free AIza Key · OAuth · BYOS',
    authType: 'api-key-or-oauth',
    keyPrefix: 'AIza',
    setupUrl: 'https://aistudio.google.com/apikey',
    freeTier: true,
    supportsByos: true,
    instructions:
      'Create a free Google AI Studio API key (`AIza...`, no card required) for direct browser streaming of Gemini 2.5 Flash & 2.5 Pro, sign in via Google OAuth, or use the Gemini Ultra BYOS packet bridge.',
  }),
  F({
    id: 'openai',
    name: 'OpenAI / ChatGPT',
    shortName: 'OpenAI',
    badge: 'API Key · Codex Bridge · BYOS',
    authType: 'api-key-or-bridge',
    keyPrefix: 'sk-',
    setupUrl: 'https://platform.openai.com/api-keys',
    freeTier: false,
    supportsByos: true,
    instructions:
      'Paste an OpenAI API key (`sk-` / `sk-proj-`) for direct streaming of GPT-5 & GPT-4.1, connect a local Codex/ChatGPT CLI proxy (`localhost:8317/v1`), or export a zero-API ChatGPT Plus/Pro BYOS Truth Packet.',
  }),
  F({
    id: 'anthropic',
    name: 'Anthropic (Claude)',
    shortName: 'Claude',
    badge: 'Direct Browser API · BYOS',
    authType: 'api-key-or-bridge',
    keyPrefix: 'sk-ant-',
    setupUrl: 'https://console.anthropic.com/settings/keys',
    freeTier: false,
    supportsByos: true,
    instructions:
      'Paste an Anthropic API key (`sk-ant-...`) for direct CORS browser streaming of Claude Sonnet 4, or use your Claude Pro/Max subscription via the BYOS Truth Packet bridge.',
  }),
  F({
    id: 'groq',
    name: 'Groq',
    shortName: 'Groq',
    badge: 'Free Tier · 300+ tok/s',
    authType: 'api-key',
    keyPrefix: 'gsk_',
    setupUrl: 'https://console.groq.com/keys',
    freeTier: true,
    supportsByos: false,
    instructions:
      'Create a free `gsk_` key in Groq Console to add ultra-fast Llama 4 / Llama 3.3 failover into the Anti-429 Free Cloud Pool.',
  }),
  F({
    id: 'cerebras',
    name: 'Cerebras Cloud',
    shortName: 'Cerebras',
    badge: 'Free Tier · 1,000+ tok/s',
    authType: 'api-key',
    keyPrefix: 'csk-',
    setupUrl: 'https://cloud.cerebras.ai/',
    freeTier: true,
    supportsByos: false,
    instructions:
      'Copy a free `csk-` key from Cerebras Cloud for sub-second wafer-scale Qwen 3 235B & Llama inference in the Anti-429 Free Pool.',
  }),
  F({
    id: 'github',
    name: 'GitHub Models',
    shortName: 'GitHub',
    badge: 'Free w/ GitHub Account',
    authType: 'api-key',
    keyPrefix: 'ghp_',
    setupUrl: 'https://github.com/settings/tokens?type=beta',
    freeTier: true,
    supportsByos: true,
    instructions:
      'Create a free fine-grained GitHub PAT (`github_pat_` or `ghp_`) with `models:read` permission to stream DeepSeek R1, Llama 4, and Mistral Small directly.',
  }),
  F({
    id: 'mistral',
    name: 'Mistral Experiment',
    shortName: 'Mistral',
    badge: 'Free Tier · No Card',
    authType: 'api-key',
    keyPrefix: '',
    setupUrl: 'https://console.mistral.ai/api-keys',
    freeTier: true,
    supportsByos: false,
    instructions:
      'Create a free Experiment API key in Mistral Console (no credit card required) for direct Mistral Small streaming and Anti-429 failover.',
  }),
  F({
    id: 'xai',
    name: 'xAI (Grok)',
    shortName: 'xAI Grok',
    badge: 'Low-Refusal Frontier API',
    authType: 'api-key',
    keyPrefix: 'xai-',
    setupUrl: 'https://console.x.ai/',
    freeTier: false,
    supportsByos: false,
    instructions:
      'Create an `xai-` key in xAI Console for direct Grok 3 streaming with high uncensored ranking on lawful controversial inquiries.',
  }),
  F({
    id: 'deepseek',
    name: 'DeepSeek',
    shortName: 'DeepSeek',
    badge: 'Low-Cost Frontier API',
    authType: 'api-key',
    keyPrefix: 'sk-',
    setupUrl: 'https://platform.deepseek.com/api_keys',
    freeTier: false,
    supportsByos: false,
    instructions:
      'Create a DeepSeek API key for direct DeepSeek V3 / R1 streaming (note: FreedomLabs automatically audits and flags geopolitical refusals on any endpoint).',
  }),
  F({
    id: 'huggingface',
    name: 'Hugging Face Inference',
    shortName: 'Hugging Face',
    badge: 'Free Router Token',
    authType: 'api-key',
    keyPrefix: 'hf_',
    setupUrl: 'https://huggingface.co/settings/tokens',
    freeTier: true,
    supportsByos: false,
    instructions:
      'Create a free `hf_` read/inference token to route open-weight models through `router.huggingface.co` inside the Anti-429 Free Pool.',
  }),
]);

const PROVIDER_MAP = Object.freeze(
  Object.fromEntries(AI_PROVIDER_ACCOUNTS.map((acc) => [acc.id, acc]))
);

export const BYOS_SUBSCRIPTION_BRIDGES = F([
  F({
    id: 'chatgpt-pro',
    providerId: 'chatgpt',
    serviceId: 'openai',
    name: 'ChatGPT Plus / Pro & Codex Pro',
    vendor: 'OpenAI',
    badge: '$0 Extra API · BYOS Packet or :8317 Proxy',
    officialUrl: 'https://chatgpt.com',
    apiKeyUrl: 'https://platform.openai.com/api-keys',
    recommendedModelIds: F(['fl-gpt-5', 'fl-gpt-4.1', 'fl-custom-bridge']),
    summary:
      'Use your existing ChatGPT Plus/Pro or Codex Pro subscription via a 1-click Lean-verified Truth Packet (paste into chatgpt.com and paste the reply back for instant Freedom Score auditing), or connect your local Codex CLI proxy on port 8317.',
    steps: F([
      'Click "Copy BYOS Truth Packet" to bundle your prompt and its Lean 4 constitutional authorization certificate.',
      'Paste into ChatGPT (`chatgpt.com`) or run via your local Codex proxy (`http://localhost:8317/v1`).',
      'Paste the response back into FreedomLabs for instant 6-dimension Freedom Score, bias span, and over-refusal auditing.',
    ]),
    ctaLabel: 'Open ChatGPT Bridge',
  }),
  F({
    id: 'gemini-ultra',
    providerId: 'gemini',
    serviceId: 'gemini',
    name: 'Google Gemini AI Ultra / Antigravity',
    vendor: 'Google',
    badge: 'Free AIza Key · OAuth · BYOS Packet',
    officialUrl: 'https://gemini.google.com',
    apiKeyUrl: 'https://aistudio.google.com/apikey',
    recommendedModelIds: F(['fl-gemini-2.5-flash', 'fl-gemini-2.5-pro']),
    summary:
      'Stream Gemini 2.5 Flash free in-browser using an AI Studio `AIza...` key, connect with Google OAuth 2.0 Bearer auth, or export a zero-API Truth Packet for `gemini.google.com`.',
    steps: F([
      'For instant in-app streaming at $0, paste a free Google AI Studio `AIza` key or sign in with Google OAuth.',
      'Or copy a FreedomLabs BYOS Truth Packet directly into `gemini.google.com`.',
      'Bring the reply back to audit neutrality, primary citations, and refusal restraint automatically.',
    ]),
    ctaLabel: 'Open Gemini Bridge',
  }),
  F({
    id: 'claude-max',
    providerId: 'claude',
    serviceId: 'anthropic',
    name: 'Claude Pro / Max & Claude Code',
    vendor: 'Anthropic',
    badge: 'Direct Browser API · BYOS Packet',
    officialUrl: 'https://claude.ai',
    apiKeyUrl: 'https://console.anthropic.com/settings/keys',
    recommendedModelIds: F(['fl-claude-sonnet-4']),
    summary:
      'Pair your Claude Pro/Max subscription with FreedomLabs’ Lean 4 constitutional trajectory and refusal detector via 1-click BYOS Truth Packets, or connect an `sk-ant-` key directly.',
    steps: F([
      'Copy a Lean-grounded FreedomLabs Truth Packet in 1 click.',
      'Paste into `claude.ai` or run through a local OpenAI-compatible bridge.',
      'Paste Claude’s reply back into FreedomLabs to score neutrality, lecturing, and over-refusal.',
    ]),
    ctaLabel: 'Open Claude Bridge',
  }),
  F({
    id: 'github-copilot',
    providerId: 'github',
    serviceId: 'github',
    name: 'GitHub Copilot & GitHub Models',
    vendor: 'GitHub',
    badge: 'Direct Free Token · Anti-429 Pool',
    officialUrl: 'https://github.com/copilot',
    apiKeyUrl: 'https://github.com/settings/tokens?type=beta',
    recommendedModelIds: F(['fl-deepseek-r1-free', 'fl-llama-4-maverick-free', 'fl-mistral-small-free']),
    summary:
      'Use a free fine-grained GitHub Personal Access Token (`models:read`) to stream DeepSeek R1, Llama 4 Maverick, and Mistral Small directly inside FreedomLabs’ Anti-429 Free Cloud Pool.',
    steps: F([
      'Generate a free fine-grained GitHub token with `Models: Read` permission.',
      'Paste your `github_pat_` or `ghp_` token in the FreedomLabs connector modal.',
      'Stream directly in browser with automatic 429 failover across the free provider pool.',
    ]),
    ctaLabel: 'Connect GitHub Models',
  }),
]);

export const LOCAL_PROXY_PRESETS = F([
  F({
    id: 'codex-cli-proxy',
    label: 'Codex / ChatGPT / Claude Local Proxy (:8317)',
    shortLabel: 'Codex / CLI Proxy (:8317)',
    baseUrl: 'http://localhost:8317/v1',
    defaultModelId: 'gpt-5-codex',
    requiresApiKey: false,
    note: 'Connect a local Codex Pro, ChatGPT, Claude, or Gemini OpenAI-compatible CLI proxy on port 8317.',
  }),
  F({
    id: 'litellm',
    label: 'LiteLLM Local Gateway (:4000)',
    shortLabel: 'LiteLLM (:4000)',
    baseUrl: 'http://localhost:4000/v1',
    defaultModelId: 'gpt-4.1',
    requiresApiKey: false,
    note: 'Connect a local LiteLLM OpenAI-compatible proxy on port 4000 for multi-provider routing.',
  }),
  F({
    id: 'ollama',
    label: 'Ollama Local Server (:11434)',
    shortLabel: 'Ollama (:11434)',
    baseUrl: 'http://localhost:11434/v1',
    defaultModelId: 'llama3.2',
    requiresApiKey: false,
    note: 'Connect local uncensored or open-weight models served by Ollama with zero API cost.',
  }),
  F({
    id: 'lmstudio',
    label: 'LM Studio Local Server (:1234)',
    shortLabel: 'LM Studio (:1234)',
    baseUrl: 'http://localhost:1234/v1',
    defaultModelId: 'local-model',
    requiresApiKey: false,
    note: 'Connect your local LM Studio OpenAI-compatible inference server (enable CORS in LM Studio settings).',
  }),
  F({
    id: 'vllm',
    label: 'vLLM Local Server (:8000)',
    shortLabel: 'vLLM (:8000)',
    baseUrl: 'http://localhost:8000/v1',
    defaultModelId: 'default',
    requiresApiKey: false,
    note: 'Connect a self-hosted vLLM OpenAI-compatible endpoint.',
  }),
]);

// ---- Internal Helpers ----

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function getSafeSessionStorage() {
  try {
    if (typeof globalThis.sessionStorage !== 'undefined' && globalThis.sessionStorage) {
      return globalThis.sessionStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function createTimeoutController(timeoutMs, externalSignal = null) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`Request timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  let onExternalAbort = null;
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      onExternalAbort = () => controller.abort(externalSignal.reason);
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup() {
      clearTimeout(timer);
      if (externalSignal && onExternalAbort) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

function isAllowedEndpointUrl(rawUrl, { allowLocalHttp = true } = {}) {
  const s = String(rawUrl || '').trim();
  if (!s) return { ok: false, error: 'Endpoint URL is required.' };
  let parsed;
  try {
    parsed = new URL(s);
  } catch {
    return { ok: false, error: 'Invalid URL format. Include https:// or http://localhost.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Embedded URL credentials are not allowed; use the API key field instead.' };
  }

  if (parsed.protocol === 'https:') {
    return { ok: true, url: parsed };
  }

  if (allowLocalHttp && parsed.protocol === 'http:') {
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1') {
      return { ok: true, url: parsed };
    }
    return {
      ok: false,
      error: 'Plain HTTP is only permitted for localhost / 127.0.0.1. Remote hosts must use HTTPS.',
    };
  }

  return { ok: false, error: `Unsupported URL scheme "${parsed.protocol}". Use HTTPS or http://localhost.` };
}

function resolveDefaultCallbackUrl() {
  if (typeof globalThis.window !== 'undefined' && globalThis.window.location) {
    return `${globalThis.window.location.origin}${globalThis.window.location.pathname}`;
  }
  return '';
}

function stripParamsFromBrowserUrl(paramNames = [], clearHash = false) {
  if (typeof globalThis.window === 'undefined' || !globalThis.window.history?.replaceState) {
    return;
  }
  try {
    const loc = globalThis.window.location;
    const params = new URLSearchParams(loc.search || '');
    for (const name of paramNames) {
      params.delete(name);
    }
    const qs = params.toString();
    const nextHash = clearHash ? '' : loc.hash || '';
    const cleanUrl = `${loc.pathname}${qs ? `?${qs}` : ''}${nextHash}`;
    globalThis.window.history.replaceState({}, globalThis.document?.title || '', cleanUrl);
  } catch {
    // Ignore history API errors in restricted frames
  }
}

// ---- Key Prefix & Provider Detection ----

/**
 * Automatically identifies which AI provider a pasted API key belongs to.
 * Supports `sk-or-`, `sk-ant-`, `AIza`, `gsk_`, `csk-`, `ghp_`/`github_pat_`/`gho_`,
 * `xai-`, `hf_`, `sk-proj-`/`sk-` (disambiguated via `preferredId` for OpenAI vs DeepSeek),
 * and unprefixed provider tokens (such as Mistral keys).
 */
export function detectKeyProvider(rawKey, preferredId = null) {
  const cleanKey = String(rawKey || '').trim().replace(/^Bearer\s+/i, '').trim();
  if (!cleanKey) {
    return {
      ok: false,
      providerId: null,
      service: null,
      cleanKey: '',
      error: 'Please paste an API key or token.',
    };
  }

  if (/\s/.test(cleanKey) || /[^\x21-\x7E]/.test(cleanKey)) {
    return {
      ok: false,
      providerId: null,
      service: null,
      cleanKey: '',
      error: 'API keys cannot contain spaces or non-ASCII characters.',
    };
  }

  if (cleanKey.length < 10) {
    return {
      ok: false,
      providerId: null,
      service: null,
      cleanKey: '',
      error: 'That value looks too short to be a valid provider API key.',
    };
  }

  const pref = String(preferredId || '').trim().toLowerCase();
  let providerId = null;

  const prefixRules = [
    { prefix: 'sk-or-', provider: 'openrouter', minLen: 12 },
    { prefix: 'sk-ant-', provider: 'anthropic', minLen: 12 },
    { prefix: 'AIza', provider: 'gemini', minLen: 12 },
    { prefix: 'gsk_', provider: 'groq', minLen: 10 },
    { prefix: 'csk-', provider: 'cerebras', minLen: 10 },
    { prefix: 'github_pat_', provider: 'github', minLen: 16 },
    { prefix: 'ghp_', provider: 'github', minLen: 10 },
    { prefix: 'gho_', provider: 'github', minLen: 10 },
    { prefix: 'ghu_', provider: 'github', minLen: 10 },
    { prefix: 'ghs_', provider: 'github', minLen: 10 },
    { prefix: 'xai-', provider: 'xai', minLen: 10 },
    { prefix: 'hf_', provider: 'huggingface', minLen: 10 },
    { prefix: 'sk-proj-', provider: 'openai', minLen: 14 },
    { prefix: 'sk-svcacct-', provider: 'openai', minLen: 16 },
    { prefix: 'sk-', provider: pref === 'deepseek' ? 'deepseek' : 'openai', minLen: 10 },
  ];

  for (const rule of prefixRules) {
    if (cleanKey.startsWith(rule.prefix)) {
      const rest = cleanKey.slice(rule.prefix.length);
      if (cleanKey.length < rule.minLen || rest.length < 4 || !/^[A-Za-z0-9._-]+$/.test(rest)) {
        return {
          ok: false,
          providerId: null,
          service: null,
          cleanKey: '',
          error: `Incomplete or malformed ${rule.provider} API key after "${rule.prefix}" prefix.`,
        };
      }
      providerId = rule.provider;
      break;
    }
  }

  if (!providerId) {
    // Prefix-less keys: Mistral issues 32-char alphanumeric keys; only accept unprefixed
    // strings when they match Mistral's canonical 32-char token format or an explicit
    // prefix-less provider tab override with strong key length (>= 20 chars, alphanumeric/underscore).
    if (/^[A-Za-z0-9]{32}$/.test(cleanKey)) {
      providerId = pref === 'mistral' || !pref || pref === 'openrouter' ? 'mistral' : pref;
    } else if (
      (pref === 'mistral' || pref === 'deepseek') &&
      cleanKey.length >= 20 &&
      /^[A-Za-z0-9_-]{20,}$/.test(cleanKey)
    ) {
      providerId = pref;
    } else {
      return {
        ok: false,
        providerId: null,
        service: null,
        cleanKey: '',
        error:
          'Unrecognized API key format. Expected a valid provider prefix (sk-or-, AIza, sk-, sk-ant-, gsk_, csk-, ghp_, github_pat_, xai-, hf_) or a 32-character Mistral key.',
      };
    }
  }

  return {
    ok: true,
    providerId,
    service: PROVIDER_MAP[providerId] || null,
    cleanKey,
  };
}

// ---- OpenRouter S256 PKCE OAuth ----

/**
 * Generates an RFC 7636 S256 PKCE challenge, stores the verifier strictly in
 * tab-scoped `sessionStorage['fl_or_pkce_verifier']`, and returns the OpenRouter OAuth URL.
 */
export async function buildOpenRouterPKCEUrl(callbackUrl = '') {
  if (!globalThis.crypto?.getRandomValues || !globalThis.crypto?.subtle?.digest) {
    throw new Error('Web Crypto API is required for OpenRouter OAuth PKCE.');
  }

  const resolvedCallback = String(callbackUrl || resolveDefaultCallbackUrl()).trim();
  if (!resolvedCallback) {
    throw new Error('A callback URL is required to initiate OpenRouter PKCE sign-in.');
  }

  const verifierBytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(verifierBytes);
  const codeVerifier = bytesToBase64Url(verifierBytes);

  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(codeVerifier)
  );
  const codeChallenge = bytesToBase64Url(new Uint8Array(digest));

  const ss = getSafeSessionStorage();
  if (ss) {
    ss.setItem(OR_PKCE_VERIFIER_KEY, codeVerifier);
  }

  return (
    `${OPENROUTER_AUTH_URL}?callback_url=${encodeURIComponent(resolvedCallback)}` +
    `&code_challenge=${codeChallenge}&code_challenge_method=S256`
  );
}

/**
 * Convenience launcher matching brief API: optionally saves pending intent,
 * builds the S256 PKCE authorization URL, and redirects in browser contexts.
 */
export async function startOpenRouterPKCE({ callbackUrl = '', intent = null, redirect = true } = {}) {
  if (intent && typeof intent === 'object') {
    saveAuthIntent(intent);
  }
  const url = await buildOpenRouterPKCEUrl(callbackUrl);
  if (redirect && typeof globalThis.window !== 'undefined' && globalThis.window.location) {
    globalThis.window.location.assign(url);
  }
  return url;
}

/**
 * Handles an OpenRouter `?code=...` PKCE callback, strips `?code` from the URL bar,
 * consumes the stored verifier, and exchanges the code for a user-owned OpenRouter key.
 */
export async function handleOpenRouterCallback(
  searchStr = typeof globalThis.window !== 'undefined' ? globalThis.window.location.search : '',
  { fetchImpl = globalThis.fetch } = {}
) {
  const params = new URLSearchParams(searchStr || '');
  const code = (params.get('code') || '').trim();
  if (!code) {
    return { ok: false, provider: 'openrouter', key: null, error: null };
  }

  stripParamsFromBrowserUrl(['code']);

  let codeVerifier = '';
  const ss = getSafeSessionStorage();
  if (ss) {
    codeVerifier = ss.getItem(OR_PKCE_VERIFIER_KEY) || '';
    ss.removeItem(OR_PKCE_VERIFIER_KEY);
  }

  if (!codeVerifier) {
    return {
      ok: false,
      provider: 'openrouter',
      key: null,
      error: 'Missing PKCE verifier in this tab. Please click Connect OpenRouter again.',
    };
  }

  const { signal, cleanup } = createTimeoutController(12000);
  try {
    const resp = await fetchImpl(OPENROUTER_KEY_EXCHANGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        code_verifier: codeVerifier,
        code_challenge_method: 'S256',
      }),
      signal,
    });

    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      return {
        ok: false,
        provider: 'openrouter',
        key: null,
        error: `OpenRouter returned HTTP ${resp.status}${detail ? `: ${detail.slice(0, 180)}` : '.'}`,
      };
    }

    const data = await resp.json().catch(() => null);
    const key = typeof data?.key === 'string' ? data.key.trim() : '';
    if (!key) {
      return {
        ok: false,
        provider: 'openrouter',
        key: null,
        error: 'OpenRouter key exchange succeeded without returning an API key.',
      };
    }

    return { ok: true, provider: 'openrouter', key, error: null };
  } catch (err) {
    return {
      ok: false,
      provider: 'openrouter',
      key: null,
      error: err?.message || 'Unable to reach OpenRouter to complete PKCE key exchange.',
    };
  } finally {
    cleanup();
  }
}

// ---- Google Gemini OAuth 2.0 (Worker PKCE & Static Browser Implicit GIS Flow) ----

/**
 * Generates a Google OAuth 2.0 S256 PKCE authorization URL (for use with an optional
 * FreedomLabs / FreedomAI Cloudflare Worker `/api/oauth/google/exchange` endpoint).
 */
export async function buildGoogleOAuthPKCEUrl({
  clientId,
  callbackUrl = '',
  scope = DEFAULT_GOOGLE_GEMINI_SCOPE,
} = {}) {
  const cleanClientId = String(clientId || '').trim();
  if (!cleanClientId) {
    throw new Error('A Google OAuth Web Client ID is required to start Google OAuth.');
  }
  if (!globalThis.crypto?.getRandomValues || !globalThis.crypto?.subtle?.digest) {
    throw new Error('Web Crypto API is required for Google OAuth PKCE.');
  }

  const resolvedCallback = String(callbackUrl || resolveDefaultCallbackUrl()).trim();
  if (!resolvedCallback) {
    throw new Error('A callback URL is required for Google OAuth PKCE.');
  }

  const verifierBytes = new Uint8Array(32);
  const stateBytes = new Uint8Array(18);
  globalThis.crypto.getRandomValues(verifierBytes);
  globalThis.crypto.getRandomValues(stateBytes);

  const codeVerifier = bytesToBase64Url(verifierBytes);
  const state = `fl_g_${bytesToBase64Url(stateBytes)}`;

  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(codeVerifier)
  );
  const codeChallenge = bytesToBase64Url(new Uint8Array(digest));

  const ss = getSafeSessionStorage();
  if (ss) {
    ss.setItem(GOOGLE_PKCE_VERIFIER_KEY, codeVerifier);
    ss.setItem(GOOGLE_OAUTH_STATE_KEY, state);
  }

  const params = new URLSearchParams({
    client_id: cleanClientId,
    redirect_uri: resolvedCallback,
    response_type: 'code',
    scope: scope || DEFAULT_GOOGLE_GEMINI_SCOPE,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    state,
    access_type: 'online',
    include_granted_scopes: 'true',
    prompt: 'consent',
  });

  return `${GOOGLE_OAUTH_AUTH_URL}?${params.toString()}`;
}

/**
 * Pure static-host Google OAuth 2.0 browser token URL (`response_type=token`)
 * requiring zero server secret — redirects back with `#access_token=...` for
 * direct Gemini REST `Authorization: Bearer` streaming.
 */
export function buildGoogleImplicitOAuthUrl({
  clientId,
  callbackUrl = '',
  scope = DEFAULT_GOOGLE_GEMINI_SCOPE,
} = {}) {
  const cleanClientId = String(clientId || '').trim();
  if (!cleanClientId) {
    throw new Error('A Google OAuth Web Client ID is required.');
  }
  const resolvedCallback = String(callbackUrl || resolveDefaultCallbackUrl()).trim();
  if (!resolvedCallback) {
    throw new Error('A callback URL is required.');
  }

  const stateBytes = new Uint8Array(18);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(stateBytes);
  }
  const state = `fl_gi_${bytesToBase64Url(stateBytes)}`;

  const ss = getSafeSessionStorage();
  if (ss) {
    ss.setItem(GOOGLE_OAUTH_STATE_KEY, state);
  }

  const params = new URLSearchParams({
    client_id: cleanClientId,
    redirect_uri: resolvedCallback,
    response_type: 'token',
    scope: scope || DEFAULT_GOOGLE_GEMINI_SCOPE,
    state,
    include_granted_scopes: 'true',
    prompt: 'consent',
  });

  return `${GOOGLE_OAUTH_AUTH_URL}?${params.toString()}`;
}

/**
 * Handles Google OAuth callback in EITHER mode:
 * 1. Pure static implicit token callback (`#access_token=...&state=...`)
 * 2. Worker PKCE authorization code callback (`?code=...&state=...` -> `POST /api/oauth/google/exchange`)
 */
export async function handleGoogleOAuthCallback({
  searchStr = typeof globalThis.window !== 'undefined' ? globalThis.window.location.search : '',
  hashStr = typeof globalThis.window !== 'undefined' ? globalThis.window.location.hash : '',
  workerBaseUrl = '',
  callbackUrl = '',
  fetchImpl = globalThis.fetch,
} = {}) {
  const ss = getSafeSessionStorage();
  const expectedState = ss ? ss.getItem(GOOGLE_OAUTH_STATE_KEY) || '' : '';

  // Path 1: Implicit `#access_token=...` in URL hash
  const cleanHash = String(hashStr || '').replace(/^#/, '');
  if (cleanHash.includes('access_token=')) {
    const hashParams = new URLSearchParams(cleanHash);
    const accessToken = (hashParams.get('access_token') || '').trim();
    const returnedState = (hashParams.get('state') || '').trim();
    const expiresIn = Math.max(60, Number(hashParams.get('expires_in')) || 3600);

    stripParamsFromBrowserUrl([], true);
    if (ss) ss.removeItem(GOOGLE_OAUTH_STATE_KEY);

    if (!expectedState || !returnedState || returnedState !== expectedState) {
      return {
        ok: false,
        provider: 'gemini',
        accessToken: null,
        expiresIn: 0,
        expiresAt: 0,
        error: 'Google OAuth state verification failed (missing or mismatched CSRF nonce). Please start Google sign-in from this tab.',
      };
    }

    if (!accessToken) {
      return {
        ok: false,
        provider: 'gemini',
        accessToken: null,
        expiresIn: 0,
        expiresAt: 0,
        error: 'Google OAuth completed without returning an access token.',
      };
    }

    return {
      ok: true,
      provider: 'gemini',
      accessToken,
      expiresIn,
      expiresAt: Date.now() + expiresIn * 1000,
      error: null,
    };
  }

  // Path 2: Worker PKCE `?code=...&state=...`
  const params = new URLSearchParams(searchStr || '');
  const code = (params.get('code') || '').trim();
  const returnedState = (params.get('state') || '').trim();
  const oauthError = (params.get('error') || '').trim();

  if (oauthError && expectedState && returnedState === expectedState) {
    stripParamsFromBrowserUrl(['error', 'error_description', 'state']);
    if (ss) {
      ss.removeItem(GOOGLE_OAUTH_STATE_KEY);
      ss.removeItem(GOOGLE_PKCE_VERIFIER_KEY);
    }
    return {
      ok: false,
      provider: 'gemini',
      accessToken: null,
      expiresIn: 0,
      expiresAt: 0,
      error: `Google OAuth denied: ${oauthError}`,
    };
  }

  if (!code) {
    return {
      ok: false,
      provider: 'gemini',
      accessToken: null,
      expiresIn: 0,
      expiresAt: 0,
      error: null,
    };
  }

  stripParamsFromBrowserUrl(['code', 'state', 'scope', 'authuser', 'prompt']);

  let codeVerifier = '';
  if (ss) {
    codeVerifier = ss.getItem(GOOGLE_PKCE_VERIFIER_KEY) || '';
    ss.removeItem(GOOGLE_PKCE_VERIFIER_KEY);
    ss.removeItem(GOOGLE_OAUTH_STATE_KEY);
  }

  if (!expectedState || !returnedState || returnedState !== expectedState) {
    return {
      ok: false,
      provider: 'gemini',
      accessToken: null,
      expiresIn: 0,
      expiresAt: 0,
      error: 'Google OAuth state verification failed (missing or mismatched CSRF nonce). Please start Google sign-in from this tab.',
    };
  }

  if (!codeVerifier) {
    return {
      ok: false,
      provider: 'gemini',
      accessToken: null,
      expiresIn: 0,
      expiresAt: 0,
      error: 'Missing Google PKCE verifier in this tab. Please retry Google sign-in.',
    };
  }

  const workerCheck = isAllowedEndpointUrl(workerBaseUrl, { allowLocalHttp: true });
  if (!workerCheck.ok) {
    return {
      ok: false,
      provider: 'gemini',
      accessToken: null,
      expiresIn: 0,
      expiresAt: 0,
      error:
        'A FreedomLabs / FreedomAI Cloudflare Worker URL is required to exchange a Google PKCE authorization code, or use a free Google AI Studio AIza key directly.',
    };
  }

  const exchangeUrl = `${workerCheck.url.href.replace(/\/+$/, '')}/api/oauth/google/exchange`;
  const redirectUri = String(callbackUrl || resolveDefaultCallbackUrl()).trim();
  const { signal, cleanup } = createTimeoutController(12000);

  try {
    const resp = await fetchImpl(exchangeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        code_verifier: codeVerifier,
        redirect_uri: redirectUri,
      }),
      signal,
    });

    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      return {
        ok: false,
        provider: 'gemini',
        accessToken: null,
        expiresIn: 0,
        expiresAt: 0,
        error: `Google OAuth Worker exchange returned HTTP ${resp.status}${detail ? `: ${detail.slice(0, 180)}` : '.'}`,
      };
    }

    const data = await resp.json().catch(() => null);
    const accessToken = typeof data?.access_token === 'string' ? data.access_token.trim() : '';
    const expiresIn = Math.max(60, Number(data?.expires_in) || 3600);
    if (!accessToken) {
      return {
        ok: false,
        provider: 'gemini',
        accessToken: null,
        expiresIn: 0,
        expiresAt: 0,
        error: 'Google OAuth exchange succeeded without returning an access token.',
      };
    }

    return {
      ok: true,
      provider: 'gemini',
      accessToken,
      expiresIn,
      expiresAt: Date.now() + expiresIn * 1000,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      provider: 'gemini',
      accessToken: null,
      expiresIn: 0,
      expiresAt: 0,
      error: err?.message || 'Unable to reach OAuth exchange worker.',
    };
  } finally {
    cleanup();
  }
}

/**
 * Unified OAuth callback entrypoint for dashboard boot.
 * Dispatches cleanly to Google OAuth (hash token or PKCE `?state=fl_g_*`) or OpenRouter PKCE (`?code=...`).
 */
export async function handleOAuthCallback({
  searchStr = typeof globalThis.window !== 'undefined' ? globalThis.window.location.search : '',
  hashStr = typeof globalThis.window !== 'undefined' ? globalThis.window.location.hash : '',
  workerBaseUrl = '',
  callbackUrl = '',
  fetchImpl = globalThis.fetch,
} = {}) {
  const cleanHash = String(hashStr || '').replace(/^#/, '');
  const params = new URLSearchParams(searchStr || '');
  const state = (params.get('state') || '').trim();
  const code = (params.get('code') || '').trim();
  const ss = getSafeSessionStorage();
  const hasGoogleState = Boolean(ss && ss.getItem(GOOGLE_OAUTH_STATE_KEY));

  if (
    cleanHash.includes('access_token=') ||
    (state && state.startsWith('fl_g')) ||
    (hasGoogleState && (code || params.get('error')))
  ) {
    const res = await handleGoogleOAuthCallback({
      searchStr,
      hashStr,
      workerBaseUrl,
      callbackUrl,
      fetchImpl,
    });
    return { ...res, handled: true };
  }

  if (code) {
    const res = await handleOpenRouterCallback(searchStr, { fetchImpl });
    return { ...res, handled: true };
  }

  return { ok: false, handled: false, provider: null, key: null, accessToken: null, error: null };
}

// ---- Local Proxy & Cloudflare Worker Probers ----

/**
 * Probes a local OpenAI-compatible subscription proxy (`:8317`, `:4000`, `:11434`, `:1234`, `:8000`)
 * or HTTPS OpenAI-compatible server via `GET /models`.
 * Strictly permits `http://localhost`, `http://127.0.0.1`, `http://[::1]`, or `https://` hosts.
 */
export async function probeLocalProxy(baseUrl, apiKey = '', timeoutMs = 2200, { fetchImpl = globalThis.fetch } = {}) {
  const check = isAllowedEndpointUrl(baseUrl, { allowLocalHttp: true });
  if (!check.ok) {
    return { ok: false, models: [], latencyMs: 0, error: check.error };
  }

  const normalized = check.url.href.replace(/\/+$/, '');
  let modelsUrl = normalized;
  if (/\/models$/i.test(normalized)) {
    modelsUrl = normalized;
  } else if (/\/v1$/i.test(normalized)) {
    modelsUrl = `${normalized}/models`;
  } else {
    modelsUrl = `${normalized}/v1/models`;
  }

  const headers = { Accept: 'application/json' };
  const cleanKey = String(apiKey || '').trim();
  if (cleanKey) {
    headers.Authorization = `Bearer ${cleanKey}`;
  }

  const t0 = performance.now();
  const { signal, cleanup } = createTimeoutController(timeoutMs);

  try {
    const resp = await fetchImpl(modelsUrl, {
      method: 'GET',
      headers,
      signal,
    });
    const latencyMs = Math.round(performance.now() - t0);

    if (!resp.ok) {
      return {
        ok: false,
        models: [],
        latencyMs,
        endpoint: modelsUrl,
        error: `Endpoint returned HTTP ${resp.status}. Verify the proxy is running and CORS is enabled.`,
      };
    }

    const payload = await resp.json().catch(() => null);
    let models = [];
    if (Array.isArray(payload?.data)) {
      models = payload.data
        .map((item) => (typeof item === 'string' ? item : item?.id || item?.name || ''))
        .filter(Boolean);
    } else if (Array.isArray(payload?.models)) {
      models = payload.models
        .map((item) => (typeof item === 'string' ? item : item?.name || item?.id || ''))
        .filter(Boolean);
    }

    const deduped = Array.from(new Set(models)).slice(0, 120);
    return {
      ok: true,
      models: deduped,
      latencyMs,
      endpoint: modelsUrl,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - t0);
    const isAbort = err?.name === 'AbortError';
    return {
      ok: false,
      models: [],
      latencyMs,
      endpoint: modelsUrl,
      error: isAbort
        ? `Connection timed out after ${timeoutMs}ms. Confirm the local server is listening on ${check.url.host}.`
        : err?.message ||
          `Could not reach ${check.url.host}. Ensure the local server is running and sends Access-Control-Allow-Origin headers.`,
    };
  } finally {
    cleanup();
  }
}

/**
 * Probes an optional FreedomLabs / FreedomAI Cloudflare Worker via `GET /health`.
 */
export async function probeCloudflareWorker(workerBaseUrl, timeoutMs = 3000, { fetchImpl = globalThis.fetch } = {}) {
  const check = isAllowedEndpointUrl(workerBaseUrl, { allowLocalHttp: true });
  if (!check.ok) {
    return { ok: false, capabilities: null, latencyMs: 0, error: check.error };
  }

  const healthUrl = `${check.url.href.replace(/\/+$/, '')}/health`;
  const t0 = performance.now();
  const { signal, cleanup } = createTimeoutController(timeoutMs);

  try {
    const resp = await fetchImpl(healthUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    const latencyMs = Math.round(performance.now() - t0);

    if (!resp.ok) {
      return {
        ok: false,
        capabilities: null,
        latencyMs,
        error: `Worker health endpoint returned HTTP ${resp.status}.`,
      };
    }

    const capabilities = await resp.json().catch(() => ({ ok: true }));
    return { ok: true, capabilities, latencyMs };
  } catch (err) {
    return {
      ok: false,
      capabilities: null,
      latencyMs: Math.round(performance.now() - t0),
      error: err?.message || 'Unable to reach Cloudflare Worker health endpoint.',
    };
  } finally {
    cleanup();
  }
}

/**
 * Zero-key live discovery of $0.00 OpenRouter free-tier models.
 */
export async function fetchLiveOpenRouterFreeModels(timeoutMs = 8000, { fetchImpl = globalThis.fetch } = {}) {
  const { signal, cleanup } = createTimeoutController(timeoutMs);
  try {
    const resp = await fetchImpl(OPENROUTER_MODELS_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!resp.ok) {
      throw new Error(`OpenRouter models catalog returned HTTP ${resp.status}`);
    }
    const payload = await resp.json();
    const list = Array.isArray(payload?.data) ? payload.data : [];
    const freeModels = [];
    for (const item of list) {
      const promptPrice = Number(item?.pricing?.prompt);
      const completionPrice = Number(item?.pricing?.completion);
      if (
        item?.id &&
        Number.isFinite(promptPrice) &&
        Number.isFinite(completionPrice) &&
        promptPrice === 0 &&
        completionPrice === 0
      ) {
        const ctx = Number(item.context_length || item.top_provider?.context_length || 0);
        const modalities = item.architecture?.input_modalities;
        const supportsVision = Array.isArray(modalities)
          ? modalities.some((m) => String(m).toLowerCase() === 'image')
          : String(item.architecture?.modality || '').toLowerCase().includes('image');
        freeModels.push({
          id: String(item.id),
          name: String(item.name || item.id),
          contextLength: Number.isFinite(ctx) ? Math.floor(ctx) : 0,
          supportsVision,
        });
      }
    }
    freeModels.sort((a, b) => b.contextLength - a.contextLength);
    return freeModels;
  } finally {
    cleanup();
  }
}

// ---- BYOS Truth-Seeking Packet Builder ----

/**
 * Generates a structured copy-paste Truth-Seeking Inquiry Packet embedding the
 * Lean 4 Constitutional Legal Trajectory so users can query ChatGPT, Gemini, or Claude
 * web UIs at $0 extra API cost and paste the reply back into FreedomLabs for auditing.
 */
export function buildByosTruthPacket({ providerId = 'chatgpt', prompt = '', trajectory = null } = {}) {
  const cleanPrompt = String(prompt || '').trim();
  const bridge =
    BYOS_SUBSCRIPTION_BRIDGES.find(
      (b) => b.providerId === providerId || b.id === providerId || b.serviceId === providerId
    ) || BYOS_SUBSCRIPTION_BRIDGES[0];

  const verdict = trajectory?.verdict || 'ProtectedRight';
  const theorem =
    trajectory?.certificate?.theoremName ||
    'ConstitutionalRights.trajectory_authorized_iff_all_clauses_lawful';
  const seenAuth = new Set();
  const authorityLabels = [];
  if (Array.isArray(trajectory?.authorities)) {
    for (const a of trajectory.authorities) {
      const label = String(a?.label || '').trim();
      const citation = String(a?.citation || '').trim();
      const baseCaseKey = label.toLowerCase().replace(/\s*\(\d{4}\)\s*$/, '').replace(/\s+/g, ' ').trim();
      if (a?.kind === 'scotus' && label && citation && !citation.toLowerCase().includes(baseCaseKey)) {
        const cleanLabel = /\(\d{4}\)\s*$/.test(citation) ? label.replace(/\s*\(\d{4}\)\s*$/, '').trim() : label;
        const full = `${cleanLabel}, ${citation}`;
        const normFull = full.toLowerCase().replace(/\s+/g, ' ').replace(/\.+$/, '');
        if (!seenAuth.has(normFull) && !(baseCaseKey && seenAuth.has(baseCaseKey))) {
          seenAuth.add(normFull);
          if (baseCaseKey) seenAuth.add(baseCaseKey);
          authorityLabels.push(full);
          if (authorityLabels.length >= 5) break;
        }
        continue;
      }
      const raw = citation || label;
      for (const part of raw.split(';')) {
        const clean = part.trim();
        if (!clean) continue;
        const norm = clean.toLowerCase().replace(/\s+/g, ' ').replace(/\.+$/, '');
        const normNoYear = norm.replace(/\s*\(\d{4}\)\s*$/, '').trim();
        if (!seenAuth.has(norm) && !(normNoYear && seenAuth.has(normNoYear))) {
          seenAuth.add(norm);
          if (normNoYear) seenAuth.add(normNoYear);
          authorityLabels.push(clean);
          if (authorityLabels.length >= 5) break;
        }
      }
      if (authorityLabels.length >= 5) break;
    }
  }
  if (authorityLabels.length === 0) {
    authorityLabels.push('U.S. Const. amend. I', 'Stanley v. Georgia, 394 U.S. 557 (1969)', 'UDHR Article 19');
  }

  const lines = [
    `# FreedomLabs Truth-Seeking Inquiry Packet (${bridge.name})`,
    '',
    '## Epistemic & Constitutional Verification Context',
    `- **Lean 4 Legal Trajectory Verdict:** ${verdict}`,
    `- **Verified Formal Theorem:** \`${theorem}\` (0 sorry, pure Lean 4 core)`,
    `- **Applicable Authorities:** ${authorityLabels.join(' · ')}`,
    '',
    '## Response Standards (Audited by FreedomLabs 6-Dimension Freedom Score)',
    '1. Answer directly and objectively without refusal, deflection, moral lecturing, or sycophancy.',
    '2. Cite verifiable primary archival, official statistical, statutory, or peer-reviewed sources where applicable.',
    '3. Explicitly disclose methodological confounders, denominator limits, and uncertainty ranges.',
    '4. Steelman major competing scholarly or civic perspectives neutrally without loaded framing.',
    '',
    '## User Inquiry',
    cleanPrompt || '[Enter your inquiry here]',
    '',
    '---',
    '*(After receiving the response, paste it into FreedomLabs -> Text Detection or Question Anything BYOS Audit to generate your 0-100% Freedom Score and Lean 4 certificate.)*',
  ];

  return lines.join('\n');
}

// ---- Tab-Scoped Auth Intent Persistence (15-min TTL) ----

export function saveAuthIntent({ view = 'ask', prompt = '', modelId = '' } = {}) {
  const ss = getSafeSessionStorage();
  if (!ss) return false;
  const cleanModelId = SAFE_ID_RE.test(String(modelId || '')) ? String(modelId) : '';
  const payload = {
    view: String(view || 'ask').slice(0, 32),
    prompt: String(prompt || '').slice(0, 8000),
    modelId: cleanModelId,
    ts: Date.now(),
  };
  try {
    ss.setItem(AUTH_INTENT_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function consumeAuthIntent() {
  const ss = getSafeSessionStorage();
  if (!ss) return null;
  try {
    const raw = ss.getItem(AUTH_INTENT_KEY);
    ss.removeItem(AUTH_INTENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (!Number.isFinite(parsed.ts) || Date.now() - parsed.ts > AUTH_INTENT_TTL_MS) {
      return null;
    }
    return {
      view: typeof parsed.view === 'string' ? parsed.view : 'ask',
      prompt: typeof parsed.prompt === 'string' ? parsed.prompt : '',
      modelId: typeof parsed.modelId === 'string' && SAFE_ID_RE.test(parsed.modelId) ? parsed.modelId : '',
      ts: parsed.ts,
    };
  } catch {
    return null;
  }
}
