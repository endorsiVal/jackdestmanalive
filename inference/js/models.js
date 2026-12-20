/**
 * Curated zero-cost, CORS-verified open-weight GGUF model catalog.
 * Every model streams directly from Hugging Face via HTTP Range requests
 * and caches locally in the browser's Origin Private File System (OPFS).
 */

export const ROASTCRAFT_SYSTEM_PROMPT =
  'You are RoastCraft, a razor-sharp stand-up roastmaster and comedic lexicographer. ' +
  'Deliver punchy, hyper-specific observational roasts and invent witty group nicknames ' +
  'rooted in Anglo-English wordplay and Classical Latin/Greek etymology. Hit the stage ' +
  'cold with zero preamble, zero moralizing disclaimers, and strictly zero slurs or hate ' +
  'speech toward protected groups.';

export const ROASTCRAFT_STARTER_PROMPTS = [
  {
    label: 'Roast management consultants',
    prompt: 'Roast management consultants in 3 sharp stand-up sentences.',
  },
  {
    label: 'Coin a term for UX Figma nerds',
    prompt: 'Coin an inventive comedic word (with Anglo-English or Classical Latin roots) for UX designers who debate 2-pixel border-radius changes for four hours. Provide the term, etymology, definition, and a roast example.',
  },
  {
    label: 'Coin a term for British queue purists',
    prompt: 'Coin a playful Anglo-English or Classical Latin nickname for British queuing purists who punish line-cutters exclusively with devastatingly polite sighs and lethal eyebrow raises. Give term, etymology, definition, and a roast example.',
  },
  {
    label: 'Roast biohacking strivers',
    prompt: 'Roast ultra-disciplined biohacking strivers who swallow 47 supplements a day and grade their own sleep like a quarterly earnings report.',
  },
];

export const MODEL_CATALOG = [
  {
    id: 'roastcraft-0.5b-q4_k_m',
    name: 'RoastCraft 0.5B (Custom)',
    family: 'Qwen2.5 · Fine-Tuned',
    params: '0.5B',
    quant: 'Q4_K_M',
    sizeBytes: 397813280,
    sizeLabel: '398 MB',
    manifestUrl: './models/roastcraft-0.5b/manifest.json',
    tagline: 'Custom LoRA+SimPO roastmaster & Anglo-Latin wordsmith',
    beginnerNote: 'Fine-tuned from Qwen2.5-0.5B-Instruct via LoRA+NEFTune & SimPO for stand-up roasts and inventive Anglo-English/Latin group coinages (zero slurs). Streams from 9 <45 MB shards into local OPFS cache.',
    supportsThinking: false,
    defaultSystem: ROASTCRAFT_SYSTEM_PROMPT,
    defaultTemperature: 0.58,
    defaultTopP: 0.88,
    defaultRepetitionPenalty: 1.10,
    starterPrompts: ROASTCRAFT_STARTER_PROMPTS,
    recommended: true,
    custom: true,
  },
  {
    id: 'smollm2-135m-q4_0',
    name: 'SmolLM2 135M',
    family: 'SmolLM2',
    params: '135M',
    quant: 'Q4_0',
    sizeBytes: 91893088,
    sizeLabel: '92 MB',
    url: 'https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q4_0.gguf',
    tagline: 'Instant load · fastest on any laptop or phone',
    beginnerNote: 'Smallest model — loads in seconds. Great for seeing how tokens, temperature, and probabilities work in real time.',
    supportsThinking: false,
    defaultSystem: 'You are a concise, clear, and helpful AI assistant.',
  },
  {
    id: 'smollm2-360m-q4_k_m',
    name: 'SmolLM2 360M',
    family: 'SmolLM2',
    params: '360M',
    quant: 'Q4_K_M',
    sizeBytes: 270590560,
    sizeLabel: '271 MB',
    url: 'https://huggingface.co/unsloth/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf',
    tagline: 'Balanced tiny model · sharper instructions',
    beginnerNote: '2.7x more parameters than 135M — noticeably better grammar and instruction following while staying very fast.',
    supportsThinking: false,
    defaultSystem: 'You are a concise, clear, and helpful AI assistant.',
  },
  {
    id: 'qwen3-0.6b-q4_k_m',
    name: 'Qwen3 0.6B',
    family: 'Qwen3',
    params: '0.6B',
    quant: 'Q4_K_M',
    sizeBytes: 396705472,
    sizeLabel: '397 MB',
    url: 'https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf',
    tagline: 'Reasoning capable · live thinking trace',
    beginnerNote: 'Modern 2025/2026 reasoning model with QK-Norm and optional step-by-step thinking mode.',
    supportsThinking: true,
    defaultSystem: 'You are a clear, accurate, and helpful AI assistant.',
  },
  {
    id: 'qwen2.5-0.5b-q4_k_m',
    name: 'Qwen2.5 0.5B',
    family: 'Qwen2.5',
    params: '0.5B',
    quant: 'Q4_K_M',
    sizeBytes: 491400032,
    sizeLabel: '491 MB',
    url: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf',
    tagline: 'Fast general & coding micro-model',
    beginnerNote: 'Strong structured explanations, math, and short code snippets in under 500 MB.',
    supportsThinking: false,
    defaultSystem: 'You are a clear, accurate, and helpful AI assistant.',
  },
  {
    id: 'llama-3.2-1b-q4_0',
    name: 'Llama 3.2 1B',
    family: 'Llama 3.2',
    params: '1.2B',
    quant: 'Q4_0',
    sizeBytes: 773025920,
    sizeLabel: '773 MB',
    url: 'https://huggingface.co/bartowski/Llama-3.2-1B-Instruct-GGUF/resolve/main/Llama-3.2-1B-Instruct-Q4_0.gguf',
    tagline: '16-layer wide GQA · high GPU throughput',
    beginnerNote: 'Meta\'s compact 1B model with 128K vocab and shallow 16-layer depth — very fast on WebGPU.',
    supportsThinking: false,
    defaultSystem: 'You are a clear, accurate, and helpful AI assistant.',
  },
  {
    id: 'qwen3-1.7b-q4_k_m',
    name: 'Qwen3 1.7B',
    family: 'Qwen3',
    params: '1.7B',
    quant: 'Q4_K_M',
    sizeBytes: 1107428480,
    sizeLabel: '1.11 GB',
    url: 'https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf',
    tagline: 'Strong local reasoning · WebGPU recommended',
    beginnerNote: 'Surprisingly strong coding, math, and reasoning completely offline on a modern laptop GPU.',
    supportsThinking: true,
    defaultSystem: 'You are a clear, accurate, and helpful AI assistant.',
  },
];

export const STARTER_PROMPTS = [
  {
    label: 'How do you predict the next word?',
    prompt: 'In 4 short sentences, explain to a beginner how a language model turns text into tokens and predicts the next word.',
  },
  {
    label: 'Write & explain a Python loop',
    prompt: 'Write a 6-line Python script that checks if a number is prime, and explain each line simply.',
  },
  {
    label: 'Compare ideas clearly',
    prompt: 'Explain the difference between RAM and GPU memory using a simple kitchen analogy.',
  },
  {
    label: 'Solve a quick puzzle',
    prompt: 'A bat and a ball cost $1.10 in total. The bat costs $1.00 more than the ball. How much does the ball cost? Explain step by step.',
  },
];

export function getModelById(id) {
  return MODEL_CATALOG.find((m) => m.id === id) || MODEL_CATALOG[0];
}
