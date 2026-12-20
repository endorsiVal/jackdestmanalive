/**
 * Freedom AI v4 — Frontier Privacy-First External Connectors Hub (`js/connectors.js`).
 *
 * Pure zero-dependency ES module (Node 22+ & modern browser ESM compatible).
 * Strictly zero raw HTML and zero bank/brokerage password harvesting:
 *   - GitHub: Fine-grained read-only PAT encrypted in Quantum Vault, direct TLS calls to api.github.com.
 *   - Google Account & Gmail: Self-owned OAuth 2.0 guidance + 100% offline .eml/.txt Email & Bill Digest Parser.
 *   - Capital One: Zero-Password Privacy Mode — 100% local in-RAM CSV Statement Parser with card masking (****).
 *   - Vanguard: Zero-Password Privacy Mode — 100% local in-RAM Holdings/Transactions CSV Parser with account masking (****).
 *   - Custom MCP / HTTPS Tool Endpoint: Strict SSRF-guarded URL validator (HTTPS public hosts or localhost only).
 */

const MAX_INPUT_CHARS = 15 * 1024 * 1024; // 15 MB safety guard for client-side parsing
const GITHUB_USER_ENDPOINT = 'https://api.github.com/user';
const DEFAULT_GITHUB_TIMEOUT_MS = 10000;

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

export const CONNECTOR_CATALOG = deepFreeze([
  {
    id: 'github',
    name: 'GitHub',
    shortName: 'GitHub',
    category: 'developer',
    authMode: 'token-direct',
    apiBase: 'https://api.github.com',
    setupUrl: 'https://github.com/settings/personal-access-tokens/new',
    badge: 'Read-Only PAT · Quantum Vault',
    requiresPassword: false,
    storesInVault: true,
    vaultDomain: 'connectors',
    supportsLocalParser: false,
    recommendedScopes: ['metadata:read', 'contents:read', 'pull_requests:read', 'issues:read'],
    description:
      'Connect GitHub with a least-privilege, read-only Fine-Grained Personal Access Token encrypted inside your local Quantum Vault (AES-256-GCM). Requests go directly from your browser to https://api.github.com.',
    setupSteps: [
      'Open GitHub Fine-Grained Personal Access Tokens settings.',
      'Select only the repositories you want Freedom AI to inspect and grant Read-only permissions.',
      'Paste the generated token into Freedom AI to encrypt it locally in Quantum Vault and verify with Test Connection.',
    ],
    privacyNote:
      'Your token is encrypted locally with AES-256-GCM and only transmitted directly to https://api.github.com over TLS. Never grant write or admin scopes unless you explicitly require them.',
  },
  {
    id: 'google-gmail',
    name: 'Google Account & Gmail',
    shortName: 'Gmail',
    category: 'communications',
    authMode: 'oauth-or-export',
    apiBase: 'https://gmail.googleapis.com',
    setupUrl: 'https://takeout.google.com/',
    oauthConsoleUrl: 'https://console.cloud.google.com/apis/credentials',
    badge: 'OAuth Client or 100% Offline .eml/.txt',
    requiresPassword: false,
    storesInVault: true,
    vaultDomain: 'connectors',
    supportsLocalParser: true,
    acceptedFileTypes: ['.eml', '.txt'],
    description:
      'Analyze emails, receipts, and bills instantly with our 100% offline .eml / .txt Email & Bill Digest Parser (zero network calls, automatic SSN and card redaction), or connect your own Google Cloud OAuth 2.0 read-only client.',
    setupSteps: [
      'Instant Offline Mode (Recommended): Download any email as .eml ("Download message" in Gmail) or export via Google Takeout, or paste raw email text locally.',
      'Optional OAuth Mode: Create a personal Google Cloud OAuth 2.0 Web Client with the read-only gmail.readonly scope and authorize directly with Google.',
      'Never enter your Google password into any third-party or AI application.',
    ],
    privacyNote:
      'Offline .eml/.txt parsing runs 100% in browser RAM with zero network calls and automatically redacts SSNs, payment card numbers, and account numbers before creating an AI prompt summary.',
  },
  {
    id: 'capital-one',
    name: 'Capital One (Zero-Password Privacy Mode)',
    shortName: 'Capital One',
    category: 'finance',
    authMode: 'local-statement-parser',
    apiBase: null,
    setupUrl: 'https://myaccounts.capitalone.com/',
    badge: 'Zero-Password · 100% Local CSV',
    requiresPassword: false,
    storesInVault: false,
    supportsLocalParser: true,
    acceptedFileTypes: ['.csv'],
    securityWarning:
      'SECURITY WARNING: NEVER enter your bank username, password, PIN, or 2FA codes into any AI app. Freedom AI will NEVER ask for your Capital One login. Export a CSV transaction statement directly from Capital One and analyze it 100% locally in browser RAM.',
    description:
      'Drag-and-drop Capital One CSV Statement Parser running 100% locally in browser RAM. Automatically masks all card digits (****), totals spending and credits, flags potential fees or interest charges, and detects recurring subscriptions.',
    setupSteps: [
      'Sign in directly on https://myaccounts.capitalone.com/ in your own browser tab.',
      'Open your card or account transactions and choose Download Transactions -> CSV.',
      'Drop or paste the CSV into Freedom AI for 100% local in-RAM analysis with automatic card masking (****).',
    ],
    privacyNote:
      'Zero bank passwords, zero third-party data aggregators, zero network uploads. Card digits are replaced with **** in browser memory before any summary is generated.',
  },
  {
    id: 'vanguard',
    name: 'Vanguard (Zero-Password Privacy Mode)',
    shortName: 'Vanguard',
    category: 'finance',
    authMode: 'local-statement-parser',
    apiBase: null,
    setupUrl: 'https://investor.vanguard.com/',
    badge: 'Zero-Password · 100% Local CSV',
    requiresPassword: false,
    storesInVault: false,
    supportsLocalParser: true,
    acceptedFileTypes: ['.csv'],
    securityWarning:
      'SECURITY WARNING: NEVER enter your brokerage username, password, or security codes into any AI app. Freedom AI will NEVER ask for your Vanguard login. Export your Vanguard holdings or transactions CSV directly from Vanguard and analyze it 100% locally in browser RAM.',
    description:
      'Drag-and-drop Vanguard Holdings/Transactions CSV Parser running 100% locally in browser RAM. Automatically masks account numbers (****), computes portfolio value, holding weights (%), estimated asset mix, and expense ratio fee checks.',
    setupSteps: [
      'Sign in directly on https://investor.vanguard.com/ in your own browser tab.',
      'Go to My Accounts -> Download Center -> Spreadsheet-compatible CSV (OfxDownload.csv or Holdings CSV).',
      'Drop or paste the CSV into Freedom AI for 100% local in-RAM portfolio and fee analysis with account numbers masked (****).',
    ],
    privacyNote:
      'Zero brokerage passwords, zero credential scraping, zero network uploads. Account numbers are replaced with **** in browser memory before generating any summary.',
  },
  {
    id: 'custom-mcp',
    name: 'Custom MCP / HTTPS Tool Endpoint',
    shortName: 'Custom MCP',
    category: 'automation',
    authMode: 'bearer-https',
    apiBase: null,
    setupUrl: 'https://modelcontextprotocol.io/',
    badge: 'HTTPS / Localhost · SSRF-Guarded',
    requiresPassword: false,
    storesInVault: true,
    vaultDomain: 'connectors',
    supportsLocalParser: false,
    description:
      'Connect a trusted Model Context Protocol (MCP) server or HTTPS JSON tool endpoint using an optional Bearer token encrypted in Quantum Vault. Enforces strict SSRF-safe URL validation.',
    setupSteps: [
      'Start a local MCP server on http://localhost:<port> or deploy an HTTPS endpoint you control.',
      'Enter the endpoint URL (validated strictly against SSRF, private network, and dangerous scheme attacks).',
      'Optionally add a Bearer token encrypted locally inside Quantum Vault.',
    ],
    privacyNote:
      'Strictly allows public https:// endpoints and local loopback (http://localhost or http://127.0.0.1). Rejects javascript:, data:, file:, embedded credentials, and private/cloud metadata IPs such as 169.254.169.254 and 0.0.0.0.',
  },
]);

