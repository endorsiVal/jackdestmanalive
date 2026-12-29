/**
 * LIFE — Shareable Accomplishment Stats Card, Embed Link & Incoming Challenge Banner
 *
 * Zero-backend static share system for https://jackdestmanalive.com/life/:
 *  - Encodes player stats cleanly into a shareable & embeddable URL
 *    (?shared=1&t=<sec>&d=<um>&e=<essence>&a=<cry|shit|piss>)
 *  - Generates a high-resolution 1200×630 PNG Accomplishment Stats Card via Canvas 2D
 *  - Builds a copyable HTML <iframe> embed snippet (?embed=1&shared=1&...)
 *  - Parses incoming shared links so friends immediately see the sender's stats card
 *    over the live 3D world and can click "Play & Beat Their Run"
 */

export const ACTION_META = {
  cry: {
    past: 'Cried',
    headline: 'Shattered the Silence',
    accent: '#82f2ff',
    glow: 'rgba(130, 242, 255, 0.34)'
  },
  shit: {
    past: 'Shat',
    headline: 'Baptized the Delivery Room',
    accent: '#e8aa54',
    glow: 'rgba(232, 170, 84, 0.36)'
  },
  piss: {
    past: 'Pissed',
    headline: 'Golden Arc of Dominance',
    accent: '#ffe15e',
    glow: 'rgba(255, 225, 94, 0.38)'
  }
};

