/**
 * Freedom AI — Multi-Source Public Web Search & Verified Merchant/Biller Links.
 *
 * Queries CORS-friendly public endpoints (Wikipedia REST API, DuckDuckGo Instant
 * Answer API, and Hacker News Algolia Search API) in parallel with short timeouts
 * and per-source isolation so offline or blocked networks degrade cleanly to [].
 *
 * Also exports strictly safe, curated `https://` link builders for verified US
 * retailers and official US billing portals (never shorteners or guessed domains).
 */

const WIKI_SEARCH_URL = 'https://en.wikipedia.org/w/rest.php/v1/search/page';
const WIKI_PAGE_BASE = 'https://en.wikipedia.org/wiki/';
const DDG_API_URL = 'https://api.duckduckgo.com/';
const HN_ALGOLIA_URL = 'https://hn.algolia.com/api/v1/search';

const SOURCE_TIMEOUT_MS = 3500;

function createTimeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(ms), cleanup: () => {} };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
  };
}

function stripHtmlTags(raw) {
  if (!raw) return '';
  let text = String(raw).replace(/<[^>]*>/g, ' ');
  text = text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/gi, '&');
  // Strip once more in case HTML entities expanded into tag brackets.
  text = text.replace(/<[^>]*>/g, '');
  return text.replace(/\s+/g, ' ').trim();
}

function sanitizeHttpUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.href;
  } catch {
    return '';
  }
}

function buildWikiUrl(key, title) {
  const slug = String(key || title || '').trim().replace(/ /g, '_');
  if (!slug) return '';
  return WIKI_PAGE_BASE + slug.split('/').map((part) => encodeURIComponent(part)).join('/');
}

async function fetchJsonWithTimeout(url, timeoutMs = SOURCE_TIMEOUT_MS) {
  if (typeof fetch !== 'function') return null;
  const { signal, cleanup } = createTimeoutSignal(timeoutMs);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!resp || !resp.ok) return null;
    return await resp.json().catch(() => null);
  } catch {
    return null;
  } finally {
    cleanup();
  }
}

async function searchWikipedia(q, limit) {
  const url = `${WIKI_SEARCH_URL}?q=${encodeURIComponent(q)}&limit=${limit}`;
  const data = await fetchJsonWithTimeout(url);
  const pages = Array.isArray(data?.pages) ? data.pages : [];
  return pages
    .slice(0, limit)
    .map((page) => {
      const title = stripHtmlTags(page?.title || '');
      const snippet = stripHtmlTags(page?.excerpt || page?.description || '');
      const pageUrl = sanitizeHttpUrl(buildWikiUrl(page?.key, title));
      return {
        title,
        snippet,
        url: pageUrl,
        source: 'Wikipedia',
      };
    })
    .filter((entry) => entry.title && entry.url);
}

function collectDdgTopics(rawTopics, out, maxItems) {
  if (!Array.isArray(rawTopics) || out.length >= maxItems) return;
  for (const item of rawTopics) {
    if (out.length >= maxItems) break;
    if (!item || typeof item !== 'object') continue;
    if (Array.isArray(item.Topics)) {
      collectDdgTopics(item.Topics, out, maxItems);
      continue;
    }
    const text = stripHtmlTags(item.Text || '');
    const href = sanitizeHttpUrl(item.FirstURL || '');
    if (!text || !href) continue;
    const dashIdx = text.indexOf(' - ');
    const title = dashIdx > 0 ? text.slice(0, dashIdx).trim() : text.slice(0, 72);
    const snippet = dashIdx > 0 ? text.slice(dashIdx + 3).trim() : text;
    out.push({
      title,
      snippet,
      url: href,
      source: 'DuckDuckGo',
    });
  }
}

async function searchDuckDuckGo(q, limit) {
  const url = `${DDG_API_URL}?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_redirect=1`;
  const data = await fetchJsonWithTimeout(url);
  if (!data || typeof data !== 'object') return [];

  const results = [];
  const abstractText = stripHtmlTags(data.AbstractText || data.Answer || '');
  const abstractUrl = sanitizeHttpUrl(data.AbstractURL || '');
  const heading = stripHtmlTags(data.Heading || q);
  if (abstractText && abstractUrl) {
    results.push({
      title: heading || q,
      snippet: abstractText,
      url: abstractUrl,
      source: data.AbstractSource ? `DuckDuckGo (${stripHtmlTags(data.AbstractSource)})` : 'DuckDuckGo',
    });
  }

  collectDdgTopics(data.RelatedTopics, results, Math.max(2, limit));
  return results.slice(0, limit);
}