/**
 * Looks up a connector descriptor by its canonical id.
 */
export function getConnectorById(connectorId) {
  if (typeof connectorId !== 'string') return null;
  return CONNECTOR_CATALOG.find((item) => item.id === connectorId) || null;
}

/* -------------------------------------------------------------------------- */
/* Internal Formatting, CSV Parsing & PII Redaction Helpers                   */
/* -------------------------------------------------------------------------- */

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function round4(n) {
  return Math.round((Number(n) + Number.EPSILON) * 10000) / 10000;
}

function formatUsd(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '$0.00';
  const sign = num < 0 ? '-' : '';
  return `${sign}$${Math.abs(num).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function normalizeHeaderName(cell) {
  return String(cell || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * RFC-4180 compliant CSV parser handling UTF-8 BOM, CRLF/LF/CR, quoted commas,
 * escaped double quotes (""), and multi-line quoted fields without regex backtracking.
 */
function parseCsvMatrix(csvText) {
  if (typeof csvText !== 'string') return [];
  const src = csvText.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (src[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function isRowBlank(row) {
  if (!Array.isArray(row) || row.length === 0) return true;
  for (let i = 0; i < row.length; i += 1) {
    if (String(row[i] || '').trim() !== '') return false;
  }
  return true;
}

function parseMoney(raw) {
  if (raw === null || raw === undefined) return null;
  let str = String(raw).trim();
  if (!str || str === '--' || str === '-' || /^n\/?a$/i.test(str)) return null;
  let negative = false;
  if (str.startsWith('(') && str.endsWith(')')) {
    negative = true;
    str = str.slice(1, -1).trim();
  }
  str = str.replace(/[$,\s]/g, '');
  if (str.startsWith('+')) str = str.slice(1);
  if (str.startsWith('-')) {
    negative = !negative;
    str = str.slice(1);
  }
  if (!str || !/^\d*(?:\.\d+)?$/.test(str)) return null;
  const val = Number(str);
  if (!Number.isFinite(val)) return null;
  return negative ? -val : val;
}

function parseExpenseRatioPercent(raw) {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str || str === '--' || str === '-' || /^n\/?a$/i.test(str)) return null;
  const hasPct = str.includes('%');
  const cleaned = str.replace(/[%\s,]/g, '');
  if (!/^\d*(?:\.\d+)?$/.test(cleaned) || cleaned === '') return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0 || num > 100) return null;
  // Convert decimal expense ratios (e.g. 0.0003 -> 0.03%) when '%' sign is omitted.
  if (!hasPct && num > 0 && num < 0.005) {
    return round4(num * 100);
  }
  return round4(num);
}

function parseDateIso(raw) {
  const str = String(raw || '').trim();
  if (!str) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(str);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // MM/DD/YYYY or MM-DD-YYYY or MM/DD/YY
  m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/.exec(str);
  if (m) {
    const month = Number(m[1]);
    const day = Number(m[2]);
    let year = Number(m[3]);
    if (m[3].length === 2) {
      year = year >= 70 ? 1900 + year : 2000 + year;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return null;
}

/**
 * Redacts SSNs, payment card numbers (13-19 digits), and labeled account/card/routing numbers
 * from arbitrary text while preserving dates, dollar amounts, and ordinary merchant names.
 */
function redactSensitiveText(input) {
  const stats = { ssns: 0, cards: 0, accounts: 0, total: 0 };
  if (typeof input !== 'string' || input.length === 0) {
    return { text: '', stats };
  }

  let text = input;

  // 1. SSNs: 123-45-6789, 123 45 6789, or labeled "SSN: 123456789"
  text = text.replace(/\b(\d{3})[-\s](\d{2})[-\s](\d{4})\b/g, () => {
    stats.ssns += 1;
    return '[REDACTED-SSN]';
  });
  text = text.replace(/\b(ssn|social\s+security(?:\s*(?:no\.?|number|#))?)(\s*[:#-]?\s*)(\d{9})\b/gi, (_, label, sep) => {
    stats.ssns += 1;
    return `${label}${sep}[REDACTED-SSN]`;
  });

  // 2. Payment card numbers: 13-19 digits optionally grouped by spaces or hyphens
  text = text.replace(/(?<!\d)(?:\d{4}[-\s]?){3}\d{1,7}(?!\d)|(?<!\d)\d{4}[-\s]\d{6}[-\s]\d{5}(?!\d)|(?<!\d)\d{13,19}(?!\d)/g, (match) => {
    const digitsOnly = match.replace(/\D/g, '');
    if (digitsOnly.length < 13 || digitsOnly.length > 19) return match;
    stats.cards += 1;
    return '****';
  });

  // 3. Labeled account / card / routing numbers containing >= 4 digits
  text = text.replace(
    /\b((?:account|acct|card|routing|aba|iban)(?:\s*(?:no\.?|num(?:ber)?|ending(?:\s+in)?|#))?)(\s*[:#-]?\s*)([A-Z0-9*xX-]{4,24})\b/gi,
    (full, label, sep, value) => {
      const digitCount = (value.match(/\d/g) || []).length;
      if (digitCount < 4) return full;
      stats.accounts += 1;
      return `${label}${sep}****`;
    }
  );

  stats.total = stats.ssns + stats.cards + stats.accounts;
  return { text, stats };
}

function normalizeMerchantKey(description) {
  let s = String(description || '')
    .toUpperCase()
    .replace(/^(?:POS\s+|DEBIT\s+|CHECKCARD\s+|ACH\s+|SQ\s*\*|TST\s*\*|PP\s*\*|PAYPAL\s*\*|SP\s*\*)/, '')
    .replace(/\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/g, ' ') // phone numbers
    .replace(/\*+[A-Z0-9-]+/g, ' ') // processor reference suffix (e.g. NETFLIX*89231)
    .replace(/#\s*[A-Z0-9-]+/g, ' ') // store/invoice numbers (#1042)
    .replace(/\b\d{4,}\b/g, ' ') // long numeric reference tokens
    .replace(/\b(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s*\d{1,2}\b/g, ' ')
    .replace(/[^A-Z0-9.&/' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip trailing 2-letter US state code if preceded by >= 2 tokens (e.g. "NETFLIX.COM CA")
  const tokens = s.split(' ');
  if (tokens.length >= 2 && /^[A-Z]{2}$/.test(tokens[tokens.length - 1])) {
    const candidate = tokens.slice(0, -1).join(' ');
    if (candidate.length >= 3) s = candidate;
  }

  return s || String(description || 'UNKNOWN').toUpperCase().trim();
}

const FEE_INTEREST_DESC_RE =
  /\b(interest\s*charge|finance\s*charge|annual\s*(?:membership\s*)?fee|late\s*(?:payment\s*)?fee|overlimit\s*fee|cash\s*advance\s*fee|foreign\s*transaction\s*fee|balance\s*transfer\s*fee|returned\s*payment\s*fee|monthly\s*(?:maintenance|service)\s*fee|overdraft\s*fee|membership\s*fee|interest\s*on\s*purchases|purchase\s*interest|apr\s*interest)\b/i;

const FEE_INTEREST_CAT_RE = /^(?:fee\/interest\s*charge|fees?\s*&?\s*interest|interest|fees?)$/i;

/* -------------------------------------------------------------------------- */
/* 1. Capital One Local CSV Statement Parser                                  */
/* -------------------------------------------------------------------------- */

/**
 * Parses a Capital One transaction CSV 100% locally in browser RAM.
 * Supports standard Capital One credit card CSV columns:
 *   Transaction Date, Posted Date, Card No., Description, Category, Debit, Credit
 * (plus Capital One 360 checking CSV fallback columns).
 *
 * Strictly masks all card/account numbers (`****`) so no raw card digits ever appear
 * in the returned object or `promptContext`.
 */
export function parseCapitalOneCsv(csvText) {
  if (typeof csvText !== 'string' || !csvText.trim()) {
    return { ok: false, error: 'Empty or invalid Capital One CSV text.' };
  }
  if (csvText.length > MAX_INPUT_CHARS) {
    return { ok: false, error: 'CSV file exceeds the 15 MB client-side parsing limit.' };
  }

  const rows = parseCsvMatrix(csvText);
  let headerIdx = -1;
  let colMap = null;

  for (let i = 0; i < Math.min(rows.length, 25); i += 1) {
    const normalized = rows[i].map(normalizeHeaderName);
    const txDate = normalized.findIndex((h) => h === 'transaction date' || h === 'date');
    const postedDate = normalized.findIndex((h) => h === 'posted date');
    const cardNo = normalized.findIndex(
      (h) => h === 'card no' || h === 'card number' || h === 'account number'
    );
    const description = normalized.findIndex(
      (h) => h === 'description' || h === 'transaction description' || h === 'merchant'
    );
    const category = normalized.findIndex((h) => h === 'category');
    const debit = normalized.findIndex((h) => h === 'debit');
    const credit = normalized.findIndex((h) => h === 'credit');
    const amount = normalized.findIndex((h) => h === 'transaction amount' || h === 'amount');
    const txType = normalized.findIndex((h) => h === 'transaction type' || h === 'type');

    if (description !== -1 && (debit !== -1 || credit !== -1 || amount !== -1)) {
      headerIdx = i;
      colMap = { txDate, postedDate, cardNo, description, category, debit, credit, amount, txType };
      break;
    }
  }

  if (headerIdx === -1 || !colMap) {
    return {
      ok: false,
      error:
        'Could not locate Capital One CSV headers (expected Transaction Date, Description, Debit, Credit).',
    };
  }

  const transactions = [];
  const distinctCardTokens = new Set(); // transient count only; never emitted
  const categoryTotals = new Map();
  const merchantGroups = new Map();
  const feeAndInterestCharges = [];

  let totalSpend = 0;
  let totalCredits = 0;
  let totalFeesAndInterest = 0;
  let minDate = null;
  let maxDate = null;

  for (let r = headerIdx + 1; r < rows.length; r += 1) {
    const row = rows[r];
    if (isRowBlank(row)) continue;

    const rawDate = colMap.txDate !== -1 ? row[colMap.txDate] : '';
    const rawPosted = colMap.postedDate !== -1 ? row[colMap.postedDate] : '';
    const rawCard = colMap.cardNo !== -1 ? String(row[colMap.cardNo] || '').trim() : '';
    const rawDesc = colMap.description !== -1 ? String(row[colMap.description] || '').trim() : '';
    const rawCat = colMap.category !== -1 ? String(row[colMap.category] || '').trim() : '';

    if (!rawDesc && !rawDate) continue;

    const isoDate = parseDateIso(rawDate) || parseDateIso(rawPosted);
    const postedIso = parseDateIso(rawPosted);
    const dateDisplay = isoDate || String(rawDate || '').trim();

    if (rawCard) distinctCardTokens.add(rawCard);

    let debitVal = colMap.debit !== -1 ? parseMoney(row[colMap.debit]) : null;
    let creditVal = colMap.credit !== -1 ? parseMoney(row[colMap.credit]) : null;

    if (debitVal === null && creditVal === null && colMap.amount !== -1) {
      const amt = parseMoney(row[colMap.amount]);
      const typeStr = colMap.txType !== -1 ? String(row[colMap.txType] || '').trim().toLowerCase() : '';
      if (amt !== null) {
        if (typeStr.includes('credit') || (typeStr === '' && amt > 0 && colMap.txType !== -1)) {
          creditVal = Math.abs(amt);
        } else if (typeStr.includes('debit') || amt < 0) {
          debitVal = Math.abs(amt);
        } else {
          debitVal = amt;
        }
      }
    }

    // Handle signed values defensively (e.g. negative debit treated as credit)
    let spend = 0;
    let credit = 0;
    if (debitVal !== null) {
      if (debitVal >= 0) spend += debitVal;
      else credit += Math.abs(debitVal);
    }
    if (creditVal !== null) {
      if (creditVal >= 0) credit += creditVal;
      else spend += Math.abs(creditVal);
    }

    spend = round2(spend);
    credit = round2(credit);

    const { text: cleanDesc } = redactSensitiveText(rawDesc || 'Unknown Transaction');
    const cleanCategory = rawCat || (credit > 0 && spend === 0 ? 'Payment/Credit' : 'Uncategorized');

    if (isoDate) {
      if (!minDate || isoDate < minDate) minDate = isoDate;
      if (!maxDate || isoDate > maxDate) maxDate = isoDate;
    }

    totalSpend = round2(totalSpend + spend);
    totalCredits = round2(totalCredits + credit);

    const txRecord = {
      transactionDate: dateDisplay,
      postedDate: postedIso || String(rawPosted || '').trim() || null,
      cardMasked: '****',
      description: cleanDesc,
      category: cleanCategory,
      debit: spend,
      credit,
    };
    transactions.push(txRecord);

    if (spend > 0) {
      const catEntry = categoryTotals.get(cleanCategory) || { category: cleanCategory, total: 0, count: 0 };
      catEntry.total = round2(catEntry.total + spend);
      catEntry.count += 1;
      categoryTotals.set(cleanCategory, catEntry);

      const isFeeOrInterest =
        FEE_INTEREST_DESC_RE.test(cleanDesc) || FEE_INTEREST_CAT_RE.test(cleanCategory);
      if (isFeeOrInterest) {
        totalFeesAndInterest = round2(totalFeesAndInterest + spend);
        feeAndInterestCharges.push({
          date: dateDisplay,
          description: cleanDesc,
          category: cleanCategory,
          amount: spend,
          cardMasked: '****',
        });
      }

      if (isoDate) {
        const monthKey = isoDate.slice(0, 7); // YYYY-MM
        const merchantKey = normalizeMerchantKey(cleanDesc);
        let group = merchantGroups.get(merchantKey);
        if (!group) {
          group = {
            merchantKey,
            merchant: cleanDesc,
            category: cleanCategory,
            months: new Set(),
            amounts: [],
            totalAmount: 0,
            dates: [],
          };
          merchantGroups.set(merchantKey, group);
        }
        group.months.add(monthKey);
        group.amounts.push(spend);
        group.totalAmount = round2(group.totalAmount + spend);
        group.dates.push(isoDate);
      }
    }
  }

  if (transactions.length === 0) {
    return {
      ok: false,
      error: 'Capital One CSV header was found, but no transaction rows could be parsed.',
    };
  }

  const topCategories = Array.from(categoryTotals.values())
    .sort((a, b) => b.total - a.total)
    .map((entry) => ({
      category: entry.category,
      total: entry.total,
      count: entry.count,
      sharePct: totalSpend > 0 ? round2((entry.total / totalSpend) * 100) : 0,
    }));

  const recurringSubscriptions = [];
  for (const group of merchantGroups.values()) {
    if (group.months.size < 2) continue;
    const avg = round2(group.totalAmount / group.amounts.length);
    const minAmount = Math.min(...group.amounts);
    const maxAmount = Math.max(...group.amounts);
    const spread = maxAmount - minAmount;
    const isFixedAmount = spread <= 3 || (avg > 0 && spread / avg <= 0.15);
    const sortedMonths = Array.from(group.months).sort();
    recurringSubscriptions.push({
      merchant: group.merchant,
      merchantKey: group.merchantKey,
      category: group.category,
      occurrences: group.amounts.length,
      distinctMonths: sortedMonths.length,
      months: sortedMonths,
      averageAmount: avg,
      minAmount: round2(minAmount),
      maxAmount: round2(maxAmount),
      totalAmount: group.totalAmount,
      estimatedAnnualCost: round2(avg * 12),
      isFixedAmount,
    });
  }
  recurringSubscriptions.sort((a, b) => b.estimatedAnnualCost - a.estimatedAnnualCost);

  const recurringMonthlyEstimate = round2(
    recurringSubscriptions.reduce((acc, item) => acc + item.averageAmount, 0)
  );
  const recurringAnnualEstimate = round2(
    recurringSubscriptions.reduce((acc, item) => acc + item.estimatedAnnualCost, 0)
  );
  const netChange = round2(totalSpend - totalCredits);
  const cardCount = distinctCardTokens.size;

  const promptLines = [
    'Capital One Statement Summary (Parsed 100% locally in browser RAM; all card numbers masked as ****):',
    `- Period: ${minDate || 'Unknown'} to ${maxDate || 'Unknown'} | Transactions: ${transactions.length} | Masked Cards: ${cardCount || 1} (****)`,
    `- Total Spend (Debits): ${formatUsd(totalSpend)} | Total Credits/Payments: ${formatUsd(totalCredits)} | Net Change: ${formatUsd(netChange)}`,
  ];

  if (topCategories.length > 0) {
    promptLines.push('- Top Spending Categories:');
    for (const cat of topCategories.slice(0, 8)) {
      promptLines.push(
        `  * ${cat.category}: ${formatUsd(cat.total)} (${cat.sharePct}% across ${cat.count} tx)`
      );
    }
  }

  if (recurringSubscriptions.length > 0) {
    promptLines.push(
      `- Potential Recurring Charges (>= 2 distinct months, est. ${formatUsd(recurringMonthlyEstimate)}/mo or ${formatUsd(recurringAnnualEstimate)}/yr):`
    );
    for (const sub of recurringSubscriptions.slice(0, 10)) {
      promptLines.push(
        `  * ${sub.merchant}: avg ${formatUsd(sub.averageAmount)}/charge across ${sub.distinctMonths} months (est. ${formatUsd(sub.estimatedAnnualCost)}/yr)`
      );
    }
  } else {
    promptLines.push('- Potential Recurring Charges: None detected across 2+ distinct months.');
  }

  if (feeAndInterestCharges.length > 0) {
    promptLines.push(
      `- Potential Fee / Interest Charges (${feeAndInterestCharges.length} charges totaling ${formatUsd(totalFeesAndInterest)}):`
    );
    for (const fee of feeAndInterestCharges.slice(0, 10)) {
      promptLines.push(`  * ${fee.date} — ${fee.description}: ${formatUsd(fee.amount)}`);
    }
  } else {
    promptLines.push('- Potential Fee / Interest Charges: None detected.');
  }

  return {
    ok: true,
    connectorId: 'capital-one',
    privacyMode: 'local-ram-only',
    maskedIdentifiers: true,
    summary: {
      transactionCount: transactions.length,
      cardCount,
      dateRange: { start: minDate, end: maxDate },
      totalSpend,
      totalCredits,
      netChange,
      totalFeesAndInterest,
      recurringCount: recurringSubscriptions.length,
      recurringMonthlyEstimate,
      recurringAnnualEstimate,
    },
    totalSpend,
    totalCredits,
    netChange,
    topCategories,
    recurringSubscriptions,
    feeAndInterestCharges,
    transactions,
    promptContext: promptLines.join('\n'),
  };
}

/* -------------------------------------------------------------------------- */
/* 2. Vanguard Local Holdings / Transactions CSV Parser                       */
/* -------------------------------------------------------------------------- */

const CASH_SYMBOLS = new Set([
  'VMFXX', 'VUSXX', 'VMRXX', 'VMSXX', 'VCTXX', 'VNYXX', 'VMMXX',
  'SPAXX', 'FDRXX', 'SWVXX', 'SGOV', 'BIL', 'SHV', 'USFR', 'CASH', 'SETTLEMENT',
]);

const BOND_SYMBOLS = new Set([
  'BND', 'BNDX', 'VBTLX', 'VTABX', 'BSV', 'BIV', 'BLV', 'VGSH', 'VGIT', 'VGLT',
  'VTIP', 'VCSH', 'VCIT', 'VCLT', 'VTEB', 'VWIUX', 'VWITX', 'VWLUX', 'VWEHX',
  'VFIJX', 'VFISX', 'VFSUX', 'VFIDX', 'AGG', 'TLT', 'IEF', 'SHY', 'LQD', 'HYG', 'TIP', 'MUB', 'SCHZ',
]);

const BALANCED_SYMBOLS = new Set([
  'VBIAX', 'VWELX', 'VWINX', 'VSMGX', 'VASGX', 'VSCGX', 'VASIX',
  'VTINX', 'VTXVX', 'VTWNX', 'VTTVX', 'VTHRX', 'VTTHX', 'VFORX',
  'VTIVX', 'VFIFX', 'VFFVX', 'VTTSX', 'VLXVX', 'VSVNX', 'AOR', 'AOA', 'AOM',
]);

const CASH_NAME_RE =
  /\b(money\s*market|federal\s*money|treasury\s*money|settlement\s*fund|cash\s*(?:reserves?|sweep|balance)?|ultra[- ]?short\s*treasury|t-?bill)\b/i;

const BOND_NAME_RE =
  /\b(bond|treasury|fixed\s*income|municipal|muni\b|tax[- ]?exempt|corporate\s*debt|inflation[- ]?protected|tips\b|gnma|investment[- ]?grade|high[- ]?yield\s*corporate)\b/i;

const BALANCED_NAME_RE =
  /\b(target\s*retirement|target\s*date|balanced\s*index|wellington|wellesley|lifestrategy|star\s*fund|allocation\s*fund)\b/i;

function classifyVanguardAsset(symbol, investmentName) {
  const sym = String(symbol || '').trim().toUpperCase();
  const name = String(investmentName || '');

  if (CASH_SYMBOLS.has(sym) || CASH_NAME_RE.test(name)) return 'cash';
  if (BALANCED_SYMBOLS.has(sym) || BALANCED_NAME_RE.test(name)) return 'balancedOrOther';
  if (BOND_SYMBOLS.has(sym) || BOND_NAME_RE.test(name)) return 'bonds';
  if (sym || /\b(stock|equity|index|s&p\s*500|500|growth|value|international|dividend|small[- ]?cap|mid[- ]?cap|large[- ]?cap|reit|etf)\b/i.test(name)) {
    return 'stocks';
  }
  return 'balancedOrOther';
}

function isVanguardHoldingsHeader(normalizedRow) {
  const hasNameOrSymbol =
    normalizedRow.includes('investment name') ||
    normalizedRow.includes('fund name') ||
    normalizedRow.includes('security name') ||
    normalizedRow.includes('symbol') ||
    normalizedRow.includes('ticker');
  const hasValueOrShares =
    normalizedRow.includes('total value') ||
    normalizedRow.includes('market value') ||
    normalizedRow.includes('current value') ||
    normalizedRow.includes('shares');
  const isTxHeader =
    normalizedRow.includes('trade date') ||
    normalizedRow.includes('settlement date') ||
    normalizedRow.includes('transaction type');
  return hasNameOrSymbol && hasValueOrShares && !isTxHeader;
}

function isVanguardTxHeader(normalizedRow) {
  return (
    (normalizedRow.includes('trade date') || normalizedRow.includes('settlement date')) &&
    (normalizedRow.includes('transaction type') || normalizedRow.includes('net amount'))
  );
}

/**
 * Parses a Vanguard Holdings (or combined OfxDownload Holdings + Transactions) CSV
 * 100% locally in browser RAM.
 * Supports standard Vanguard columns:
 *   Account Number, Investment Name, Symbol, Shares, Share Price, Total Value, [Expense Ratio]
 *
 * Strictly masks all account numbers (`****`) so no raw account digits ever appear
 * in the returned object or `promptContext`.
 */
export function parseVanguardCsv(csvText) {
  if (typeof csvText !== 'string' || !csvText.trim()) {
    return { ok: false, error: 'Empty or invalid Vanguard CSV text.' };
  }
  if (csvText.length > MAX_INPUT_CHARS) {
    return { ok: false, error: 'CSV file exceeds the 15 MB client-side parsing limit.' };
  }

  const rows = parseCsvMatrix(csvText);
  let holdingsHeaderIdx = -1;
  let txHeaderIdx = -1;

  for (let i = 0; i < rows.length; i += 1) {
    if (isRowBlank(rows[i])) continue;
    const norm = rows[i].map(normalizeHeaderName);
    if (holdingsHeaderIdx === -1 && isVanguardHoldingsHeader(norm)) {
      holdingsHeaderIdx = i;
    } else if (txHeaderIdx === -1 && isVanguardTxHeader(norm)) {
      txHeaderIdx = i;
    }
  }

  if (holdingsHeaderIdx === -1) {
    return {
      ok: false,
      error:
        'Could not locate Vanguard holdings CSV headers (expected Account Number, Investment Name, Symbol, Shares, Share Price, Total Value).',
    };
  }

  const hNorm = rows[holdingsHeaderIdx].map(normalizeHeaderName);
  const hCol = {
    account: hNorm.findIndex((h) => h === 'account number' || h === 'account'),
    name: hNorm.findIndex(
      (h) => h === 'investment name' || h === 'fund name' || h === 'security name' || h === 'name'
    ),
    symbol: hNorm.findIndex((h) => h === 'symbol' || h === 'ticker'),
    shares: hNorm.findIndex((h) => h === 'shares' || h === 'quantity'),
    sharePrice: hNorm.findIndex((h) => h === 'share price' || h === 'price'),
    totalValue: hNorm.findIndex(
      (h) => h === 'total value' || h === 'market value' || h === 'current value' || h === 'value'
    ),
    expenseRatio: hNorm.findIndex(
      (h) => h === 'expense ratio' || h === 'net expense ratio' || h === 'er'
    ),
  };

  const holdings = [];
  const distinctAccounts = new Set(); // transient count only; never emitted
  const holdingsEnd = txHeaderIdx !== -1 && txHeaderIdx > holdingsHeaderIdx ? txHeaderIdx : rows.length;

  for (let r = holdingsHeaderIdx + 1; r < holdingsEnd; r += 1) {
    const row = rows[r];
    if (isRowBlank(row)) continue;
    const normCheck = row.map(normalizeHeaderName);
    if (isVanguardTxHeader(normCheck)) {
      txHeaderIdx = r;
      break;
    }

    const rawAcct = hCol.account !== -1 ? String(row[hCol.account] || '').trim() : '';
    const rawName = hCol.name !== -1 ? String(row[hCol.name] || '').trim() : '';
    const rawSym = hCol.symbol !== -1 ? String(row[hCol.symbol] || '').trim().toUpperCase() : '';
    const shares = hCol.shares !== -1 ? parseMoney(row[hCol.shares]) : null;
    const sharePrice = hCol.sharePrice !== -1 ? parseMoney(row[hCol.sharePrice]) : null;
    let totalValue = hCol.totalValue !== -1 ? parseMoney(row[hCol.totalValue]) : null;
    const expenseRatioPct =
      hCol.expenseRatio !== -1 ? parseExpenseRatioPercent(row[hCol.expenseRatio]) : null;

    // Skip summary/footer lines like "Total" or legal notes without shares/value
    if (!rawName && !rawSym) continue;
    if (/^total(?:\s+value|\s+portfolio)?$/i.test(rawName) && !rawSym) continue;

    if (totalValue === null && shares !== null && sharePrice !== null) {
      totalValue = round2(shares * sharePrice);
    }
    if (totalValue === null) continue;

    if (rawAcct) distinctAccounts.add(rawAcct);

    const { text: cleanName } = redactSensitiveText(rawName || rawSym || 'Unnamed Holding');
    const symbol = rawSym || 'N/A';
    const assetClass = classifyVanguardAsset(symbol === 'N/A' ? '' : symbol, cleanName);

    holdings.push({
      accountMasked: '****',
      investmentName: cleanName,
      symbol,
      shares: shares !== null ? round4(shares) : null,
      sharePrice: sharePrice !== null ? round4(sharePrice) : null,
      totalValue: round2(totalValue),
      weightPct: 0, // computed once grand total is known
      assetClass,
      expenseRatioPct,
    });
  }

  if (holdings.length === 0) {
    return {
      ok: false,
      error: 'Vanguard CSV header was found, but no holding rows could be parsed.',
    };
  }

  // Optional sanitized Transactions section (present in Vanguard OfxDownload.csv exports)
  const transactions = [];
  if (txHeaderIdx !== -1 && txHeaderIdx > holdingsHeaderIdx) {
    const tNorm = rows[txHeaderIdx].map(normalizeHeaderName);
    const tCol = {
      tradeDate: tNorm.findIndex((h) => h === 'trade date' || h === 'settlement date'),
      txType: tNorm.findIndex((h) => h === 'transaction type'),
      desc: tNorm.findIndex((h) => h === 'transaction description' || h === 'investment name'),
      symbol: tNorm.findIndex((h) => h === 'symbol'),
      netAmount: tNorm.findIndex((h) => h === 'net amount' || h === 'principal amount'),
    };
    for (let r = txHeaderIdx + 1; r < rows.length; r += 1) {
      const row = rows[r];
      if (isRowBlank(row)) continue;
      const dateRaw = tCol.tradeDate !== -1 ? row[tCol.tradeDate] : '';
      const txType = tCol.txType !== -1 ? String(row[tCol.txType] || '').trim() : '';
      const descRaw = tCol.desc !== -1 ? String(row[tCol.desc] || '').trim() : '';
      const sym = tCol.symbol !== -1 ? String(row[tCol.symbol] || '').trim().toUpperCase() : '';
      const net = tCol.netAmount !== -1 ? parseMoney(row[tCol.netAmount]) : null;
      if (!txType && !descRaw && net === null) continue;
      const { text: cleanDesc } = redactSensitiveText(descRaw || txType);
      transactions.push({
        accountMasked: '****',
        tradeDate: parseDateIso(dateRaw) || String(dateRaw || '').trim(),
        transactionType: txType || 'Transaction',
        description: cleanDesc,
        symbol: sym || null,
        netAmount: net !== null ? round2(net) : null,
      });
    }
  }

  const grandTotal = round2(holdings.reduce((acc, h) => acc + h.totalValue, 0));
  const positiveBase = round2(
    holdings.reduce((acc, h) => acc + (h.totalValue > 0 ? h.totalValue : 0), 0)
  );
  const weightDenom = positiveBase > 0 ? positiveBase : Math.abs(grandTotal);

  for (const h of holdings) {
    h.weightPct = weightDenom > 0 ? round2((h.totalValue / weightDenom) * 100) : 0;
  }

  // Aggregate by symbol + investmentName for topHoldings concentration view
  const aggMap = new Map();
  for (const h of holdings) {
    const key = h.symbol !== 'N/A' ? h.symbol : h.investmentName.toUpperCase();
    let agg = aggMap.get(key);
    if (!agg) {
      agg = {
        symbol: h.symbol,
        investmentName: h.investmentName,
        shares: h.shares !== null ? h.shares : 0,
        hasShares: h.shares !== null,
        totalValue: 0,
        weightPct: 0,
        assetClass: h.assetClass,
        expenseRatioPct: h.expenseRatioPct,
      };
      aggMap.set(key, agg);
    } else if (h.shares !== null) {
      agg.shares = round4(agg.shares + h.shares);
      agg.hasShares = true;
    }
    agg.totalValue = round2(agg.totalValue + h.totalValue);
    if (agg.expenseRatioPct === null && h.expenseRatioPct !== null) {
      agg.expenseRatioPct = h.expenseRatioPct;
    }
  }

  const topHoldings = Array.from(aggMap.values())
    .map((item) => ({
      symbol: item.symbol,
      investmentName: item.investmentName,
      shares: item.hasShares ? item.shares : null,
      totalValue: item.totalValue,
      weightPct: weightDenom > 0 ? round2((item.totalValue / weightDenom) * 100) : 0,
      assetClass: item.assetClass,
      expenseRatioPct: item.expenseRatioPct,
    }))
    .sort((a, b) => b.totalValue - a.totalValue);

  // Asset mix calculation
  const buckets = { stocks: 0, bonds: 0, cash: 0, balancedOrOther: 0 };
  for (const h of holdings) {
    const val = Math.max(0, h.totalValue);
    buckets[h.assetClass] = round2((buckets[h.assetClass] || 0) + val);
  }
  const pctOf = (v) => (weightDenom > 0 ? round2((v / weightDenom) * 100) : 0);
  const assetMix = {
    stocks: { value: buckets.stocks, weightPct: pctOf(buckets.stocks) },
    bonds: { value: buckets.bonds, weightPct: pctOf(buckets.bonds) },
    cash: { value: buckets.cash, weightPct: pctOf(buckets.cash) },
    balancedOrOther: { value: buckets.balancedOrOther, weightPct: pctOf(buckets.balancedOrOther) },
    heuristicNote: 'Asset mix is estimated locally from fund symbols and investment names.',
  };

  // Fee / Expense Ratio check
  let feeCoveredValue = 0;
  let weightedErSum = 0;
  let estimatedAnnualFeeDollars = 0;
  const highFeeHoldings = [];

  for (const h of holdings) {
    if (h.expenseRatioPct !== null && h.totalValue > 0) {
      feeCoveredValue = round2(feeCoveredValue + h.totalValue);
      weightedErSum += h.totalValue * h.expenseRatioPct;
      estimatedAnnualFeeDollars += h.totalValue * (h.expenseRatioPct / 100);
      if (h.expenseRatioPct >= 0.4) {
        highFeeHoldings.push({
          symbol: h.symbol,
          investmentName: h.investmentName,
          totalValue: h.totalValue,
          expenseRatioPct: h.expenseRatioPct,
          estimatedAnnualFeeDollars: round2(h.totalValue * (h.expenseRatioPct / 100)),
        });
      }
    }
  }

  const hasFeeData = feeCoveredValue > 0;
  const weightedExpenseRatioPct = hasFeeData ? round4(weightedErSum / feeCoveredValue) : null;
  estimatedAnnualFeeDollars = hasFeeData ? round2(estimatedAnnualFeeDollars) : null;
  const coveredValuePct = hasFeeData && weightDenom > 0 ? round2((feeCoveredValue / weightDenom) * 100) : 0;

  let feeAssessment;
  if (!hasFeeData) {
    feeAssessment =
      'No Expense Ratio column was included in this CSV. Add an Expense Ratio column or ask Freedom AI to review expense ratios by ticker symbol.';
  } else if (highFeeHoldings.length > 0) {
    feeAssessment = `${highFeeHoldings.length} holding(s) have an expense ratio >= 0.40%. Weighted ER is ${weightedExpenseRatioPct.toFixed(2)}% (~${formatUsd(estimatedAnnualFeeDollars)}/yr on covered holdings).`;
  } else if (weightedExpenseRatioPct <= 0.12) {
    feeAssessment = `Low-cost index portfolio: weighted ER is ${weightedExpenseRatioPct.toFixed(2)}% (~${formatUsd(estimatedAnnualFeeDollars)}/yr across ${coveredValuePct}% of value).`;
  } else {
    feeAssessment = `Moderate fee profile: weighted ER is ${weightedExpenseRatioPct.toFixed(2)}% (~${formatUsd(estimatedAnnualFeeDollars)}/yr across ${coveredValuePct}% of value).`;
  }

  const feeCheck = {
    hasFeeData,
    coveredValuePct,
    weightedExpenseRatioPct,
    estimatedAnnualFeeDollars,
    highFeeHoldings,
    assessment: feeAssessment,
  };

  const accountCount = distinctAccounts.size;
  const promptLines = [
    'Vanguard Portfolio Summary (Parsed 100% locally in browser RAM; all account numbers masked as ****):',
    `- Total Portfolio Value: ${formatUsd(grandTotal)} | Holdings: ${holdings.length} | Masked Accounts: ${accountCount || 1} (****)`,
    `- Estimated Asset Mix: Stocks ${assetMix.stocks.weightPct}% (${formatUsd(assetMix.stocks.value)}) | Bonds ${assetMix.bonds.weightPct}% (${formatUsd(assetMix.bonds.value)}) | Cash ${assetMix.cash.weightPct}% (${formatUsd(assetMix.cash.value)}) | Balanced/Other ${assetMix.balancedOrOther.weightPct}% (${formatUsd(assetMix.balancedOrOther.value)})`,
    `- Fee Check: ${feeAssessment}`,
    '- Top Holdings:',
  ];

  for (const item of topHoldings.slice(0, 12)) {
    const erText = item.expenseRatioPct !== null ? ` | ER ${item.expenseRatioPct}%` : '';
    promptLines.push(
      `  * ${item.symbol} (${item.investmentName}): ${formatUsd(item.totalValue)} (${item.weightPct}%${erText})`
    );
  }

  if (transactions.length > 0) {
    promptLines.push(`- Accompanying Transactions Parsed (account masked ****): ${transactions.length}`);
  }

  return {
    ok: true,
    connectorId: 'vanguard',
    privacyMode: 'local-ram-only',
    maskedIdentifiers: true,
    summary: {
      holdingCount: holdings.length,
      accountCount,
      totalValue: grandTotal,
      stocksPct: assetMix.stocks.weightPct,
      bondsPct: assetMix.bonds.weightPct,
      cashPct: assetMix.cash.weightPct,
      otherPct: assetMix.balancedOrOther.weightPct,
      weightedExpenseRatioPct,
      estimatedAnnualFeeDollars,
    },
    totalValue: grandTotal,
    holdings,
    topHoldings,
    assetMix,
    feeCheck,
    transactions,
    promptContext: promptLines.join('\n'),
  };
}

/* -------------------------------------------------------------------------- */
/* 3. Offline .eml / .txt Email & Bill Digest Parser                          */
/* -------------------------------------------------------------------------- */

function decodeQuotedPrintable(input) {
  return String(input || '')
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function decodeRfc2047Word(value) {
  return String(value || '').replace(
    /=\?UTF-8\?([QB])\?([^?]+)\?=/gi,
    (full, enc, payload) => {
      try {
        if (enc.toUpperCase() === 'Q') {
          const decoded = decodeQuotedPrintable(payload.replace(/_/g, ' '));
          const bytes = new Uint8Array(decoded.length);
          for (let i = 0; i < decoded.length; i += 1) bytes[i] = decoded.charCodeAt(i) & 0xff;
          return new TextDecoder('utf-8').decode(bytes);
        }
        const bin = atob(payload);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        return new TextDecoder('utf-8').decode(bytes);
      } catch {
        return full;
      }
    }
  );
}

function stripMarkupToPlainText(input) {
  return String(input || '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function extractMultipartBody(rawBody, contentTypeHeader) {
  const bMatch = /boundary\s*=\s*"?([^";\r\n]+)"?/i.exec(contentTypeHeader || '');
  if (!bMatch) return { body: rawBody, isHtml: /text\/html/i.test(contentTypeHeader || ''), encoding: '' };

  const boundary = `--${bMatch[1].trim()}`;
  const parts = rawBody.split(boundary);
  let plainPart = null;
  let htmlPart = null;

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed || trimmed === '--') continue;
    const sepMatch = /\r?\n\r?\n/.exec(part);
    if (!sepMatch) continue;
    const partHeaders = part.slice(0, sepMatch.index);
    const partBody = part.slice(sepMatch.index + sepMatch[0].length).replace(/\r?\n--$/, '').trim();
    const ctMatch = /^content-type:\s*(.+)$/im.exec(partHeaders);
    const cteMatch = /^content-transfer-encoding:\s*(.+)$/im.exec(partHeaders);
    const ct = ctMatch ? ctMatch[1].toLowerCase() : 'text/plain';
    const enc = cteMatch ? cteMatch[1].trim().toLowerCase() : '';

    if (ct.includes('text/plain') && !plainPart) {
      plainPart = { body: partBody, isHtml: false, encoding: enc };
    } else if (ct.includes('text/html') && !htmlPart) {
      htmlPart = { body: partBody, isHtml: true, encoding: enc };
    }
  }

  return plainPart || htmlPart || { body: rawBody, isHtml: false, encoding: '' };
}

/**
 * Parses a pasted email or RFC-5322 `.eml` export 100% locally in browser RAM.
 * Extracts `From`, `To`, `Subject`, `Date`, and a plain-text body preview while
 * automatically redacting SSNs, payment card numbers, and explicit account numbers.
 */
export function parseEmailExportText(rawText, { maxBodyChars = 2000 } = {}) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, error: 'Empty or invalid email text.' };
  }
  if (rawText.length > MAX_INPUT_CHARS) {
    return { ok: false, error: 'Email export exceeds the 15 MB client-side parsing limit.' };
  }

  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const headerMap = {};
  let bodyStartIdx = 0;

  // Detect header block at the top of .eml or pasted email text
  const lines = normalized.split('\n');
  let i = 0;
  let lastHeaderKey = null;
  let headerLinesSeen = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') {
      if (headerLinesSeen > 0) {
        bodyStartIdx = i + 1;
        break;
      }
      i += 1;
      continue;
    }

    if (/^[ \t]+/.test(line) && lastHeaderKey) {
      // RFC 5322 folded header continuation
      headerMap[lastHeaderKey] = `${headerMap[lastHeaderKey]} ${line.trim()}`;
      headerLinesSeen += 1;
      i += 1;
      continue;
    }

    const headerMatch = /^([A-Za-z][A-Za-z0-9-]{1,40}):\s*(.*)$/.exec(line);
    if (headerMatch) {
      const key = headerMatch[1].toLowerCase();
      const val = headerMatch[2].trim();
      if (!(key in headerMap)) {
        headerMap[key] = val;
      }
      lastHeaderKey = key;
      headerLinesSeen += 1;
      i += 1;
    } else {
      bodyStartIdx = headerLinesSeen > 0 ? i : 0;
      break;
    }
  }

  const hasRecognizedHeaders = Boolean(
    headerMap.from || headerMap.subject || headerMap.date || headerMap.to || headerMap['content-type']
  );

  let rawBody = hasRecognizedHeaders ? lines.slice(bodyStartIdx).join('\n').trim() : normalized.trim();
  const contentType = headerMap['content-type'] || '';
  let transferEncoding = (headerMap['content-transfer-encoding'] || '').toLowerCase();
  let isHtmlBody = /text\/html/i.test(contentType);

  if (/multipart\//i.test(contentType)) {
    const extracted = extractMultipartBody(rawBody, contentType);
    rawBody = extracted.body;
    isHtmlBody = extracted.isHtml;
    if (extracted.encoding) transferEncoding = extracted.encoding;
  }

  if (transferEncoding.includes('quoted-printable')) {
    rawBody = decodeQuotedPrintable(rawBody);
  } else if (transferEncoding.includes('base64')) {
    try {
      const cleanedB64 = rawBody.replace(/\s+/g, '');
      const bin = atob(cleanedB64);
      const bytes = new Uint8Array(bin.length);
      for (let idx = 0; idx < bin.length; idx += 1) bytes[idx] = bin.charCodeAt(idx);
      rawBody = new TextDecoder('utf-8').decode(bytes);
    } catch {
      // Keep rawBody as-is if base64 decoding fails
    }
  }

  // Always strip markup if HTML was detected or body contains HTML tags
  const plainBody = isHtmlBody || /<(?:html|body|div|p|table|tr|td|br|span)\b/i.test(rawBody)
    ? stripMarkupToPlainText(rawBody)
    : rawBody.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  const totalRedactions = { ssns: 0, cards: 0, accounts: 0, total: 0 };
  const redactField = (val) => {
    const res = redactSensitiveText(decodeRfc2047Word(val || ''));
    totalRedactions.ssns += res.stats.ssns;
    totalRedactions.cards += res.stats.cards;
    totalRedactions.accounts += res.stats.accounts;
    totalRedactions.total += res.stats.total;
    return res.text.trim();
  };

  const from = redactField(headerMap.from || '');
  const to = redactField(headerMap.to || '');
  const subject = redactField(headerMap.subject || '');
  const date = redactField(headerMap.date || '');
  const redactedBody = redactField(plainBody);

  const safeLimit = Math.max(120, Math.min(20000, Math.floor(Number(maxBodyChars) || 2000)));
  const bodyTruncated = redactedBody.length > safeLimit;
  const bodyPreview = bodyTruncated
    ? `${redactedBody.slice(0, safeLimit).trimEnd()}...`
    : redactedBody;

  // Extract dollar amounts mentioned in bills/receipts (e.g. $129.99)
  const amountMatches = redactedBody.match(/\$\d{1,3}(?:,\d{3})*(?:\.\d{2})?/g) || [];
  const detectedAmounts = Array.from(new Set(amountMatches)).slice(0, 12);

  const promptLines = [
    'Offline Email Digest (Parsed 100% locally in browser RAM; SSNs and payment card numbers redacted):',
    `- From: ${from || '(not specified)'}`,
    `- Subject: ${subject || '(no subject)'}`,
    `- Date: ${date || '(not specified)'}`,
  ];
  if (to) promptLines.push(`- To: ${to}`);
  if (detectedAmounts.length > 0) {
    promptLines.push(`- Dollar Amounts Mentioned: ${detectedAmounts.join(', ')}`);
  }
  if (totalRedactions.total > 0) {
    promptLines.push(
      `- Local Privacy Redactions Applied: ${totalRedactions.total} item(s) (SSNs: ${totalRedactions.ssns}, Cards: ${totalRedactions.cards}, Accounts: ${totalRedactions.accounts})`
    );
  }
  promptLines.push('- Body Preview:');
  promptLines.push(bodyPreview || '(empty body)');

  return {
    ok: true,
    connectorId: 'google-gmail',
    privacyMode: 'local-ram-only',
    headers: { from, to, subject, date },
    from,
    to,
    subject,
    date,
    bodyPreview,
    bodyLength: redactedBody.length,
    bodyTruncated,
    redactions: totalRedactions,
    detectedAmounts,
    promptContext: promptLines.join('\n'),
  };
}

/* -------------------------------------------------------------------------- */
/* 4. Strict SSRF-Safe Custom MCP / HTTPS Endpoint Validator                  */
/* -------------------------------------------------------------------------- */

const BLOCKED_METADATA_HOSTS = new Set([
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
  'instance-data.ec2.internal',
  'metadata.azure.com',
  'metadata.packet.net',
  'metadata.platformequinix.com',
]);

function parseIpv4Octets(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const octets = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return null;
  return octets;
}

function isBlockedIpv4(octets, { allowExactLoopback = false } = {}) {
  const [a, b, c, d] = octets;
  if (allowExactLoopback && a === 127 && b === 0 && c === 0 && d === 1) {
    return false;
  }
  if (a === 0) return true; // 0.0.0.0/8 ("this host" / unspecified)
  if (a === 10) return true; // 10.0.0.0/8 (RFC 1918 private)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT / cloud metadata)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & AWS/GCP/Azure metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC 1918 private)
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 (IETF protocol assignments)
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC 1918 private)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmarking)
  if (a >= 224) return true; // 224.0.0.0/4 multicast & 240.0.0.0/4 reserved / broadcast
  return false;
}

function extractMappedIpv4FromIpv6(rawIpv6) {
  const lower = rawIpv6.toLowerCase();
  // Dotted form: ::ffff:169.254.169.254
  const dotted = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(lower);
  if (dotted) return parseIpv4Octets(dotted[1]);

  // Canonicalized hex form from WHATWG URL parser: ::ffff:a9fe:a9fe or 0:0:0:0:0:ffff:a9fe:a9fe
  const hex = /^(?:::(?:ffff:)?|(?:0:){5}ffff:)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(lower);
  if (hex) {
    const hi = parseInt(hex[1], 16);
    const lo = parseInt(hex[2], 16);
    return [(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff];
  }
  return null;
}

function isBlockedIpv6(rawIpv6, { allowLoopback = false } = {}) {
  const lower = rawIpv6.toLowerCase();
  if (allowLoopback && (lower === '::1' || lower === '0:0:0:0:0:0:0:1')) {
    return false;
  }
  if (lower === '::' || lower === '0:0:0:0:0:0:0:0' || lower === '::1') return true;

  const mappedV4 = extractMappedIpv4FromIpv6(lower);
  if (mappedV4) {
    return isBlockedIpv4(mappedV4, { allowExactLoopback: allowLoopback });
  }

  const firstGroup = lower.split(':')[0];
  if (firstGroup) {
    const val = parseInt(firstGroup, 16);
    if (Number.isFinite(val)) {
      if ((val & 0xfe00) === 0xfc00) return true; // fc00::/7 Unique Local (private)
      if ((val & 0xffc0) === 0xfe80) return true; // fe80::/10 Link-Local
      if ((val & 0xffc0) === 0xfec0) return true; // fec0::/10 deprecated Site-Local
      if ((val & 0xff00) === 0xff00) return true; // ff00::/8 Multicast
    }
  }
  return false;
}

/**
 * Validates a Custom MCP / HTTPS Tool Endpoint URL with strict SSRF protection.
 * - Allows: public `https://` hosts and local loopback (`http://localhost`, `http://127.0.0.1`,
 *   `http://[::1]`, or `https://` equivalents).
 * - Rejects: `javascript:`, `data:`, `file:`, non-local `http://`, embedded URL credentials,
 *   private RFC 1918 networks, `0.0.0.0`, link-local / cloud metadata IPs (`169.254.169.254`),
 *   IPv4-mapped IPv6 bypasses, and internal/metadata hostnames.
 */
