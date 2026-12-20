/**
 * Freedom AI v3.2 — High-Retention UX Helpers
 * (Personal Memory Notes, Thread Folders, Comfort Text Sizes, Contextual Follow-Ups).
 *
 * Pure zero-dependency ES module with strict XSS safety (no DOM execution or raw HTML).
 */

export const MAX_MEMORY_TEXT_CHARS = 240;
export const MAX_MEMORY_BLOCK_CHARS = 1400;
export const MAX_MEMORY_ITEMS = 50;

export const THREAD_FOLDERS = Object.freeze([
  Object.freeze({ id: 'all', label: 'All' }),
  Object.freeze({ id: 'bills', label: 'Home & Bills' }),
  Object.freeze({ id: 'health', label: 'Health' }),
  Object.freeze({ id: 'recipes', label: 'Meals & Life' }),
  Object.freeze({ id: 'work', label: 'Work & Code' }),
]);

export const TEXT_SIZE_MODES = Object.freeze([
  Object.freeze({ id: 'normal', label: 'A', title: 'Standard text size' }),
  Object.freeze({ id: 'large', label: 'A+', title: 'Large readable text' }),
  Object.freeze({ id: 'xlarge', label: 'A++', title: 'Extra-large comfort text' }),
]);

export const MEMORY_STARTERS = Object.freeze([
  'Please write in clear, plain English with short steps.',
  'Our household is 2 adults trying to save money on groceries and bills.',
  'Explain medical, insurance, or tech terms simply without jargon.',
  'I live in the United States (use USD, Fahrenheit, and US spelling).',
]);

const MEMORY_BLOCK_HEADER =
  '\n\nHelpful personal preferences saved by the user (respect these naturally):\n';

const MAX_CLASSIFY_CHARS = 4000;

const FOLDER_RULES = Object.freeze({
  health: Object.freeze({
    strong:
      /\b(?:medicare|medicaid|health\s+insurance|explanation\s+of\s+benefits|eob|doctor|doctors|physician|hospital|clinic|pharmacy|pharmacist|prescription|prescriptions|medication|medications|medicine|symptom|symptoms|diagnosis|lab\s+results?|blood\s+test|blood\s+pressure|cholesterol|diabetes|a1c|copay|co-pay|deductible|prior\s+authorization|medical\s+bill|medical|dental|dentist|optometrist|physical\s+therapy|surgery|surgeon|vaccine|vaccines|allergy|allergies|dosage|side\s+effects?|arthritis|cardiology|oncology|neurology|x-ray|mri|ct\s+scan|thyroid|blood\s+sugar|insulin|statin|migraine|insomnia)\b/gi,
    medium:
      /\b(?:health|wellness|nurse|patient|appointment|checkup|pain|ache|fever|cough|rash|vitamins?|supplements?|exercise|stretching|sleep|hearing\s+aid|glasses|vision|knee|back\s+pain|heart\s+rate)\b/gi,
  }),
  bills: Object.freeze({
    strong:
      /\b(?:cable\s+bill|internet\s+bill|phone\s+bill|electric\s+bill|utility\s+bill|water\s+bill|gas\s+bill|comcast|xfinity|spectrum|verizon|at&t|cox|dish\s+network|directv|mortgage|property\s+tax|tax\s+return|irs|w-2|1099|401k|social\s+security|credit\s+card|overcharged?|late\s+fee|cancel\s+subscription|retention\s+department|auto\s+insurance|car\s+insurance|home\s+insurance|homeowners?\s+insurance|hoa|refinance|home\s+repair|plumber|electrician|hvac|roofer|handyman|billing\s+error|dispute\s+a?\s*charge)\b/gi,
    medium:
      /\b(?:bill|bills|billing|utility|utilities|cable|internet|broadband|rent|lease|budget|budgeting|negotiate|negotiating|negotiation|discount|refund|fee|fees|subscription|subscriptions|apr|bank|banking|loan|loans|savings|save\s+money|lower\s+my|cut\s+costs|tax|taxes|retirement|retire|invoice|statement|autopay|warranty|contractor|appliance|furnace|roof|rate\s+hike|price\s+increase)\b/gi,
  }),
  recipes: Object.freeze({
    strong:
      /\b(?:recipe|recipes|grocery|groceries|grocery\s+list|meal\s+plan|meal\s+prep|slow\s+cooker|crockpot|crock\s+pot|air\s+fryer|instant\s+pot|ingredients?|supermarket|weeknight\s+dinners?|bake|baking|roast|roasting|simmer|saute|sauté|preheat|tablespoon|teaspoon|skillet|casserole|leftovers)\b/gi,
    medium:
      /\b(?:meal|meals|dinner|dinners|lunch|breakfast|brunch|supper|cook|cooking|kitchen|oven|pantry|fridge|soup|salad|pasta|chicken|salmon|beef|pork|turkey|vegetable|vegetables|veggies|dessert|cake|cookies|pie|bread|snack|menu|potluck|gardening|garden|vacation|itinerary|travel|trip|birthday|anniversary|grandkids|grandchildren|holiday|gift|pets?|puppy|kitten)\b/gi,
  }),
  work: Object.freeze({
    strong:
      /\b(?:javascript|typescript|python|html|css|sql|rust|golang|react|vue|svelte|node\.?js|github|git|docker|kubernetes|webpack|vite|wasm|webassembly|regex|regexp|algorithm|database|unit\s+tests?|stack\s+trace|refactoring?|debug|debugging|compiler|endpoint|api|json|graphql|web\s+app|webapp|spreadsheet|excel|vlookup|pivot\s+table|resume|cover\s+letter|linkedin|job\s+interview|bash\s+script|shell\s+script|python\s+script)\b/gi,
    medium:
      /\b(?:code|coding|program|programming|software|developer|function|variable|array|object|class|module|bug|bugs|error\s+handling|server|terminal|cli|deploy|deployment|website|component|frontend|backend|csv|formula|presentation|slide\s+deck|meeting|agenda|coworker|colleague|manager|client|quarterly|proposal|project\s+plan|workplace|career|office|memo)\b/gi,
  }),
});

