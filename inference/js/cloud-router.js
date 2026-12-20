/**
 * Ultra-Low-Latency Direct Browser Cloud Model Router.
 * Streams OpenRouter, Groq, Cerebras, OpenAI, Anthropic, Google Gemini, DeepSeek,
 * xAI, Hugging Face Inference Providers, and custom OpenAI-compatible endpoints
 * straight from the user's browser using Verve WASM (`verve_extract_sse_data`)
 * for zero-allocation SSE framing — zero middleman server hops, $0 markup.
 */

const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const CEREBRAS_CHAT_URL = 'https://api.cerebras.ai/v1/chat/completions';
const HF_ROUTER_URL = 'https://router.huggingface.co/v1/chat/completions';

export const PROVIDER_CHAT_URLS = Object.freeze({
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  groq: GROQ_CHAT_URL,
  cerebras: CEREBRAS_CHAT_URL,
  openai: 'https://api.openai.com/v1/chat/completions',
  xai: 'https://api.x.ai/v1/chat/completions',
  deepseek: 'https://api.deepseek.com/chat/completions',
  huggingface: HF_ROUTER_URL,
});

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
    const images = extractImageAttachments(msg);
    if (images.length === 0) {
      formatted.push({ role: msg.role, content: text });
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
    if (images.length === 0) {
      return { role: msg.role, content: text };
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
    return { role: msg.role, content };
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
 * Resolves the active cloud routing mode and credentials for a model.
 * Keeps 2-arg calls `resolveCloudCredentials(model, apiKeys)` backward-compatible.
 * Prefers zero-cost direct free-tier providers (`groq`, `cerebras`) before paid OpenRouter.
 */
export function resolveCloudCredentials(model, apiKeys = {}, customProvider = null) {
  if (!model) return null;
  const custom = normalizeCustomProvider(apiKeys, customProvider);
  const groqKey = typeof apiKeys?.groq === 'string' ? apiKeys.groq.trim() : '';
  const cerebrasKey = typeof apiKeys?.cerebras === 'string' ? apiKeys.cerebras.trim() : '';
  const hfKey = typeof apiKeys?.huggingface === 'string' ? apiKeys.huggingface.trim() : '';
  const orKey = typeof apiKeys?.openrouter === 'string' ? apiKeys.openrouter.trim() : '';

  if (model.provider === 'custom' && custom) {
    return {
      mode: 'custom',
      apiKey: custom.apiKey,
      modelId: custom.modelId || model.directModelId || model.openrouterId || model.id,
      baseUrl: custom.baseUrl,
    };
  }

  if (model.provider === 'groq' && groqKey) {
    return {
      mode: 'groq',
      apiKey: groqKey,
      modelId: model.groqModelId || model.directModelId || model.openrouterId || model.id,
      isFreeTier: true,
    };
  }

  if (model.provider === 'cerebras' && cerebrasKey) {
    return {
      mode: 'cerebras',
      apiKey: cerebrasKey,
      modelId: model.cerebrasModelId || model.directModelId || model.openrouterId || model.id,
      isFreeTier: true,
    };
  }

  if (model.provider === 'huggingface' && hfKey && (model.hfModelId || model.openrouterId)) {
    return {
      mode: 'huggingface',
      apiKey: hfKey,
      modelId: model.hfModelId || model.openrouterId,
    };
  }

  // Prefer direct zero-cost ultra-fast free-tier providers (`groq` / `cerebras`) before paid OpenRouter.
  if (groqKey && model.groqModelId) {
    return {
      mode: 'groq',
      apiKey: groqKey,
      modelId: model.groqModelId,
      isFreeTier: true,
    };
  }

  if (cerebrasKey && model.cerebrasModelId) {
    return {
      mode: 'cerebras',
      apiKey: cerebrasKey,
      modelId: model.cerebrasModelId,
      isFreeTier: true,
    };
  }

  // Prefer direct provider key if user provided one; otherwise use unified OpenRouter key.
  const directKey = model.directProvider
    ? String(apiKeys?.[model.directProvider] || '').trim()
    : '';
  if (directKey) {
    const isFreeTier =
      model.directProvider === 'gemini' && model.directModelId === 'gemini-2.5-flash';
    return isFreeTier
      ? { mode: model.directProvider, apiKey: directKey, modelId: model.directModelId, isFreeTier: true }
      : { mode: model.directProvider, apiKey: directKey, modelId: model.directModelId };
  }

  if (orKey && model.openrouterId) {
    const isFreeTier =
      model.category === 'free-cloud' ||
      Boolean(model.isLiveSynced) ||
      model.openrouterId === 'openrouter/free' ||
      model.openrouterId.endsWith(':free');
    return isFreeTier
      ? { mode: 'openrouter', apiKey: orKey, modelId: model.openrouterId, isFreeTier: true }
      : { mode: 'openrouter', apiKey: orKey, modelId: model.openrouterId };
  }

  if (hfKey && model.hfModelId) {
    return { mode: 'huggingface', apiKey: hfKey, modelId: model.hfModelId };
  }

  if (custom) {
    return {
      mode: 'custom',
      apiKey: custom.apiKey,
      modelId: custom.modelId || model.directModelId || model.openrouterId || model.id,
      baseUrl: custom.baseUrl,
    };
  }

  return null;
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
  verve = null,
  signal = null,
  onFirstToken = null,
  onToken = null,
}) {
  const creds = resolveCloudCredentials(model, apiKeys, customProvider);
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

  if (
    creds.mode === 'openrouter' ||
    creds.mode === 'groq' ||
    creds.mode === 'cerebras' ||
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
  } else if (creds.mode === 'gemini') {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(effectiveModelId)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(creds.apiKey)}`;
    bodyObj = {
      systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
      generationConfig: { temperature, maxOutputTokens: maxTokens },
      contents: formatGeminiContents(messages),
    };
  }

  const resp = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(bodyObj),
    signal,
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`${creds.mode} API returned ${resp.status}: ${errText.slice(0, 220)}`);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let carry = '';
  let fullText = '';
  let firstTokMs = null;
  let estOutTokens = 0;
  let actualInTokens = estimatePromptTokens(messages, systemPrompt);
  let actualOutTokens = 0;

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
        if (parsed.type === 'content_block_delta' && parsed.delta?.text) piece = parsed.delta.text;
        if (parsed.usage?.output_tokens) actualOutTokens = parsed.usage.output_tokens;
        if (parsed.message?.usage?.input_tokens) actualInTokens = parsed.message.usage.input_tokens;
      } else if (creds.mode === 'gemini') {
        piece = parsed.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
        if (parsed.usageMetadata?.promptTokenCount) actualInTokens = parsed.usageMetadata.promptTokenCount;
        if (parsed.usageMetadata?.candidatesTokenCount) actualOutTokens = parsed.usageMetadata.candidatesTokenCount;
      } else {
        const delta = parsed.choices?.[0]?.delta;
        piece = typeof delta?.content === 'string' ? delta.content : '';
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

  const totalMs = Math.max(1, performance.now() - t0);
  const finalOut = actualOutTokens || Math.max(1, Math.ceil(fullText.length / 4));
  return {
    text: fullText,
    promptTokens: actualInTokens,
    outputTokens: finalOut,
    ttftMs: firstTokMs ?? totalMs,
    decodeTps: (finalOut / Math.max(1, totalMs - (firstTokMs || 0))) * 1000,
    provider: creds.mode,
    modelId: effectiveModelId,
    isFreeTier: Boolean(creds.isFreeTier),
  };
}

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
 * Streams from the primary candidate model and automatically falls back through
 * `candidates.slice(1)` on transient provider errors (HTTP 429/502/503/504,
 * missing key, or network failure) before any token is emitted.
 */
export async function streamWithAutoFallback({ candidates = [], ...streamOpts } = {}) {
  const list = Array.isArray(candidates) ? candidates.filter(Boolean) : [];
  if (list.length === 0) {
    const err = new Error('NO_CANDIDATES');
    err.code = 'NO_CANDIDATES';
    throw err;
  }

  const fallbackEvents = [];
  let lastError = null;

  for (let i = 0; i < list.length; i += 1) {
    const model = list[i];
    let emittedAny = false;
    const origOnFirstToken = streamOpts.onFirstToken;
    const origOnToken = streamOpts.onToken;

    try {
      const result = await streamCloudCompletion({
        ...streamOpts,
        model,
        onFirstToken: (info) => {
          emittedAny = true;
          if (origOnFirstToken) origOnFirstToken(info);
        },
        onToken: (info) => {
          emittedAny = true;
          if (origOnToken) origOnToken(info);
        },
      });
      return {
        ...result,
        usedModel: model,
        fallbackEvents,
      };
    } catch (err) {
      lastError = err;
      const hasNext = i < list.length - 1;
      if (!hasNext || emittedAny || !isRetryableFallbackError(err, streamOpts.signal)) {
        if (err && typeof err === 'object') {
          err.fallbackEvents = fallbackEvents;
        }
        throw err;
      }
      fallbackEvents.push({
        fromModelId: model.id,
        toModelId: list[i + 1].id,
        status: extractHttpStatus(err),
        reason: String(err?.message || err).slice(0, 200),
      });
    }
  }

  if (lastError && typeof lastError === 'object') {
    lastError.fallbackEvents = fallbackEvents;
  }
  throw lastError || new Error('ALL_CANDIDATES_FAILED');
}