export function validateConnectorEndpoint(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return { ok: false, valid: false, error: 'Endpoint URL must be a string.' };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    return { ok: false, valid: false, error: 'Endpoint URL must be non-empty and <= 2048 characters.' };
  }
  if (/[\u0000-\u0020\u007F]/.test(trimmed)) {
    return { ok: false, valid: false, error: 'Endpoint URL must not contain whitespace or control characters.' };
  }

  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(trimmed);
  if (!schemeMatch) {
    return { ok: false, valid: false, error: 'Endpoint URL must start with https:// (or http://localhost).' };
  }
  const rawScheme = schemeMatch[1].toLowerCase();
  if (rawScheme !== 'https' && rawScheme !== 'http') {
    return {
      ok: false,
      valid: false,
      error: `Blocked URL scheme "${rawScheme}:". Only https:// or http://localhost endpoints are allowed.`,
    };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, valid: false, error: 'Malformed endpoint URL.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, valid: false, error: 'Only https:// or http://localhost endpoints are allowed.' };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      valid: false,
      error: 'Embedded credentials in endpoint URLs are forbidden; store tokens in Quantum Vault instead.',
    };
  }

  const rawHost = parsed.hostname.toLowerCase();
  const hostNoTrailingDot = rawHost.endsWith('.') ? rawHost.slice(0, -1) : rawHost;
  const unwrappedHost =
    hostNoTrailingDot.startsWith('[') && hostNoTrailingDot.endsWith(']')
      ? hostNoTrailingDot.slice(1, -1)
      : hostNoTrailingDot;

  if (!unwrappedHost) {
    return { ok: false, valid: false, error: 'Endpoint URL is missing a hostname.' };
  }

  const isLocalhost =
    unwrappedHost === 'localhost' || unwrappedHost === '127.0.0.1' || unwrappedHost === '::1';

  if (parsed.protocol === 'http:' && !isLocalhost) {
    return {
      ok: false,
      valid: false,
      error:
        'Plain http:// is only allowed for localhost or 127.0.0.1. Use https:// for remote endpoints.',
    };
  }

  if (
    BLOCKED_METADATA_HOSTS.has(unwrappedHost) ||
    unwrappedHost.endsWith('.internal') ||
    unwrappedHost.endsWith('.local') ||
    unwrappedHost.endsWith('.localhost')
  ) {
    return {
      ok: false,
      valid: false,
      error: `Blocked internal or cloud-metadata host "${unwrappedHost}".`,
    };
  }

  const ipv4Octets = parseIpv4Octets(unwrappedHost);
  if (ipv4Octets) {
    if (isBlockedIpv4(ipv4Octets, { allowExactLoopback: true })) {
      return {
        ok: false,
        valid: false,
        error: `Blocked private, reserved, or metadata IPv4 address "${unwrappedHost}".`,
      };
    }
  } else if (unwrappedHost.includes(':')) {
    if (isBlockedIpv6(unwrappedHost, { allowLoopback: true })) {
      return {
        ok: false,
        valid: false,
        error: `Blocked private, reserved, or metadata IPv6 address "${unwrappedHost}".`,
      };
    }
  } else if (!isLocalhost) {
    // Public domain name checks
    if (!unwrappedHost.includes('.') || unwrappedHost.includes('..')) {
      return {
        ok: false,
        valid: false,
        error: 'Remote endpoint hostname must be a valid fully qualified public domain.',
      };
    }
    if (/(?:^|\.)169\.254\.169\.254(?:\.|$)/.test(unwrappedHost)) {
      return {
        ok: false,
        valid: false,
        error: 'Blocked cloud-metadata IP embedded in domain name.',
      };
    }
  }

  return {
    ok: true,
    valid: true,
    url: parsed.href,
    normalizedUrl: parsed.href,
    protocol: parsed.protocol,
    hostname: parsed.hostname,
    isLocalhost,
  };
}

