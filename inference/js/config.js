/**
 * Business, Monetization & Nonprofit Fund Configuration for jackdestmanalive.com/inference.
 *
 * To activate live Stripe revenue & nonprofit donations, replace the empty strings
 * in `STRIPE_LINKS` with your live Stripe Payment Link URLs from dashboard.stripe.com.
 * Until configured, clicking checkout opens a clear owner-setup / BYOK activation guide
 * and lets visitors test every plan's Verve-verified two-bucket meter locally.
 */

export const APP_BRAND = {
  name: 'Pip & Verve',
  tagline: 'Friendly, ultra-fast AI for everyday life',
  domain: 'jackdestmanalive.com/inference',
  nonprofitName: 'Kids Will Not Starve · Children’s Food & Education Fund',
  nonprofitPledgeBps: 5000, // 50.00% of net subscription margin (verified by Verve contract)
};

export const STRIPE_LINKS = {
  proMonthly: '',      // e.g. 'https://buy.stripe.com/...' ($8/mo Pro)
  premierMonthly: '',  // e.g. 'https://buy.stripe.com/...' ($50/mo Premier)
  donate10: '',        // e.g. 'https://donate.stripe.com/...' ($10 one-time)
  donate25: '',        // e.g. 'https://donate.stripe.com/...' ($25 one-time)
  donate50: '',        // e.g. 'https://donate.stripe.com/...' ($50 one-time)
};

/**
 * T3-Chat-style two-bucket cost meter specifications (all amounts in microdollars; 1 USD = 1_000_000).
 * Enforced mathematically by compiled `verve_core.wasm` (56 proved contracts).
 */
export const PLAN_TIERS = {
  free: {
    id: 'free',
    name: 'Free Forever',
    priceLabel: '$0',
    priceCents: 0,
    estInfraCents: 0,
    summary: 'Unlimited private on-device AI + Bring Your Own Key with $0 markup.',
    baseCapMicros: 50_000,       // $0.05 rolling 4-hour demo cloud bucket
    overCapMicros: 200_000,      // $0.20 monthly demo cloud bucket
    maxReqMicros: 25_000,        // $0.025 max single request cap
    windowSec: 14_400,           // 4-hour rolling Base refill window
    features: [
      'Unlimited on-device AI (runs privately in your browser)',
      'All 6 “Save Thousands” everyday life playbooks',
      'Instant local-first chat history & Verve WASM search',
      'Bring Your Own API Key (OpenRouter, OpenAI, Anthropic, Gemini) with $0 markup',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceLabel: '$8 / mo',
    priceCents: 800,
    estInfraCents: 320,
    summary: 'T3-style flat $8/mo access to top frontier models with verified bill-shock protection.',
    baseCapMicros: 500_000,      // $0.50 rolling 4-hour Base bucket
    overCapMicros: 6_000_000,    // $6.00 monthly Overage bucket
    maxReqMicros: 250_000,       // $0.25 max single request cap
    windowSec: 14_400,           // 4-hour rolling Base refill
    recommended: true,
    features: [
      'Rolling 4-hour Base ($0.50) + Monthly Overage ($6.00) verified cost meter',
      'Access to Gemini 2.5 Flash, Claude Sonnet 4, GPT-4o & DeepSeek R1/V3',
      'Hard $0.25 per-request cap prevents accidental long-paste bill shock',
      '50% of net margin pledged directly to the Children’s Food & Education Fund',
    ],
  },
  premier: {
    id: 'premier',
    name: 'Premier',
    priceLabel: '$50 / mo',
    priceCents: 5000,
    estInfraCents: 1800,
    summary: 'Heavy daily & family tier with 6x higher rolling limits and maximum nonprofit impact.',
    baseCapMicros: 3_000_000,    // $3.00 rolling 4-hour Base bucket
    overCapMicros: 38_000_000,   // $38.00 monthly Overage bucket
    maxReqMicros: 1_500_000,     // $1.50 max single request cap
    windowSec: 14_400,           // 4-hour rolling Base refill
    features: [
      'Rolling 4-hour Base ($3.00) + Monthly Overage ($38.00) verified cost meter',
      'Ideal for heavy tax/medical document analysis & family sharing',
      'Priority deep-reasoning models (DeepSeek R1, Claude Sonnet 4, GPT-4o)',
      'Generates ~$16/mo net nonprofit contribution (16+ warm school meals/month)',
    ],
  },
};
