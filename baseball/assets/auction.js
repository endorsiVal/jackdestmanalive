// Diamond Math — fantasy baseball auction value engine (5x5 roto, z-score method).
// Pure functions: usable in the browser and in Node tests.

const H_ALIASES = {
  name: ['name', 'player', 'playername', 'player name', 'nameascii'],
  team: ['team', 'tm', 'org'],
  pos: ['pos', 'position', 'positions', 'elig', 'eligibility'],
  pa: ['pa'],
  ab: ['ab'],
  h: ['h', 'hits'],
  r: ['r', 'runs'],
  hr: ['hr', 'homeruns'],
  rbi: ['rbi'],
  sb: ['sb', 'stolenbases'],
  ip: ['ip', 'innings'],
  w: ['w', 'wins'],
  sv: ['sv', 'saves'],
  k: ['so', 'k', 'strikeouts'],
  er: ['er', 'earnedruns'],
  bb: ['bb', 'walks'],
};

/** Minimal RFC-4180-ish CSV/TSV parser. */
export function parseCSV(text) {
  const src = String(text || '').replace(/^\uFEFF/, '').trim();
  if (!src) return [];
  const firstLine = src.split(/\r?\n/, 1)[0];
  const delim = (firstLine.match(/\t/g) || []).length > (firstLine.match(/,/g) || []).length ? '\t' : ',';
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  row.push(cell); rows.push(row);
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

/** Map CSV rows to player objects. Detects pitchers by an IP column. */
export function rowsToPlayers(rows) {
  if (rows.length < 2) return { kind: null, players: [], missing: ['header + data rows'] };
  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z ]/g, ''));
  const idx = {};
  for (const [key, aliases] of Object.entries(H_ALIASES)) {
    const i = header.findIndex((h) => aliases.includes(h) || aliases.includes(h.replace(/ /g, '')));
    if (i >= 0) idx[key] = i;
  }
  const kind = idx.ip !== undefined ? 'pitchers' : 'hitters';
  const need = kind === 'pitchers' ? ['name', 'ip', 'w', 'sv', 'k', 'er', 'h', 'bb'] : ['name', 'ab', 'h', 'r', 'hr', 'rbi', 'sb'];
  const missing = need.filter((k) => idx[k] === undefined);
  if (missing.length) return { kind, players: [], missing };
  const num = (r, k) => {
    if (idx[k] === undefined) return 0;
    const v = parseFloat(String(r[idx[k]] ?? '').replace(/[^0-9.\-]/g, ''));
    return Number.isFinite(v) ? v : 0;
  };
  const str = (r, k) => (idx[k] === undefined ? '' : String(r[idx[k]] ?? '').trim());
  const players = rows.slice(1).map((r) => {
    const p = { name: str(r, 'name'), team: str(r, 'team'), pos: str(r, 'pos') };
    for (const k of need) if (k !== 'name') p[k] = num(r, k);
    if (kind === 'hitters') p.pa = num(r, 'pa');
    return p;
  }).filter((p) => p.name && (kind === 'pitchers' ? p.ip > 0 : p.ab > 0));
  return { kind, players, missing: [] };
}

const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const sd = (a) => {
  const m = mean(a);
  const v = a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1);
  return Math.sqrt(v) || 1;
};

export const HIT_CATS = ['r', 'hr', 'rbi', 'sb', 'avg'];
export const PIT_CATS = ['w', 'sv', 'k', 'era', 'whip'];

/**
 * Value one player group.
 * @param {object[]} players
 * @param {'hitters'|'pitchers'} kind
 * @param {number} slots   total roster slots league-wide for this group (teams × slots per team)
 * @param {number} dollars total auction dollars allocated to this group
 * @param {number} minBid
 * @param {string[]} [cats] categories to include (defaults to standard 5x5)
 */
export function valueGroup(players, kind, slots, dollars, minBid = 1, cats) {
  const list = players.map((p) => ({ ...p }));
  if (!list.length) return { players: [], replacementZ: 0, dollarsPerZ: 0 };
  const C = cats || (kind === 'hitters' ? HIT_CATS : PIT_CATS);
  const N = Math.max(1, Math.min(slots, list.length));

  // Rate stats → counting contributions vs. pool average.
  const contrib = (p, poolRates) => {
    if (kind === 'hitters') {
      p.avg = p.ab > 0 ? p.h / p.ab : 0;
      p.c_avg = p.h - p.ab * poolRates.avg;
    } else {
      p.era = p.ip > 0 ? (9 * p.er) / p.ip : 0;
      p.whip = p.ip > 0 ? (p.h + p.bb) / p.ip : 0;
      p.c_era = (p.ip * poolRates.era) / 9 - p.er;
      p.c_whip = p.ip * poolRates.whip - (p.h + p.bb);
    }
  };
  const catVal = (p, c) => (c === 'avg' || c === 'era' || c === 'whip' ? p['c_' + c] : p[c]);

  let pool = list;
  for (let iter = 0; iter < 4; iter++) {
    const rates = kind === 'hitters'
      ? { avg: pool.reduce((s, p) => s + p.h, 0) / Math.max(1, pool.reduce((s, p) => s + p.ab, 0)) }
      : (() => {
        const ip = Math.max(1, pool.reduce((s, p) => s + p.ip, 0));
        return { era: (9 * pool.reduce((s, p) => s + p.er, 0)) / ip, whip: pool.reduce((s, p) => s + p.h + p.bb, 0) / ip };
      })();
    list.forEach((p) => contrib(p, rates));
    const stats = Object.fromEntries(C.map((c) => {
      const vals = pool.map((p) => catVal(p, c));
      return [c, { m: mean(vals), s: sd(vals) }];
    }));
    list.forEach((p) => {
      p.z = {};
      p.zTotal = 0;
      for (const c of C) {
        const z = (catVal(p, c) - stats[c].m) / stats[c].s;
        p.z[c] = z;
        p.zTotal += z;
      }
    });
    list.sort((a, b) => b.zTotal - a.zTotal);
    pool = list.slice(0, N);
  }

  const replacementZ = list[N] ? list[N].zTotal : list[N - 1].zTotal;
  const surplus = pool.reduce((s, p) => s + (p.zTotal - replacementZ), 0);
  const spendable = Math.max(0, dollars - N * minBid);
  const dollarsPerZ = surplus > 0 ? spendable / surplus : 0;
  list.forEach((p, i) => {
    p.rank = i + 1;
    p.value = minBid + (p.zTotal - replacementZ) * dollarsPerZ;
    p.drafted = i < N;
  });
  return { players: list, replacementZ, dollarsPerZ };
}

