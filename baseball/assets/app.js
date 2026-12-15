// Diamond Math — browser runtime (calculators, search, auction tool).
import { bySlug, fmt } from './calcs.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

function toast(msg) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 1800);
}

// ───────── Reveal on scroll ─────────
const io = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -40px 0px' })
  : null;
$$('.reveal').forEach((el) => (io ? io.observe(el) : el.classList.add('in')));

// ───────── Search / filter ─────────
const q = $('#q');
if (q) {
  const tiles = $$('.tile[data-search]');
  const run = () => {
    const term = q.value.trim().toLowerCase();
    let shown = 0;
    tiles.forEach((t) => { const hit = !term || term.split(/\s+/).every((w) => t.dataset.search.includes(w)); t.hidden = !hit; if (hit) shown++; });
    $$('[data-cat]').forEach((sec) => { sec.style.display = $$('.tile:not([hidden])', sec).length ? '' : 'none'; });
    const empty = $('#empty'); if (empty) empty.style.display = shown ? 'none' : 'block';
  };
  q.addEventListener('input', run);
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { const first = tiles.find((t) => !t.hidden); if (first) location.href = first.href; }
    if (e.key === 'Escape') { q.value = ''; run(); q.blur(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') { e.preventDefault(); q.focus(); }
  });
}

// ───────── Calculator pages ─────────
const main = $('main[data-calc]');
if (main) {
  const calc = bySlug[main.dataset.calc];
  const form = $('#calc-form');
  const inputs = calc.inputs.map((i) => ({ def: i, el: $(`#in-${i.id}`) }));
  const params = new URLSearchParams(location.search);
  inputs.forEach(({ def, el }) => { if (params.has(def.id) && params.get(def.id) !== '') el.value = params.get(def.id); });

  const pv = $('#primary-value'), pl = $('#primary-label'), rating = $('#rating'), sec = $('#secondary'), scaleRows = $$('#scale tbody tr');
  let last = pv.textContent;

  const render = () => {
    const vals = Object.fromEntries(inputs.map(({ def, el }) => [def.id, el.value === '' ? 0 : Number(el.value)]));
    let res;
    try { res = calc.compute(vals); } catch { res = [{ label: 'Result', value: NaN, fmt: 'dec2', primary: true }]; }
    const primary = res.find((r) => r.primary) || res[0];
    const text = fmt(primary.value, primary.fmt);
    pl.textContent = primary.label;
    if (text !== last) { pv.textContent = text; pv.classList.remove('tick'); void pv.offsetWidth; pv.classList.add('tick'); last = text; }
    sec.innerHTML = res.filter((r) => r !== primary).map((r) => `<div><span>${r.label}</span><b>${fmt(r.value, r.fmt)}</b></div>`).join('');
    // rating
    let idx = -1;
    if (calc.scale && Number.isFinite(primary.value)) {
      idx = calc.scale.lowerIsBetter ? calc.scale.rows.findIndex((r) => primary.value <= r[2]) : calc.scale.rows.findIndex((r) => primary.value >= r[2]);
    }
    rating.textContent = idx >= 0 ? calc.scale.rows[idx][0] : '';
    scaleRows.forEach((tr, i) => tr.classList.toggle('on', i === idx));
  };

  const syncURL = () => {
    const p = new URLSearchParams();
    let changed = false;
    inputs.forEach(({ def, el }) => { if (String(el.value) !== String(def.value)) changed = true; p.set(def.id, el.value); });
    history.replaceState(null, '', changed ? `?${p}` : location.pathname);
  };

  form.addEventListener('input', () => { render(); syncURL(); });
  $('#btn-reset').addEventListener('click', () => { inputs.forEach(({ def, el }) => (el.value = def.value)); render(); syncURL(); toast('Example restored'); });
  $('#btn-share').addEventListener('click', async () => {
    syncURL();
    try { await navigator.clipboard.writeText(location.href); toast('Link copied — share these exact numbers'); }
    catch { toast('Copy the URL from your address bar'); }
  });
  render();
}

