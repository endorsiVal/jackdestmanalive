/**
 * Freedom AI v4 — Minimal-Churn Guided Onboarding, Curated Model Dropdown
 * & Automated Multi-Service Account Connector (zero-dependency ESM).
 */

const INTENT_KEY = 'freedom_pending_auth_intent_v1';
const INTENT_TTL_MS = 15 * 60 * 1000;
const SAFE_ID_RE = /^[a-zA-Z0-9._:/-]+$/;
const F = Object.freeze;
const LOCAL_FALLBACK = F({ modelId: 'smollm2-135m-q4_0', label: 'Skip Login — Use Free Local AI' });

const CURATED_GROUPS = F([
  F({
    id: 'free-online',
    label: 'Free Online Open-Source AI (No-Limit Pool)',
    ids: F([
      'cloud-openrouter-free',
      'cloud-gemma-4-free',
      'cloud-deepseek-r1-free',
      'cloud-qwen3-coder-free',
      'cloud-llama-4-maverick-free',
      'cloud-gpt-oss-120b-free',
    ]),
  }),
  F({ id: 'frontier', label: 'Top Frontier Online', ids: F(['cloud-gpt-5', 'cloud-claude-sonnet-4', 'cloud-gemini-2.5-pro', 'cloud-grok-3', 'cloud-deepseek-r1']) }),
  F({ id: 'local-offline', label: 'Free On Device (No Login)', ids: F(['smollm2-135m-q4_0', 'qwen3-1.7b-q4_k_m']) }),
]);

const svc = (id, name, shortName, badge, keyPrefix, setupUrl, plainStep, o = {}) => F({
  id, name, shortName, badge,
  authType: o.authType || 'guided-key',
  keyField: o.keyField || id,
  keyPrefix, setupUrl,
  unlocksFree: !!o.unlocksFree,
  coversAllCloud: !!o.coversAllCloud,
  supportsSubBridge: !!o.supportsSubBridge,
  plainStep,
});

export const AI_SERVICE_ACCOUNTS = F([
  svc('openrouter', 'OpenRouter', 'OpenRouter', '1-Click Free · No Card', 'sk-or-', 'https://openrouter.ai/keys',
    'Sign in with OpenRouter in 1 click (no card) for all 10 free open-source models and every frontier cloud AI.',
    { authType: 'oauth-pkce', unlocksFree: true, coversAllCloud: true }),
  svc('gemini', 'Google AI Studio (Gemini)', 'Gemini', 'Free Tier · No Card', 'AIza', 'https://aistudio.google.com/apikey',
    'Open Google AI Studio, create a free AIza key, and paste it below.',
    { unlocksFree: true, supportsSubBridge: true }),
  svc('groq', 'Groq', 'Groq', 'Free Tier · Instant', 'gsk_', 'https://console.groq.com/keys',
    'Open Groq Console, create a free gsk_ key, and paste it below.',
    { unlocksFree: true }),
  svc('cerebras', 'Cerebras', 'Cerebras', 'Free Tier · Instant', 'csk-', 'https://cloud.cerebras.ai/',
    'Open Cerebras Cloud, copy your free csk- key, and paste it below.',
    { unlocksFree: true }),
  svc('github', 'GitHub Models — Free w/ GitHub Account', 'GitHub Models', 'Free w/ GitHub', 'ghp_', 'https://github.com/settings/tokens?type=beta',
    'Open GitHub Personal Access Tokens, create a free token (ghp_ or github_pat_) with models:read, and paste it below.',
    { unlocksFree: true, supportsSubBridge: true }),
  svc('mistral', 'Mistral Free Experiment', 'Mistral', 'Free Tier · No Card', '', 'https://console.mistral.ai/api-keys',
    'Open Mistral Console, create a free Experiment API key (no card required), and paste it below.',
    { unlocksFree: true }),
  svc('openai', 'OpenAI', 'OpenAI', 'API Key or ChatGPT Sub', 'sk-', 'https://platform.openai.com/api-keys',
    'Create an sk- key in OpenAI API Keys, or use Subscription Bridge.',
    { supportsSubBridge: true }),
  svc('anthropic', 'Anthropic (Claude)', 'Claude', 'API Key or Claude Sub', 'sk-ant-', 'https://console.anthropic.com/settings/keys',
    'Create an sk-ant- key in Anthropic Console, or use Subscription Bridge.',
    { supportsSubBridge: true }),
  svc('xai', 'xAI (Grok)', 'xAI', 'API Key', 'xai-', 'https://console.x.ai/',
    'Open xAI Console, create an xai- key, and paste it below.'),
  svc('deepseek', 'DeepSeek', 'DeepSeek', 'Low Cost', 'sk-', 'https://platform.deepseek.com/api_keys',
    'Open DeepSeek API Keys, create a key, and paste it below.'),
  svc('huggingface', 'Hugging Face', 'Hugging Face', 'Free Token', 'hf_', 'https://huggingface.co/settings/tokens',
    'Open Hugging Face Tokens, create a free hf_ token, and paste it below.',
    { unlocksFree: true }),
]);

