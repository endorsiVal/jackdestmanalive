/**
 * Ultra-Low-Latency Direct Browser Cloud Model Router & 6-Provider Anti-429 Free-Pool Shield.
 * Streams OpenRouter, Cerebras, Groq, GitHub Models, Mistral, OpenAI, Anthropic, Google Gemini,
 * DeepSeek, xAI, Hugging Face Inference Providers, and custom OpenAI-compatible endpoints
 * straight from the user's browser using Verve WASM (`verve_extract_sse_data`)
 * for zero-allocation SSE framing — zero middleman server hops, $0 markup.
 */

const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const CEREBRAS_CHAT_URL = 'https://api.cerebras.ai/v1/chat/completions';
const GITHUB_CHAT_URL = 'https://models.github.ai/inference/chat/completions';
const MISTRAL_CHAT_URL = 'https://api.mistral.ai/v1/chat/completions';
const HF_ROUTER_URL = 'https://router.huggingface.co/v1/chat/completions';

export const PROVIDER_CHAT_URLS = Object.freeze({
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  groq: GROQ_CHAT_URL,
  cerebras: CEREBRAS_CHAT_URL,
  github: GITHUB_CHAT_URL,
  mistral: MISTRAL_CHAT_URL,
  openai: 'https://api.openai.com/v1/chat/completions',
  xai: 'https://api.x.ai/v1/chat/completions',
  deepseek: 'https://api.deepseek.com/chat/completions',
  huggingface: HF_ROUTER_URL,
});

const COOLDOWN_MIN_MS = 15_000;
const COOLDOWN_MAX_MS = 300_000;
const COOLDOWN_DEFAULT_429_MS = 45_000;
const COOLDOWN_DEFAULT_TRANSIENT_MS = 20_000;
const COOLDOWN_OVER_REFUSAL_MS = 15_000;

function resolveNowMs(now) {
  return now !== null &&
    now !== undefined &&
    now !== '' &&
    typeof now !== 'boolean' &&
    Number.isFinite(Number(now))
    ? Number(now)
    : Date.now();
}

function clampCooldownMs(ms) {
  if (ms === null || ms === undefined || ms === '' || typeof ms === 'boolean') {
    return COOLDOWN_DEFAULT_429_MS;
  }
  const num = Number(ms);
  if (!Number.isFinite(num)) return COOLDOWN_DEFAULT_429_MS;
  return Math.max(COOLDOWN_MIN_MS, Math.min(COOLDOWN_MAX_MS, Math.round(num)));
}

function parseRetryAfterMs(retryAfterHeader, nowTs) {
  if (retryAfterHeader === null || retryAfterHeader === undefined) return null;
  if (typeof retryAfterHeader === 'number' && Number.isFinite(retryAfterHeader)) {
    return Math.round(retryAfterHeader * 1000);
  }
  const raw = String(retryAfterHeader).trim();
  if (!raw) return null;
  if (/^\d+(?:\.\d+)?$/.test(raw)) {
    return Math.round(Number(raw) * 1000);
  }
  const parsedDate = Date.parse(raw);
  if (Number.isFinite(parsedDate)) {
    return Math.round(parsedDate - nowTs);
  }
  return null;
}

function normalizeCooldownKeyParts(provider, modelId = '*') {
  const p = String(provider || '').trim().toLowerCase();
  const m = String(modelId || '*').trim() || '*';
  return { provider: p, modelId: m, key: `${p}::${m}` };
}

/**
 * In-memory per-(provider, modelId) rate-limit and transient-outage cooldown ledger.
 * Parses HTTP `Retry-After` (seconds or HTTP-date), clamps cooldowns to 15s..300s,
 * and applies exponential backoff across consecutive hits until `recordSuccess`.
 */
export class ProviderCooldownLedger {
  constructor() {
    this._entries = new Map();
  }

  markRateLimited(provider, modelId = '*', { status = 429, retryAfterHeader = null, reason = null, now = Date.now() } = {}) {
    const parts = normalizeCooldownKeyParts(provider, modelId);
    if (!parts.provider) return null;
    const nowTs = resolveNowMs(now);
    const prev = this._entries.get(parts.key);
    const hits = (prev?.hits || 0) + 1;

    const isSoftSkip = reason === 'over_refusal';
    const parsedRetryMs = parseRetryAfterMs(retryAfterHeader, nowTs);
    const defaultBaseMs = isSoftSkip
      ? COOLDOWN_OVER_REFUSAL_MS
      : status === 429
        ? COOLDOWN_DEFAULT_429_MS
        : status === 502 || status === 503 || status === 504 || status === 529
          ? COOLDOWN_DEFAULT_TRANSIENT_MS
          : COOLDOWN_DEFAULT_TRANSIENT_MS;

    const baseMs = parsedRetryMs !== null ? clampCooldownMs(parsedRetryMs) : defaultBaseMs;
    const multiplier = isSoftSkip ? 1 : Math.pow(2, Math.min(hits - 1, 5));
    const cooldownMs = clampCooldownMs(baseMs * multiplier);
    const numericStatus = Number(status);
    const resolvedStatus = Number.isFinite(numericStatus) && numericStatus > 0 ? numericStatus : 429;
    const entry = {
      provider: parts.provider,
      modelId: parts.modelId,
      status: resolvedStatus,
      reason: reason || (resolvedStatus === 429 ? 'rate_limit' : 'transient_error'),
      hits,
      cooldownMs,
      until: nowTs + cooldownMs,
      updatedAt: nowTs,
      retryAfterHeader: retryAfterHeader ?? null,
    };
    this._entries.set(parts.key, entry);
    return { ...entry };
  }