/** Full-league valuation. */
export function valueLeague({ hitters = [], pitchers = [], teams = 12, budget = 260, hitSlots = 14, pitSlots = 9, hitShare = 0.67, minBid = 1 }) {
  const total = teams * budget;
  const h = valueGroup(hitters, 'hitters', teams * hitSlots, total * hitShare, minBid);
  const p = valueGroup(pitchers, 'pitchers', teams * pitSlots, total * (1 - hitShare), minBid);
  return { hitters: h, pitchers: p, total };
}

/** Seeded PRNG (mulberry32) for reproducible demo data. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TEAMS = ['ARI', 'ATL', 'BAL', 'BOS', 'CHC', 'CWS', 'CIN', 'CLE', 'COL', 'DET', 'HOU', 'KC', 'LAA', 'LAD', 'MIA', 'MIL', 'MIN', 'NYM', 'NYY', 'ATH', 'PHI', 'PIT', 'SD', 'SF', 'SEA', 'STL', 'TB', 'TEX', 'TOR', 'WSH'];

/** Fictional demo projections — clearly labeled, not real players. */
export function demoData(seed = 2027) {
  const r = rng(seed);
  const gauss = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const pick = (a) => a[Math.floor(r() * a.length)];
  const hitters = [];
  for (let i = 1; i <= 320; i++) {
    const tier = Math.max(0, 1 - i / 320);
    const pa = Math.round(260 + 400 * tier + 40 * gauss());
    const ab = Math.round(pa * (0.88 + 0.02 * gauss()));
    const avg = Math.min(0.33, Math.max(0.205, 0.246 + 0.03 * tier + 0.018 * gauss()));
    const power = Math.max(0.005, 0.03 + 0.02 * tier + 0.012 * gauss());
    const speed = Math.max(0, 0.02 + 0.025 * gauss() + 0.01 * tier);
    const hr = Math.max(0, Math.round(ab * power));
    hitters.push({
      name: `Demo Hitter ${String(i).padStart(3, '0')}`,
      team: pick(TEAMS),
      pos: pick(['C', '1B', '2B', '3B', 'SS', 'OF', 'OF', 'OF', 'DH', '2B/SS', '1B/OF']),
      pa, ab,
      h: Math.round(ab * avg),
      r: Math.max(5, Math.round(pa * (0.115 + 0.03 * tier + 0.012 * gauss()))),
      hr,
      rbi: Math.max(5, Math.round(pa * 0.1 + hr * 0.9 + 6 * gauss())),
      sb: Math.max(0, Math.round(pa * speed)),
    });
  }
  const pitchers = [];
  for (let i = 1; i <= 260; i++) {
    const sp = r() < 0.6;
    const tier = Math.max(0, 1 - i / 260);
    const ip = sp ? Math.round(90 + 100 * tier + 15 * gauss()) : Math.round(45 + 25 * tier + 6 * gauss());
    const era = Math.max(2.2, 4.4 - 1.3 * tier + 0.45 * gauss());
    const whip = Math.max(0.88, 1.32 - 0.25 * tier + 0.08 * gauss());
    const k9 = Math.max(5.5, 8.2 + 2.4 * tier + 1.1 * gauss());
    const bbShare = 0.27 + 0.04 * gauss();
    const baserunners = whip * ip;
    pitchers.push({
      name: `Demo Pitcher ${String(i).padStart(3, '0')}`,
      team: pick(TEAMS),
      pos: sp ? 'SP' : 'RP',
      ip,
      w: Math.max(0, Math.round(sp ? ip / 15 + 2 * gauss() : 3 + 1.5 * gauss())),
      sv: sp ? 0 : Math.max(0, Math.round(r() < 0.25 + 0.4 * tier ? 18 + 14 * tier + 6 * gauss() : 2 * r())),
      k: Math.round((k9 * ip) / 9),
      er: Math.round((era * ip) / 9),
      h: Math.round(baserunners * (1 - bbShare)),
      bb: Math.round(baserunners * bbShare),
    });
  }
  return { hitters, pitchers };
}

export function toCSV(players, cols) {
  const esc = (v) => {
    const s = v === undefined || v === null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.map((c) => c.label).join(','), ...players.map((p) => cols.map((c) => esc(c.get(p))).join(','))].join('\n');
}