export const SUBSCRIPTION_PLAN_BRIDGES = F([
  F({
    id: 'codex-pro',
    name: 'Codex Pro / ChatGPT Pro',
    vendor: 'OpenAI',
    badge: '1-Click BYOS + API Key',
    integrationMode: 'byos-or-api',
    serviceId: 'openai',
    harnessProviderId: 'chatgpt',
    officialUrl: 'https://chatgpt.com',
    apiKeyUrl: 'https://platform.openai.com/api-keys',
    recommendedModelIds: F(['cloud-gpt-5', 'cloud-o3-mini', 'cloud-gpt-oss-120b-free']),
    summary:
      'Use your Codex Pro or ChatGPT Plus/Pro subscription at $0 extra API cost via 1-click Context Packet sync, or paste an OpenAI API key for direct in-chat streaming.',
    steps: F([
      'Click "Copy Context Packet" in Code Studio to bundle your workspace files and task constraints.',
      'Paste the packet into Codex Pro / ChatGPT Pro and copy the response back into Freedom AI.',
      'Freedom AI auto-applies patches and runs isolated browser unit tests—or paste an sk- key for live streaming.',
    ]),
    ctaLabel: 'Connect Codex Pro / ChatGPT',
  }),
  F({
    id: 'claude-max',
    name: 'Claude Max / Claude Code',
    vendor: 'Anthropic',
    badge: '1-Click BYOS + API Key',
    integrationMode: 'byos-or-api',
    serviceId: 'anthropic',
    harnessProviderId: 'claude',
    officialUrl: 'https://claude.ai',
    apiKeyUrl: 'https://console.anthropic.com/settings/keys',
    recommendedModelIds: F(['cloud-claude-opus-4', 'cloud-claude-sonnet-4', 'cloud-claude-haiku']),
    summary:
      'Pair your Claude Max, Claude Pro, or Claude Code subscription with Freedom AI’s local sandbox and automated tests at $0 extra billing, or paste an sk-ant- key directly.',
    steps: F([
      'Open the BYOS Bridge and click once to copy your workspace Context Packet.',
      'Paste into Claude Max or Claude Code (XML and fenced file patch replies are parsed automatically).',
      'Paste the reply back to apply atomic diffs with instant undo—or paste an sk-ant- key for direct streaming.',
    ]),
    ctaLabel: 'Connect Claude Max / Code',
  }),
  F({
    id: 'gemini-ultra',
    name: 'Gemini AI Ultra / Antigravity',
    vendor: 'Google',
    badge: '1-Click BYOS + Free AIza Key',
    integrationMode: 'byos-or-free-api',
    serviceId: 'gemini',
    harnessProviderId: 'gemini',
    officialUrl: 'https://gemini.google.com',
    apiKeyUrl: 'https://aistudio.google.com/apikey',
    recommendedModelIds: F(['cloud-gemini-2.5-pro', 'cloud-gemini-2.5-flash', 'cloud-gemma-4-free']),
    summary:
      'Connect Gemini AI Ultra or Antigravity in 1 click using the Context Packet bridge, or add a free Google AI Studio AIza key for direct 1M-context streaming.',
    steps: F([
      'For live $0 streaming right inside Freedom AI, open Google AI Studio and paste a free AIza key.',
      'Or copy a Freedom AI Context Packet into your Gemini AI Ultra / Antigravity chat and paste the reply back.',
      'Freedom AI verifies every edit in an isolated Web Worker sandbox with instant undo.',
    ]),
    ctaLabel: 'Connect Gemini Ultra / AI Studio',
  }),
  F({
    id: 'github-copilot-models',
    name: 'GitHub Copilot / Models',
    vendor: 'GitHub',
    badge: 'Direct Free Token',
    integrationMode: 'direct-free-token',
    serviceId: 'github',
    harnessProviderId: 'github',
    officialUrl: 'https://github.com/marketplace/models',
    apiKeyUrl: 'https://github.com/settings/tokens?type=beta',
    recommendedModelIds: F([
      'cloud-deepseek-r1-free',
      'cloud-deepseek-v3-free',
      'cloud-llama-4-maverick-free',
      'cloud-llama-3.3-70b-free',
      'cloud-mistral-small-free',
    ]),
    summary:
      'Already use GitHub or GitHub Copilot? Paste a free GitHub personal token (models:read) to stream DeepSeek R1, DeepSeek V3, Llama 4 Maverick, and Mistral Small directly in the Anti-429 Free Pool.',
    steps: F([
      'Open GitHub Personal Access Tokens and create a free fine-grained token with Models: Read permission.',
      'Paste your ghp_ or github_pat_ token below—saved privately only on your device.',
      'Unlocks instant direct streaming + automatic 429 failover across GitHub Models, Groq, Cerebras, Mistral, HF, and OpenRouter.',
    ]),
    ctaLabel: 'Connect GitHub Models Token',
  }),
]);