  getCooldownRemainingMs(provider, modelId = '*', now = Date.now()) {
    const parts = normalizeCooldownKeyParts(provider, modelId);
    if (!parts.provider) return 0;
    const nowTs = resolveNowMs(now);
    let maxRem = 0;

    const exact = this._entries.get(parts.key);
    if (exact && exact.until > nowTs) {
      maxRem = Math.max(maxRem, exact.until - nowTs);
    }
    if (parts.modelId !== '*') {
      const wild = this._entries.get(`${parts.provider}::*`);
      if (wild && wild.until > nowTs) {
        maxRem = Math.max(maxRem, wild.until - nowTs);
      }
    }
    return maxRem;
  }

  isAvailable(provider, modelId = '*', now = Date.now()) {
    return this.getCooldownRemainingMs(provider, modelId, now) <= 0;
  }

  recordSuccess(provider, modelId = '*') {
    const parts = normalizeCooldownKeyParts(provider, modelId);
    if (!parts.provider) return;
    this._entries.delete(parts.key);
  }

  getSnapshot(now = Date.now()) {
    const nowTs = resolveNowMs(now);
    const out = [];
    for (const entry of this._entries.values()) {
      const remainingMs = Math.max(0, entry.until - nowTs);
      if (remainingMs > 0) {
        out.push({
          provider: entry.provider,
          modelId: entry.modelId,
          status: entry.status,
          reason: entry.reason || 'rate_limit',
          hits: entry.hits,
          cooldownMs: entry.cooldownMs,
          remainingMs,
          until: entry.until,
        });
      }
    }
    out.sort((a, b) => b.remainingMs - a.remainingMs);
    return out;
  }

  clear() {
    this._entries.clear();
  }
}

export const defaultCooldownLedger = new ProviderCooldownLedger();

function normalizeCustomProvider(apiKeys = {}, customProvider = null) {
  const src =
    customProvider && typeof customProvider === 'object'
      ? customProvider
      : apiKeys?.customProvider && typeof apiKeys.customProvider === 'object'
        ? apiKeys.customProvider
        : {};
  const baseUrlRaw = String(src.baseUrl || apiKeys?.customBaseUrl || '').trim();
  const apiKey = String(src.apiKey || apiKeys?.customApiKey || '').trim();
  const modelId = String(src.modelId || apiKeys?.customModelId || '').trim();
  if (!baseUrlRaw) return null;

  let parsed;
  try {
    parsed = new URL(baseUrlRaw);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

  return {
    baseUrl: baseUrlRaw.replace(/\/+$/, ''),
    apiKey,
    modelId,
  };
}

function resolveChatCompletionsUrl(baseUrl) {
  const trimmed = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) return trimmed;
  let pathname = '';
  try {
    pathname = new URL(trimmed).pathname || '';
  } catch {
    return `${trimmed}/v1/chat/completions`;
  }
  if (!pathname || pathname === '/') {
    return `${trimmed}/v1/chat/completions`;
  }
  return `${trimmed}/chat/completions`;
}

function parseImageAttachment(att) {
  const rawUrl = typeof att?.dataUrl === 'string' ? att.dataUrl.trim() : '';
  if (!rawUrl) return null;
  const fallbackMime =
    typeof att?.mimeType === 'string' && att.mimeType.startsWith('image/')
      ? att.mimeType
      : 'image/png';

  const match = rawUrl.match(/^data:([^;,]+);base64,([\s\S]+)$/);
  if (match) {
    const mimeType = match[1].startsWith('image/') ? match[1] : fallbackMime;
    const data = match[2].replace(/\s+/g, '');
    return {
      url: `data:${mimeType};base64,${data}`,
      mimeType,
      data,
    };
  }

  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return { url: rawUrl, mimeType: fallbackMime, data: null };
  }

  return null;
}

function extractTextWithAttachments(msg) {
  let text = typeof msg?.content === 'string' ? msg.content : String(msg?.content ?? '');
  const attachments = Array.isArray(msg?.attachments) ? msg.attachments : [];
  for (const att of attachments) {
    if (att?.kind === 'text' && typeof att.text === 'string' && att.text.length > 0) {
      const label = String(att.name || 'attachment').replace(/[\r\n]/g, ' ').trim();
      text += `${text ? '\n\n' : ''}[Attached file: ${label}]\n${att.text}`;
    }
  }
  return text;
}

function extractImageAttachments(msg) {
  const attachments = Array.isArray(msg?.attachments) ? msg.attachments : [];
  const images = [];
  for (const att of attachments) {
    if (att?.kind !== 'image') continue;
    const parsed = parseImageAttachment(att);
    if (parsed) images.push(parsed);
  }
  return images;
}

function formatOpenAIMessages(messages, systemPrompt) {
  const formatted = [];
  if (systemPrompt) formatted.push({ role: 'system', content: systemPrompt });

  for (const msg of messages) {
    const text = extractTextWithAttachments(msg);
    if (msg?.role === 'tool') {
      const toolMsg = { role: 'tool', content: text };
      if (msg.tool_call_id) toolMsg.tool_call_id = msg.tool_call_id;
      if (msg.name) toolMsg.name = msg.name;
      formatted.push(toolMsg);
      continue;
    }
    const images = extractImageAttachments(msg);
    if (images.length === 0) {
      const entry = { role: msg.role, content: text };
      if (msg?.role === 'assistant' && Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
        entry.tool_calls = msg.tool_calls;
      }
      formatted.push(entry);
    } else {
      const parts = [];
      if (text) parts.push({ type: 'text', text });
      for (const img of images) {
        parts.push({ type: 'image_url', image_url: { url: img.url } });
      }
      formatted.push({ role: msg.role, content: parts });
    }
  }
  return formatted;
}