async function searchHackerNews(q, limit) {
  const hitsPerPage = Math.max(1, Math.min(5, Math.min(3, limit)));
  const url = `${HN_ALGOLIA_URL}?query=${encodeURIComponent(q)}&hitsPerPage=${hitsPerPage}`;
  const data = await fetchJsonWithTimeout(url);
  const hits = Array.isArray(data?.hits) ? data.hits : [];
  return hits
    .slice(0, hitsPerPage)
    .map((hit) => {
      const title = stripHtmlTags(hit?.title || hit?.story_title || '');
      const fallbackHnUrl = hit?.objectID
        ? `https://news.ycombinator.com/item?id=${encodeURIComponent(String(hit.objectID))}`
        : '';
      const entryUrl = sanitizeHttpUrl(hit?.url || hit?.story_url || fallbackHnUrl);
      const rawBody = stripHtmlTags(hit?.story_text || hit?.comment_text || '');
      const metaParts = [];
      if (Number.isFinite(hit?.points)) metaParts.push(`${hit.points} pts`);
      if (Number.isFinite(hit?.num_comments)) metaParts.push(`${hit.num_comments} comments`);
      const metaStr = metaParts.length ? `Hacker News discussion (${metaParts.join(', ')})` : 'Hacker News discussion';
      const snippet = rawBody ? rawBody.slice(0, 200) : metaStr;
      return {
        title,
        snippet,
        url: entryUrl,
        source: 'Hacker News',
      };
    })
    .filter((entry) => entry.title && entry.url);
}

/**
 * Fetches live plain-text summaries in parallel from Wikipedia REST API,
 * DuckDuckGo Instant Answer API, and Hacker News Algolia Search API.
 * Never throws; returns [] on invalid query, timeout, HTTP error, or offline state.
 */
