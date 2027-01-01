/**
 * Freedom AI — At-Cost (0% Margin) Launch Configuration (`jackdestmanalive.com/inference`).
 *
 * All open-source and closed-source frontier models are available at raw provider
 * token cost with 0% platform markup initially.
 *
 * To activate live Stripe payments, paste your public Stripe Payment Link URLs into
 * `STRIPE_LINKS` below.
 */

export const APP_BRAND = {
  name: 'Freedom AI',
  tagline: 'Every Frontier Model · 0% Margin',
  domain: 'jackdestmanalive.com/inference',
  nonprofitName: 'Kids Will Not Starve · Children’s Food & Education Fund',
  nonprofitPledgeBps: 0, // 0% platform margin during at-cost launch; voluntary support goes 100% to mission
};

export const STRIPE_LINKS = {
  proMonthly: '',      // e.g. 'https://buy.stripe.com/...' ($8/mo At-Cost Pass)
  premierMonthly: '',  // e.g. 'https://buy.stripe.com/...' ($50/mo Freedom Power)
  donate10: '',        // e.g. 'https://donate.stripe.com/...' ($10 voluntary support)
  donate25: '',        // e.g. 'https://donate.stripe.com/...' ($25 voluntary support)
  donate50: '',        // e.g. 'https://donate.stripe.com/...' ($50 voluntary support)
};

/**
 * Verve-Verified Two-Bucket At-Cost Meter Specifications (1 USD = 1_000_000 microdollars).
 * Launch Pricing Policy: 0% platform margin — 100% of subscription value passes through
 * directly into verified frontier token capacity (Base 4-hr rolling + Monthly Overage).
 */
export const PLAN_TIERS = {
  free: {
    id: 'free',
    name: 'Free Forever',
    priceLabel: '$0',
    priceCents: 0,
    estInfraCents: 0,
    summary: 'Unlimited private on-device open-source models + BYOK for all 23 models at 0% markup.',
    baseCapMicros: 50_000,        // $0.05 rolling 4-hour demo bucket
    overCapMicros: 200_000,       // $0.20 monthly demo bucket
    maxReqMicros: 50_000,         // $0.05 max single request cap
    windowSec: 14_400,            // 4-hour rolling Base refill window
    features: [
      '6 free on-device open-weight models (WebGPU & WASM SIMD, $0 forever)',
      'All 17 open & closed frontier cloud models via BYOK at 0% markup',
      'Full Code Studio, Verve WASM search & isolated sandbox tests',
      'Local-first 0 ms IndexedDB privacy — your chats stay on your device',
    ],
  },
  pro: {
    id: 'pro',
    name: 'At-Cost Pass',
    priceLabel: '$8 / mo',
    priceCents: 800,
    estInfraCents: 800, // 0% margin initially: 100% goes to raw provider token budget!
    summary: '0% margin launch pass: 100% of your $8.00 passes directly to frontier model token usage.',
    baseCapMicros: 650_000,       // $0.65 rolling 4-hour Base bucket
    overCapMicros: 7_350_000,     // $7.35 monthly Overage bucket ($8.00 total = 0% margin)
    maxReqMicros: 350_000,        // $0.35 max single request cap
    windowSec: 14_400,
    recommended: true,
    features: [
      '0% platform markup — 100% raw provider token cost passthrough',
      'All 23 open-source & closed-source frontier models in one clean workspace',
      'Verve-proved rolling 4-hr Base ($0.65) + Overage ($7.35) bill-shock guard',
      'Instant switching between GPT-5, Claude 4, Gemini 2.5, Grok 3, DeepSeek R1 & Llama 4',
    ],
  },
  premier: {
    id: 'premier',
    name: 'Freedom Power',
    priceLabel: '$50 / mo',
    priceCents: 5000,
    estInfraCents: 5000, // 0% margin initially: full $50.00 token pass-through
    summary: 'Heavy daily coding & research tier at 0% margin — full $50.00 at-cost frontier token budget.',
    baseCapMicros: 4_000_000,     // $4.00 rolling 4-hour Base bucket
    overCapMicros: 46_000_000,    // $46.00 monthly Overage bucket ($50.00 total = 0% margin)
    maxReqMicros: 2_000_000,      // $2.00 max single request cap
    windowSec: 14_400,
    features: [
      '0% platform markup — full $50.00 raw frontier model budget',
      'Built for heavy Code Studio agent loops, Claude Opus 4, GPT-5 & DeepSeek R1',
      'Hard $2.00 per-request cap formally proved in compiled Verve WASM',
      'Zero lock-in: export threads, workspaces, and switch to BYOK anytime',
    ],
  },
};