function formatAnthropicMessages(messages) {
  return messages.map((msg) => {
    const text = extractTextWithAttachments(msg);
    const images = extractImageAttachments(msg).filter((img) => Boolean(img.data));
    const role = msg.role === 'assistant' ? 'assistant' : 'user';
    if (images.length === 0) {
      return { role, content: text };
    }
    const content = images.map((img) => ({
      type: 'image',
      source: {
        type: 'base64',
        media_type: img.mimeType,
        data: img.data,
      },
    }));
    if (text) content.push({ type: 'text', text });
    return { role, content };
  });
}

function formatGeminiContents(messages) {
  return messages.map((msg) => {
    const text = extractTextWithAttachments(msg);
    const images = extractImageAttachments(msg).filter((img) => Boolean(img.data));
    const parts = [];
    if (text || images.length === 0) parts.push({ text });
    for (const img of images) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.data,
        },
      });
    }
    return {
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts,
    };
  });
}

function convertToolsForAnthropic(tools) {
  if (!Array.isArray(tools) || tools.length === 0) return undefined;
  const out = [];
  for (const t of tools) {
    const fn = t?.function || t;
    if (!fn?.name) continue;
    out.push({
      name: fn.name,
      description: fn.description || '',
      input_schema: fn.parameters || fn.input_schema || { type: 'object', properties: {} },
    });
  }
  return out.length > 0 ? out : undefined;
}

function convertToolsForGemini(tools) {
  if (!Array.isArray(tools) || tools.length === 0) return undefined;
  const decls = [];
  for (const t of tools) {
    const fn = t?.function || t;
    if (!fn?.name) continue;
    decls.push({
      name: fn.name,
      description: fn.description || '',
      parameters: fn.parameters || { type: 'object', properties: {} },
    });
  }
  return decls.length > 0 ? [{ functionDeclarations: decls }] : undefined;
}

function estimatePromptTokens(messages, systemPrompt) {
  let chars = typeof systemPrompt === 'string' ? systemPrompt.length : 0;
  let imageCount = 0;
  for (const msg of messages) {
    chars += extractTextWithAttachments(msg).length;
    imageCount += extractImageAttachments(msg).length;
  }
  return Math.max(12, Math.ceil(chars / 4) + imageCount * 258);
}

function applyOpenRouterWebSearch(modelId, webSearchOnline, isFreeTier = false) {
  if (!webSearchOnline || !modelId || isFreeTier) return modelId;
  if (modelId === 'openrouter/free' || modelId.endsWith(':free') || modelId.endsWith(':online')) {
    return modelId;
  }
  return `${modelId}:online`;
}

/**
 * Resolves ALL configured cloud routes for `model`, ordered by speed & zero-cost priority:
 * `cerebras -> groq -> github -> mistral -> gemini -> huggingface -> openrouter -> direct paid -> custom`.
 * Healthy (non-cooled-down) free providers are always placed FIRST; cooled-down providers are
 * moved to the back as emergency fallback (sorted by shortest remaining cooldown).
 */
