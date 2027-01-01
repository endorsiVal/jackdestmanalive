/**
 * Freedom AI — OpenRouter OAuth PKCE & Live Free-Model Catalog Client.
 *
 * Security & privacy invariants:
 * - Zero automatic network calls on page load; every request runs strictly on user action.
 * - PKCE S256 verifier lives only in tab-scoped sessionStorage and is removed on callback.
 * - No keys are logged or sent anywhere except OpenRouter's official HTTPS endpoint.
 */

const PKCE_STORAGE_KEY = 'freedom_or_pkce_verifier';
const OPENROUTER_AUTH_URL = 'https://openrouter.ai/auth';
const OPENROUTER_KEY_EXCHANGE_URL = 'https://openrouter.ai/api/v1/auth/keys';
const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function createTimeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(ms), cleanup: () => {} };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
  };
}

function isFreePrice(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string' && value.trim() === '') return false;
  const num = Number(value);
  return Number.isFinite(num) && num === 0;
}

/**
 * Generates a PKCE S256 challenge, stores the verifier in sessionStorage,
 * and returns the OpenRouter OAuth authorization URL.
 */
export async function buildOpenRouterPKCEUrl(callbackUrl) {
  if (!globalThis.crypto?.getRandomValues || !globalThis.crypto?.subtle?.digest) {
    throw new Error('Web Crypto API is required for OpenRouter PKCE sign-in.');
  }

  const resolvedCallback =
    callbackUrl ||
    (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '');
  if (!resolvedCallback) {
    throw new Error('A callback URL is required to start OpenRouter PKCE sign-in.');
  }

  const verifierBytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(verifierBytes);
  const codeVerifier = bytesToBase64Url(verifierBytes);

  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(codeVerifier)
  );
  const codeChallenge = bytesToBase64Url(new Uint8Array(digest));

  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(PKCE_STORAGE_KEY, codeVerifier);
  }

  return (
    `${OPENROUTER_AUTH_URL}?callback_url=${encodeURIComponent(resolvedCallback)}` +
    `&code_challenge=${codeChallenge}&code_challenge_method=S256`
  );
}

/**
 * Detects an OpenRouter PKCE callback `?code=...`, strips `code` from the browser URL,
 * exchanges it for a user-owned API key using the stored S256 verifier, and clears
 * the verifier from sessionStorage.
 */
export async function handleOpenRouterCallback(
  searchStr = typeof window !== 'undefined' ? window.location.search : ''
) {
  const params = new URLSearchParams(searchStr || '');
  const code = (params.get('code') || '').trim();
  if (!code) {
    return { ok: false, key: null, error: null };
  }

  if (typeof window !== 'undefined' && window.history?.replaceState) {
    params.delete('code');
    const qs = params.toString();
    const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash || ''}`;
    window.history.replaceState({}, document.title, cleanUrl);
  }

  let codeVerifier = '';
  if (typeof sessionStorage !== 'undefined') {
    codeVerifier = sessionStorage.getItem(PKCE_STORAGE_KEY) || '';
    sessionStorage.removeItem(PKCE_STORAGE_KEY);
  }

  if (!codeVerifier) {
    return {
      ok: false,
      key: null,
      error: 'Missing PKCE verifier in this tab. Please click Connect OpenRouter again.',
    };
  }

  const { signal, cleanup } = createTimeoutSignal(12000);
  try {
    const resp = await fetch(OPENROUTER_KEY_EXCHANGE_URL, {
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
        key: null,
        error: `OpenRouter returned ${resp.status}${detail ? `: ${detail.slice(0, 180)}` : '.'}`,
      };
    }

    const data = await resp.json().catch(() => null);
    const key = typeof data?.key === 'string' ? data.key.trim() : '';
    if (!key) {
      return {
        ok: false,
        key: null,
        error: 'OpenRouter key exchange succeeded without returning a key.',
      };
    }

    return { ok: true, key, error: null };
  } catch (err) {
    return {
      ok: false,
      key: null,
      error: err?.message || 'Unable to reach OpenRouter to exchange authorization code.',
    };
  } finally {
    cleanup();
  }
}

function resolveContextLength(item) {
  const candidates = [item?.context_length, item?.top_provider?.context_length];
  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return Math.floor(num);
  }
  return 0;
}

function detectVisionSupport(item) {
  const arch = item?.architecture && typeof item.architecture === 'object' ? item.architecture : null;
  if (!arch) return false;
  if (Array.isArray(arch.input_modalities)) {
    if (arch.input_modalities.some((m) => String(m || '').toLowerCase() === 'image')) {
      return true;
    }
  }
  if (typeof arch.modality === 'string') {
    const inputSide = arch.modality.split('->')[0].toLowerCase();
    if (inputSide.includes('image') || inputSide.includes('vision') || inputSide.includes('multimodal')) {
      return true;
    }
  }
  return false;
}

/**
 * User-triggered live catalog fetch from OpenRouter, filtering zero-cost models
 * where both prompt and completion prices equal 0 and sorting strongest context first.
 */
export async function fetchLiveOpenRouterCatalog() {
  const { signal, cleanup } = createTimeoutSignal(10000);
  try {
    const resp = await fetch(OPENROUTER_MODELS_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });

    if (!resp.ok) {
      throw new Error(`OpenRouter catalog returned ${resp.status}`);
    }

    const payload = await resp.json();
    const list = Array.isArray(payload?.data) ? payload.data : [];
    const freeModels = [];
    let paidCount = 0;

    for (const item of list) {
      if (!item || typeof item.id !== 'string') continue;
      const id = item.id.trim();
      if (!id) continue;
      const pricing = item.pricing || null;
      if (pricing && isFreePrice(pricing.prompt) && isFreePrice(pricing.completion)) {
        const contextLength = resolveContextLength(item);
        const supportsVision = detectVisionSupport(item);
        const supportedParams = Array.isArray(item.supported_parameters) ? item.supported_parameters : [];
        const supportsThinking = supportedParams.includes('reasoning');
        const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim() : id;
        freeModels.push({
          id,
          name,
          description: typeof item.description === 'string' ? item.description : '',
          contextLength,
          context_length: contextLength || null,
          supportsVision,
          supportsThinking,
          pricing: {
            prompt: String(pricing.prompt),
            completion: String(pricing.completion),
          },
          architecture: item.architecture && typeof item.architecture === 'object' ? item.architecture : null,
          supported_parameters: supportedParams,
        });
      } else {
        paidCount += 1;
      }
    }

    freeModels.sort((a, b) => {
      if (b.contextLength !== a.contextLength) return b.contextLength - a.contextLength;
      if (b.supportsVision !== a.supportsVision) return Number(b.supportsVision) - Number(a.supportsVision);
      const nameDiff = a.name.localeCompare(b.name);
      if (nameDiff !== 0) return nameDiff;
      return a.id.localeCompare(b.id);
    });

    return {
      freeModels,
      paidCount,
      fetchedAt: new Date().toISOString(),
    };
  } finally {
    cleanup();
  }
}
