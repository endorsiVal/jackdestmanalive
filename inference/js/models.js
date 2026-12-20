/**
 * Freedom AI — Complete 36-Model Open-Source, Free-Cloud & Closed-Source Frontier Catalog.
 *
 * Categories (4):
 * - local (6): 100% free on-device WebGPU / WASM SIMD models ($0.00, private offline)
 * - free-cloud (10): $0.00 frontier open-source / open-weight cloud pool with multi-provider anti-429 failover
 * - closed (10): Closed-source frontier models at raw provider rates (0% markup)
 * - open-cloud (10): Global open-weight frontier models at raw provider rates (0% markup)
 *
 * Pricing Policy: 0% Margin Initially — every paid cloud model is billed at raw provider
 * token rates (`inRatePerM` / `outRatePerM` in microdollars per 1M tokens) via
 * OpenRouter, Groq, Cerebras, GitHub Models, Mistral, Hugging Face Inference Providers,
 * direct provider keys, or a custom OpenAI-compatible endpoint. `blendedPerM` uses a
 * 25% input / 75% output mix.
 */

export const PIP_DEFAULT_SYSTEM =
  'You are Freedom AI (with Pip), a fast, clear, trustworthy AI companion built to help everyday Americans ' +
  'save time, save thousands of dollars, decode complex paperwork, and build software effortlessly. ' +
  'Write in crisp, plain English with zero fluff, practical numbered steps, and clear scripts or code.';

export const SYSTEM_PRESETS = {
  balanced: {
    id: 'balanced',
    label: 'Friendly & Clear',
    description: 'Clear, friendly everyday help in plain English.',
    prompt: PIP_DEFAULT_SYSTEM,
  },
  concise: {
    id: 'concise',
    label: 'Short & Direct',
    description: 'Brief answers and quick bullet points with no filler.',
    prompt:
      'Be crisp, direct, and concise. Lead immediately with the answer or action steps using short bullets and plain language. Omit preamble, unnecessary caveats, and closing fluff.',
  },
  coach30: {
    id: 'coach30',
    label: 'Step-by-Step Guide',
    description: 'Breaks big goals into simple daily steps and check-ins.',
    prompt:
      'You are an encouraging, pragmatic 30-day action coach. Break any goal into concrete weekly milestones and bite-sized daily actions under 20 minutes. End with one brief check-in question to lock in momentum.',
  },
  engineer: {
    id: 'engineer',
    label: 'Technical / Code',
    description: 'Detailed code, careful troubleshooting, and clear trade-offs.',
    prompt:
      'You are a staff software engineer. Provide clean, secure, production-ready code with explicit invariants, minimal unnecessary abstractions, edge-case handling, and verification steps. Call out key trade-offs concisely.',
  },
  custom: {
    id: 'custom',
    label: 'Custom',
    description: 'Write your own instructions saved privately on this device.',
    prompt: '',
  },
};

export const SUBSCRIPTION_BRIDGES = [
  {
    id: 'openrouter-pkce',
    label: 'OpenRouter PKCE',
    shortLabel: 'OpenRouter',
    kind: 'oauth-pkce',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModelId: 'google/gemma-4-31b-it:free',
    requiresApiKey: false,
    officialUrl: 'https://openrouter.ai',
    description: '1-click OAuth PKCE (no card required) unlocking all 10 free-cloud models + all 36 curated models at raw cost.',
  },
  {
    id: 'groq-free',
    label: 'Groq Free Tier (LPU)',
    shortLabel: 'Groq Free',
    kind: 'free-tier-key',
    providerKey: 'groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModelId: 'llama-3.3-70b-versatile',
    requiresApiKey: true,
    officialUrl: 'https://console.groq.com/keys',
    description: 'Free ultra-fast LPU key (300+ tok/s, no card required) for Llama 4 Maverick, GPT-OSS 120B, Llama 3.3 70B & Kimi K2.',
  },
  {
    id: 'cerebras-free',
    label: 'Cerebras Free Tier (Wafer-Scale)',
    shortLabel: 'Cerebras Free',
    kind: 'free-tier-key',
    providerKey: 'cerebras',
    baseUrl: 'https://api.cerebras.ai/v1',
    defaultModelId: 'qwen-3-235b-a22b',
    requiresApiKey: true,
    officialUrl: 'https://cloud.cerebras.ai/',
    description: 'Free wafer-scale inference key (1,000+ tok/s, no card required) for Qwen3 Coder 480B, Qwen3 235B, GPT-OSS 120B & Llama.',
  },
  {
    id: 'github-models-free',
    label: 'GitHub Models (Free w/ GitHub)',
    shortLabel: 'GitHub Models',
    kind: 'free-tier-key',
    providerKey: 'github',
    baseUrl: 'https://models.github.ai/inference',
    defaultModelId: 'deepseek/DeepSeek-R1',
    requiresApiKey: true,
    officialUrl: 'https://github.com/settings/tokens?type=beta',
    description: 'Free GitHub personal token (models:read) unlocking DeepSeek R1, DeepSeek V3, Llama 4 Maverick & Mistral Small 3.1.',
  },
  {
    id: 'mistral-free',
    label: 'Mistral Free Experiment',
    shortLabel: 'Mistral Free',
    kind: 'free-tier-key',
    providerKey: 'mistral',
    baseUrl: 'https://api.mistral.ai/v1',
    defaultModelId: 'mistral-small-latest',
    requiresApiKey: true,
    officialUrl: 'https://console.mistral.ai/api-keys',
    description: 'Free Mistral Experiment API key (no card required) for Mistral Small 3.1 multimodal open-source inference.',
  },
  {
    id: 'local-ollama',
    label: 'Ollama (Local)',
    shortLabel: 'Ollama',
    kind: 'openai-compat',
    baseUrl: 'http://localhost:11434/v1',
    defaultModelId: 'llama3.2',
    requiresApiKey: false,
    officialUrl: 'https://ollama.com',
    description: 'Connect your local Ollama server directly with no API key.',
  },
  {
    id: 'local-lmstudio',
    label: 'LM Studio (Local)',
    shortLabel: 'LM Studio',
    kind: 'openai-compat',
    baseUrl: 'http://localhost:1234/v1',
    defaultModelId: 'local-model',
    requiresApiKey: false,
    officialUrl: 'https://lmstudio.ai',
    description: 'Connect a local LM Studio OpenAI-compatible server with no API key.',
  },
  {
    id: 'local-litellm',
    label: 'LiteLLM Proxy',
    shortLabel: 'LiteLLM Proxy',
    kind: 'openai-compat',
    baseUrl: 'http://localhost:4000/v1',
    defaultModelId: 'gpt-4o-mini',
    requiresApiKey: false,
    officialUrl: 'https://docs.litellm.ai',
    description: 'Connect a local LiteLLM or CLI OpenAI-compatible proxy bridge.',
  },
  {
    id: 'local-vllm',
    label: 'vLLM Server',
    shortLabel: 'vLLM',
    kind: 'openai-compat',
    baseUrl: 'http://localhost:8000/v1',
    defaultModelId: 'default',
    requiresApiKey: false,
    officialUrl: 'https://docs.vllm.ai',
    description: 'Connect a self-hosted vLLM OpenAI-compatible endpoint.',
  },
  {
    id: 'byos-harness',
    label: 'Use Your Own Subscription (BYOS Harness)',
    shortLabel: 'BYOS Harness',
    kind: 'harness-bridge',
    baseUrl: '',
    defaultModelId: '',
    requiresApiKey: false,
    officialUrl: '',
    description:
      'Consumer ChatGPT Plus, Claude Pro, Antigravity, and Gemini web plans do not expose browser OAuth to third-party web apps. Copy a Freedom AI Context Packet into your existing subscription and paste back the reply for auto-patching and isolated sandbox testing.',
  },
];