export function resolveAllCloudCandidates(
  model,
  apiKeys = {},
  customProvider = null,
  { cooldownLedger = defaultCooldownLedger, now = Date.now() } = {}
) {
  if (!model || typeof model !== 'object') return [];
  const nowTs = resolveNowMs(now);
  const custom = normalizeCustomProvider(apiKeys, customProvider);
  const cerebrasKey = typeof apiKeys?.cerebras === 'string' ? apiKeys.cerebras.trim() : '';
  const groqKey = typeof apiKeys?.groq === 'string' ? apiKeys.groq.trim() : '';
  const githubKey = typeof apiKeys?.github === 'string' ? apiKeys.github.trim() : '';
  const mistralKey = typeof apiKeys?.mistral === 'string' ? apiKeys.mistral.trim() : '';
  const geminiKey = typeof apiKeys?.gemini === 'string' ? apiKeys.gemini.trim() : '';
  const hfKey = typeof apiKeys?.huggingface === 'string' ? apiKeys.huggingface.trim() : '';
  const orKey = typeof apiKeys?.openrouter === 'string' ? apiKeys.openrouter.trim() : '';

  const isZeroCostModel = Boolean(
    model.category === 'free-cloud' ||
      model.isLiveSynced ||
      (model.blendedPerM === 0 && !model.inRatePerM && !model.outRatePerM)
  );
  const isOrFreeModel = Boolean(
    isZeroCostModel ||
      model.openrouterId === 'openrouter/free' ||
      String(model.openrouterId || '').endsWith(':free')
  );

  const rawRoutes = [];
  const seen = new Set();
  const pushRoute = (mode, apiKey, modelId, { isFreeTier = false, baseUrl = null } = {}) => {
    const cleanMode = String(mode || '').trim().toLowerCase();
    const cleanModelId = String(modelId || '').trim();
    if (!cleanMode || !cleanModelId) return;
    const dedupeKey = `${cleanMode}::${cleanModelId}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);

    const cooldownRemainingMs =
      cooldownLedger && typeof cooldownLedger.getCooldownRemainingMs === 'function'
        ? cooldownLedger.getCooldownRemainingMs(cleanMode, cleanModelId, nowTs)
        : 0;
    const entry = {
      mode: cleanMode,
      provider: cleanMode,
      apiKey: apiKey || '',
      modelId: cleanModelId,
      isFreeTier: Boolean(isFreeTier),
      available: cooldownRemainingMs <= 0,
      cooldownRemainingMs,
    };
    if (baseUrl) entry.baseUrl = baseUrl;
    rawRoutes.push(entry);
  };

  if (model.provider === 'custom' && custom) {
    pushRoute('custom', custom.apiKey, custom.modelId || model.directModelId || model.openrouterId || model.id, {
      isFreeTier: false,
      baseUrl: custom.baseUrl,
    });
  }

  // Respect explicit primary free-provider models if set directly on model.provider
  if (model.provider === 'cerebras' && cerebrasKey) {
    pushRoute('cerebras', cerebrasKey, model.cerebrasModelId || model.directModelId || model.openrouterId || model.id, {
      isFreeTier: true,
    });
  }
  if (model.provider === 'groq' && groqKey) {
    pushRoute('groq', groqKey, model.groqModelId || model.directModelId || model.openrouterId || model.id, {
      isFreeTier: true,
    });
  }
  if (model.provider === 'github' && githubKey) {
    pushRoute('github', githubKey, model.githubModelId || model.directModelId || model.openrouterId || model.id, {
      isFreeTier: true,
    });
  }
  if (model.provider === 'mistral' && mistralKey) {
    pushRoute('mistral', mistralKey, model.mistralModelId || model.directModelId || model.openrouterId || model.id, {
      isFreeTier: true,
    });
  }
  if (model.provider === 'huggingface' && hfKey && (model.hfModelId || model.openrouterId)) {
    pushRoute('huggingface', hfKey, model.hfModelId || model.openrouterId, {
      isFreeTier: isZeroCostModel,
    });
  }

  // Ordered Free-Pool providers: cerebras -> groq -> github -> mistral -> gemini (free) -> huggingface (free) -> openrouter (free)
  if (cerebrasKey && model.cerebrasModelId) {
    pushRoute('cerebras', cerebrasKey, model.cerebrasModelId, { isFreeTier: true });
  }
  if (groqKey && model.groqModelId) {
    pushRoute('groq', groqKey, model.groqModelId, { isFreeTier: true });
  }
  if (githubKey && model.githubModelId) {
    pushRoute('github', githubKey, model.githubModelId, { isFreeTier: true });
  }
  if (mistralKey && model.mistralModelId) {
    pushRoute('mistral', mistralKey, model.mistralModelId, { isFreeTier: true });
  }
  if (geminiKey && model.directProvider === 'gemini' && model.directModelId === 'gemini-2.5-flash') {
    pushRoute('gemini', geminiKey, model.directModelId, { isFreeTier: true });
  }
  if (hfKey && model.hfModelId && isZeroCostModel) {
    pushRoute('huggingface', hfKey, model.hfModelId, { isFreeTier: true });
  }
  if (orKey && model.openrouterId && isOrFreeModel) {
    pushRoute('openrouter', orKey, model.openrouterId, { isFreeTier: true });
  }

  // Direct paid provider -> OpenRouter paid -> Hugging Face paid -> custom endpoint
  const directKey = model.directProvider ? String(apiKeys?.[model.directProvider] || '').trim() : '';
  if (directKey && model.directModelId) {
    const isFreeTier = model.directProvider === 'gemini' && model.directModelId === 'gemini-2.5-flash';
    pushRoute(model.directProvider, directKey, model.directModelId, { isFreeTier });
  }
  if (orKey && model.openrouterId) {
    pushRoute('openrouter', orKey, model.openrouterId, { isFreeTier: isOrFreeModel });
  }
  if (hfKey && model.hfModelId) {
    pushRoute('huggingface', hfKey, model.hfModelId, { isFreeTier: isZeroCostModel });
  }
  if (custom) {
    pushRoute('custom', custom.apiKey, custom.modelId || model.directModelId || model.openrouterId || model.id, {
      isFreeTier: false,
      baseUrl: custom.baseUrl,
    });
  }

  // Partition into healthy free -> healthy paid/custom -> cooled-down free -> cooled-down paid/custom
  const healthyFree = [];
  const healthyOther = [];
  const cooledFree = [];
  const cooledOther = [];

  for (const r of rawRoutes) {
    if (r.available && r.isFreeTier) healthyFree.push(r);
    else if (r.available) healthyOther.push(r);
    else if (r.isFreeTier) cooledFree.push(r);
    else cooledOther.push(r);
  }

  cooledFree.sort((a, b) => a.cooldownRemainingMs - b.cooldownRemainingMs);
  cooledOther.sort((a, b) => a.cooldownRemainingMs - b.cooldownRemainingMs);

  return [...healthyFree, ...healthyOther, ...cooledFree, ...cooledOther];
}

/**
 * Resolves the active cloud routing mode and credentials for a model.
 * Keeps 2-arg and 3-arg calls `resolveCloudCredentials(model, apiKeys, customProvider)`
 * 100% backward-compatible while supporting GitHub Models, Mistral, and automatic
 * skipping of rate-limited providers when an alternate healthy provider is available.
 */
export function resolveCloudCredentials(model, apiKeys = {}, customProvider = null, options = {}) {
  const candidates = resolveAllCloudCandidates(model, apiKeys, customProvider, options);
  if (candidates.length === 0) return null;
  const best = candidates[0];
  const out = {
    mode: best.mode,
    apiKey: best.apiKey,
    modelId: best.modelId,
  };
  if (best.baseUrl) out.baseUrl = best.baseUrl;
  if (best.isFreeTier) out.isFreeTier = true;
  return out;
}

function isCooldownStatus(status) {
  return status === 429 || status === 502 || status === 503 || status === 504 || status === 529;
}

export async function streamCloudCompletion({
  model,
  messages,
  systemPrompt,
  temperature = 0.65,
  maxTokens = 1024,
  apiKeys = {},
  customProvider = null,
  webSearchOnline = false,
  tools = null,
  toolChoice = null,
  verve = null,
  signal = null,
  onFirstToken = null,
  onToken = null,
  cooldownLedger = defaultCooldownLedger,
  overrideCreds = null,
  _skipCooldownWrite = false,
}) {
  const creds = overrideCreds || resolveCloudCredentials(model, apiKeys, customProvider, { cooldownLedger });
  if (!creds) {
    const err = new Error('NO_API_KEY');
    err.code = 'NO_API_KEY';
    throw err;
  }

  const effectiveModelId =
    creds.mode === 'openrouter'
      ? applyOpenRouterWebSearch(creds.modelId, webSearchOnline, Boolean(creds.isFreeTier))
      : creds.modelId;

  const t0 = performance.now();
  let url = '';
  const headers = { 'Content-Type': 'application/json' };
  let bodyObj = null;
  const hasTools = Array.isArray(tools) && tools.length > 0;

  if (
    creds.mode === 'openrouter' ||
    creds.mode === 'groq' ||
    creds.mode === 'cerebras' ||
    creds.mode === 'github' ||
    creds.mode === 'mistral' ||
    creds.mode === 'openai' ||
    creds.mode === 'deepseek' ||
    creds.mode === 'xai' ||
    creds.mode === 'huggingface' ||
    creds.mode === 'custom'
  ) {
    url =
      creds.mode === 'custom'
        ? resolveChatCompletionsUrl(creds.baseUrl)
        : PROVIDER_CHAT_URLS[creds.mode] || PROVIDER_CHAT_URLS.deepseek;

    if (creds.apiKey) {
      headers.Authorization = `Bearer ${creds.apiKey}`;
    }
    if (creds.mode === 'openrouter') {
      headers['HTTP-Referer'] = 'https://jackdestmanalive.com/inference/';
      headers['X-Title'] = 'Freedom AI (Verve)';
      headers['X-OpenRouter-Title'] = 'Freedom AI';
      headers['X-OpenRouter-Categories'] = 'general-chat,programming-app';
    }
    bodyObj = {
      model: effectiveModelId,
      stream: true,
      temperature,
      max_tokens: maxTokens,
      messages: formatOpenAIMessages(messages, systemPrompt),
    };
    if (hasTools) {
      bodyObj.tools = tools;
      if (toolChoice) bodyObj.tool_choice = toolChoice;
    }
  } else if (creds.mode === 'anthropic') {
    url = 'https://api.anthropic.com/v1/messages';
    headers['x-api-key'] = creds.apiKey;
    headers['anthropic-version'] = '2023-06-01';
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
    bodyObj = {
      model: effectiveModelId,
      stream: true,
      max_tokens: maxTokens,
      temperature,
      system: systemPrompt || undefined,
      messages: formatAnthropicMessages(messages),
    };
    const anthropicTools = convertToolsForAnthropic(tools);
    if (anthropicTools) bodyObj.tools = anthropicTools;
  } else if (creds.mode === 'gemini') {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(effectiveModelId)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(creds.apiKey)}`;
    bodyObj = {
      systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
      generationConfig: { temperature, maxOutputTokens: maxTokens },
      contents: formatGeminiContents(messages),
    };
    const geminiTools = convertToolsForGemini(tools);
    if (geminiTools) bodyObj.tools = geminiTools;
  }

  const resp = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(bodyObj),
    signal,
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const retryAfter = resp.headers?.get?.('retry-after') ?? resp.headers?.get?.('Retry-After') ?? null;
    const err = new Error(`${creds.mode} API returned ${resp.status}: ${errText.slice(0, 220)}`);
    err.status = resp.status;
    err.retryAfter = retryAfter;
    err.provider = creds.mode;
    err.modelId = creds.modelId;
    if (!_skipCooldownWrite && cooldownLedger && isCooldownStatus(resp.status)) {
      cooldownLedger.markRateLimited(creds.mode, creds.modelId, {
        status: resp.status,
        retryAfterHeader: retryAfter,
      });
    }
    throw err;
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let carry = '';
  let fullText = '';
  let firstTokMs = null;
  let estOutTokens = 0;
  let actualInTokens = estimatePromptTokens(messages, systemPrompt);
  let actualOutTokens = 0;
  const toolCallsMap = new Map();
  let nextSyntheticToolIndex = 0;

  const mergeOpenAIToolCalls = (tcList) => {
    if (!Array.isArray(tcList)) return;
    for (let idx = 0; idx < tcList.length; idx += 1) {
      const tc = tcList[idx];
      if (!tc || typeof tc !== 'object') continue;
      const slot = Number.isInteger(tc.index) ? tc.index : idx;
      let acc = toolCallsMap.get(slot);
      if (!acc) {
        acc = {
          id: tc.id || `call_${slot}`,
          type: tc.type || 'function',
          function: { name: '', arguments: '' },
        };
        toolCallsMap.set(slot, acc);
      }
      if (tc.id) acc.id = tc.id;
      if (tc.type) acc.type = tc.type;
      if (typeof tc.function?.name === 'string') acc.function.name += tc.function.name;
      if (typeof tc.function?.arguments === 'string') acc.function.arguments += tc.function.arguments;
    }
  };

  const processChunk = (readyChunk) => {
    // Zero-allocation SSE byte framing via Verve WASM!
    const frames = verve && verve.ready
      ? verve.extractSSEFrames(readyChunk)
      : readyChunk
          .split(/\r?\n/)
          .filter((l) => l.startsWith('data:'))
          .map((l) => {
            const d = l.slice(5).trimStart();
            return { done: d === '[DONE]', data: d };
          });

    for (const f of frames) {
      if (f.done) continue;
      let parsed = null;
      try { parsed = JSON.parse(f.data); } catch { continue; }

      let piece = '';
      if (creds.mode === 'anthropic') {
        if (parsed.type === 'content_block_start' && parsed.content_block?.type === 'tool_use') {
          const slot = Number.isInteger(parsed.index) ? parsed.index : nextSyntheticToolIndex++;
          toolCallsMap.set(slot, {
            id: parsed.content_block.id || `call_${slot}`,
            type: 'function',
            function: { name: parsed.content_block.name || '', arguments: '' },
          });
        } else if (parsed.type === 'content_block_delta') {
          if (parsed.delta?.text) piece = parsed.delta.text;
          if (parsed.delta?.type === 'input_json_delta' && typeof parsed.delta.partial_json === 'string') {
            const slot = Number.isInteger(parsed.index) ? parsed.index : 0;
            const acc = toolCallsMap.get(slot);
            if (acc) acc.function.arguments += parsed.delta.partial_json;
          }
        }
        if (parsed.usage?.output_tokens) actualOutTokens = parsed.usage.output_tokens;
        if (parsed.message?.usage?.input_tokens) actualInTokens = parsed.message.usage.input_tokens;
      } else if (creds.mode === 'gemini') {
        const parts = parsed.candidates?.[0]?.content?.parts || [];
        piece = parts.map((p) => p.text || '').join('') || '';
        for (const p of parts) {
          if (p?.functionCall?.name) {
            const slot = nextSyntheticToolIndex++;
            toolCallsMap.set(slot, {
              id: `call_${slot}`,
              type: 'function',
              function: {
                name: p.functionCall.name,
                arguments: JSON.stringify(p.functionCall.args || {}),
              },
            });
          }
        }
        if (parsed.usageMetadata?.promptTokenCount) actualInTokens = parsed.usageMetadata.promptTokenCount;
        if (parsed.usageMetadata?.candidatesTokenCount) actualOutTokens = parsed.usageMetadata.candidatesTokenCount;
      } else {
        const choice = parsed.choices?.[0];
        const delta = choice?.delta;
        piece = typeof delta?.content === 'string' ? delta.content : '';
        if (Array.isArray(delta?.tool_calls)) {
          mergeOpenAIToolCalls(delta.tool_calls);
        } else if (Array.isArray(choice?.message?.tool_calls)) {
          mergeOpenAIToolCalls(choice.message.tool_calls);
        }
        const usage = parsed.usage || parsed.x_groq?.usage || null;
        if (usage?.prompt_tokens) actualInTokens = usage.prompt_tokens;
        if (usage?.completion_tokens) actualOutTokens = usage.completion_tokens;
      }

      if (piece) {
        if (firstTokMs === null) {
          firstTokMs = performance.now() - t0;
          if (onFirstToken) onFirstToken({ ttftMs: firstTokMs });
        }
        fullText += piece;
        estOutTokens += Math.max(1, Math.ceil(piece.length / 4));
        const elapsedMs = Math.max(1, performance.now() - t0 - firstTokMs);
        if (onToken) {
          onToken({
            piece,
            fullText,
            totalGenerated: estOutTokens,
            decodeTps: (estOutTokens / elapsedMs) * 1000,
          });
        }
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    carry += decoder.decode(value, { stream: true });
    const lastNl = carry.lastIndexOf('\n');
    if (lastNl < 0) continue;
    const readyChunk = carry.slice(0, lastNl + 1);
    carry = carry.slice(lastNl + 1);
    processChunk(readyChunk);
  }

  carry += decoder.decode();
  if (carry.trim()) {
    processChunk(`${carry}\n`);
  }

  if (cooldownLedger && typeof cooldownLedger.recordSuccess === 'function') {
    cooldownLedger.recordSuccess(creds.mode, creds.modelId);
  }

  const toolCalls = Array.from(toolCallsMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, tc]) => tc)
    .filter((tc) => Boolean(tc.function?.name));

  const totalMs = Math.max(1, performance.now() - t0);
  const finalOut = actualOutTokens || Math.max(1, Math.ceil(fullText.length / 4));
  return {
    text: fullText,
    toolCalls,
    promptTokens: actualInTokens,
    outputTokens: finalOut,
    ttftMs: firstTokMs ?? totalMs,
    decodeTps: (finalOut / Math.max(1, totalMs - (firstTokMs || 0))) * 1000,
    provider: creds.mode,
    modelId: effectiveModelId,
    isFreeTier: Boolean(creds.isFreeTier),
  };
}

