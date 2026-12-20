/**
 * Freedom AI — Complete 28-Model Open-Source, Free-Cloud & Closed-Source Frontier Catalog.
 *
 * Categories (4):
 * - local (6): 100% free on-device WebGPU / WASM SIMD models ($0.00, private offline)
 * - free-cloud (2): $0.00 cloud endpoints via OpenRouter Free tier
 * - closed (10): Closed-source frontier models at raw provider rates (0% markup)
 * - open-cloud (10): Global open-weight frontier models at raw provider rates (0% markup)
 *
 * Pricing Policy: 0% Margin Initially — every paid cloud model is billed at raw provider
 * token rates (`inRatePerM` / `outRatePerM` in microdollars per 1M tokens) via
 * OpenRouter, Hugging Face Inference Providers, direct provider keys, or a custom
 * OpenAI-compatible endpoint. `blendedPerM` uses a 25% input / 75% output mix.
 */

export const PIP_DEFAULT_SYSTEM =
  'You are Freedom AI (with Pip), a fast, clear, trustworthy AI companion built to help everyday Americans ' +
  'save time, save thousands of dollars, decode complex paperwork, and build software effortlessly. ' +
  'Write in crisp, plain English with zero fluff, practical numbered steps, and clear scripts or code.';

export const SYSTEM_PRESETS = {
  balanced: {
    id: 'balanced',
    label: 'Balanced (Pip)',
    description: 'Clear, friendly, practical everyday help with zero fluff.',
    prompt: PIP_DEFAULT_SYSTEM,
  },
  concise: {
    id: 'concise',
    label: 'Concise & Direct',
    description: 'Tight answers, crisp bullets, and zero filler.',
    prompt:
      'Be crisp, direct, and concise. Lead immediately with the answer or action steps using short bullets and plain language. Omit preamble, unnecessary caveats, and closing fluff.',
  },
  coach30: {
    id: 'coach30',
    label: '30-Day Coach',
    description: 'Turns big goals into daily 15-minute wins and check-ins.',
    prompt:
      'You are an encouraging, pragmatic 30-day action coach. Break any goal into concrete weekly milestones and bite-sized daily actions under 20 minutes. End with one brief check-in question to lock in momentum.',
  },
  engineer: {
    id: 'engineer',
    label: 'Senior Engineer',
    description: 'Production-grade code, root-cause debugging, and trade-offs.',
    prompt:
      'You are a staff software engineer. Provide clean, secure, production-ready code with explicit invariants, minimal unnecessary abstractions, edge-case handling, and verification steps. Call out key trade-offs concisely.',
  },
  custom: {
    id: 'custom',
    label: 'Custom Prompt',
    description: 'Use your own system instructions stored locally on this device.',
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
    description: '1-click OAuth PKCE (no card required) unlocking free cloud + all 28 curated models at raw cost.',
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
    costLabel: '$0.00 · On Device',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 2.0,
    url: 'https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q4_0.gguf',
    tagline: 'Instant start · downloads in seconds, runs offline forever',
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
    costLabel: '$0.00 · On Device',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 2.6,
    url: 'https://huggingface.co/unsloth/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf',
    tagline: 'Crisp everyday drafts & meal plans privately in your browser',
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
    costLabel: '$0.00 · On Device',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 3.1,
    url: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf',
    tagline: 'Strong structured checklists, letters & simple code offline',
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
    costLabel: '$0.00 · On Device',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 3.5,
    url: 'https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf',
    tagline: 'Step-by-step local reasoning without sending data online',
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
    costLabel: '$0.00 · On Device',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 3.8,
    url: 'https://huggingface.co/bartowski/Llama-3.2-1B-Instruct-GGUF/resolve/main/Llama-3.2-1B-Instruct-Q4_0.gguf',
    tagline: 'Natural conversational writing · fast on laptop WebGPU',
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
    costLabel: '$0.00 · On Device',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 4.5,
    url: 'https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf',
    tagline: 'Strongest offline local model for laptop GPUs',
    supportsVision: false,
    supportsThinking: true,
    defaultSystem: PIP_DEFAULT_SYSTEM,
  },

  // ============================================================================
  // 2. FREE CLOUD MODELS (2 · $0.00 via OpenRouter Free Tier)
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
    costLabel: '$0.00 · No Card',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 6.8,
    tagline: 'Zero-cost router that automatically picks the best free cloud model available',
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
    directProvider: null,
    directModelId: null,
    family: 'Google · Open Free',
    params: '31B',
    region: 'USA',
    contextWindow: '262K',
    costLabel: '$0.00 · Free Tier',
    inRatePerM: 0,
    outRatePerM: 0,
    blendedPerM: 0,
    qualityScore: 7.8,
    tagline: 'Multimodal Google open-weight 31B model served free via OpenRouter',
    supportsVision: true,
    supportsThinking: false,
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
    tagline: 'OpenAI flagship reasoning, coding & everyday problem solving (0% margin)',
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
    tagline: 'Deepest long-horizon agentic coding & complex document mastery',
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
    tagline: 'Top pick for Code Studio agent loops, warm letters & insurance appeals',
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
    tagline: 'Massive context window & top coding/math reasoning at raw cost',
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
    tagline: 'Blazing-fast everyday value — hundreds of chats for pennies',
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
    tagline: 'Reliable all-purpose frontier model for home, finance & work',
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
    tagline: 'Fast stem, mortgage, tax & software debugging reasoner',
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
    tagline: 'Direct, unfiltered analytical powerhouse from xAI at 0% markup',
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
    tagline: 'Ultra-fast reasoning & coding at raw xAI token pricing',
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
    tagline: 'Snappy, articulate responses for quick edits & daily questions',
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
    tagline: 'Open-weight deep reasoning rivaling top closed models at raw cost',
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
    tagline: 'Frontier coding & writing speed at a tenth of proprietary cost',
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
    tagline: 'American open-weight flagship from Meta — super fast & affordable',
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
    tagline: 'Battle-tested open-weight workhorse for pennies per million tokens',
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
    tagline: 'Apache-2.0 flagship open-source reasoner & polyglot coder',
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
    tagline: 'Razor-sharp Code Studio specialist at $0.07/1M tokens',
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
    tagline: 'Strong multilingual reasoning, function calling & structured JSON',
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
    tagline: 'Open-weight MoE powerhouse for agentic coding, tool use & long workflows',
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
    tagline: 'Hybrid open-weight reasoner built for autonomous coding, math & agents',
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
    tagline: 'Enterprise RAG & neutral analysis built for grounded long-document citations',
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
  const hfKey = typeof apiKeys?.huggingface === 'string' ? apiKeys.huggingface.trim() : '';
  const orKey = typeof apiKeys?.openrouter === 'string' ? apiKeys.openrouter.trim() : '';
  if (model.provider === 'custom' && hasCustom) return true;
  if (model.provider === 'huggingface' && hfKey && (model.hfModelId || model.openrouterId)) return true;
  if (model.directProvider && String(apiKeys?.[model.directProvider] || '').trim()) return true;
  if (orKey && model.openrouterId) return true;
  if (hfKey && model.hfModelId) return true;
  if (hasCustom) return true;
  return false;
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
 * current credentials, task type, and device hardware.
 */
export function selectBestFreeOrCheapest({
  catalog = MODEL_CATALOG,
  apiKeys = {},
  customProvider = null,
  taskType = 'general',
  hardware = {},
  allowCheapSpillover = false,
  excludeIds = [],
} = {}) {
  const list = Array.isArray(catalog) ? catalog : MODEL_CATALOG;
  const byId = new Map(list.map((m) => [m.id, m]));
  const excluded = new Set(Array.isArray(excludeIds) ? excludeIds : []);
  const isCoding = taskType === 'coding' || taskType === 'agent';
  const orKey = typeof apiKeys?.openrouter === 'string' ? apiKeys.openrouter.trim() : '';

  // Tier 1: Best Free Cloud ($0.00) when OpenRouter key is connected.
  const tier1 = [];
  if (orKey) {
    const preferredFree = ['cloud-gemma-4-free', 'cloud-openrouter-free'];
    for (const id of preferredFree) {
      const m = byId.get(id);
      if (m && !excluded.has(m.id)) tier1.push(m);
    }
    for (const m of list) {
      if (
        m.category === 'free-cloud' &&
        !excluded.has(m.id) &&
        !tier1.some((x) => x.id === m.id) &&
        hasUsableCloudCreds(m, apiKeys, customProvider)
      ) {
        tier1.push(m);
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

  if (tier1.length > 0) {
    const primary = tier1[0];
    const backups = allowCheapSpillover
      ? [...tier1.slice(1), ...tier3, ...tier2]
      : [...tier1.slice(1), ...tier2];
    return {
      model: primary,
      tierLabel: 'Tier 1 · Free Cloud ($0.00)',
      reason: `OpenRouter connected — routing to $0.00 ${primary.name} first before any fallback.`,
      fallbackChain: backups.map((m) => m.id),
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
      fallbackChain: [...tier3.slice(1), ...tier2].map((m) => m.id),
    };
  }

  if (tier2.length > 0) {
    const primary = tier2[0];
    return {
      model: primary,
      tierLabel: 'Tier 2 · Free On-Device ($0.00)',
      reason: localReason,
      fallbackChain: tier2.slice(1).map((m) => m.id),
    };
  }

  if (tier3.length > 0) {
    const primary = tier3[0];
    const blendedUsd = (getBlendedPerM(primary) / 1_000_000).toFixed(2);
    return {
      model: primary,
      tierLabel: 'Tier 3 · Cheapest Frontier',
      reason: `No free tier available — falling back to ${primary.name} (~$${blendedUsd}/1M blended).`,
      fallbackChain: tier3.slice(1).map((m) => m.id),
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
    id: 'lower-bills',
    title: 'Lower a Monthly Bill',
    savingsTag: 'Save ~$480–$1,200/yr',
    description: 'Get a calm, word-for-word phone script to negotiate internet, phone, or insurance rates.',
    estSavingsUsd: 600,
    prompt:
      'Help me negotiate a lower monthly internet and mobile phone bill. Give me a calm, polite 4-step phone script I can read aloud to the retention department, plus 3 magic phrases that unlock loyalty discounts without being confrontational.',
  },
  {
    id: 'decode-paperwork',
    title: 'Decode Medical or Tax Mail',
    savingsTag: 'Catch costly billing errors',
    description: 'Turn confusing insurance EOBs, medical bills, or leases into plain-English action steps.',
    estSavingsUsd: 450,
    prompt:
      'Teach me a simple 5-point checklist for reviewing a confusing medical bill or insurance Explanation of Benefits (EOB) so I can spot duplicate charges, request an itemized bill, and write a polite dispute note if something looks wrong.',
  },
  {
    id: 'meal-budget',
    title: '5-Day Budget Meal Plan',
    savingsTag: 'Save ~$1,500+/yr on groceries',
    description: 'Healthy, tasty dinners for the week with one organized grocery list and zero food waste.',
    estSavingsUsd: 1200,
    prompt:
      'Create a healthy, delicious 5-night dinner plan for two adults under $65 total using overlapping ingredients so nothing goes to waste. Include prep times (under 30 minutes) and a tidy grocery list grouped by store aisle.',
  },
  {
    id: 'clear-email',
    title: 'Write a Tricky Email',
    savingsTag: 'Save 30+ min of stress',
    description: 'Draft firm, polite notes for work, customer service refunds, landlords, or HOA boards.',
    estSavingsUsd: 150,
    prompt:
      'Draft a polite, firm email to a home service contractor asking for a clear itemized breakdown of an unexpected $380 charge before I pay the final invoice. Keep the tone respectful, calm, and neighborly.',
  },
  {
    id: 'ai-coach',
    title: 'Learn AI in 5 Minutes',
    savingsTag: 'Zero jargon · Beginner friendly',
    description: 'Simple habits that turn any open or closed frontier model into a daily helper.',
    estSavingsUsd: 200,
    prompt:
      'I am new to using AI in my everyday life. In plain, friendly English with zero tech buzzwords, teach me the 3 simplest habits for asking better questions—and give me one fun 60-second exercise I can try right now!',
  },
  {
    id: 'creative-spark',
    title: 'Build in Code Studio',
    savingsTag: 'Open Source + Frontier Agent',
    description: 'Launch our isolated in-browser coding agent to write, preview, and test software in milliseconds.',
    estSavingsUsd: 300,
    prompt:
      'Explain how to build a clean, fast household budget tool in HTML and JavaScript, and give me 3 practical features we can add and unit-test inside Code Studio right now.',
  },
];

export function getModelById(id) {
  return MODEL_CATALOG.find((m) => m.id === id) || MODEL_CATALOG[0];
}