export function formatShareDuration(sec) {
  const total = Math.max(1, Math.min(3599, Math.round(Number(sec) || 1)));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function sanitizeStats(raw = {}) {
  const action = raw.action === 'shit' || raw.action === 'piss' || raw.action === 'cry'
    ? raw.action
    : 'cry';
  const timeSec = Math.max(1, Math.min(3599, Math.round(Number(raw.timeSec) || 222)));
  const distanceUm = Math.max(100, Math.min(9999, Math.round(Number(raw.distanceUm) || 480)));
  const essence = Math.max(0, Math.min(999, Math.round(Number(raw.essence) || 0)));
  const meta = ACTION_META[action];
  return {
    timeSec,
    timeLabel: formatShareDuration(timeSec),
    distanceUm,
    distanceLabel: `${distanceUm} μm`,
    essence,
    action,
    pastLabel: meta.past,
    headline: meta.headline,
    accent: meta.accent,
    glow: meta.glow
  };
}

export function buildSharePayload(rawStats) {
  const stats = sanitizeStats(rawStats);
  const loc = typeof window !== 'undefined' ? window.location : null;
  const isLocal = loc && (loc.hostname === 'localhost' || loc.hostname === '127.0.0.1');
  let base = 'https://jackdestmanalive.com/life/';
  if (isLocal) {
    const cleanPath = loc.pathname.endsWith('index.html')
      ? loc.pathname.slice(0, -'index.html'.length)
      : (loc.pathname.endsWith('/') ? loc.pathname : `${loc.pathname}/`);
    base = `${loc.origin}${cleanPath}`;
  }

  const query = `shared=1&t=${stats.timeSec}&d=${stats.distanceUm}&e=${stats.essence}&a=${stats.action}`;
  const shareUrl = `${base}?${query}`;
  const embedUrl = `${base}?embed=1&${query}`;
  const embedCode = `<iframe src="${embedUrl}" width="560" height="390" style="border:0;border-radius:20px;overflow:hidden;max-width:100%;" title="LIFE — Beginning Stats Card (${stats.pastLabel} in ${stats.timeLabel})" loading="lazy" allow="autoplay"></iframe>`;
  const shareTitle = `LIFE — I beat 200M odds in ${stats.timeLabel} & ${stats.pastLabel}!`;
  const shareText = `I beat 1-in-200,000,000 odds in LIFE · ${stats.timeLabel} · ${stats.distanceLabel} · ${stats.essence} Essence · First Act: ${stats.pastLabel}. Play & beat my beginning:`;

  return {
    stats,
    shareUrl,
    embedUrl,
    embedCode,
    shareTitle,
    shareText
  };
}

export function parseSharedStatsFromUrl(searchStr = '') {
  const params = new URLSearchParams(searchStr);
  if (params.get('shared') !== '1') return null;
  const stats = sanitizeStats({
    timeSec: params.get('t'),
    distanceUm: params.get('d'),
    essence: params.get('e'),
    action: params.get('a')
  });
  return {
    ...stats,
    isEmbed: params.get('embed') === '1'
  };
}

export function applySharedMetaTags(sharedStats) {
  if (!sharedStats || typeof document === 'undefined') return;
  const title = `LIFE — Beat 200M odds in ${sharedStats.timeLabel} · First Act: ${sharedStats.pastLabel}`;
  const desc = `Journey ${sharedStats.timeLabel} · ${sharedStats.distanceLabel} · ${sharedStats.essence} Essence · First Act: ${sharedStats.pastLabel}. Play LIFE at jackdestmanalive.com/life`;
  document.title = title;
  const setMeta = (sel, val) => {
    const el = document.querySelector(sel);
    if (el) el.setAttribute('content', val);
  };
  setMeta('meta[name="description"]', desc);
  setMeta('meta[property="og:title"]', title);
  setMeta('meta[property="og:description"]', desc);
}

/**
 * Renders a crisp 1200×630 ethereal Accomplishment Stats Card directly onto a Canvas 2D context!
 */
export function renderShareCardCanvas(canvas, rawStats) {
  const stats = sanitizeStats(rawStats);
  const W = 1200;
  const H = 630;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // 1. Deep Ethereal Twilight-to-Aurora Gradient Backdrop
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0.0, '#120a18');
  bg.addColorStop(0.45, '#1e1022');
  bg.addColorStop(1.0, '#2a1518');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Soft radiant aurora blooms
  const glow1 = ctx.createRadialGradient(W * 0.78, H * 0.22, 20, W * 0.78, H * 0.22, 460);
  glow1.addColorStop(0.0, 'rgba(255, 198, 112, 0.34)');
  glow1.addColorStop(0.45, 'rgba(242, 118, 128, 0.16)');
  glow1.addColorStop(1.0, 'rgba(20, 10, 22, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(W * 0.20, H * 0.78, 10, W * 0.20, H * 0.78, 420);
  glow2.addColorStop(0.0, stats.glow);
  glow2.addColorStop(0.55, 'rgba(94, 214, 226, 0.10)');
  glow2.addColorStop(1.0, 'rgba(18, 10, 24, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Subtle starlight bokeh motes
  for (let i = 0; i < 42; i++) {
    const seed = (i * 197.3) % 1;
    const x = ((i * 173 + 64) % (W - 80)) + 40;
    const y = ((i * 97 + 42) % (H - 80)) + 40;
    const r = 1.6 + seed * 4.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 232, 168, 0.34)' : (i % 3 === 1 ? 'rgba(126, 244, 250, 0.28)' : 'rgba(255, 178, 202, 0.24)');
    ctx.fill();
  }

  // Luminous radiant Ovum / Dawn Sun emblem in top-right corner
  const orbX = W - 188;
  const orbY = 162;
  const orbHalo = ctx.createRadialGradient(orbX, orbY, 16, orbX, orbY, 132);
  orbHalo.addColorStop(0.0, 'rgba(255, 248, 224, 0.92)');
  orbHalo.addColorStop(0.35, 'rgba(255, 198, 108, 0.45)');
  orbHalo.addColorStop(0.75, 'rgba(130, 238, 244, 0.14)');
  orbHalo.addColorStop(1.0, 'rgba(255, 180, 96, 0)');
  ctx.fillStyle = orbHalo;
  ctx.beginPath();
  ctx.arc(orbX, orbY, 132, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 242, 214, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(orbX, orbY, 74, 0, Math.PI * 2);
  ctx.stroke();

  // Outer Liquid-Glass Card Border
  const drawRoundRect = (x, y, w, h, rad) => {
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  };

  drawRoundRect(34, 34, W - 68, H - 68, 30);
  ctx.strokeStyle = 'rgba(255, 238, 212, 0.24)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header Kicker & Wordmark
  ctx.fillStyle = '#f8cb86';
  ctx.font = '600 18px Geist, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('LIFE  ·  A SIMULATION OF YOUR BEGINNING', 82, 102);

  ctx.fillStyle = '#fffbf2';
  ctx.font = '400 76px "Instrument Serif", Georgia, serif';
  ctx.fillText('Welcome to the world.', 78, 190);

  ctx.fillStyle = 'rgba(255, 244, 228, 0.86)';
  ctx.font = 'italic 400 28px "Instrument Serif", Georgia, serif';
  ctx.fillText('Against two hundred million others, I made it here.', 82, 238);

  // Vibrant First-Act Badge Pill
  const badgeText = `FIRST ACT ON EARTH  ·  ${stats.pastLabel.toUpperCase()} — ${stats.headline}`;
  ctx.font = '600 18px Geist, -apple-system, BlinkMacSystemFont, sans-serif';
  const badgeW = Math.min(W - 164, ctx.measureText(badgeText).width + 54);
  drawRoundRect(82, 268, badgeW, 46, 23);
  ctx.fillStyle = 'rgba(255, 250, 240, 0.10)';
  ctx.fill();
  ctx.strokeStyle = stats.accent;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(106, 291, 6, 0, Math.PI * 2);
  ctx.fillStyle = stats.accent;
  ctx.fill();

  ctx.fillStyle = '#fffdf6';
  ctx.fillText(badgeText, 124, 297);

  // 4-Column Frosted Glass Stats Deck
  const cardY = 346;
  const cardH = 148;
  const cardW = W - 164;
  drawRoundRect(82, cardY, cardW, cardH, 22);
  ctx.fillStyle = 'rgba(14, 9, 18, 0.56)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 240, 218, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const cols = [
    { label: 'JOURNEY TIME', value: stats.timeLabel, color: '#fffbf2' },
    { label: 'DISTANCE SWUM', value: stats.distanceLabel, color: '#fffbf2' },
    { label: 'GOLDEN ESSENCE', value: String(stats.essence), color: '#ffd984' },
    { label: 'FIRST ACT', value: stats.pastLabel, color: stats.accent }
  ];
  const colW = cardW / cols.length;
  cols.forEach((c, idx) => {
    const cx = 82 + colW * idx + colW * 0.5;
    if (idx > 0) {
      ctx.beginPath();
      ctx.moveTo(82 + colW * idx, cardY + 26);
      ctx.lineTo(82 + colW * idx, cardY + cardH - 26);
      ctx.strokeStyle = 'rgba(255, 242, 224, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 238, 212, 0.68)';
    ctx.font = '600 15px Geist, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(c.label, cx, cardY + 52);

    ctx.fillStyle = c.color;
    ctx.font = '400 44px "Instrument Serif", Georgia, serif';
    ctx.fillText(c.value, cx, cardY + 110);
  });

  // Footer Brand & Play CTA
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 244, 228, 0.74)';
  ctx.font = '500 20px Geist, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Play & beat my run  →', 82, 554);

  ctx.fillStyle = '#ffe19e';
  ctx.font = '600 22px Geist, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('jackdestmanalive.com/life', 302, 554);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255, 238, 212, 0.54)';
  ctx.font = '500 16px Geist, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('ONE IN 200,000,000', W - 82, 553);
  ctx.textAlign = 'left';

  return canvas;
}

export async function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function canvasToPngBlob(canvas) {
  return new Promise((resolve) => {
    if (!canvas || !canvas.toBlob) {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}