const FOLLOWUP_TOPIC_RULES = Object.freeze({
  bills: Object.freeze({
    strong:
      /\b(?:cable\s+bill|internet\s+bill|phone\s+bill|electric\s+bill|utility\s+bill|water\s+bill|gas\s+bill|comcast|xfinity|spectrum|verizon|at&t|cox|directv|negotiate|negotiating|negotiation|retention\s+department|overcharged?|late\s+fee|cancel\s+subscription|rate\s+hike|price\s+increase|credit\s+card|mortgage|refinance|social\s+security|401k|billing\s+error|lower\s+my\s+bill|cut\s+my\s+bill)\b/gi,
    medium:
      /\b(?:bill|bills|billing|utility|utilities|cable|internet|broadband|budget|budgeting|discount|refund|fee|fees|subscription|subscriptions|apr|bank|banking|loan|loans|rent|hoa|savings|save\s+money|lower\s+my|cut\s+costs|retirement|retire|statement|autopay|charge|charges|money)\b/gi,
  }),
  medical: Object.freeze({
    strong:
      /\b(?:medicare|medicaid|insurance|explanation\s+of\s+benefits|eob|deductible|copay|co-pay|prior\s+authorization|claim\s+denial|medical\s+bill|hospital\s+bill|hospital|doctor|doctors|physician|prescription|prescriptions|medication|medications|pharmacy|pharmacist|diagnosis|symptom|symptoms|lab\s+results?|blood\s+test|blood\s+pressure|cholesterol|diabetes|a1c|irs|tax\s+return|property\s+tax|w-2|1099|tax\s+audit|tax\s+deduction|tax\s+credit|tax\s+notice|cpt\s+code|icd-?10|billing\s+code|out-of-network|in-network|medical|dental|surgery|allergy|vaccine|dosage|side\s+effects?)\b/gi,
    medium:
      /\b(?:tax|taxes|taxable|claim|claims|coverage|policy|premium|premiums|clinic|nurse|patient|health|checkup|pain|mri|x-ray|appeal|dispute|arthritis|thyroid|insulin|blood\s+sugar|appointment)\b/gi,
  }),
  meals: Object.freeze({
    strong:
      /\b(?:recipe|recipes|grocery|groceries|grocery\s+list|meal\s+plan|meal\s+prep|slow\s+cooker|crockpot|crock\s+pot|air\s+fryer|instant\s+pot|ingredients?|supermarket|weeknight\s+dinners?|bake|baking|roast|roasting|simmer|saute|sauté|preheat|tablespoon|teaspoon|skillet|casserole|leftovers)\b/gi,
    medium:
      /\b(?:meal|meals|dinner|dinners|lunch|breakfast|brunch|supper|cook|cooking|kitchen|oven|pantry|fridge|soup|salad|pasta|chicken|salmon|beef|pork|turkey|vegetable|vegetables|veggies|dessert|cake|cookies|pie|bread|snack|menu|potluck|aisle)\b/gi,
  }),
  writing: Object.freeze({
    strong:
      /\b(?:email|e-mail|subject\s+line|cover\s+letter|thank-?you\s+(?:note|letter|email)|complaint\s+letter|apology\s+(?:letter|email|note)|resignation\s+letter|condolence\s+(?:letter|note|card)|invitation\s+(?:letter|email)|draft\s+(?:a|an|the)?\s*(?:polite|short|warm|firm)?\s*(?:email|letter|note|message|reply)|write\s+(?:a|an)?\s*(?:polite|short|warm|firm)?\s*(?:email|letter|note|message|reply)|rewrite\s+this|proofread)\b/gi,
    medium:
      /\b(?:letter|draft|reply|respond|message\s+to|note\s+to|dear\s+[a-z]|sincerely|best\s+regards|warm\s+regards|kind\s+regards|subject:|tone|wording|greeting|memo|announcement|speech|toast|bio)\b/gi,
  }),
  code: Object.freeze({
    strong:
      /\b(?:javascript|typescript|python|html|css|sql|rust|golang|react|vue|svelte|node\.?js|github|git|docker|wasm|webassembly|regex|regexp|algorithm|database|unit\s+tests?|stack\s+trace|refactoring?|debug|debugging|compiler|endpoint|api|json|graphql|web\s+app|webapp|app\s+builder|build\s+an?\s+(?:app|tool|calculator|widget|website|page)|bash\s+script|shell\s+script|python\s+script)\b/gi,
    medium:
      /\b(?:code|coding|program|programming|software|developer|function|variable|const|let|import|export|class|module|bug|bugs|error\s+handling|server|terminal|cli|deploy|website|component|frontend|backend|schema|syntax)\b/gi,
  }),
});