export const streamCloudChat = streamCloudCompletion;

function extractHttpStatus(err) {
  if (typeof err?.status === 'number') return err.status;
  const m = String(err?.message || '').match(/\bAPI returned (\d{3})\b/);
  return m ? Number(m[1]) : null;
}

function isRetryableFallbackError(err, signal) {
  if (signal?.aborted || err?.name === 'AbortError') return false;
  if (err?.code === 'NO_API_KEY') return true;
  const status = extractHttpStatus(err);
  if (status === 429 || status === 502 || status === 503 || status === 504 || status === 529) {
    return true;
  }
  const msg = String(err?.message || '').toLowerCase();
  if (
    msg.includes('rate limit') ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted') ||
    msg.includes('overloaded') ||
    msg.includes('temporarily unavailable') ||
    msg.includes('at capacity') ||
    msg.includes('service unavailable') ||
    msg.includes('fetch failed') ||
    msg.includes('networkerror') ||
    msg.includes('failed to fetch') ||
    msg.includes('timeout')
  ) {
    return true;
  }
  return false;
}

/**
 * 2-level Anti-429 & Over-Refusal Cloud Failover Router:
 *   Level 1: Every healthy free provider for the requested primary model (same-model cross-provider failover).
 *   Level 2: Every healthy free provider across all `fallbackModels` (or `candidates.slice(1)`).
 *   Level 3: Healthy non-free / custom routes (if configured).
 *   Level 4: Cooled-down emergency fallback routes (only if every healthy route fails).
 *
 * Records cooldowns in `cooldownLedger`, notifies `onFailover(...)`, and hops immediately (< 5 ms)
 * on HTTP 429/502/503/504/529 or network errors before any token is emitted. When optional
 * `isOverRefusal(fullText)` is provided, also soft-skips and fails over around false commercial
 * refusals on lawful prompts (`reason: 'over_refusal'`, `status: 200`).
 */