const BY_ID = new Map(AI_SERVICE_ACCOUNTS.map((s) => [s.id, s]));
const PREFIXES = [
  ['sk-or-', 'openrouter'], ['sk-ant-', 'anthropic'], ['AIza', 'gemini'],
  ['gsk_', 'groq'], ['csk-', 'cerebras'], ['github_pat_', 'github'], ['ghp_', 'github'], ['gho_', 'github'],
  ['xai-', 'xai'], ['hf_', 'huggingface'],
];

const hasKey = (k, f) => !!(k && f && typeof k[f] === 'string' && k[f].trim());
const stripCtrl = (s, r = '') => s.replace(/[\u0000-\u001f\u007f]+/g, r);
const cleanText = (v, n = 64) => stripCtrl(String(v ?? ''), ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const cleanModelId = (v) => {
  const s = typeof v === 'string' ? stripCtrl(v).trim().slice(0, 120) : '';
  return s && SAFE_ID_RE.test(s) ? s : '';
};
const cleanPrompt = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, '').trim().slice(0, 4000) : '');

function hasValidCustom(k = {}, cp = {}) {
  const raw = String(cp?.baseUrl || k?.customProvider?.baseUrl || k?.customBaseUrl || '').trim();
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return (u.protocol === 'http:' || u.protocol === 'https:') && !!u.hostname;
  } catch { return false; }
}

function getStore(s) {
  if (s !== undefined) return s;
  try { return globalThis.sessionStorage ?? null; } catch { return null; }
}

function isFreeOnlineModel(m) {
  if (!m || m.tier !== 'cloud') return false;
  if (m.category === 'free-cloud' || m.isLiveSynced || m.id === 'cloud-gemini-2.5-flash') return true;
  if (m.openrouterId === 'openrouter/free' || String(m.openrouterId || '').endsWith(':free')) return true;
  if (m.blendedPerM === 0 && !m.inRatePerM && !m.outRatePerM) return true;
  return (
    m.provider === 'groq' ||
    m.provider === 'cerebras' ||
    m.provider === 'github' ||
    m.provider === 'mistral' ||
    (!m.directProvider && !!(m.groqModelId || m.cerebrasModelId || m.githubModelId || m.mistralModelId))
  );
}