/* -------------------------------------------------------------------------- */
/* 5. Live GitHub Fine-Grained PAT Connection Tester                          */
/* -------------------------------------------------------------------------- */

function createAbortTimeout(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(ms), cleanup: () => {} };
  }
  if (typeof AbortController !== 'undefined') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    return { signal: controller.signal, cleanup: () => clearTimeout(timer) };
  }
  return { signal: undefined, cleanup: () => {} };
}

/**
 * Verifies a GitHub Personal Access Token by calling `GET https://api.github.com/user`
 * with `Authorization: Bearer <token>`. Never logs or echoes the token.
 *
 * @param {string} token
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<{ ok: true, login: string, name: string, publicRepos: number, profileUrl: string, scopes: string | null } | { ok: false, error: string, status?: number }>}
 */
export async function testGitHubConnector(token, fetchImpl = globalThis.fetch) {
  if (typeof token !== 'string' || !token.trim()) {
    return { ok: false, error: 'Enter a GitHub Personal Access Token before testing.' };
  }

  const cleanToken = token.trim();
  if (/[\s\u0000-\u001F\u007F]/.test(cleanToken)) {
    return { ok: false, error: 'GitHub token contains invalid whitespace or control characters.' };
  }

  if (typeof fetchImpl !== 'function') {
    return { ok: false, error: 'Fetch API is unavailable in this runtime.' };
  }

  const { signal, cleanup } = createAbortTimeout(DEFAULT_GITHUB_TIMEOUT_MS);
  try {
    const response = await fetchImpl(GITHUB_USER_ENDPOINT, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cleanToken}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      ...(signal ? { signal } : {}),
    });

    if (!response || typeof response.ok !== 'boolean') {
      return { ok: false, error: 'Unexpected empty response from GitHub API.' };
    }

    if (!response.ok) {
      if (response.status === 401) {
        return {
          ok: false,
          status: 401,
          error:
            'GitHub rejected this token (401 Unauthorized). Verify the token is active and copied completely.',
        };
      }
      if (response.status === 403) {
        return {
          ok: false,
          status: 403,
          error: 'GitHub denied access or rate-limited this token (403 Forbidden).',
        };
      }
      return {
        ok: false,
        status: response.status,
        error: `GitHub API returned HTTP ${response.status}.`,
      };
    }

    const data = await response.json();
    if (!data || typeof data.login !== 'string' || !data.login.trim()) {
      return { ok: false, error: 'GitHub response did not include an authenticated user login.' };
    }

    const login = data.login.trim();
    const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : login;
    const publicRepos = Number.isFinite(Number(data.public_repos)) ? Number(data.public_repos) : 0;
    const profileUrl =
      typeof data.html_url === 'string' && data.html_url.startsWith('https://github.com/')
        ? data.html_url
        : `https://github.com/${encodeURIComponent(login)}`;
    const scopes =
      response.headers && typeof response.headers.get === 'function'
        ? response.headers.get('x-oauth-scopes') || null
        : null;

    return {
      ok: true,
      login,
      name,
      publicRepos,
      profileUrl,
      scopes,
    };
  } catch (err) {
    if (err && (err.name === 'AbortError' || err.name === 'TimeoutError')) {
      return { ok: false, error: 'GitHub connection test timed out after 10 seconds.' };
    }
    return {
      ok: false,
      error: 'Could not reach https://api.github.com. Check network connectivity and try again.',
    };
  } finally {
    cleanup();
  }
}