export async function searchPublicWeb(query, maxResults = 4) {
  const q = typeof query === 'string' ? query.trim() : '';
  if (!q) return [];

  const limit = Math.max(1, Math.min(10, Math.floor(Number(maxResults) || 4)));

  try {
    const settled = await Promise.allSettled([
      searchWikipedia(q, limit),
      searchDuckDuckGo(q, limit),
      searchHackerNews(q, Math.min(3, limit)),
    ]);

    const buckets = settled.map((res) => (res.status === 'fulfilled' && Array.isArray(res.value) ? res.value : []));
    const [wikiHits, ddgHits, hnHits] = buckets;

    // Interleave across sources (Wikipedia -> DuckDuckGo -> Hacker News) while deduplicating by URL.
    const merged = [];
    const seenUrls = new Set();
    const seenTitles = new Set();
    const maxLen = Math.max(wikiHits.length, ddgHits.length, hnHits.length);

    const pushIfFresh = (item) => {
      if (!item || !item.title || !item.url || merged.length >= limit) return;
      const normUrl = item.url.toLowerCase().replace(/\/+$/, '');
      const normTitle = item.title.toLowerCase();
      if (seenUrls.has(normUrl) || seenTitles.has(normTitle)) return;
      seenUrls.add(normUrl);
      seenTitles.add(normTitle);
      merged.push(item);
    };

    for (let i = 0; i < maxLen && merged.length < limit; i++) {
      if (i < wikiHits.length) pushIfFresh(wikiHits[i]);
      if (i < ddgHits.length) pushIfFresh(ddgHits[i]);
      if (i < hnHits.length) pushIfFresh(hnHits[i]);
    }

    return merged.slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * Formats search results into a numbered reference block suitable for prepending
 * to a local or cloud prompt without altering the user's request.
 */
export function formatWebContextPrompt(results) {
  if (!Array.isArray(results) || results.length === 0) return '';

  const lines = results
    .filter((item) => item && (item.title || item.snippet))
    .map((item, idx) => {
      const title = stripHtmlTags(item.title || 'Source');
      const snippet = stripHtmlTags(item.snippet || '');
      const url = typeof item.url === 'string' ? item.url.trim() : '';
      const body = snippet ? `${title} — ${snippet}` : title;
      return url ? `[${idx + 1}] ${body} (${url})` : `[${idx + 1}] ${body}`;
    });

  if (lines.length === 0) return '';

  return (
    "Live public web reference context (cite [n] when relevant; preserve the user's intent):\n" +
    lines.join('\n')
  );
}

// ============================================================================
// Verified US Retailer & Official Billing Portal Link Builders (Safe https://)
// ============================================================================

const VERIFIED_RETAILERS = Object.freeze([
  Object.freeze({
    id: 'amazon',
    merchant: 'Amazon',
    domain: 'www.amazon.com',
    buildUrl: (encoded, cap) =>
      cap
        ? `https://www.amazon.com/s?k=${encoded}&rh=p_36%3A-${Math.round(cap * 100)}`
        : `https://www.amazon.com/s?k=${encoded}`,
    supportsPriceFilter: true,
  }),
  Object.freeze({
    id: 'target',
    merchant: 'Target',
    domain: 'www.target.com',
    buildUrl: (encoded, cap) =>
      cap
        ? `https://www.target.com/s?searchTerm=${encoded}&maxPrice=${Math.round(cap)}`
        : `https://www.target.com/s?searchTerm=${encoded}`,
    supportsPriceFilter: true,
  }),
  Object.freeze({
    id: 'walmart',
    merchant: 'Walmart',
    domain: 'www.walmart.com',
    buildUrl: (encoded, cap) =>
      cap
        ? `https://www.walmart.com/search?q=${encoded}&max_price=${Math.round(cap)}`
        : `https://www.walmart.com/search?q=${encoded}`,
    supportsPriceFilter: true,
  }),
  Object.freeze({
    id: 'bestbuy',
    merchant: 'Best Buy',
    domain: 'www.bestbuy.com',
    buildUrl: (encoded) => `https://www.bestbuy.com/site/searchpage.jsp?st=${encoded}`,
    supportsPriceFilter: false,
  }),
  Object.freeze({
    id: 'google-shopping',
    merchant: 'Google Shopping',
    domain: 'www.google.com',
    buildUrl: (encoded, cap) =>
      cap
        ? `https://www.google.com/search?tbm=shop&q=${encoded}&tbs=mr:1,price:1,ppr_max:${Math.round(cap)}`
        : `https://www.google.com/search?tbm=shop&q=${encoded}`,
    supportsPriceFilter: true,
  }),
]);

/**
 * Builds strictly safe `https://` direct purchase/comparison search links across
 * trusted US retailers (`Amazon`, `Target`, `Walmart`, `Best Buy`, `Google Shopping`).
 *
 * @param {string} query
 * @param {{ maxPriceUsd?: number | null }} [options]
 * @returns {Array<{ id: string, merchant: string, name: string, domain: string, url: string, verified: true, priceFilterApplied: boolean, maxPriceUsd: number | null }>}
 */
export function buildVerifiedMerchantLinks(query, { maxPriceUsd = null } = {}) {
  const cleanQuery = stripHtmlTags(typeof query === 'string' ? query : '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  if (!cleanQuery) return [];

  const parsedCap = Number(maxPriceUsd);
  const cap = Number.isFinite(parsedCap) && parsedCap > 0 ? Math.min(100000, Math.round(parsedCap * 100) / 100) : null;
  const encoded = encodeURIComponent(cleanQuery);

  return VERIFIED_RETAILERS.map((r) => {
    const url = r.buildUrl(encoded, cap);
    return {
      id: r.id,
      merchant: r.merchant,
      name: r.merchant,
      domain: r.domain,
      url,
      verified: true,
      priceFilterApplied: Boolean(cap && r.supportsPriceFilter),
      maxPriceUsd: cap,
    };
  });
}

export const OFFICIAL_BILL_PORTALS = Object.freeze([
  Object.freeze({
    id: 'capital-one',
    name: 'Capital One',
    aliases: Object.freeze(['capital one', 'capitalone', 'cap one']),
    category: 'credit-bank',
    domain: 'www.capitalone.com',
    url: 'https://www.capitalone.com/',
    core: true,
    note: 'Official Capital One sign-in & card bill pay.',
  }),
  Object.freeze({
    id: 'vanguard',
    name: 'Vanguard',
    aliases: Object.freeze(['vanguard', 'vanguard investor']),
    category: 'investing',
    domain: 'investor.vanguard.com',
    url: 'https://investor.vanguard.com/',
    core: true,
    note: 'Official Vanguard personal investor portal.',
  }),
  Object.freeze({
    id: 'chase',
    name: 'Chase',
    aliases: Object.freeze(['chase', 'jpmorgan chase', 'chase bank', 'chase card']),
    category: 'credit-bank',
    domain: 'www.chase.com',
    url: 'https://www.chase.com/',
    core: true,
    note: 'Official Chase banking & credit card bill pay.',
  }),
  Object.freeze({
    id: 'comcast-xfinity',
    name: 'Comcast / Xfinity',
    aliases: Object.freeze(['comcast', 'xfinity', 'comcast xfinity', 'comcast / xfinity']),
    category: 'internet-cable',
    domain: 'www.xfinity.com',
    url: 'https://www.xfinity.com/bill-pay',
    core: true,
    note: 'Official Xfinity billing & payment center.',
  }),
  Object.freeze({
    id: 'att',
    name: 'AT&T',
    aliases: Object.freeze(['at&t', 'att', 'at and t']),
    category: 'telecom',
    domain: 'www.att.com',
    url: 'https://www.att.com/my/',
    core: true,
    note: 'Official myAT&T wireless & internet billing portal.',
  }),
  Object.freeze({
    id: 'verizon',
    name: 'Verizon',
    aliases: Object.freeze(['verizon', 'verizon wireless', 'verizon fios']),
    category: 'telecom',
    domain: 'www.verizon.com',
    url: 'https://www.verizon.com/signin',
    core: true,
    note: 'Official Verizon wireless & Fios sign-in.',
  }),
  Object.freeze({
    id: 'spectrum',
    name: 'Spectrum',
    aliases: Object.freeze(['spectrum', 'charter spectrum', 'charter']),
    category: 'internet-cable',
    domain: 'www.spectrum.net',
    url: 'https://www.spectrum.net/',
    core: true,
    note: 'Official Spectrum account & bill pay.',
  }),
  Object.freeze({
    id: 't-mobile',
    name: 'T-Mobile',
    aliases: Object.freeze(['t-mobile', 'tmobile', 't mobile']),
    category: 'telecom',
    domain: 'www.t-mobile.com',
    url: 'https://www.t-mobile.com/signin',
    core: true,
    note: 'Official T-Mobile account & billing login.',
  }),
  Object.freeze({
    id: 'state-farm',
    name: 'State Farm',
    aliases: Object.freeze(['state farm', 'statefarm']),
    category: 'insurance',
    domain: 'www.statefarm.com',
    url: 'https://www.statefarm.com/',
    core: true,
    note: 'Official State Farm policy & bill pay portal.',
  }),
  Object.freeze({
    id: 'geico',
    name: 'GEICO',
    aliases: Object.freeze(['geico']),
    category: 'insurance',
    domain: 'www.geico.com',
    url: 'https://www.geico.com/',
    core: true,
    note: 'Official GEICO insurance billing portal.',
  }),
  Object.freeze({
    id: 'irs-direct-pay',
    name: 'IRS Direct Pay',
    aliases: Object.freeze(['irs', 'irs direct pay', 'direct pay', 'federal tax', 'federal taxes']),
    category: 'government-tax',
    domain: 'www.irs.gov',
    url: 'https://www.irs.gov/payments/direct-pay',
    core: true,
    note: 'Official US IRS Direct Pay (.gov) — zero processing fees from checking/savings.',
  }),
  Object.freeze({
    id: 'amex',
    name: 'American Express',
    aliases: Object.freeze(['american express', 'amex']),
    category: 'credit-bank',
    domain: 'www.americanexpress.com',
    url: 'https://www.americanexpress.com/',
    core: false,
    note: 'Official American Express card account login.',
  }),
  Object.freeze({
    id: 'bank-of-america',
    name: 'Bank of America',
    aliases: Object.freeze(['bank of america', 'bofa']),
    category: 'credit-bank',
    domain: 'www.bankofamerica.com',
    url: 'https://www.bankofamerica.com/',
    core: false,
    note: 'Official Bank of America online banking.',
  }),
  Object.freeze({
    id: 'wells-fargo',
    name: 'Wells Fargo',
    aliases: Object.freeze(['wells fargo', 'wellsfargo']),
    category: 'credit-bank',
    domain: 'www.wellsfargo.com',
    url: 'https://www.wellsfargo.com/',
    core: false,
    note: 'Official Wells Fargo online banking.',
  }),
  Object.freeze({
    id: 'citi',
    name: 'Citi',
    aliases: Object.freeze(['citi', 'citibank', 'citi card']),
    category: 'credit-bank',
    domain: 'www.citi.com',
    url: 'https://www.citi.com/',
    core: false,
    note: 'Official Citi credit & banking login.',
  }),
  Object.freeze({
    id: 'discover',
    name: 'Discover',
    aliases: Object.freeze(['discover', 'discover card']),
    category: 'credit-bank',
    domain: 'www.discover.com',
    url: 'https://www.discover.com/',
    core: false,
    note: 'Official Discover card & bank portal.',
  }),
  Object.freeze({
    id: 'progressive',
    name: 'Progressive',
    aliases: Object.freeze(['progressive', 'progressive insurance']),
    category: 'insurance',
    domain: 'www.progressive.com',
    url: 'https://www.progressive.com/',
    core: false,
    note: 'Official Progressive insurance account login.',
  }),
  Object.freeze({
    id: 'netflix',
    name: 'Netflix',
    aliases: Object.freeze(['netflix']),
    category: 'subscription',
    domain: 'www.netflix.com',
    url: 'https://www.netflix.com/account',
    core: false,
    note: 'Official Netflix account & membership cancellation page.',
  }),
  Object.freeze({
    id: 'spotify',
    name: 'Spotify',
    aliases: Object.freeze(['spotify']),
    category: 'subscription',
    domain: 'www.spotify.com',
    url: 'https://www.spotify.com/account/overview/',
    core: false,
    note: 'Official Spotify subscription management page.',
  }),
  Object.freeze({
    id: 'apple',
    name: 'Apple Subscriptions',
    aliases: Object.freeze(['apple', 'icloud', 'apple one', 'apple tv', 'apple music']),
    category: 'subscription',
    domain: 'account.apple.com',
    url: 'https://account.apple.com/',
    core: false,
    note: 'Official Apple Account & subscriptions portal.',
  }),
  Object.freeze({
    id: 'amazon-prime',
    name: 'Amazon Prime',
    aliases: Object.freeze(['amazon prime', 'prime video']),
    category: 'subscription',
    domain: 'www.amazon.com',
    url: 'https://www.amazon.com/mc',
    core: false,
    note: 'Official Amazon Prime membership management.',
  }),
]);

function normalizeBillerKey(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9&\s-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchOfficialPortal(rawName) {
  const norm = normalizeBillerKey(rawName);
  if (!norm) return null;
  for (const portal of OFFICIAL_BILL_PORTALS) {
    for (const alias of portal.aliases) {
      if (norm === alias || norm.includes(alias) || (norm.length >= 4 && alias.includes(norm))) {
        return portal;
      }
    }
  }
  return null;
}

/**
 * Maps common US biller names to their verified official `https://` billing/login
 * domains (never phishing domains, shorteners, or guessed URLs).
 * When called with an empty array, returns the 11 core verified US biller portals.
 *
 * @param {string[] | string} [merchantNames]
 * @returns {Array<{ id: string, name: string, matchedQuery: string, category: string, domain: string, url: string, verified: true, note: string }>}
 */
export function buildOfficialBillPortalLinks(merchantNames = []) {
  const inputList = Array.isArray(merchantNames)
    ? merchantNames
    : typeof merchantNames === 'string' && merchantNames.trim()
      ? [merchantNames]
      : [];

  if (inputList.length === 0) {
    return OFFICIAL_BILL_PORTALS.filter((p) => p.core).map((p) => ({
      id: p.id,
      name: p.name,
      matchedQuery: p.name,
      category: p.category,
      domain: p.domain,
      url: p.url,
      verified: true,
      note: p.note,
    }));
  }

  const out = [];
  const seen = new Set();
  for (const raw of inputList) {
    if (typeof raw !== 'string') continue;
    const match = matchOfficialPortal(raw);
    if (!match || seen.has(match.id)) continue;
    seen.add(match.id);
    out.push({
      id: match.id,
      name: match.name,
      matchedQuery: raw.trim(),
      category: match.category,
      domain: match.domain,
      url: match.url,
      verified: true,
      note: match.note,
    });
  }
  return out;
}