export const MODEL_CATALOG = [
  // ============================================================================
  // 1. FREE FOREVER · ON-DEVICE OPEN-WEIGHT MODELS (6 · $0.00 · 100% Private)
  // ============================================================================
  {
    id: 'smollm2-135m-q4_0',
    name: 'SmolLM2 135M',
    tier: 'local',
    category: 'local',
    license: 'Open Source',
    provider: 'local',
    family: 'HuggingFace · On Device',
    params: '135M',
    quant: 'Q4_0',
    region: 'On-Device',
    contextWindow: '8K',
    sizeBytes: 91893088,
    sizeLabel: '92 MB',
    costLabel: 'Free · On Device',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 2.0,
    url: 'https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q4_0.gguf',
    tagline: 'Starts in seconds and works offline right on your device',
    supportsVision: false,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
    recommended: true,
  },
  {
    id: 'smollm2-360m-q4_k_m',
    name: 'SmolLM2 360M',
    tier: 'local',
    category: 'local',
    license: 'Open Source',
    provider: 'local',
    family: 'HuggingFace · On Device',
    params: '360M',
    quant: 'Q4_K_M',
    region: 'On-Device',
    contextWindow: '8K',
    sizeBytes: 270590560,
    sizeLabel: '271 MB',
    costLabel: 'Free · On Device',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 2.6,
    url: 'https://huggingface.co/unsloth/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf',
    tagline: 'Helpful everyday drafts and meal plans privately on your device',
    supportsVision: false,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'qwen2.5-0.5b-q4_k_m',
    name: 'Qwen2.5 0.5B',
    tier: 'local',
    category: 'local',
    license: 'Open Source',
    provider: 'local',
    family: 'Qwen · On Device',
    params: '0.5B',
    quant: 'Q4_K_M',
    region: 'On-Device',
    contextWindow: '32K',
    sizeBytes: 491400032,
    sizeLabel: '491 MB',
    costLabel: 'Free · On Device',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 3.1,
    url: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf',
    tagline: 'Great for checklists, letters, and simple tasks offline',
    supportsVision: false,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'qwen3-0.6b-q4_k_m',
    name: 'Qwen3 0.6B',
    tier: 'local',
    category: 'local',
    license: 'Open Source',
    provider: 'local',
    family: 'Qwen3 · On Device',
    params: '0.6B',
    quant: 'Q4_K_M',
    region: 'On-Device',
    contextWindow: '32K',
    sizeBytes: 396705472,
    sizeLabel: '397 MB',
    costLabel: 'Free · On Device',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 3.5,
    url: 'https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf',
    tagline: 'Step-by-step thinking privately on your device with no internet needed',
    supportsVision: false,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'llama-3.2-1b-q4_0',
    name: 'Llama 3.2 1B',
    tier: 'local',
    category: 'local',
    license: 'Open Weights',
    provider: 'local',
    family: 'Meta · On Device',
    params: '1.2B',
    quant: 'Q4_0',
    region: 'On-Device',
    contextWindow: '128K',
    sizeBytes: 773025920,
    sizeLabel: '773 MB',
    costLabel: 'Free · On Device',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 3.8,
    url: 'https://huggingface.co/bartowski/Llama-3.2-1B-Instruct-GGUF/resolve/main/Llama-3.2-1B-Instruct-Q4_0.gguf',
    tagline: 'Natural, conversational writing right on your computer',
    supportsVision: false,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'qwen3-1.7b-q4_k_m',
    name: 'Qwen3 1.7B',
    tier: 'local',
    category: 'local',
    license: 'Open Source',
    provider: 'local',
    family: 'Qwen3 · On Device',
    params: '1.7B',
    quant: 'Q4_K_M',
    region: 'On-Device',
    contextWindow: '32K',
    sizeBytes: 1107428480,
    sizeLabel: '1.11 GB',
    costLabel: 'Free · On Device',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 4.5,
    url: 'https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf',
    tagline: 'Our strongest private offline AI for newer laptops',
    supportsVision: false,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },

  // ============================================================================
  // 2. FREE CLOUD OPEN-SOURCE MODELS (10 · $0.00 Multi-Provider Anti-429 Pool)
  // ============================================================================
  {
    id: 'cloud-openrouter-free',
    name: 'OpenRouter Free Auto-Router',
    tier: 'cloud',
    category: 'free-cloud',
    license: 'Free Cloud Router',
    provider: 'openrouter',
    openrouterId: 'openrouter/free',
    directProvider: null,
    directModelId: null,
    family: 'OpenRouter · Auto-Free',
    params: 'Auto',
    region: 'Global',
    contextWindow: '200K',
    costLabel: 'Free · No Card',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 6.8,
    tagline: 'Automatically picks a great free online AI for each question',
    supportsVision: true,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-gemma-4-free',
    name: 'Gemma 4 31B Free',
    tier: 'cloud',
    category: 'free-cloud',
    license: 'Open Weights',
    provider: 'openrouter',
    openrouterId: 'google/gemma-4-31b-it:free',
    hfModelId: 'google/gemma-4-31b-it',
    directProvider: null,
    directModelId: null,
    family: 'Google · Open Free',
    params: '31B',
    region: 'USA',
    contextWindow: '262K',
    costLabel: 'Free · Online',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 7.8,
    tagline: 'Google’s capable free online AI—handles both text and photos',
    supportsVision: true,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-deepseek-r1-free',
    name: 'DeepSeek R1 Free',
    tier: 'cloud',
    category: 'free-cloud',
    license: 'MIT Open Source',
    provider: 'openrouter',
    openrouterId: 'deepseek/deepseek-r1:free',
    githubModelId: 'deepseek/DeepSeek-R1',
    hfModelId: 'deepseek-ai/DeepSeek-R1',
    directProvider: null,
    directModelId: null,
    family: 'DeepSeek · 671B MoE Free',
    params: '671B R1',
    region: 'Global Open',
    contextWindow: '164K',
    costLabel: 'Free · Multi-Provider',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 9.1,
    codingScore: 92,
    tagline: 'MIT open-source step-by-step reasoner free across GitHub, HF & OpenRouter',
    supportsVision: false,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-deepseek-v3-free',
    name: 'DeepSeek V3 Free',
    tier: 'cloud',
    category: 'free-cloud',
    license: 'MIT Open Source',
    provider: 'openrouter',
    openrouterId: 'deepseek/deepseek-chat-v3-0324:free',
    githubModelId: 'deepseek/DeepSeek-V3-0324',
    hfModelId: 'deepseek-ai/DeepSeek-V3',
    directProvider: null,
    directModelId: null,
    family: 'DeepSeek · 671B MoE Free',
    params: '671B V3',
    region: 'Global Open',
    contextWindow: '128K',
    costLabel: 'Free · Multi-Provider',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 8.7,
    codingScore: 89,
    tagline: 'Fast 671B MIT open-source writer and coder routed free across 3 cloud pools',
    supportsVision: false,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-qwen3-235b-free',
    name: 'Qwen3 235B Free',
    tier: 'cloud',
    category: 'free-cloud',
    license: 'Apache 2.0 Open',
    provider: 'openrouter',
    cerebrasModelId: 'qwen-3-235b-a22b',
    openrouterId: 'qwen/qwen3-235b-a22b:free',
    hfModelId: 'Qwen/Qwen3-235B-A22B',
    directProvider: null,
    directModelId: null,
    family: 'Qwen · 235B MoE Free',
    params: '235B MoE',
    region: 'Global Open',
    contextWindow: '128K',
    costLabel: 'Free · Multi-Provider',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 8.9,
    codingScore: 90,
    tagline: 'Apache 2.0 reasoning flagship at 1,000+ tok/s free on Cerebras, HF & OpenRouter',
    supportsVision: false,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-qwen3-coder-free',
    name: 'Qwen3 Coder 480B Free',
    tier: 'cloud',
    category: 'free-cloud',
    license: 'Apache 2.0 Open',
    provider: 'openrouter',
    openrouterId: 'qwen/qwen3-coder:free',
    cerebrasModelId: 'qwen-3-coder-480b',
    hfModelId: 'Qwen/Qwen3-Coder-480B-A35B-Instruct',
    directProvider: null,
    directModelId: null,
    family: 'Qwen · 480B Agentic Coder',
    params: '480B MoE',
    region: 'Global Open',
    contextWindow: '256K',
    costLabel: 'Free · Multi-Provider',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 9.2,
    codingScore: 95,
    tagline: 'Frontier Apache 2.0 agentic coding specialist free on Cerebras, HF & OpenRouter',
    supportsVision: false,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-llama-4-maverick-free',
    name: 'Llama 4 Maverick Free',
    tier: 'cloud',
    category: 'free-cloud',
    license: 'Open Weights',
    provider: 'openrouter',
    groqModelId: 'meta-llama/llama-4-maverick-17b-128e-instruct',
    cerebrasModelId: 'llama-4-scout-17b-16e-instruct',
    githubModelId: 'meta/Llama-4-Maverick-17B-128E-Instruct-FP8',
    openrouterId: 'meta-llama/llama-4-maverick:free',
    hfModelId: 'meta-llama/Llama-4-Maverick-17B-128E-Instruct',
    directProvider: null,
    directModelId: null,
    family: 'Meta · 400B MoE Free',
    params: '400B MoE',
    region: 'USA',
    contextWindow: '1M',
    costLabel: 'Free · 5-Provider Shield',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 8.6,
    codingScore: 87,
    tagline: 'Meta’s multimodal open-weight flagship with 5-provider anti-429 failover',
    supportsVision: true,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-llama-3.3-70b-free',
    name: 'Llama 3.3 70B Free',
    tier: 'cloud',
    category: 'free-cloud',
    license: 'Open Weights',
    provider: 'openrouter',
    groqModelId: 'llama-3.3-70b-versatile',
    cerebrasModelId: 'llama-3.3-70b',
    githubModelId: 'meta/Llama-3.3-70B-Instruct',
    openrouterId: 'meta-llama/llama-3.3-70b-instruct:free',
    hfModelId: 'meta-llama/Llama-3.3-70B-Instruct',
    directProvider: null,
    directModelId: null,
    family: 'Meta · 70B Dense Free',
    params: '70B',
    region: 'USA',
    contextWindow: '131K',
    costLabel: 'Free · 5-Provider Shield',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 8.0,
    codingScore: 82,
    tagline: 'Ultra-fast everyday U.S. open-weight workhorse backed by 5 free cloud providers',
    supportsVision: false,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-mistral-small-free',
    name: 'Mistral Small 3.1 Free',
    tier: 'cloud',
    category: 'free-cloud',
    license: 'Apache 2.0 Open',
    provider: 'openrouter',
    mistralModelId: 'mistral-small-latest',
    githubModelId: 'mistral-ai/mistral-small-2503',
    openrouterId: 'mistralai/mistral-small-3.1-24b-instruct:free',
    hfModelId: 'mistralai/Mistral-Small-3.1-24B-Instruct-2503',
    directProvider: null,
    directModelId: null,
    family: 'Mistral · 24B Free',
    params: '24B',
    region: 'EU',
    contextWindow: '128K',
    costLabel: 'Free · Multi-Provider',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 8.1,
    codingScore: 83,
    tagline: 'Apache 2.0 European multimodal AI free via Mistral, GitHub, HF & OpenRouter',
    supportsVision: true,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-gpt-oss-120b-free',
    name: 'GPT-OSS 120B Free',
    tier: 'cloud',
    category: 'free-cloud',
    license: 'Apache 2.0 Open',
    provider: 'openrouter',
    groqModelId: 'openai/gpt-oss-120b',
    cerebrasModelId: 'gpt-oss-120b',
    openrouterId: 'openai/gpt-oss-120b:free',
    hfModelId: 'openai/gpt-oss-120b',
    directProvider: null,
    directModelId: null,
    family: 'OpenAI · 120B Open Free',
    params: '120B MoE',
    region: 'USA',
    contextWindow: '128K',
    costLabel: 'Free · Multi-Provider',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 8.8,
    codingScore: 91,
    tagline: 'OpenAI’s Apache 2.0 open-weight reasoning model free on Groq, Cerebras, HF & OpenRouter',
    supportsVision: false,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },

  // ============================================================================
  // 3. CLOSED-SOURCE FRONTIER MODELS (10 · AT COST · 0% MARKUP)
  // ============================================================================
  {
    id: 'cloud-gpt-5',
    name: 'GPT-5',
    tier: 'cloud',
    category: 'closed',
    license: 'Closed Frontier',
    provider: 'openrouter',
    openrouterId: 'openai/gpt-5',
    directProvider: 'openai',
    directModelId: 'gpt-5',
    family: 'OpenAI · Flagship',
    params: 'Frontier',
    region: 'USA',
    contextWindow: '400K',
    costLabel: '$1.25 / $10 · At Cost',
    inRatePerM: 1_250_000,
    outRatePerM: 10_000_000,
    blendedPerM: 7_812_500,
    qualityScore: 9.7,
    tagline: 'OpenAI’s top AI for tough questions, writing, and problem solving',
    supportsVision: true,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-claude-opus-4',
    name: 'Claude Opus 4',
    tier: 'cloud',
    category: 'closed',
    license: 'Closed Frontier',
    provider: 'openrouter',
    openrouterId: 'anthropic/claude-opus-4',
    directProvider: 'anthropic',
    directModelId: 'claude-opus-4-20250514',
    family: 'Anthropic · Flagship',
    params: 'Frontier',
    region: 'USA',
    contextWindow: '200K',
    costLabel: '$15 / $75 · At Cost',
    inRatePerM: 15_000_000,
    outRatePerM: 75_000_000,
    blendedPerM: 60_000_000,
    qualityScore: 9.8,
    tagline: 'Anthropic’s deepest AI for long documents and complex projects',
    supportsVision: true,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-claude-sonnet-4',
    name: 'Claude Sonnet 4',
    tier: 'cloud',
    category: 'closed',
    license: 'Closed Frontier',
    provider: 'openrouter',
    openrouterId: 'anthropic/claude-sonnet-4',
    directProvider: 'anthropic',
    directModelId: 'claude-sonnet-4-20250514',
    family: 'Anthropic · Balanced',
    params: 'Frontier',
    region: 'USA',
    contextWindow: '200K',
    costLabel: '$3 / $15 · At Cost',
    inRatePerM: 3_000_000,
    outRatePerM: 15_000_000,
    blendedPerM: 12_000_000,
    qualityScore: 9.4,
    tagline: 'Great all-around AI for thoughtful letters, appeals, and coding',
    supportsVision: true,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-gemini-2.5-pro',
    name: 'Gemini 2.5 Pro',
    tier: 'cloud',
    category: 'closed',
    license: 'Closed Frontier',
    provider: 'openrouter',
    openrouterId: 'google/gemini-2.5-pro',
    directProvider: 'gemini',
    directModelId: 'gemini-2.5-pro',
    family: 'Google · Flagship',
    params: 'Frontier',
    region: 'USA',
    contextWindow: '1M',
    costLabel: '$1.25 / $10 · At Cost',
    inRatePerM: 1_250_000,
    outRatePerM: 10_000_000,
    blendedPerM: 7_812_500,
    qualityScore: 9.3,
    tagline: 'Google’s top AI—reads very long documents and solves hard math',
    supportsVision: true,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-gemini-2.5-flash',
    name: 'Gemini 2.5 Flash',
    tier: 'cloud',
    category: 'closed',
    license: 'Closed Frontier',
    provider: 'openrouter',
    openrouterId: 'google/gemini-2.5-flash',
    directProvider: 'gemini',
    directModelId: 'gemini-2.5-flash',
    family: 'Google · High-Speed',
    params: 'Frontier',
    region: 'USA',
    contextWindow: '1M',
    costLabel: '$0.15 / $0.60 · At Cost',
    inRatePerM: 150_000,
    outRatePerM: 600_000,
    blendedPerM: 487_500,
    qualityScore: 8.3,
    tagline: 'Very fast and affordable—hundreds of everyday chats for pennies',
    supportsVision: true,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-gpt-4o',
    name: 'GPT-4o',
    tier: 'cloud',
    category: 'closed',
    license: 'Closed Frontier',
    provider: 'openrouter',
    openrouterId: 'openai/gpt-4o',
    directProvider: 'openai',
    directModelId: 'gpt-4o',
    family: 'OpenAI · Versatile',
    params: 'Frontier',
    region: 'USA',
    contextWindow: '128K',
    costLabel: '$2.50 / $10 · At Cost',
    inRatePerM: 2_500_000,
    outRatePerM: 10_000_000,
    blendedPerM: 8_125_000,
    qualityScore: 8.7,
    tagline: 'Reliable all-purpose AI for home, finance, and everyday work',
    supportsVision: true,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-o3-mini',
    name: 'OpenAI o3-mini',
    tier: 'cloud',
    category: 'closed',
    license: 'Closed Frontier',
    provider: 'openrouter',
    openrouterId: 'openai/o3-mini',
    directProvider: 'openai',
    directModelId: 'o3-mini',
    family: 'OpenAI · Fast Reasoning',
    params: 'Reasoning',
    region: 'USA',
    contextWindow: '200K',
    costLabel: '$1.10 / $4.40 · At Cost',
    inRatePerM: 1_100_000,
    outRatePerM: 4_400_000,
    blendedPerM: 3_575_000,
    qualityScore: 8.6,
    tagline: 'Fast, careful thinker for math, mortgages, taxes, and logic',
    supportsVision: false,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-grok-3',
    name: 'Grok 3',
    tier: 'cloud',
    category: 'closed',
    license: 'Closed Frontier',
    provider: 'openrouter',
    openrouterId: 'x-ai/grok-3',
    directProvider: 'xai',
    directModelId: 'grok-3',
    family: 'xAI · Flagship',
    params: 'Frontier',
    region: 'USA',
    contextWindow: '131K',
    costLabel: '$3 / $15 · At Cost',
    inRatePerM: 3_000_000,
    outRatePerM: 15_000_000,
    blendedPerM: 12_000_000,
    qualityScore: 9.0,
    tagline: 'Direct, thorough answers from xAI with zero markup',
    supportsVision: false,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-grok-3-mini',
    name: 'Grok 3 Mini',
    tier: 'cloud',
    category: 'closed',
    license: 'Closed Frontier',
    provider: 'openrouter',
    openrouterId: 'x-ai/grok-3-mini',
    directProvider: 'xai',
    directModelId: 'grok-3-mini',
    family: 'xAI · Fast Value',
    params: 'Reasoning',
    region: 'USA',
    contextWindow: '131K',
    costLabel: '$0.30 / $0.50 · At Cost',
    inRatePerM: 300_000,
    outRatePerM: 500_000,
    blendedPerM: 450_000,
    qualityScore: 8.0,
    tagline: 'Fast, low-cost reasoning and writing from xAI',
    supportsVision: false,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-claude-haiku',
    name: 'Claude 3.5 Haiku',
    tier: 'cloud',
    category: 'closed',
    license: 'Closed Frontier',
    provider: 'openrouter',
    openrouterId: 'anthropic/claude-3.5-haiku',
    directProvider: 'anthropic',
    directModelId: 'claude-3-5-haiku-latest',
    family: 'Anthropic · Instant',
    params: 'Fast',
    region: 'USA',
    contextWindow: '200K',
    costLabel: '$0.80 / $4 · At Cost',
    inRatePerM: 800_000,
    outRatePerM: 4_000_000,
    blendedPerM: 3_200_000,
    qualityScore: 7.9,
    tagline: 'Quick, clear answers for everyday questions and edits',
    supportsVision: true,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },

  // ============================================================================
  // 4. OPEN-SOURCE FRONTIER CLOUD MODELS (10 · AT COST · 0% MARKUP)
  // ============================================================================
  {
    id: 'cloud-deepseek-r1',
    name: 'DeepSeek R1',
    tier: 'cloud',
    category: 'open-cloud',
    license: 'MIT Open Source',
    provider: 'openrouter',
    openrouterId: 'deepseek/deepseek-r1',
    hfModelId: 'deepseek-ai/DeepSeek-R1',
    groqModelId: 'deepseek-r1-distill-llama-70b',
    directProvider: 'deepseek',
    directModelId: 'deepseek-reasoner',
    family: 'DeepSeek · 671B MoE',
    params: '671B R1',
    region: 'Global Open',
    contextWindow: '164K',
    costLabel: '$0.55 / $2.19 · At Cost',
    inRatePerM: 550_000,
    outRatePerM: 2_190_000,
    blendedPerM: 1_780_000,
    qualityScore: 9.1,
    tagline: 'Strong step-by-step reasoning at a very low raw cost',
    supportsVision: false,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-deepseek-v3',
    name: 'DeepSeek V3',
    tier: 'cloud',
    category: 'open-cloud',
    license: 'MIT Open Source',
    provider: 'openrouter',
    openrouterId: 'deepseek/deepseek-chat-v3-0324',
    hfModelId: 'deepseek-ai/DeepSeek-V3-0324',
    directProvider: 'deepseek',
    directModelId: 'deepseek-chat',
    family: 'DeepSeek · 671B MoE',
    params: '671B V3',
    region: 'Global Open',
    contextWindow: '128K',
    costLabel: '$0.27 / $1.10 · At Cost',
    inRatePerM: 270_000,
    outRatePerM: 1_100_000,
    blendedPerM: 892_500,
    qualityScore: 8.7,
    tagline: 'Fast, capable writing and coding for a fraction of normal prices',
    supportsVision: false,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-llama-4-maverick',
    name: 'Llama 4 Maverick',
    tier: 'cloud',
    category: 'open-cloud',
    license: 'Open Weights',
    provider: 'openrouter',
    openrouterId: 'meta-llama/llama-4-maverick',
    hfModelId: 'meta-llama/Llama-4-Maverick-17B-128E-Instruct',
    groqModelId: 'meta-llama/llama-4-maverick-17b-128e-instruct',
    directProvider: null,
    directModelId: null,
    family: 'Meta · 400B MoE',
    params: '400B MoE',
    region: 'USA',
    contextWindow: '1M',
    costLabel: '$0.20 / $0.60 · At Cost',
    inRatePerM: 200_000,
    outRatePerM: 600_000,
    blendedPerM: 500_000,
    qualityScore: 8.5,
    tagline: 'Fast, versatile open AI from Meta—supports both text and photos',
    supportsVision: true,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-llama-3.3-70b',
    name: 'Llama 3.3 70B',
    tier: 'cloud',
    category: 'open-cloud',
    license: 'Open Weights',
    provider: 'openrouter',
    openrouterId: 'meta-llama/llama-3.3-70b-instruct',
    hfModelId: 'meta-llama/Llama-3.3-70B-Instruct',
    groqModelId: 'llama-3.3-70b-versatile',
    cerebrasModelId: 'llama-3.3-70b',
    directProvider: null,
    directModelId: null,
    family: 'Meta · 70B Dense',
    params: '70B',
    region: 'USA',
    contextWindow: '131K',
    costLabel: '$0.12 / $0.30 · At Cost',
    inRatePerM: 120_000,
    outRatePerM: 300_000,
    blendedPerM: 255_000,
    qualityScore: 7.9,
    tagline: 'Dependable everyday open AI that costs pennies to use',
    supportsVision: false,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-qwen3-235b',
    name: 'Qwen3 235B A22B',
    tier: 'cloud',
    category: 'open-cloud',
    license: 'Apache 2.0 Open',
    provider: 'openrouter',
    openrouterId: 'qwen/qwen3-235b-a22b',
    hfModelId: 'Qwen/Qwen3-235B-A22B',
    cerebrasModelId: 'qwen-3-235b-a22b',
    directProvider: null,
    directModelId: null,
    family: 'Qwen · 235B MoE',
    params: '235B MoE',
    region: 'Global Open',
    contextWindow: '128K',
    costLabel: '$0.14 / $0.60 · At Cost',
    inRatePerM: 140_000,
    outRatePerM: 600_000,
    blendedPerM: 485_000,
    qualityScore: 8.9,
    tagline: 'Strong open AI for careful reasoning, math, and many languages',
    supportsVision: false,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-qwen-coder-32b',
    name: 'Qwen 2.5 Coder 32B',
    tier: 'cloud',
    category: 'open-cloud',
    license: 'Apache 2.0 Open',
    provider: 'openrouter',
    openrouterId: 'qwen/qwen-2.5-coder-32b-instruct',
    hfModelId: 'Qwen/Qwen2.5-Coder-32B-Instruct',
    directProvider: null,
    directModelId: null,
    family: 'Qwen · Code Specialist',
    params: '32B',
    region: 'Global Open',
    contextWindow: '32K',
    costLabel: '$0.07 / $0.16 · At Cost',
    inRatePerM: 70_000,
    outRatePerM: 160_000,
    blendedPerM: 137_500,
    qualityScore: 8.1,
    tagline: 'Focused coding helper at a tiny raw cost',
    supportsVision: false,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-mistral-large',
    name: 'Mistral Large 2',
    tier: 'cloud',
    category: 'open-cloud',
    license: 'Open Weights',
    provider: 'openrouter',
    openrouterId: 'mistralai/mistral-large-2411',
    hfModelId: 'mistralai/Mistral-Large-Instruct-2411',
    directProvider: null,
    directModelId: null,
    family: 'Mistral · 123B',
    params: '123B',
    region: 'EU',
    contextWindow: '131K',
    costLabel: '$2 / $6 · At Cost',
    inRatePerM: 2_000_000,
    outRatePerM: 6_000_000,
    blendedPerM: 5_000_000,
    qualityScore: 8.3,
    tagline: 'Strong European AI for writing, translation, and clear summaries',
    supportsVision: false,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-kimi-k2',
    name: 'Kimi K2',
    tier: 'cloud',
    category: 'open-cloud',
    license: 'Open Weights',
    provider: 'openrouter',
    openrouterId: 'moonshotai/kimi-k2',
    hfModelId: 'moonshotai/Kimi-K2-Instruct',
    groqModelId: 'moonshotai/kimi-k2-instruct',
    directProvider: null,
    directModelId: null,
    family: 'Moonshot · 1T MoE',
    params: '1T MoE',
    region: 'Global Open',
    contextWindow: '128K',
    costLabel: '$0.60 / $2.50 · At Cost',
    inRatePerM: 600_000,
    outRatePerM: 2_500_000,
    blendedPerM: 2_025_000,
    qualityScore: 9.0,
    tagline: 'Powerful open AI built for long tasks, research, and coding',
    supportsVision: false,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-glm-4.5',
    name: 'GLM-4.5',
    tier: 'cloud',
    category: 'open-cloud',
    license: 'MIT Open Source',
    provider: 'openrouter',
    openrouterId: 'z-ai/glm-4.5',
    hfModelId: 'zai-org/GLM-4.5',
    directProvider: null,
    directModelId: null,
    family: 'Z.ai · 355B MoE',
    params: '355B MoE',
    region: 'Global Open',
    contextWindow: '128K',
    costLabel: '$0.59 / $2.10 · At Cost',
    inRatePerM: 590_000,
    outRatePerM: 2_100_000,
    blendedPerM: 1_722_500,
    qualityScore: 8.8,
    tagline: 'Flexible open AI for step-by-step problem solving and math',
    supportsVision: false,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
  {
    id: 'cloud-command-a',
    name: 'Command A',
    tier: 'cloud',
    category: 'open-cloud',
    license: 'Open Weights',
    provider: 'openrouter',
    openrouterId: 'cohere/command-a',
    directProvider: null,
    directModelId: null,
    family: 'Cohere · 111B Enterprise',
    params: '111B',
    region: 'Canada',
    contextWindow: '256K',
    costLabel: '$2.50 / $10 · At Cost',
    inRatePerM: 2_500_000,
    outRatePerM: 10_000_000,
    blendedPerM: 8_125_000,
    qualityScore: 8.2,
    tagline: 'Clear, balanced summaries with careful attention to your documents',
    supportsVision: false,
    supportsThinking: false,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },
];

function getBlendedPerM(model) {
  if (typeof model?.blendedPerM === 'number' && Number.isFinite(model.blendedPerM)) {
    return model.blendedPerM;
  }
  return Math.round(0.25 * (model?.inRatePerM || 0) + 0.75 * (model?.outRatePerM || 0));
}

function hasValidCustomBaseUrl(apiKeys = {}, customProvider = null) {
  const src =
    customProvider && typeof customProvider === 'object'
      ? customProvider
      : apiKeys?.customProvider && typeof apiKeys.customProvider === 'object'
        ? apiKeys.customProvider
        : {};
  const raw = String(src.baseUrl || apiKeys?.customBaseUrl || '').trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function hasUsableCloudCreds(model, apiKeys = {}, customProvider = null) {
  if (!model || model.tier !== 'cloud') return false;
  const hasCustom = hasValidCustomBaseUrl(apiKeys, customProvider);
  const cerebrasKey = typeof apiKeys?.cerebras === 'string' ? apiKeys.cerebras.trim() : '';
  const groqKey = typeof apiKeys?.groq === 'string' ? apiKeys.groq.trim() : '';
  const githubKey = typeof apiKeys?.github === 'string' ? apiKeys.github.trim() : '';
  const mistralKey = typeof apiKeys?.mistral === 'string' ? apiKeys.mistral.trim() : '';
  const hfKey = typeof apiKeys?.huggingface === 'string' ? apiKeys.huggingface.trim() : '';
  const orKey = typeof apiKeys?.openrouter === 'string' ? apiKeys.openrouter.trim() : '';
  if (model.provider === 'custom' && hasCustom) return true;
  if (model.provider === 'cerebras' && cerebrasKey) return true;
  if (model.provider === 'groq' && groqKey) return true;
  if (model.provider === 'github' && githubKey) return true;
  if (model.provider === 'mistral' && mistralKey) return true;
  if (model.provider === 'huggingface' && hfKey && (model.hfModelId || model.openrouterId)) return true;
  if (cerebrasKey && model.cerebrasModelId) return true;
  if (groqKey && model.groqModelId) return true;
  if (githubKey && model.githubModelId) return true;
  if (mistralKey && model.mistralModelId) return true;
  if (model.directProvider && String(apiKeys?.[model.directProvider] || '').trim()) return true;
  if (orKey && model.openrouterId) return true;
  if (hfKey && model.hfModelId) return true;
  if (hasCustom) return true;
  return false;
}

const MAX_LIVE_FREE_MODELS = 25;
const SAFE_OPENROUTER_ID_RE = /^[a-zA-Z0-9._:/-]+$/;
const LIVE_VENDOR_LABELS = {
  google: 'Google',
  'meta-llama': 'Meta',
  qwen: 'Qwen',
  deepseek: 'DeepSeek',
  mistralai: 'Mistral',
  nvidia: 'NVIDIA',
  moonshotai: 'Moonshot',
  microsoft: 'Microsoft',
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  nousresearch: 'Nous',
  allenai: 'AllenAI',
  'z-ai': 'Z.ai',
  cohere: 'Cohere',
  'x-ai': 'xAI',
  huggingfaceh4: 'HuggingFace',
  arcee: 'Arcee',
  'arcee-ai': 'Arcee',
  stepfun: 'StepFun',
};

function sanitizeLiveText(value, maxLen = 120) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function parseContextLengthValue(raw) {
  const numericCandidates = [raw?.contextLength, raw?.context_length, raw?.top_provider?.context_length];
  for (const val of numericCandidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return Math.floor(num);
  }
  if (typeof raw?.contextWindow === 'string') {
    const m = raw.contextWindow.trim().match(/^(\d+(?:\.\d+)?)\s*([kKmM])?$/);
    if (m) {
      const base = Number(m[1]);
      const unit = (m[2] || '').toUpperCase();
      if (Number.isFinite(base) && base > 0) {
        if (unit === 'M') return Math.round(base * 1_000_000);
        if (unit === 'K') return Math.round(base * 1000);
        return Math.round(base);
      }
    }
  }
  return 0;
}

function formatContextWindowLabel(contextLength, fallbackWindow = '') {
  if (Number.isFinite(contextLength) && contextLength >= 1_000_000) {
    const m = (contextLength / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${m}M`;
  }
  if (Number.isFinite(contextLength) && contextLength >= 1000) {
    return `${Math.round(contextLength / 1000)}K`;
  }
  if (Number.isFinite(contextLength) && contextLength > 0) {
    return String(contextLength);
  }
  const cleanFallback = sanitizeLiveText(fallbackWindow, 16);
  return cleanFallback || 'Auto';
}

function detectLiveSupportsVision(raw) {
  if (typeof raw?.supportsVision === 'boolean') return raw.supportsVision;
  const arch = raw?.architecture && typeof raw.architecture === 'object' ? raw.architecture : null;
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

function detectLiveSupportsThinking(raw, openrouterId, name) {
  if (typeof raw?.supportsThinking === 'boolean') return raw.supportsThinking;
  if (Array.isArray(raw?.supported_parameters) && raw.supported_parameters.includes('reasoning')) {
    return true;
  }
  return /\b(r1|qwq|thinking|reasoner)\b/i.test(`${openrouterId} ${name}`);
}

function isStrictlyZeroCostDescriptor(raw) {
  if (raw?.pricing && typeof raw.pricing === 'object') {
    const p = Number(raw.pricing.prompt);
    const c = Number(raw.pricing.completion);
    if (!Number.isFinite(p) || !Number.isFinite(c) || p !== 0 || c !== 0) {
      return false;
    }
  }
  for (const field of ['inRatePerM', 'outRatePerM', 'blendedPerM']) {
    if (raw?.[field] !== undefined && raw?.[field] !== null) {
      const n = Number(raw[field]);
      if (!Number.isFinite(n) || n !== 0) return false;
    }
  }
  return true;
}

function deriveLiveFamily(openrouterId) {
  const vendorRaw = String(openrouterId || '').split('/')[0].toLowerCase();
  if (!vendorRaw) return 'OpenRouter · Live Free';
  const mapped =
    LIVE_VENDOR_LABELS[vendorRaw] ||
    vendorRaw.replace(/[-_]+/g, ' ').replace(/\b[a-z]/g, (ch) => ch.toUpperCase()).slice(0, 24);
  return `${mapped} · Live Free`;
}

function makeSafeLiveModelId(openrouterId, seenIds, preferredId = '') {
  if (
    typeof preferredId === 'string' &&
    preferredId.startsWith('live-free-') &&
    /^[a-z0-9-]+$/.test(preferredId) &&
    preferredId.length <= 96 &&
    !seenIds.has(preferredId)
  ) {
    return preferredId;
  }
  const slug = String(openrouterId || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  const baseId = `live-free-${slug || 'model'}`;
  if (!seenIds.has(baseId)) return baseId;
  let suffix = 2;
  while (seenIds.has(`${baseId}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseId}-${suffix}`;
}

/**
 * Normalizes and merges up to 25 live `$0.00` OpenRouter models into a new catalog
 * without mutating `baseCatalog` or `MODEL_CATALOG`, skipping duplicates by `openrouterId`.
 */
export function mergeLiveFreeModels(liveFreeModels = [], baseCatalog = MODEL_CATALOG) {
  const base = Array.isArray(baseCatalog) ? baseCatalog.slice() : MODEL_CATALOG.slice();
  if (!Array.isArray(liveFreeModels) || liveFreeModels.length === 0) {
    return { mergedCatalog: base, addedModels: [] };
  }

  const seenOpenRouterIds = new Set();
  const seenIds = new Set();
  for (const m of base) {
    if (m && typeof m.id === 'string') seenIds.add(m.id);
    if (m && typeof m.openrouterId === 'string' && m.openrouterId.trim()) {
      seenOpenRouterIds.add(m.openrouterId.trim().toLowerCase());
    }
  }

  const candidates = [];
  for (const raw of liveFreeModels) {
    if (!raw || typeof raw !== 'object') continue;
    if (!isStrictlyZeroCostDescriptor(raw)) continue;

    const rawOrId = typeof raw.openrouterId === 'string' && raw.openrouterId.trim()
      ? raw.openrouterId.trim()
      : typeof raw.id === 'string'
        ? raw.id.trim()
        : '';
    if (!rawOrId || rawOrId.length > 160 || !SAFE_OPENROUTER_ID_RE.test(rawOrId)) continue;

    const contextLength = parseContextLengthValue(raw);
    const supportsVision = detectLiveSupportsVision(raw);
    const name = sanitizeLiveText(raw.name || rawOrId, 80) || rawOrId;
    const supportsThinking = detectLiveSupportsThinking(raw, rawOrId, name);
    candidates.push({
      raw,
      openrouterId: rawOrId,
      openrouterKey: rawOrId.toLowerCase(),
      name,
      contextLength,
      supportsVision,
      supportsThinking,
    });
  }

  candidates.sort((a, b) => {
    if (b.contextLength !== a.contextLength) return b.contextLength - a.contextLength;
    if (b.supportsVision !== a.supportsVision) return Number(b.supportsVision) - Number(a.supportsVision);
    return a.openrouterKey.localeCompare(b.openrouterKey);
  });

  const addedModels = [];
  for (const item of candidates) {
    if (addedModels.length >= MAX_LIVE_FREE_MODELS) break;
    if (seenOpenRouterIds.has(item.openrouterKey)) continue;

    const id = makeSafeLiveModelId(
      item.openrouterId,
      seenIds,
      item.raw.isLiveSynced ? item.raw.id : ''
    );
    seenOpenRouterIds.add(item.openrouterKey);
    seenIds.add(id);

    const descClean = sanitizeLiveText(item.raw.tagline || item.raw.description || '', 120);
    const qualityScore = Number(
      (
        7.0 +
        (item.contextLength >= 128000 ? 0.35 : item.contextLength >= 32000 ? 0.2 : 0.05) +
        (item.supportsVision ? 0.15 : 0) +
        (item.supportsThinking ? 0.1 : 0)
      ).toFixed(2)
    );

    addedModels.push({
      id,
      name: item.name,
      tier: 'cloud',
      category: 'free-cloud',
      license: 'Live Free Cloud',
      provider: 'openrouter',
      openrouterId: item.openrouterId,
      directProvider: null,
      directModelId: null,
      family: sanitizeLiveText(item.raw.family || deriveLiveFamily(item.openrouterId), 48),
      params: sanitizeLiveText(item.raw.params || 'Live', 24) || 'Live',
      region: sanitizeLiveText(item.raw.region || 'Global', 24) || 'Global',
      contextLength: item.contextLength,
      contextWindow: formatContextWindowLabel(item.contextLength, item.raw.contextWindow),
      costLabel: '$0.00 · Live Free',
      inRatePerM: 0,
      outRatePerM: 0,
      blendedPerM: 0,
      qualityScore,
      tagline: descClean || 'Live zero-cost model synced from OpenRouter ($0.00/1M tokens)',
      supportsVision: item.supportsVision,
      supportsThinking: item.supportsThinking,
      defaultSystem: PIP_DEFAULT_SYSTEM,
      isLiveSynced: true,
    });
  }

  return {
    mergedCatalog: [...base, ...addedModels],
    addedModels,
  };
}

/**
 * Returns a new array sorted strictly Free ($0.00) first (Free Cloud highest quality,
 * then Free On-Device highest quality), followed by paid models ascending by
 * `blendedPerM` (tie-break by `qualityScore` descending).
 */
export function sortModelsByBestValue(catalog = MODEL_CATALOG) {
  const list = Array.isArray(catalog) ? [...catalog] : [];
  const bucket = (m) => {
    const cost = getBlendedPerM(m);
    if (cost === 0 && m.tier === 'cloud') return 0;
    if (cost === 0) return 1;
    return 2;
  };

  return list.sort((a, b) => {
    const ba = bucket(a);
    const bb = bucket(b);
    if (ba !== bb) return ba - bb;

    if (ba < 2) {
      const qDiff = (b.qualityScore || 0) - (a.qualityScore || 0);
      if (qDiff !== 0) return qDiff;
      return String(a.name || '').localeCompare(String(b.name || ''));
    }

    const cDiff = getBlendedPerM(a) - getBlendedPerM(b);
    if (cDiff !== 0) return cDiff;
    const qDiff = (b.qualityScore || 0) - (a.qualityScore || 0);
    if (qDiff !== 0) return qDiff;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
}

/**
 * Deterministically picks the best Free -> Cheapest Frontier model for the user's
 * current credentials, synced live free models, task type, and device hardware.
 */
export function selectBestFreeOrCheapest({
  catalog = MODEL_CATALOG,
  syncedFreeModels = [],
  apiKeys = {},
  customProvider = null,
  taskType = 'general',
  hardware = {},
  allowCheapSpillover = false,
  excludeIds = [],
} = {}) {
  const baseList = Array.isArray(catalog) ? catalog : MODEL_CATALOG;
  const { mergedCatalog: list } =
    Array.isArray(syncedFreeModels) && syncedFreeModels.length > 0
      ? mergeLiveFreeModels(syncedFreeModels, baseList)
      : { mergedCatalog: baseList };
  const byId = new Map(list.map((m) => [m.id, m]));
  const excluded = new Set(Array.isArray(excludeIds) ? excludeIds : []);
  const isCoding = taskType === 'coding' || taskType === 'agent';

  const cerebrasKey = typeof apiKeys?.cerebras === 'string' ? apiKeys.cerebras.trim() : '';
  const groqKey = typeof apiKeys?.groq === 'string' ? apiKeys.groq.trim() : '';
  const githubKey = typeof apiKeys?.github === 'string' ? apiKeys.github.trim() : '';
  const mistralKey = typeof apiKeys?.mistral === 'string' ? apiKeys.mistral.trim() : '';
  const geminiKey = typeof apiKeys?.gemini === 'string' ? apiKeys.gemini.trim() : '';
  const hfKey = typeof apiKeys?.huggingface === 'string' ? apiKeys.huggingface.trim() : '';
  const orKey = typeof apiKeys?.openrouter === 'string' ? apiKeys.openrouter.trim() : '';

  // Tier 1: Best Free Cloud ($0.00) across ALL configured zero-cost providers in speed/quality order:
  //   1. Cerebras (1,000+ tok/s free tier)
  //   2. Groq (300+ tok/s free tier)
  //   3. GitHub Models (free with GitHub account)
  //   4. Mistral Free Experiment (free tier, no card)
  //   5. Google AI Studio (Gemini 2.5 Flash free tier)
  //   6. Hugging Face Inference Providers (free token across open-weight pool)
  //   7. OpenRouter Free (all 10 curated free-cloud models -> live synced -> auto-router)
  const tier1Entries = [];
  const tier1Seen = new Set();
  const pushTier1 = (m, provider) => {
    if (!m || excluded.has(m.id) || tier1Seen.has(m.id)) return;
    tier1Seen.add(m.id);
    tier1Entries.push({ model: m, provider });
  };

  if (cerebrasKey) {
    const cerebrasPreferred = isCoding
      ? [
          'cloud-qwen3-coder-free',
          'cloud-qwen3-235b-free',
          'cloud-gpt-oss-120b-free',
          'cloud-llama-4-maverick-free',
          'cloud-llama-3.3-70b-free',
          'cloud-qwen3-235b',
          'cloud-llama-3.3-70b',
        ]
      : [
          'cloud-qwen3-235b-free',
          'cloud-gpt-oss-120b-free',
          'cloud-llama-4-maverick-free',
          'cloud-qwen3-coder-free',
          'cloud-llama-3.3-70b-free',
          'cloud-qwen3-235b',
          'cloud-llama-3.3-70b',
        ];
    for (const id of cerebrasPreferred) {
      const m = byId.get(id);
      if (m && m.cerebrasModelId) pushTier1(m, 'cerebras');
    }
    for (const m of list) {
      if (m.cerebrasModelId) pushTier1(m, 'cerebras');
    }
  }

  if (groqKey) {
    const groqPreferred = isCoding
      ? [
          'cloud-gpt-oss-120b-free',
          'cloud-llama-4-maverick-free',
          'cloud-llama-3.3-70b-free',
          'cloud-kimi-k2',
          'cloud-llama-4-maverick',
          'cloud-deepseek-r1',
          'cloud-llama-3.3-70b',
        ]
      : [
          'cloud-llama-4-maverick-free',
          'cloud-gpt-oss-120b-free',
          'cloud-llama-3.3-70b-free',
          'cloud-llama-4-maverick',
          'cloud-llama-3.3-70b',
          'cloud-kimi-k2',
          'cloud-deepseek-r1',
        ];
    for (const id of groqPreferred) {
      const m = byId.get(id);
      if (m && m.groqModelId) pushTier1(m, 'groq');
    }
    for (const m of list) {
      if (m.groqModelId) pushTier1(m, 'groq');
    }
  }

  if (githubKey) {
    const githubPreferred = isCoding
      ? [
          'cloud-deepseek-r1-free',
          'cloud-deepseek-v3-free',
          'cloud-llama-4-maverick-free',
          'cloud-llama-3.3-70b-free',
          'cloud-mistral-small-free',
        ]
      : [
          'cloud-llama-4-maverick-free',
          'cloud-deepseek-v3-free',
          'cloud-deepseek-r1-free',
          'cloud-llama-3.3-70b-free',
          'cloud-mistral-small-free',
        ];
    for (const id of githubPreferred) {
      const m = byId.get(id);
      if (m && m.githubModelId) pushTier1(m, 'github');
    }
    for (const m of list) {
      if (m.githubModelId) pushTier1(m, 'github');
    }
  }

  if (mistralKey) {
    const mistralPreferred = ['cloud-mistral-small-free'];
    for (const id of mistralPreferred) {
      const m = byId.get(id);
      if (m && m.mistralModelId) pushTier1(m, 'mistral');
    }
    for (const m of list) {
      if (m.mistralModelId) pushTier1(m, 'mistral');
    }
  }

  if (geminiKey) {
    const geminiFlash = byId.get('cloud-gemini-2.5-flash');
    if (geminiFlash) pushTier1(geminiFlash, 'gemini');
  }

  if (hfKey) {
    const hfPreferred = isCoding
      ? [
          'cloud-qwen3-coder-free',
          'cloud-deepseek-r1-free',
          'cloud-gpt-oss-120b-free',
          'cloud-deepseek-v3-free',
          'cloud-qwen3-235b-free',
          'cloud-llama-4-maverick-free',
          'cloud-llama-3.3-70b-free',
          'cloud-mistral-small-free',
          'cloud-gemma-4-free',
        ]
      : [
          'cloud-deepseek-v3-free',
          'cloud-qwen3-235b-free',
          'cloud-llama-4-maverick-free',
          'cloud-gpt-oss-120b-free',
          'cloud-deepseek-r1-free',
          'cloud-gemma-4-free',
          'cloud-qwen3-coder-free',
          'cloud-llama-3.3-70b-free',
          'cloud-mistral-small-free',
        ];
    for (const id of hfPreferred) {
      const m = byId.get(id);
      if (m && m.hfModelId) pushTier1(m, 'huggingface');
    }
    for (const m of list) {
      if (m.category === 'free-cloud' && m.hfModelId) pushTier1(m, 'huggingface');
    }
  }

  if (orKey) {
    const orFreePreferred = isCoding
      ? [
          'cloud-qwen3-coder-free',
          'cloud-deepseek-r1-free',
          'cloud-gpt-oss-120b-free',
          'cloud-deepseek-v3-free',
          'cloud-qwen3-235b-free',
          'cloud-llama-4-maverick-free',
          'cloud-gemma-4-free',
          'cloud-llama-3.3-70b-free',
          'cloud-mistral-small-free',
        ]
      : [
          'cloud-gemma-4-free',
          'cloud-deepseek-r1-free',
          'cloud-qwen3-235b-free',
          'cloud-llama-4-maverick-free',
          'cloud-gpt-oss-120b-free',
          'cloud-deepseek-v3-free',
          'cloud-qwen3-coder-free',
          'cloud-llama-3.3-70b-free',
          'cloud-mistral-small-free',
        ];
    for (const id of orFreePreferred) {
      const m = byId.get(id);
      if (m && m.openrouterId) pushTier1(m, 'openrouter');
    }

    const liveSynced = list
      .filter((m) => Boolean(m.isLiveSynced) && m.category === 'free-cloud' && m.openrouterId)
      .sort((a, b) => (b.contextLength || 0) - (a.contextLength || 0));
    for (const m of liveSynced) {
      pushTier1(m, 'openrouter');
    }

    const orAutoFree = byId.get('cloud-openrouter-free');
    if (orAutoFree) pushTier1(orAutoFree, 'openrouter');

    for (const m of list) {
      if (m.category === 'free-cloud' && hasUsableCloudCreds(m, apiKeys, customProvider)) {
        pushTier1(m, 'openrouter');
      }
    }
  }

  // Tier 2: Best Free On-Device ($0.00), matched to browser hardware.
  const webgpu = Boolean(hardware?.webgpu);
  const deviceMemory = Number(hardware?.deviceMemory || 0);
  const threads = Number(hardware?.threads || 1);
  let preferredLocalOrder;
  let localReason;
  if (webgpu && deviceMemory >= 8) {
    preferredLocalOrder = [
      'qwen3-1.7b-q4_k_m',
      'llama-3.2-1b-q4_0',
      'qwen3-0.6b-q4_k_m',
      'qwen2.5-0.5b-q4_k_m',
      'smollm2-360m-q4_k_m',
      'smollm2-135m-q4_0',
    ];
    localReason = 'WebGPU + 8GB+ RAM detected — picking strongest $0.00 on-device model.';
  } else if (webgpu) {
    preferredLocalOrder = [
      'llama-3.2-1b-q4_0',
      'qwen3-0.6b-q4_k_m',
      'qwen2.5-0.5b-q4_k_m',
      'smollm2-360m-q4_k_m',
      'smollm2-135m-q4_0',
    ];
    localReason = 'WebGPU detected — picking fast $0.00 on-device 1B model.';
  } else if (threads >= 4) {
    preferredLocalOrder = [
      'qwen2.5-0.5b-q4_k_m',
      'smollm2-360m-q4_k_m',
      'smollm2-135m-q4_0',
    ];
    localReason = '4+ CPU threads detected — picking balanced $0.00 WASM model.';
  } else {
    preferredLocalOrder = ['smollm2-135m-q4_0'];
    localReason = 'Picking instant $0.00 on-device model for fastest load on any device.';
  }

  const tier2 = [];
  for (const id of preferredLocalOrder) {
    const m = byId.get(id);
    if (m && !excluded.has(m.id)) tier2.push(m);
  }
  for (const m of list) {
    if (m.tier === 'local' && !excluded.has(m.id) && !tier2.some((x) => x.id === m.id)) {
      tier2.push(m);
    }
  }

  // Tier 3: Best Cheapest Frontier among paid cloud models with usable credentials.
  const paidPriority = isCoding
    ? [
        'cloud-qwen-coder-32b',
        'cloud-deepseek-v3',
        'cloud-gemini-2.5-flash',
        'cloud-deepseek-r1',
        'cloud-grok-3-mini',
      ]
    : [
        'cloud-llama-3.3-70b',
        'cloud-qwen3-235b',
        'cloud-gemini-2.5-flash',
        'cloud-llama-4-maverick',
        'cloud-deepseek-v3',
      ];

  const tier3 = [];
  for (const id of paidPriority) {
    const m = byId.get(id);
    if (m && !excluded.has(m.id) && getBlendedPerM(m) > 0 && hasUsableCloudCreds(m, apiKeys, customProvider)) {
      tier3.push(m);
    }
  }
  const remainingPaid = list
    .filter(
      (m) =>
        m.tier === 'cloud' &&
        !excluded.has(m.id) &&
        getBlendedPerM(m) > 0 &&
        !tier3.some((x) => x.id === m.id) &&
        hasUsableCloudCreds(m, apiKeys, customProvider)
    )
    .sort((a, b) => {
      const cDiff = getBlendedPerM(a) - getBlendedPerM(b);
      if (cDiff !== 0) return cDiff;
      return (b.qualityScore || 0) - (a.qualityScore || 0);
    });
  tier3.push(...remainingPaid);

  const uniqueFallbackIds = (primaryId, modelsList) => {
    const seen = new Set([primaryId]);
    const ids = [];
    for (const m of modelsList) {
      if (m && m.id && !seen.has(m.id)) {
        seen.add(m.id);
        ids.push(m.id);
      }
    }
    return ids;
  };

  if (tier1Entries.length > 0) {
    const { model: primary, provider } = tier1Entries[0];
    const tier1Models = tier1Entries.map((e) => e.model);
    const backups = allowCheapSpillover
      ? [...tier1Models.slice(1), ...tier3, ...tier2]
      : [...tier1Models.slice(1), ...tier2];
    const reasonByProvider = {
      cerebras: `Cerebras Free Tier connected (1,000+ tok/s · $0.00) — routing to ${primary.name} first with full multi-provider failover.`,
      groq: `Groq Free Tier connected (300+ tok/s · $0.00) — routing to ${primary.name} first with full multi-provider failover.`,
      github: `GitHub Models connected ($0.00 w/ GitHub) — routing to ${primary.name} first with full multi-provider failover.`,
      mistral: `Mistral Free Experiment connected ($0.00) — routing to ${primary.name} first with full multi-provider failover.`,
      gemini: `Google AI Studio Free Tier connected ($0.00) — routing to ${primary.name} first before any fallback.`,
      huggingface: `Hugging Face Free Token connected ($0.00) — routing to ${primary.name} first with multi-model free failover.`,
      openrouter: `OpenRouter Free Pool connected ($0.00) — routing to ${primary.name} first across all available free open-source models.`,
    };
    return {
      model: primary,
      provider,
      tierLabel: 'Tier 1 · Free Cloud ($0.00)',
      reason: reasonByProvider[provider] || reasonByProvider.openrouter,
      fallbackChain: uniqueFallbackIds(primary.id, backups),
    };
  }

  if (allowCheapSpillover && tier3.length > 0) {
    const primary = tier3[0];
    const blendedUsd = (getBlendedPerM(primary) / 1_000_000).toFixed(2);
    return {
      model: primary,
      tierLabel: 'Tier 3 · Cheapest Frontier',
      reason: isCoding
        ? `Cheap spillover enabled — picking ${primary.name} (~$${blendedUsd}/1M blended) for coding/agent work.`
        : `Cheap spillover enabled — picking ${primary.name} (~$${blendedUsd}/1M blended) as best-value frontier model.`,
      fallbackChain: uniqueFallbackIds(primary.id, [...tier3.slice(1), ...tier2]),
    };
  }

  if (tier2.length > 0) {
    const primary = tier2[0];
    return {
      model: primary,
      provider: 'local',
      tierLabel: 'Tier 2 · Free On-Device ($0.00)',
      reason: localReason,
      fallbackChain: uniqueFallbackIds(primary.id, tier2.slice(1)),
    };
  }

  if (tier3.length > 0) {
    const primary = tier3[0];
    const blendedUsd = (getBlendedPerM(primary) / 1_000_000).toFixed(2);
    return {
      model: primary,
      tierLabel: 'Tier 3 · Cheapest Frontier',
      reason: `No free tier available — falling back to ${primary.name} (~$${blendedUsd}/1M blended).`,
      fallbackChain: uniqueFallbackIds(primary.id, tier3.slice(1)),
    };
  }

  const fallback = list[0] || MODEL_CATALOG[0];
  return {
    model: fallback,
    tierLabel: 'Fallback',
    reason: 'Defaulting to first catalog model.',
    fallbackChain: [],
  };
}

export const LIFE_PLAYBOOKS = [
  {
    id: 'build-tic-tac-toe',
    title: 'Build an interactive Tic-Tac-Toe game',
    savingsTag: 'Play in chat',
    description: 'Builds, tests, and launches a playable game right here.',
    estSavingsUsd: 100,
    prompt: 'Build an interactive tic tac toe game',
  },
  {
    id: 'finance-audit-pay',
    title: 'Audit my finances & pay bills',
    savingsTag: 'Finance & bills',
    description: 'Finds wasted subscriptions and builds a safe bill-pay checklist.',
    estSavingsUsd: 1200,
    prompt: 'Audit my monthly finances, spot wasted subscriptions, and build a safe bill-pay checklist.',
  },
  {
    id: 'shopping-research-buy',
    title: 'Shop & compare ideas to buy',
    savingsTag: 'Smart shopping',
    description: 'Compares top picks under budget with direct store purchase links.',
    estSavingsUsd: 300,
    prompt: 'Help me research and compare the best espresso machine under $300 with direct store purchase links.',
  },
];

export function getModelById(id, catalog = MODEL_CATALOG) {
  const list = Array.isArray(catalog) ? catalog : MODEL_CATALOG;
  return list.find((m) => m.id === id) || MODEL_CATALOG.find((m) => m.id === id) || list[0] || MODEL_CATALOG[0];
}