function sliceSafeUtf16(str, maxChars) {
  if (str.length <= maxChars) return str;
  let end = maxChars;
  if (end > 0) {
    const code = str.charCodeAt(end - 1);
    if (code >= 0xd800 && code <= 0xdbff) {
      end -= 1;
    }
  }
  return str.slice(0, end);
}

function stripNullsAndControls(str) {
  return String(str ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
}

function countUniqueMatches(text, regex) {
  if (!text) return 0;
  const matches = text.match(regex);
  if (!matches) return 0;
  const seen = new Set();
  for (let i = 0; i < matches.length; i++) {
    seen.add(matches[i].toLowerCase().trim());
  }
  return seen.size;
}

function scoreRule(text, rule, multiplier = 1) {
  if (!text) return 0;
  const strongHits = countUniqueMatches(text, rule.strong);
  const mediumHits = countUniqueMatches(text, rule.medium);
  return (strongHits * 3 + mediumHits * 2) * multiplier;
}

/**
 * Lightweight keyword classifier returning 'bills', 'health', 'recipes', 'work',
 * or 'general' so new threads auto-tag cleanly.
 *
 * @param {unknown} text
 * @returns {'bills' | 'health' | 'recipes' | 'work' | 'general'}
 */
export function inferThreadFolder(text) {
  if (typeof text !== 'string') return 'general';
  const sample = stripNullsAndControls(text).slice(0, MAX_CLASSIFY_CHARS).trim();
  if (!sample) return 'general';

  const scores = {
    health: scoreRule(sample, FOLDER_RULES.health),
    bills: scoreRule(sample, FOLDER_RULES.bills),
    recipes: scoreRule(sample, FOLDER_RULES.recipes),
    work: scoreRule(sample, FOLDER_RULES.work) + (sample.includes('```') ? 4 : 0),
  };

  const order = ['health', 'bills', 'recipes', 'work'];
  let bestFolder = 'general';
  let bestScore = 0;

  for (let i = 0; i < order.length; i++) {
    const folder = order[i];
    if (scores[folder] > bestScore) {
      bestScore = scores[folder];
      bestFolder = folder;
    }
  }

  return bestScore > 0 ? bestFolder : 'general';
}

/**
 * Trims, collapses whitespace, strips control bytes, and caps personal memory
 * notes at 240 characters. Returns '' if empty.
 *
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeMemoryText(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = stripNullsAndControls(raw).replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  return sliceSafeUtf16(cleaned, MAX_MEMORY_TEXT_CHARS).trim();
}

/**
 * Builds a capped (<= 1,400 chars) plain-English system prompt suffix from saved
 * user memories. Returns '' when disabled or empty.
 *
 * @param {Array<string | { id?: string, text?: string, createdAt?: number }>} [memories]
 * @param {boolean} [memoryEnabled]
 * @returns {string}
 */
export function buildMemorySystemBlock(memories = [], memoryEnabled = true) {
  if (memoryEnabled !== true || !Array.isArray(memories) || memories.length === 0) {
    return '';
  }

  let out = MEMORY_BLOCK_HEADER;
  let added = 0;

  for (let i = 0; i < memories.length && added < MAX_MEMORY_ITEMS; i++) {
    const entry = memories[i];
    const rawText =
      typeof entry === 'string'
        ? entry
        : entry && typeof entry === 'object'
          ? entry.text
          : '';
    const clean = normalizeMemoryText(rawText);
    if (!clean) continue;

    const line = `- ${clean}\n`;
    if (out.length + line.length > MAX_MEMORY_BLOCK_CHARS) {
      break;
    }
    out += line;
    added += 1;
  }

  return added > 0 ? out : '';
}

/**
 * Deterministic zero-latency contextual follow-up generator.
 * Always returns EXACTLY 3 plain-English follow-up chips:
 *   `[{ label, prompt, action }]` where `action` is `'send'` or `'arena'`.
 *
 * @param {{ userPrompt?: string, assistantText?: string, appArtifact?: { templateId?: string } | null }} [input]
 * @returns {Array<{ label: string, prompt: string, action: 'send' | 'arena' }>}
 */
export function generateFollowUpSuggestions(input = {}) {
  const safeInput = input && typeof input === 'object' ? input : {};
  const cleanUserPrompt =
    typeof safeInput.userPrompt === 'string'
      ? stripNullsAndControls(safeInput.userPrompt).trim()
      : '';

  if (safeInput.appArtifact) {
    const templateId =
      typeof safeInput.appArtifact === 'object' ? safeInput.appArtifact.templateId : '';
    if (templateId === 'tic-tac-toe') {
      return [
        {
          label: 'Switch to dark theme & move history',
          prompt:
            'Switch the Tic-Tac-Toe game to dark theme and add a live move history list.',
          action: 'send',
        },
        {
          label: 'Try a 4x4 board challenge',
          prompt:
            'Upgrade the Tic-Tac-Toe game to a 4x4 board challenge with resettable scores.',
          action: 'send',
        },
        {
          label: 'Compare with a second AI',
          prompt: cleanUserPrompt || 'Build an interactive tic tac toe game',
          action: 'arena',
        },
      ];
    }
    return [
      {
        label: 'Switch to dark theme',
        prompt: 'Update this interactive app to a sleek dark theme.',
        action: 'send',
      },
      {
        label: 'Add a quick summary & reset',
        prompt: 'Add a clear summary section and reset button to this interactive app.',
        action: 'send',
      },
      {
        label: 'Compare with a second AI',
        prompt: cleanUserPrompt,
        action: 'arena',
      },
    ];
  }

  const cleanAssistantText =
    typeof safeInput.assistantText === 'string'
      ? stripNullsAndControls(safeInput.assistantText).trim()
      : '';

  const userSample = cleanUserPrompt.slice(0, MAX_CLASSIFY_CHARS);
  const assistantSample = cleanAssistantText.slice(0, MAX_CLASSIFY_CHARS);
  const hasCodeFence = userSample.includes('```') || assistantSample.includes('```');

  const scores = {
    code:
      scoreRule(userSample, FOLLOWUP_TOPIC_RULES.code, 2) +
      scoreRule(assistantSample, FOLLOWUP_TOPIC_RULES.code, 1) +
      (hasCodeFence ? 4 : 0),
    medical:
      scoreRule(userSample, FOLLOWUP_TOPIC_RULES.medical, 2) +
      scoreRule(assistantSample, FOLLOWUP_TOPIC_RULES.medical, 1),
    meals:
      scoreRule(userSample, FOLLOWUP_TOPIC_RULES.meals, 2) +
      scoreRule(assistantSample, FOLLOWUP_TOPIC_RULES.meals, 1),
    bills:
      scoreRule(userSample, FOLLOWUP_TOPIC_RULES.bills, 2) +
      scoreRule(assistantSample, FOLLOWUP_TOPIC_RULES.bills, 1),
    writing:
      scoreRule(userSample, FOLLOWUP_TOPIC_RULES.writing, 2) +
      scoreRule(assistantSample, FOLLOWUP_TOPIC_RULES.writing, 1),
  };

  const order = ['code', 'medical', 'meals', 'bills', 'writing'];
  let bestTopic = 'general';
  let bestScore = 0;

  for (let i = 0; i < order.length; i++) {
    const topic = order[i];
    if (scores[topic] > bestScore) {
      bestScore = scores[topic];
      bestTopic = topic;
    }
  }

  switch (bestTopic) {
    case 'bills':
      return [
        {
          label: 'Make a shorter script to read aloud',
          prompt:
            'Turn that into a shorter, calm phone script I can read aloud word-for-word in under 60 seconds.',
          action: 'send',
        },
        {
          label: 'Write a polite follow-up email',
          prompt:
            'Write a short, polite follow-up email summarizing this request and asking for written confirmation.',
          action: 'send',
        },
        {
          label: 'Compare with a second AI',
          prompt: cleanUserPrompt,
          action: 'arena',
        },
      ];

    case 'medical':
      return [
        {
          label: 'List the 3 questions to ask on the phone',
          prompt:
            'Give me the top 3 clear, plain-English questions I should ask on the phone about this, and what details to write down.',
          action: 'send',
        },
        {
          label: 'Write a short dispute letter',
          prompt:
            'Write a short, polite, plain-English dispute or appeal letter I can send, with clear placeholders for my name and account details.',
          action: 'send',
        },
        {
          label: 'Compare with a second AI',
          prompt: cleanUserPrompt,
          action: 'arena',
        },
      ];

    case 'meals':
      return [
        {
          label: 'Make a tidy grocery list by aisle',
          prompt:
            'Turn this into a tidy grocery list grouped by store aisle (Produce, Pantry, Dairy, Meat/Protein) with simple quantities.',
          action: 'send',
        },
        {
          label: 'Give me a faster 15-minute version',
          prompt:
            'Give me a faster 15-minute version of this with fewer dishes and simple step-by-step instructions.',
          action: 'send',
        },
        {
          label: 'Swap in budget-friendly ingredients',
          prompt:
            'Suggest budget-friendly ingredient swaps for this that keep great flavor while lowering the grocery total.',
          action: 'send',
        },
      ];

    case 'writing':
      return [
        {
          label: 'Make this warmer and shorter',
          prompt:
            'Rewrite this so it sounds warmer, friendlier, and about half as long while keeping the main point clear.',
          action: 'send',
        },
        {
          label: 'Make this firmer but still polite',
          prompt:
            'Rewrite this so it sounds firmer and clearer about what I need, while staying completely calm and polite.',
          action: 'send',
        },
        {
          label: 'Give me 2 subject line options',
          prompt:
            'Give me 2 clear, natural subject line options for this message—one warm and one direct.',
          action: 'send',
        },
      ];

    case 'code':
      return [
        {
          label: 'Explain how this works simply',
          prompt:
            'Explain how this works step by step in plain English, without unnecessary jargon.',
          action: 'send',
        },
        {
          label: 'Add simple error checks & tests',
          prompt:
            'Add simple error handling for edge cases and a few clear, runnable tests to verify this works reliably.',
          action: 'send',
        },
        {
          label: 'Compare with a second AI',
          prompt: cleanUserPrompt,
          action: 'arena',
        },
      ];

    default:
      return [
        {
          label: 'Explain this even more simply',
          prompt:
            'Explain this even more simply in plain English, using short sentences and a quick everyday example.',
          action: 'send',
        },
        {
          label: 'Turn this into a short checklist',
          prompt:
            'Turn the key takeaways above into a short, easy-to-follow numbered checklist.',
          action: 'send',
        },
        {
          label: 'Compare with a second AI',
          prompt: cleanUserPrompt,
          action: 'arena',
        },
      ];
  }
}
