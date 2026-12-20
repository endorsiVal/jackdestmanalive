/**
 * Ultra-Low-Latency Direct Browser Cloud Model Router.
 * Streams OpenRouter, OpenAI, Anthropic, Google Gemini, and DeepSeek responses
 * straight from the user's browser using Verve WASM (`verve_extract_sse_data`)
 * for zero-allocation SSE framing — zero middleman server hops, $0 markup.
 */

export function resolveCloudCredentials(model, apiKeys = {}) {
  // Prefer direct provider key if user provided one; otherwise use unified OpenRouter key!
  const directKey = model.directProvider ? (apiKeys[model.directProvider] || '').trim() : '';
  if (directKey) {
    return { mode: model.directProvider, apiKey: directKey, modelId: model.directModelId };
  }
  const orKey = (apiKeys.openrouter || '').trim();
  if (orKey) {
    return { mode: 'openrouter', apiKey: orKey, modelId: model.openrouterId };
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
  verve = null,
  signal = null,
  onFirstToken = null,
  onToken = null,
}) {
  const creds = resolveCloudCredentials(model, apiKeys);
  if (!creds) {
    const err = new Error('NO_API_KEY');
    err.code = 'NO_API_KEY';
    throw err;
  }

  const t0 = performance.now();
  let url = '';
  let headers = { 'Content-Type': 'application/json' };
  let bodyObj = null;

  const cleanMsgs = messages.map((m) => ({ role: m.role, content: m.content }));

  if (creds.mode === 'openrouter' || creds.mode === 'openai' || creds.mode === 'deepseek' || creds.mode === 'xai') {
    url =
      creds.mode === 'openrouter'
        ? 'https://openrouter.ai/api/v1/chat/completions'
        : creds.mode === 'openai'
          ? 'https://api.openai.com/v1/chat/completions'
          : creds.mode === 'xai'
            ? 'https://api.x.ai/v1/chat/completions'
            : 'https://api.deepseek.com/chat/completions';
    headers.Authorization = `Bearer ${creds.apiKey}`;
    if (creds.mode === 'openrouter') {
      headers['HTTP-Referer'] = 'https://jackdestmanalive.com/inference/';
      headers['X-Title'] = 'Freedom AI (Verve)';
    }
    bodyObj = {
      model: creds.modelId,
      stream: true,
      temperature,
      max_tokens: maxTokens,
      messages: systemPrompt ? [{ role: 'system', content: systemPrompt }, ...cleanMsgs] : cleanMsgs,
    };
  } else if (creds.mode === 'anthropic') {
    url = 'https://api.anthropic.com/v1/messages';
    headers['x-api-key'] = creds.apiKey;
    headers['anthropic-version'] = '2023-06-01';
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
    bodyObj = {
      model: creds.modelId,
      stream: true,
      max_tokens: maxTokens,
      temperature,
      system: systemPrompt || undefined,
      messages: cleanMsgs,
    };
  } else if (creds.mode === 'gemini') {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(creds.modelId)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(creds.apiKey)}`;
    bodyObj = {
      systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
      generationConfig: { temperature, maxOutputTokens: maxTokens },
      contents: cleanMsgs.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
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
  let actualInTokens = Math.max(12, Math.ceil((systemPrompt.length + cleanMsgs.reduce((a, m) => a + m.content.length, 0)) / 4));
  let actualOutTokens = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    carry += decoder.decode(value, { stream: true });
    const lastNl = carry.lastIndexOf('\n');
    if (lastNl < 0) continue;
    const readyChunk = carry.slice(0, lastNl + 1);
    carry = carry.slice(lastNl + 1);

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
        piece = delta?.content || '';
        if (parsed.usage?.prompt_tokens) actualInTokens = parsed.usage.prompt_tokens;
        if (parsed.usage?.completion_tokens) actualOutTokens = parsed.usage.completion_tokens;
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
  };
}