// ───────── Auction calculator ─────────
if ($('main[data-auction]')) {
  const A = await import('./auction.js');
  const st = { tab: 'hitters', sortKey: 'value', sortDir: -1, result: null, filter: '' };
  const num = (id) => Number($(id).value) || 0;
  const money = (v) => (v < 0 ? `−$${Math.abs(v).toFixed(0)}` : `$${v.toFixed(0)}`);

  const COLS = {
    hitters: [
      { k: 'rank', label: '#', get: (p) => p.rank },
      { k: 'name', label: 'Player', l: true, get: (p) => p.name },
      { k: 'team', label: 'Team', l: true, get: (p) => p.team },
      { k: 'pos', label: 'Pos', l: true, get: (p) => p.pos },
      { k: 'ab', label: 'AB', get: (p) => p.ab },
      { k: 'r', label: 'R', get: (p) => p.r },
      { k: 'hr', label: 'HR', get: (p) => p.hr },
      { k: 'rbi', label: 'RBI', get: (p) => p.rbi },
      { k: 'sb', label: 'SB', get: (p) => p.sb },
      { k: 'avg', label: 'AVG', get: (p) => fmt(p.avg, 'avg'), sort: (p) => p.avg },
      { k: 'zTotal', label: 'Z', get: (p) => p.zTotal.toFixed(1), sort: (p) => p.zTotal },
      { k: 'value', label: 'Value', get: (p) => money(p.value), sort: (p) => p.value, money: true },
    ],
    pitchers: [
      { k: 'rank', label: '#', get: (p) => p.rank },
      { k: 'name', label: 'Player', l: true, get: (p) => p.name },
      { k: 'team', label: 'Team', l: true, get: (p) => p.team },
      { k: 'pos', label: 'Pos', l: true, get: (p) => p.pos },
      { k: 'ip', label: 'IP', get: (p) => Math.round(p.ip) },
      { k: 'w', label: 'W', get: (p) => p.w },
      { k: 'sv', label: 'SV', get: (p) => p.sv },
      { k: 'k', label: 'K', get: (p) => p.k },
      { k: 'era', label: 'ERA', get: (p) => p.era.toFixed(2), sort: (p) => p.era },
      { k: 'whip', label: 'WHIP', get: (p) => p.whip.toFixed(2), sort: (p) => p.whip },
      { k: 'zTotal', label: 'Z', get: (p) => p.zTotal.toFixed(1), sort: (p) => p.zTotal },
      { k: 'value', label: 'Value', get: (p) => money(p.value), sort: (p) => p.value, money: true },
    ],
  };

  const draw = () => {
    const r = st.result;
    const grp = r?.[st.tab];
    const cols = COLS[st.tab];
    const thead = $('#values thead'), tbody = $('#values tbody');
    thead.innerHTML = `<tr>${cols.map((c) => `<th class="${c.l ? 'l' : ''}" data-k="${c.k}" scope="col">${c.label}${st.sortKey === c.k ? (st.sortDir < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr>`;
    if (!grp || !grp.players.length) { tbody.innerHTML = `<tr><td class="l" colspan="${cols.length}" style="padding:28px;color:var(--muted)">No ${st.tab} yet — paste a CSV or load the demo players.</td></tr>`; return; }
    const col = cols.find((c) => c.k === st.sortKey) || cols.at(-1);
    const key = col.sort || col.get;
    const f = st.filter.toLowerCase();
    let rows = grp.players.filter((p) => !f || `${p.name} ${p.team} ${p.pos}`.toLowerCase().includes(f));
    rows = rows.slice().sort((a, b) => { const x = key(a), y = key(b); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * st.sortDir; });
    const defaultOrder = st.sortKey === 'value' && st.sortDir < 0 && !f;
    tbody.innerHTML = rows.slice(0, 600).map((p, i) => {
      const cut = defaultOrder && i > 0 && rows[i - 1].drafted && !p.drafted;
      return `<tr${cut ? ' class="cut"' : ''}>${cols.map((c) => `<td class="${c.l ? 'l' : ''}${c.money ? ` money ${p.value >= 1 ? 'pos' : 'neg'}` : ''}">${String(c.get(p)).replace(/</g, '&lt;')}</td>`).join('')}</tr>`;
    }).join('');
  };

  const summary = () => {
    const r = st.result;
    if (!r) return;
    const teams = num('#s-teams');
    const top = (g) => (g.players[0] ? `${g.players[0].name.replace(/^Demo /, '')} ${money(g.players[0].value)}` : '—');
    $('#summary').innerHTML = [
      ['League $', `$${r.total.toLocaleString()}`],
      ['Draftable', `${teams * num('#s-hit')} H · ${teams * num('#s-pit')} P`],
      ['Top hitter', top(r.hitters)],
      ['Top pitcher', top(r.pitchers)],
      ['$ per z (H / P)', `${r.hitters.dollarsPerZ.toFixed(1)} / ${r.pitchers.dollarsPerZ.toFixed(1)}`],
    ].map(([k, v]) => `<div class="stat-pill">${k}<b>${v}</b></div>`).join('');
  };

  let data = { hitters: [], pitchers: [] };
  const calcAll = () => {
    st.result = A.valueLeague({
      hitters: data.hitters, pitchers: data.pitchers,
      teams: Math.max(2, num('#s-teams')), budget: Math.max(1, num('#s-budget')),
      hitSlots: Math.max(1, num('#s-hit')), pitSlots: Math.max(1, num('#s-pit')),
      hitShare: Math.min(0.9, Math.max(0.1, num('#s-split') / 100)), minBid: Math.max(0, num('#s-min')),
    });
    summary(); draw();
  };

  const parseInputs = () => {
    const err = [];
    const parsed = { hitters: [], pitchers: [] };
    for (const [id, want] of [['#csv-h', 'hitters'], ['#csv-p', 'pitchers']]) {
      const text = $(id).value.trim();
      if (!text) continue;
      const { kind, players, missing } = A.rowsToPlayers(A.parseCSV(text));
      if (missing.length) { err.push(`${want === 'hitters' ? 'Hitters' : 'Pitchers'} CSV is missing column(s): ${missing.join(', ')}`); continue; }
      parsed[kind] = parsed[kind].concat(players);
      if (kind !== want) err.push(`Detected ${kind} in the ${want} box — that's fine, we used them as ${kind}.`);
    }
    $('#csv-err').textContent = err.join(' ');
    return parsed;
  };

  $('#btn-calc').addEventListener('click', () => {
    const p = parseInputs();
    if (!p.hitters.length && !p.pitchers.length) { if (!$('#csv-err').textContent) $('#csv-err').textContent = 'Paste at least one CSV, or load the demo players.'; return; }
    data = p; calcAll(); toast(`Valued ${p.hitters.length} hitters & ${p.pitchers.length} pitchers`);
  });
  let quiet = true;
  $('#btn-demo').addEventListener('click', () => {
    data = A.demoData();
    const hc = [{ label: 'Name', get: (p) => p.name }, { label: 'Team', get: (p) => p.team }, { label: 'Pos', get: (p) => p.pos }, ...['pa', 'ab', 'h', 'r', 'hr', 'rbi', 'sb'].map((k) => ({ label: k.toUpperCase(), get: (p) => p[k] }))];
    const pc = [{ label: 'Name', get: (p) => p.name }, { label: 'Team', get: (p) => p.team }, { label: 'Pos', get: (p) => p.pos }, ...[['ip', 'IP'], ['w', 'W'], ['sv', 'SV'], ['k', 'SO'], ['er', 'ER'], ['h', 'H'], ['bb', 'BB']].map(([k, l]) => ({ label: l, get: (p) => p[k] }))];
    $('#csv-h').value = A.toCSV(data.hitters, hc);
    $('#csv-p').value = A.toCSV(data.pitchers, pc);
    $('#csv-err').textContent = '';
    calcAll(); if (!quiet) toast('Loaded 320 fictional hitters & 260 pitchers');
  });
  $$('.settings input').forEach((el) => el.addEventListener('input', () => { if (data.hitters.length || data.pitchers.length) calcAll(); }));
  $$('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    st.tab = b.dataset.tab; $$('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === b))); draw();
  }));
  $('#values thead').addEventListener('click', (e) => {
    const th = e.target.closest('th'); if (!th) return;
    const k = th.dataset.k;
    if (st.sortKey === k) st.sortDir *= -1; else { st.sortKey = k; st.sortDir = ['name', 'team', 'pos', 'rank', 'era', 'whip'].includes(k) ? 1 : -1; }
    draw();
  });
  $('#filter').addEventListener('input', (e) => { st.filter = e.target.value; draw(); });
  $('#btn-csv').addEventListener('click', () => {
    const grp = st.result?.[st.tab];
    if (!grp?.players.length) return toast('Nothing to export yet');
    const cols = COLS[st.tab].map((c) => ({ label: c.label, get: c.money ? (p) => p.value.toFixed(1) : c.get }));
    const blob = new Blob([A.toCSV(grp.players, cols)], { type: 'text/csv' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `auction-values-${st.tab}.csv` });
    document.body.append(a); a.click(); a.remove();
  });

  // Start with demo so the page is never empty.
  $('#btn-demo').click();
  quiet = false;
}