export function getConnectedServices(apiKeys = {}, customProvider = {}) {
  const out = AI_SERVICE_ACCOUNTS.filter((s) => hasKey(apiKeys, s.keyField)).map((s) => s.id);
  if (hasValidCustom(apiKeys, customProvider)) out.push('custom');
  return out;
}

export const hasAnyOnlineAccount = (apiKeys = {}, customProvider = {}) =>
  getConnectedServices(apiKeys, customProvider).length > 0;

export function isModelReadyToUse(m, apiKeys = {}, customProvider = {}) {
  if (!m || typeof m !== 'object') return false;
  if (m.tier === 'local' || m.provider === 'local') return true;
  if (m.provider === 'custom') return hasValidCustom(apiKeys, customProvider);
  if (m.directProvider && hasKey(apiKeys, m.directProvider)) return true;
  if (m.provider && m.provider !== 'openrouter' && BY_ID.has(m.provider) && hasKey(apiKeys, m.provider)) return true;
  if (
    (m.cerebrasModelId && hasKey(apiKeys, 'cerebras')) ||
    (m.groqModelId && hasKey(apiKeys, 'groq')) ||
    (m.githubModelId && hasKey(apiKeys, 'github')) ||
    (m.mistralModelId && hasKey(apiKeys, 'mistral')) ||
    (m.hfModelId && hasKey(apiKeys, 'huggingface'))
  ) {
    return true;
  }
  return !!((m.openrouterId || m.provider === 'openrouter') && hasKey(apiKeys, 'openrouter'));
}

export function getCuratedDropdownGroups(catalog = [], apiKeys = {}, customProvider = {}) {
  const byId = new Map();
  for (const m of Array.isArray(catalog) ? catalog : []) if (m?.id && !byId.has(m.id)) byId.set(m.id, m);
  return CURATED_GROUPS.map((g) => ({
    id: g.id,
    label: g.label,
    items: g.ids.flatMap((id) => {
      const model = byId.get(id);
      if (!model) return [];
      const ready = g.id === 'local-offline' || isModelReadyToUse(model, apiKeys, customProvider);
      const statusText = g.id === 'local-offline' ? 'No login' : g.id === 'free-online' ? (ready ? 'Ready · Free' : 'Sign in free') : (ready ? 'Ready' : 'Connect');
      return [{ model, ready, statusText }];
    }),
  }));
}

export function getServiceForModel(m) {
  if (!m || typeof m !== 'object' || m.tier === 'local' || m.provider === 'local' || m.provider === 'custom') return null;
  if (m.directProvider && BY_ID.has(m.directProvider)) return BY_ID.get(m.directProvider);
  if (m.provider === 'cerebras' || m.cerebrasModelId) return BY_ID.get('cerebras');
  if (m.provider === 'groq' || m.groqModelId) return BY_ID.get('groq');
  if (m.provider === 'github' || m.githubModelId) return BY_ID.get('github');
  if (m.provider === 'mistral' || m.mistralModelId) return BY_ID.get('mistral');
  if (m.provider && BY_ID.has(m.provider)) return BY_ID.get(m.provider);
  if (m.hfModelId) return BY_ID.get('huggingface');
  return m.openrouterId ? BY_ID.get('openrouter') : null;
}