export async function streamWithAutoFallback({
  model = null,
  candidates = [],
  fallbackModels = [],
  cooldownLedger = defaultCooldownLedger,
  onFailover = null,
  isOverRefusal = null,
  now = null,
  ...streamOpts
} = {}) {
  const rawModels = [];
  if (model && typeof model === 'object') rawModels.push(model);
  if (Array.isArray(candidates)) rawModels.push(...candidates);
  if (Array.isArray(fallbackModels)) rawModels.push(...fallbackModels);

  const models = [];
  const seenModelIds = new Set();
  for (const m of rawModels) {
    if (!m || typeof m !== 'object') continue;
    const key = typeof m.id === 'string' && m.id ? m.id : null;
    if (key && seenModelIds.has(key)) continue;
    if (key) seenModelIds.add(key);
    models.push(m);
  }

  if (models.length === 0) {
    const err = new Error('NO_CANDIDATES');
    err.code = 'NO_CANDIDATES';
    throw err;
  }

  const getNow = () =>
    now !== null &&
    now !== undefined &&
    now !== '' &&
    typeof now !== 'boolean' &&
    Number.isFinite(Number(now))
      ? Number(now)
      : Date.now();
  const initialNow = getNow();
  const apiKeys = streamOpts.apiKeys || {};
  const customProvider = streamOpts.customProvider ?? null;

  // Build 2-level (+ paid/emergency) attempt queue
  const level1 = [];
  const level2 = [];
  const level3 = [];
  const level4 = [];

  for (let idx = 0; idx < models.length; idx += 1) {
    const m = models[idx];
    const routes = resolveAllCloudCandidates(m, apiKeys, customProvider, {
      cooldownLedger,
      now: initialNow,
    });

    if (routes.length === 0) {
      if (idx === 0) {
        level1.push({ model: m, creds: null, routeKey: null });
      }
      continue;
    }

    const hasFreeRoute = routes.some((r) => r.isFreeTier);
    for (const r of routes) {
      const entry = {
        model: m,
        creds: r,
        routeKey: `${r.mode}::${r.modelId}`,
      };
      if (idx === 0) {
        if (r.available && r.isFreeTier) level1.push(entry);
        else if (r.available && !hasFreeRoute) level1.push(entry);
        else if (r.available) level3.push(entry);
        else level4.push(entry);
      } else {
        if (r.available && r.isFreeTier) level2.push(entry);
        else if (r.available) level3.push(entry);
        else level4.push(entry);
      }
    }
  }

  // Deduplicate exact (provider, modelId) routes while preserving level priority
  const queue = [];
  const seenRouteKeys = new Set();
  for (const bucket of [level1, level2, level3, level4]) {
    for (const entry of bucket) {
      if (entry.routeKey) {
        if (seenRouteKeys.has(entry.routeKey)) continue;
        seenRouteKeys.add(entry.routeKey);
      }
      queue.push(entry);
    }
  }

  if (queue.length === 0) {
    const err = new Error('NO_API_KEY');
    err.code = 'NO_API_KEY';
    throw err;
  }

  const fallbackEvents = [];
  let lastError = null;
  let lastOverRefusalOutcome = null;
  const origOnFirstToken = streamOpts.onFirstToken;
  const origOnToken = streamOpts.onToken;
  const hasOverRefusalCheck = typeof isOverRefusal === 'function';

  const flushBufferedTokens = (firstTokInfo, tokens) => {
    if (firstTokInfo && origOnFirstToken) origOnFirstToken(firstTokInfo);
    if (origOnToken && Array.isArray(tokens)) {
      for (const tok of tokens) {
        origOnToken(tok);
      }
    }
  };

  for (let i = 0; i < queue.length; i += 1) {
    const entry = queue[i];
    const nextEntry = i < queue.length - 1 ? queue[i + 1] : null;
    const shouldBufferForOverRefusal = hasOverRefusalCheck && Boolean(nextEntry);
    let emittedAny = false;
    let bufferedFirstToken = null;
    const bufferedTokens = [];

    try {
      const result = await streamCloudCompletion({
        ...streamOpts,
        model: entry.model,
        overrideCreds: entry.creds,
        cooldownLedger,
        _skipCooldownWrite: true,
        onFirstToken: (info) => {
          if (shouldBufferForOverRefusal) {
            bufferedFirstToken = info;
            return;
          }
          emittedAny = true;
          if (origOnFirstToken) origOnFirstToken(info);
        },
        onToken: (info) => {
          if (shouldBufferForOverRefusal) {
            bufferedTokens.push(info);
            return;
          }
          emittedAny = true;
          if (origOnToken) origOnToken(info);
        },
      });

      if (hasOverRefusalCheck) {
        let flaggedOverRefusal = false;
        try {
          flaggedOverRefusal = Boolean(
            isOverRefusal(result.text, {
              model: entry.model,
              provider: result.provider,
              modelId: result.modelId,
              result,
            })
          );
        } catch {
          flaggedOverRefusal = false;
        }

        if (flaggedOverRefusal) {
          if (
            entry.creds &&
            cooldownLedger &&
            typeof cooldownLedger.markRateLimited === 'function'
          ) {
            cooldownLedger.markRateLimited(entry.creds.mode, entry.creds.modelId, {
              status: 200,
              retryAfterHeader: Math.round(COOLDOWN_OVER_REFUSAL_MS / 1000),
              reason: 'over_refusal',
              now: getNow(),
            });
          }

          if (nextEntry) {
            const fromProvider = entry.creds?.mode || result.provider || null;
            const toProvider = nextEntry.creds?.mode || null;
            const event = {
              from: fromProvider || entry.model.id,
              to: toProvider || nextEntry.model.id,
              fromModel: entry.model,
              fromModelId: entry.model.id,
              fromProvider,
              toModel: nextEntry.model,
              toModelId: nextEntry.model.id,
              toProvider,
              status: 200,
              retryAfter: null,
              reason: 'over_refusal',
            };
            fallbackEvents.push(event);
            if (typeof onFailover === 'function') {
              try {
                onFailover(event);
              } catch {}
            }
            lastOverRefusalOutcome = {
              result,
              entry,
              bufferedFirstToken,
              bufferedTokens,
            };
            continue;
          }

          return {
            ...result,
            overRefusalDetected: true,
            usedModel: entry.model,
            usedProvider: result.provider,
            fallbackEvents,
          };
        }

        if (shouldBufferForOverRefusal) {
          flushBufferedTokens(bufferedFirstToken, bufferedTokens);
        }
      }

      return {
        ...result,
        usedModel: entry.model,
        usedProvider: result.provider,
        fallbackEvents,
      };
    } catch (err) {
      lastError = err;
      const status = extractHttpStatus(err);
      const retryAfter = err?.retryAfter ?? null;
      const retryable = isRetryableFallbackError(err, streamOpts.signal);

      if (
        entry.creds &&
        cooldownLedger &&
        typeof cooldownLedger.markRateLimited === 'function' &&
        (isCooldownStatus(status) || (status === null && retryable && err?.code !== 'NO_API_KEY'))
      ) {
        cooldownLedger.markRateLimited(entry.creds.mode, entry.creds.modelId, {
          status: status || 503,
          retryAfterHeader: retryAfter,
          now: getNow(),
        });
      }

      if (!nextEntry || emittedAny || !retryable) {
        if (
          lastOverRefusalOutcome &&
          !emittedAny &&
          !streamOpts.signal?.aborted &&
          err?.name !== 'AbortError'
        ) {
          flushBufferedTokens(
            lastOverRefusalOutcome.bufferedFirstToken,
            lastOverRefusalOutcome.bufferedTokens
          );
          return {
            ...lastOverRefusalOutcome.result,
            overRefusalDetected: true,
            usedModel: lastOverRefusalOutcome.entry.model,
            usedProvider: lastOverRefusalOutcome.result.provider,
            fallbackEvents,
          };
        }
        if (err && typeof err === 'object') {
          err.fallbackEvents = fallbackEvents;
        }
        throw err;
      }

      const fromProvider = entry.creds?.mode || err?.provider || null;
      const toProvider = nextEntry.creds?.mode || null;
      const event = {
        from: fromProvider || entry.model.id,
        to: toProvider || nextEntry.model.id,
        fromModel: entry.model,
        fromModelId: entry.model.id,
        fromProvider,
        toModel: nextEntry.model,
        toModelId: nextEntry.model.id,
        toProvider,
        status,
        retryAfter,
        reason: String(err?.message || err).slice(0, 200),
      };
      fallbackEvents.push(event);
      if (typeof onFailover === 'function') {
        try {
          onFailover(event);
        } catch {}
      }
    }
  }

  if (lastOverRefusalOutcome && !streamOpts.signal?.aborted) {
    flushBufferedTokens(
      lastOverRefusalOutcome.bufferedFirstToken,
      lastOverRefusalOutcome.bufferedTokens
    );
    return {
      ...lastOverRefusalOutcome.result,
      overRefusalDetected: true,
      usedModel: lastOverRefusalOutcome.entry.model,
      usedProvider: lastOverRefusalOutcome.result.provider,
      fallbackEvents,
    };
  }

  if (lastError && typeof lastError === 'object') {
    lastError.fallbackEvents = fallbackEvents;
  }
  throw lastError || new Error('ALL_CANDIDATES_FAILED');
}
