/**
 * Freedom AI — Lightweight Public Web Search Helper (Wikipedia REST API).
 *
 * Uses Wikipedia's CORS-friendly REST search endpoint strictly when the user
 * explicitly enables web search. Strips HTML tags safely without DOM innerHTML
 * and degrades cleanly to [] when offline or on error/timeout.
 */

const WIKI_SEARCH_URL = 'https://en.wikipedia.org/w/rest.php/v1/search/page';
const WIKI_PAGE_BASE = 'https://en.wikipedia.org/wiki/';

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

function buildWikiUrl(key, title) {
  const slug = String(key || title || '').trim().replace(/ /g, '_');
  if (!slug) return '';
  return WIKI_PAGE_BASE + slug.split('/').map((part) => encodeURIComponent(part)).join('/');
}

/**
 * Fetches live plain-text summaries from Wikipedia's CORS-friendly REST Search API.
 * Never throws; returns [] on invalid query, timeout, HTTP error, or offline state.
 */
export async function searchPublicWeb(query, maxResults = 4) {
  const q = typeof query === 'string' ? query.trim() : '';
  if (!q) return [];

  const limit = Math.max(1, Math.min(10, Math.floor(Number(maxResults) || 4)));
  const url = `${WIKI_SEARCH_URL}?q=${encodeURIComponent(q)}&limit=${limit}`;
  const { signal, cleanup } = createTimeoutSignal(4000);

  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!resp.ok) return [];

    const data = await resp.json().catch(() => null);
    const pages = Array.isArray(data?.pages) ? data.pages : [];

    return pages
      .slice(0, limit)
      .map((page) => {
        const title = stripHtmlTags(page?.title || '');
        const snippet = stripHtmlTags(page?.excerpt || page?.description || '');
        const pageUrl = buildWikiUrl(page?.key, title);
        return {
          title,
          snippet,
          url: pageUrl,
          source: 'Wikipedia',
        };
      })
      .filter((entry) => entry.title && entry.url);
  } catch {
    return [];
  } finally {
    cleanup();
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
    'Live public web reference context (cite [n] when relevant; preserve the user\'s intent):\n' +
    lines.join('\n')
  );
}