export function buildGuidedAccessPlan(m, apiKeys = {}, customProvider = {}) {
  const name = cleanText(m?.name || m?.id || 'this AI') || 'this AI';
  const isLocal = !!(m && (m.tier === 'local' || m.provider === 'local'));
  const needsAuth = !isModelReadyToUse(m, apiKeys, customProvider);
  const isFreeOnline = isFreeOnlineModel(m);
  const directService = getServiceForModel(m);
  const supportsSubBridge = !!(
    directService?.supportsSubBridge || directService?.id === 'gemini' || m?.provider === 'gemini' || m?.directProvider === 'gemini'
  );
  const primaryOAuth = !isLocal && m?.openrouterId
    ? { label: isFreeOnline ? 'Sign In Free with OpenRouter (1 Click · No Card)' : 'Sign In with OpenRouter (All 30 Online AIs · 0% Markup)', serviceId: 'openrouter' }
    : null;
  const alt = supportsSubBridge ? 'bridge your subscription' : 'use free local AI';

  let headline = `Connect ${name} at raw cost`;
  let subcopy = `Sign in with OpenRouter (1 click, 0% markup), ${directService ? `paste your ${directService.name} key` : 'paste an API key'}, or ${alt}.`;
  if (isLocal) {
    headline = `${name} is ready on your device`;
    subcopy = 'Runs privately in your browser with no account or login needed.';
  } else if (!needsAuth) {
    headline = `${name} is ready`;
    subcopy = `Your connected account can run ${name} right away.`;
  } else if (m?.provider === 'custom') {
    headline = `Connect your server for ${name}`;
    subcopy = 'Add your OpenAI-compatible server URL (Ollama, LM Studio, LiteLLM), or use free local AI.';
  } else if (isFreeOnline) {
    headline = directService?.id === 'openrouter' ? `Start ${name} free in 1 click` : `Connect ${name} free (no card)`;
    subcopy = directService && directService.id !== 'openrouter'
      ? `Paste a free ${directService.name} key, sign in with OpenRouter in 1 click, or ${alt}.`
      : `Sign in free with OpenRouter (1 click, no card) for ${name}, or skip login for free local AI.`;
  }
  return { needsAuth, headline, subcopy, isFreeOnline, primaryOAuth, directService, supportsSubBridge, localFallback: { ...LOCAL_FALLBACK } };
}

export function detectProviderFromPastedKey(rawKey, preferredServiceId = 'openrouter') {
  if (typeof rawKey !== 'string') return { ok: false, error: 'Paste an API key to connect.' };
  const cleanKey = stripCtrl(rawKey).trim();
  if (!cleanKey) return { ok: false, error: 'Paste an API key to connect.' };
  if (cleanKey.length < 8) return { ok: false, error: 'API key looks too short (minimum 8 characters).' };
  if (cleanKey.length > 512 || /\s/.test(cleanKey)) return { ok: false, error: 'Paste only the API key with no spaces.' };

  const pref = typeof preferredServiceId === 'string' ? preferredServiceId.trim().toLowerCase() : '';
  const fallback = BY_ID.has(pref) ? pref : 'openrouter';
  const matched = PREFIXES.find(([p]) => cleanKey.startsWith(p))?.[1];
  const id = matched || (cleanKey.startsWith('sk-') ? (fallback === 'deepseek' ? 'deepseek' : 'openai') : fallback);
  const service = BY_ID.get(id) || BY_ID.get('openrouter');
  return { ok: true, keyField: service.keyField, service, cleanKey };
}

export function savePendingAuthIntent(intent = {}, storage) {
  const store = getStore(storage);
  if (typeof store?.setItem !== 'function') return null;
  const modelId = cleanModelId(intent?.modelId);
  const prompt = cleanPrompt(intent?.prompt);
  if (!modelId && !prompt) {
    try { store.removeItem?.(INTENT_KEY); } catch {}
    return null;
  }
  const payload = { modelId, prompt, ts: Date.now() };
  try { store.setItem(INTENT_KEY, JSON.stringify(payload)); return payload; } catch { return null; }
}

export function consumePendingAuthIntent(storage, nowMs = Date.now()) {
  const store = getStore(storage);
  if (typeof store?.getItem !== 'function') return null;
  let raw = null;
  try { raw = store.getItem(INTENT_KEY); } catch { return null; }
  try { store.removeItem?.(INTENT_KEY); } catch {}
  if (typeof raw !== 'string' || !raw) return null;

  let parsed = null;
  try { parsed = JSON.parse(raw); } catch { return null; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

  const ts = Number(parsed.ts);
  const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  if (!Number.isFinite(ts) || ts <= 0 || now - ts >= INTENT_TTL_MS || ts - now > 60_000) return null;

  const modelId = cleanModelId(parsed.modelId);
  const prompt = cleanPrompt(parsed.prompt);
  return modelId || prompt ? { modelId, prompt, ts: Math.floor(ts) } : null;
}
