/* Atluri Family Tree app. Data lives in data.js. */
(() => {
const F = window.FAMILY;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const gen = n => Math.floor(Math.log2(n));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const load = k => { try { return JSON.parse(localStorage.getItem(k) || "{}"); } catch (e) { return {}; } };
const LS = "atluri-tree-edits-v2", LSN = "atluri-tree-notes-v2";
let edits = load(LS), notes = load(LSN);
const saveEdits = () => localStorage.setItem(LS, JSON.stringify(edits));
const saveNotes = () => localStorage.setItem(LSN, JSON.stringify(notes));

/* ---------------- People model ---------------- */
const person = n => edits[n] || F.PEOPLE[n] || null;
const knownSlots = () => [...new Set([...Object.keys(F.PEOPLE), ...Object.keys(edits)].map(Number))].filter(n => person(n)).sort((a, b) => a - b);
const ordinal = k => k + (k % 10 === 1 && k !== 11 ? "st" : k % 10 === 2 && k !== 12 ? "nd" : k % 10 === 3 && k !== 13 ? "rd" : "th");
function relLabel(n) {
  if (n === 1) return "Root of the tree";
  const g = gen(n), male = n % 2 === 0, side = n.toString(2)[1] === "0" ? "Paternal" : "Maternal";
  if (g === 1) return male ? "Father" : "Mother";
  const base = male ? "grandfather" : "grandmother";
  if (g === 2) return `${side} ${base}`;
  const k = g - 2;
  return `${side} ${k === 1 ? "" : ordinal(k) + " "}great-${base}`;
}
const lineName = n => n === 1 ? "Atluri" : n.toString(2)[1] === "0" ? "Atluri" : (n.toString(2).slice(1, 3) === "11" ? "Jasti" : "Kotturu");
function dates(p) {
  if (!p) return "";
  if (p.born && p.died) return `${p.born} – ${p.died}`;
  if (p.born) return p.living ? `b. ${p.born}` : `b. ${p.born}`;
  if (p.died) return `d. ${p.died}`;
  return p.living ? "Living" : "";
}
const initials = name => { const w = String(name).replace(/[^A-Za-z\s'-]/g, "").trim().split(/\s+/); return ((w[0] || "?")[0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase(); };
const shortName = p => p ? p.name : "";
const pName = n => (person(n) || {}).name || relLabel(n);

/* ---------------- Toast ---------------- */
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2400); }

/* ---------------- Views & chrome ---------------- */
let view = "tree";
const ICON = {
  chev: `<svg width="10" height="10" viewBox="0 0 10 10"><path d="M2 4l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>`,
  target: `<svg width="15" height="15" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="8" cy="8" r="1.6" fill="currentColor"/><path d="M8 .8v2.4M8 12.8v2.4M.8 8h2.4M12.8 8h2.4" stroke="currentColor" stroke-width="1.3"/></svg>`,
  fit: `<svg width="14" height="14" viewBox="0 0 16 16"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>`,
  dl: `<svg width="13" height="13" viewBox="0 0 16 16"><path d="M8 2v8M4.5 6.8L8 10.3l3.5-3.5M2.5 13.5h11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  link: `<svg width="14" height="14" viewBox="0 0 16 16"><circle cx="4" cy="4" r="2" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="12" cy="12" r="2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M4 6v2a4 4 0 0 0 4 4h2" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>`,
  search: `<svg width="13" height="13" viewBox="0 0 16 16"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M11 11l3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  x: `<svg width="11" height="11" viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  more: `<svg width="14" height="14" viewBox="0 0 16 16"><circle cx="3.5" cy="8" r="1.3" fill="currentColor"/><circle cx="8" cy="8" r="1.3" fill="currentColor"/><circle cx="12.5" cy="8" r="1.3" fill="currentColor"/></svg>`
};

function setView(v, push = true) {
  view = v;
  $$(".view").forEach(el => el.classList.toggle("on", el.id === "view-" + v));
  $$("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  if (push && location.hash.slice(1).split("/")[0] !== v) history.replaceState(null, "", "#" + v);
  if (!(v === "tree" || v === "places") || (drawer && drawer.type === "place" && v !== "places")) closeDrawer();
  renderChrome();
  if (v === "tree") { renderTree(); if (!treeFitted) fitTree(false); }
  if (v === "artifacts") renderGallery();
  if (v === "timeline") renderTimeline();
  if (v === "places") initMap();
  if (v === "summary") renderSummary();
}

function dd(id, label, items, onPick) {
  return { html: `<div class="dd" id="${id}"><button class="pill">${label}${ICON.chev}</button><div class="menu" hidden>${items.map(i => `<button data-val="${esc(i.val)}" class="${i.on ? "on" : ""}">${esc(i.label)}</button>`).join("")}</div></div>`, id, onPick };
}
function wireDD(d) {
  const root = document.getElementById(d.id); if (!root) return;
  const m = $(".menu", root);
  $(".pill", root).onclick = e => { e.stopPropagation(); closeMenus(m); m.hidden = !m.hidden; };
  $$("button[data-val]", m).forEach(b => b.onclick = () => { m.hidden = true; d.onPick(b.dataset.val); });
}
function closeMenus(except) { $$(".menu").forEach(m => { if (m !== except) m.hidden = true; }); }
document.addEventListener("click", e => { if (!e.target.closest(".menu") && !e.target.closest(".dd") && !e.target.closest("#brandBtn")) closeMenus(); });

function renderChrome() {
  const top = $("#ctxTop"), bot = $("#ctxBottom");
  top.innerHTML = ""; bot.innerHTML = "";
  if (view === "tree") {
    const g = dd("ddGen", `${tree.depth} generations`, [3, 4, 5, 6, 7, 8, 10, 12].map(n => ({ val: n, label: `${n} generations`, on: n === tree.depth })), v => { tree.depth = +v; renderTree(); fitTree(true); renderChrome(); });
    const c = dd("ddChart", tree.mode === "fan" ? "Fan chart" : "Pedigree", [{ val: "fan", label: "Fan chart", on: tree.mode === "fan" }, { val: "ped", label: "Pedigree", on: tree.mode === "ped" }], v => { tree.mode = v; renderTree(); fitTree(false); renderChrome(); });
    bot.innerHTML = g.html + c.html + `<div class="pill zoom"><button id="zOut">−</button><span id="zPct">${Math.round(tree.k * 100)}%</span><button id="zIn">+</button></div><button class="pill round" id="zFit" title="Recenter">${ICON.target}</button>`;
    wireDD(g); wireDD(c);
    $("#zOut").onclick = () => zoomBy(1 / 1.25); $("#zIn").onclick = () => zoomBy(1.25); $("#zFit").onclick = () => fitTree(true);
  } else if (view === "artifacts") {
    top.innerHTML = `<div class="pill seg"><button data-m="gallery" class="${galleryMode === "gallery" ? "on" : ""}">Gallery</button><button data-m="icons" class="${galleryMode === "icons" ? "on" : ""}">Icons</button></div>`;
    $$("button", top).forEach(b => b.onclick = () => { galleryMode = b.dataset.m; renderChrome(); renderGallery(); });
    bot.innerHTML = `<div class="pill zoom"><button id="gOut">−</button><span>${Math.round(galleryZoom * 100)}%</span><button id="gIn">+</button></div><button class="pill round" id="gFit" title="Reset">${ICON.fit}</button>`;
    $("#gOut").onclick = () => { galleryZoom = clamp(galleryZoom - .25, .5, 2); renderChrome(); renderGallery(); };
    $("#gIn").onclick = () => { galleryZoom = clamp(galleryZoom + .25, .5, 2); renderChrome(); renderGallery(); };
    $("#gFit").onclick = () => { galleryZoom = 1; renderChrome(); renderGallery(); };
  } else if (view === "timeline") {
    top.innerHTML = `<div class="pill seg"><button data-m="stories" class="${tlMode === "stories" ? "on" : ""}">Stories</button><button data-m="all" class="${tlMode === "all" ? "on" : ""}">All events</button></div>`;
    $$("button", top).forEach(b => b.onclick = () => { tlMode = b.dataset.m; renderChrome(); renderTimeline(); });
    bot.innerHTML = `<div class="pill zoom"><button id="tOut">−</button><span>${Math.round(tlZoom * 100)}%</span><button id="tIn">+</button></div><button class="pill round" id="tTop" title="Back to top">${ICON.fit}</button>`;
    $("#tOut").onclick = () => { tlZoom = clamp(tlZoom - .1, .7, 1.4); renderChrome(); renderTimeline(); };
    $("#tIn").onclick = () => { tlZoom = clamp(tlZoom + .1, .7, 1.4); renderChrome(); renderTimeline(); };
    $("#tTop").onclick = () => $("#view-timeline").scrollTo({ top: 0, behavior: "smooth" });
  } else if (view === "places") {
    const labels = { all: "All places", atluri: "Atluri line", jasti: "Jasti line", history: "History" };
    const f = dd("ddPlace", labels[placeFilter], Object.entries(labels).map(([val, label]) => ({ val, label, on: val === placeFilter })), v => { placeFilter = v; renderChrome(); drawPins(); });
    bot.innerHTML = f.html + `<div class="pill zoom"><button id="mOut">−</button><span id="mPct">100%</span><button id="mIn">+</button></div><button class="pill round" id="mFit" title="Reset">${ICON.target}</button>`;
    wireDD(f);
    $("#mOut").onclick = () => map && map.zoomOut(); $("#mIn").onclick = () => map && map.zoomIn(); $("#mFit").onclick = () => fitMap(true);
    updateMapPct();
  } else if (view === "summary") {
    const d = dd("ddDl", `${ICON.dl} Download`, [{ val: "html", label: "Download as HTML" }, { val: "pdf", label: "Print or save as PDF" }], v => v === "pdf" ? window.print() : downloadSummary());
    bot.innerHTML = d.html; wireDD(d);
  }
}

/* ======================================================================
   TREE
   ====================================================================== */
const tree = { mode: "fan", depth: 5, k: 1, x: 0, y: 0, selected: null, hover: null };
let treeFitted = false, maxDrawnGen = 1;
const svg = $("#fan"), stage = $("#treeStage"), NS = "http://www.w3.org/2000/svg";
let content;
function el(tag, attrs, parent) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }

const FAN = { span: 220, r0: 64, w12: 82, wN: 120 };
const ringW = g => g <= 2 ? FAN.w12 : FAN.wN;
function radii(g) { let r = FAN.r0; for (let i = 1; i < g; i++) r += ringW(i); return [r, r + ringW(g)]; }
function angles(n) { const g = gen(n), i = n - 2 ** g, w = FAN.span / 2 ** g, s = -90 - FAN.span / 2; return [s + i * w, s + (i + 1) * w]; }
const rad = d => d * Math.PI / 180;
const P = (r, a) => [r * Math.cos(rad(a)), r * Math.sin(rad(a))];
function arc(r0, r1, a0, a1) {
  const L = (a1 - a0) > 180 ? 1 : 0, [x1, y1] = P(r1, a0), [x2, y2] = P(r1, a1), [x3, y3] = P(r0, a1), [x4, y4] = P(r0, a0);
  return `M${x1.toFixed(2)},${y1.toFixed(2)}A${r1},${r1} 0 ${L} 1 ${x2.toFixed(2)},${y2.toFixed(2)}L${x3.toFixed(2)},${y3.toFixed(2)}A${r0},${r0} 0 ${L} 0 ${x4.toFixed(2)},${y4.toFixed(2)}Z`;
}
const PAL = { "00": ["#C5B69E", "#D7CCB9", "#E8E1D5", "#F1ECE3"], "01": ["#B4D6B2", "#C7E1C4", "#DAEBD7", "#E9F3E7"], "10": ["#A7C0D0", "#BED0DC", "#D2DFE8", "#E5EDF2"], "11": ["#D3B1B0", "#DFC4C3", "#EAD7D6", "#F3E8E7"] };
function wedgeColor(n) { const g = gen(n), b = n.toString(2).slice(1); const key = g === 1 ? (b === "0" ? "00" : "10") : b.slice(0, 2); return PAL[key][clamp(g - 2, 0, 3)]; }
function fitChars(s, w, fs) { const m = Math.floor(w / (fs * 0.56)); return s.length <= m ? s : m > 3 ? s.slice(0, m - 1) + "…" : ""; }

function renderTree() {
  svg.innerHTML = "";
  content = el("g", {}, svg);
  if (tree.mode === "fan") drawFan(content); else drawPed(content);
  applyView();
}

function wedgeEvents(g, n, label) {
  g.addEventListener("pointerenter", e => { showTip(label, e); });
  g.addEventListener("pointermove", e => moveTip(e));
  g.addEventListener("pointerleave", hideTip);
  g.addEventListener("click", () => { if (drag && drag.moved) return; hideTip(); openPerson(n); });
}

function drawFan(root) {
  const max = 2 ** tree.depth;
  maxDrawnGen = 1;
  for (let n = 2; n < max; n++) {
    const p = person(n), child = n >> 1, childKnown = child === 1 || !!person(child);
    if (!p && !childKnown) continue;
    const g = gen(n); maxDrawnGen = Math.max(maxDrawnGen, g);
    const [r0, r1] = radii(g), [a0, a1] = angles(n);
    const grp = el("g", { class: "wedge" + (p ? "" : " ghost") + (tree.selected === n ? " selected" : "") + (tree.hover === n ? " hl" : ""), "data-n": n }, root);
    el("path", { d: arc(r0, r1, a0, a1), fill: p ? wedgeColor(n) : "none" }, grp);
    const am = (a0 + a1) / 2, rm = (r0 + r1) / 2, arcLen = rm * rad(a1 - a0);
    const nameTxt = p ? p.name : (n % 2 === 0 ? "+ Father" : "+ Mother");
    const sub = p ? (p.maiden ? `née ${p.maiden}` : dates(p)) : "";
    const [x, y] = P(rm, am);
    if (g <= 2) {
      const fs = g === 1 ? 13.5 : 12;
      const t = el("g", { transform: `translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${(am + 90).toFixed(2)})` }, grp);
      const tx = el("text", { y: sub ? -2 : 4, "text-anchor": "middle", "font-size": fs, "font-weight": 500 }, t);
      tx.textContent = fitChars(g === 1 ? nameTxt : nameTxt, arcLen * 0.86, fs);
      if (sub) { const d = el("text", { y: 13, "text-anchor": "middle", "font-size": 10.5, class: "d" }, t); d.textContent = fitChars(sub, arcLen * .86, 10.5); }
    } else {
      const space = arcLen, fs = Math.min(12, space / 2.6);
      if (fs >= 3) {
        const flip = am < -90, rot = flip ? am + 180 : am;
        const t = el("g", { transform: `translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${rot.toFixed(2)})` }, grp);
        const two = sub && space > fs * 2.5;
        const tx = el("text", { y: two ? -fs * 0.15 : fs * 0.35, "text-anchor": "middle", "font-size": fs.toFixed(2), "font-weight": 500 }, t);
        tx.textContent = fitChars(nameTxt, r1 - r0 - 12, fs);
        if (two) { const d = el("text", { y: fs * 1.0, "text-anchor": "middle", "font-size": (fs * .85).toFixed(2), class: "d" }, t); d.textContent = fitChars(sub, r1 - r0 - 12, fs * .85); }
      }
    }
    wedgeEvents(grp, n, p ? p.name : `Add ${n % 2 === 0 ? "father" : "mother"} of ${pName(child)}`);
  }
  // root
  const r = el("g", { class: "wedge root", "data-n": 1 }, root);
  el("circle", { r: 56, class: "root-ring" }, r);
  el("circle", { r: 25, cy: -9, fill: "#E6E8E3" }, r);
  const ini = el("text", { y: -3, "text-anchor": "middle", "font-size": 17, "font-family": "Newsreader, Georgia, serif", "font-style": "italic", fill: "#4d4c47" }, r); ini.textContent = initials(person(1).name);
  const nm = el("text", { y: 32, "text-anchor": "middle", "font-size": 10.5, "font-weight": 500 }, r); nm.textContent = person(1).name;
  wedgeEvents(r, 1, person(1).name);
}

const PED = { W: 200, H: 50, COL: 250, ROW: 62 };
function pedPos(n) { const g = gen(n), i = n - 2 ** g, H = 2 ** (tree.depth - 1) * PED.ROW; return { x: g * PED.COL, y: (i + .5) * H / 2 ** g - H / 2 }; }
function drawPed(root) {
  const max = 2 ** tree.depth, links = el("g", {}, root), nodes = el("g", {}, root);
  maxDrawnGen = 0;
  for (let n = 1; n < max; n++) {
    const p = person(n), child = n >> 1, show = n === 1 || p || (child === 1 || person(child));
    if (!show) continue;
    maxDrawnGen = Math.max(maxDrawnGen, gen(n));
    const pos = pedPos(n);
    if (n > 1) { const q = pedPos(child), x1 = q.x + PED.W, x2 = pos.x, mx = (x1 + x2) / 2; el("path", { d: `M${x1},${q.y} C${mx},${q.y} ${mx},${pos.y} ${x2},${pos.y}`, class: "ped-link" }, links); }
    const g = el("g", { class: "wedge ped-card" + (p ? "" : " ghost") + (tree.selected === n ? " selected" : ""), transform: `translate(${pos.x},${pos.y - PED.H / 2})` }, nodes);
    el("rect", { class: "c", width: PED.W, height: PED.H, rx: 12 }, g);
    if (p) el("rect", { x: 0, y: 0, width: 5, height: PED.H, rx: 2, fill: n === 1 ? "#C5B69E" : wedgeColor(n) }, g);
    const t = el("text", { x: 16, y: 22, "font-size": 13, "font-weight": 500 }, g); t.textContent = p ? fitChars(p.name, PED.W - 24, 13) : (n % 2 === 0 ? "+ Add father" : "+ Add mother");
    const s = el("text", { x: 16, y: 38, "font-size": 11, class: "d" }, g); s.textContent = fitChars([relLabel(n), p && (p.maiden ? "née " + p.maiden : dates(p))].filter(Boolean).join(" · "), PED.W - 24, 11);
    wedgeEvents(g, n, p ? p.name : `Add ${n % 2 === 0 ? "father" : "mother"} of ${pName(child)}`);
  }
}

function applyView() { if (content) content.setAttribute("transform", `translate(${tree.x},${tree.y}) scale(${tree.k})`); const z = $("#zPct"); if (z) z.textContent = Math.round(tree.k * 100) + "%"; }
function treeBounds() {
  if (tree.mode === "fan") { const R = radii(Math.max(maxDrawnGen, 1))[1]; return { x0: -R, x1: R, y0: -R, y1: Math.max(R * Math.sin(rad(20)), 60) }; }
  const H = 2 ** (tree.depth - 1) * PED.ROW; return { x0: 0, x1: maxDrawnGen * PED.COL + PED.W, y0: -H / 2, y1: H / 2 };
}
function fitTarget() {
  const W = stage.clientWidth, H = stage.clientHeight, b = treeBounds(), top = 70, bot = 70, side = 24;
  const k = clamp(Math.min((W - side * 2) / (b.x1 - b.x0), (H - top - bot) / (b.y1 - b.y0)), .05, 2.2);
  return { k, x: W / 2 - (b.x0 + b.x1) / 2 * k, y: top + (H - top - bot) / 2 - (b.y0 + b.y1) / 2 * k };
}
function fitTree(anim) { treeFitted = true; const t = fitTarget(); anim ? animateTo(t) : (Object.assign(tree, t), applyView()); }
let animH;
function animateTo(t, ms = 550) {
  cancelAnimationFrame(animH); const s = { k: tree.k, x: tree.x, y: tree.y }, t0 = performance.now();
  const step = now => { const p = clamp((now - t0) / ms, 0, 1), e = 1 - Math.pow(1 - p, 3); tree.k = s.k + (t.k - s.k) * e; tree.x = s.x + (t.x - s.x) * e; tree.y = s.y + (t.y - s.y) * e; applyView(); if (p < 1) animH = requestAnimationFrame(step); };
  animH = requestAnimationFrame(step);
}
function zoomAt(f, cx, cy) { const k2 = clamp(tree.k * f, .05, 4); tree.x = cx - (cx - tree.x) * (k2 / tree.k); tree.y = cy - (cy - tree.y) * (k2 / tree.k); tree.k = k2; applyView(); }
function zoomBy(f) { const W = stage.clientWidth, H = stage.clientHeight, k2 = clamp(tree.k * f, .05, 4); animateTo({ k: k2, x: W / 2 - (W / 2 - tree.x) * (k2 / tree.k), y: H / 2 - (H / 2 - tree.y) * (k2 / tree.k) }, 250); }
function nodeCenter(n) {
  if (tree.mode === "fan") { if (n === 1) return [0, 0]; const [r0, r1] = radii(gen(n)), [a0, a1] = angles(n); return P((r0 + r1) / 2, (a0 + a1) / 2); }
  const p = pedPos(n); return [p.x + PED.W / 2, p.y];
}
function showInTree(n) {
  tree.selected = n;
  if (view !== "tree") setView("tree"); else renderTree();
  const W = stage.clientWidth - (drawer && window.innerWidth > 760 ? 400 : 0), H = stage.clientHeight * (window.innerWidth > 760 ? 1 : .4);
  const k = Math.max(fitTarget().k * 2.2, 0.9), [cx, cy] = nodeCenter(n);
  animateTo({ k, x: W / 2 - cx * k, y: H / 2 - cy * k }, 700);
}

/* pan / zoom */
let drag = null;
(() => {
  const pts = new Map(); let pinch = null;
  stage.addEventListener("pointerdown", e => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, tx: tree.x, ty: tree.y, moved: false, id: e.pointerId };
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: tree.k }; }
  });
  stage.addEventListener("pointermove", e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()], r = stage.getBoundingClientRect(); zoomAt(pinch.k * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d / tree.k, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); if (drag) drag.moved = true; return; }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 4) { drag.moved = true; stage.classList.add("dragging"); hideTip(); try { stage.setPointerCapture(e.pointerId); } catch (_) {} }
    if (drag.moved) { cancelAnimationFrame(animH); tree.x = drag.tx + dx; tree.y = drag.ty + dy; applyView(); }
  });
  const end = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) { stage.classList.remove("dragging"); setTimeout(() => { drag = null; }, 0); } };
  stage.addEventListener("pointerup", end); stage.addEventListener("pointercancel", end);
  stage.addEventListener("wheel", e => { e.preventDefault(); cancelAnimationFrame(animH); const r = stage.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0018)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
})();

const tip = $("#tip");
function showTip(t, e) { tip.textContent = t; tip.hidden = false; moveTip(e); }
function moveTip(e) { tip.style.left = e.clientX + "px"; tip.style.top = e.clientY + "px"; }
function hideTip() { tip.hidden = true; }

/* ======================================================================
   DRAWER
   ====================================================================== */
let drawer = null;
const dr = $("#drawer");
function closeDrawer() { drawer = null; dr.hidden = true; if (tree.selected) { tree.selected = null; if (view === "tree") renderTree(); } $$(".cl.sel").forEach(x => x.classList.remove("sel")); }
function openPerson(n, tab = "story") { drawer = { type: "person", n, tab, paths: false }; tree.selected = n; if (view === "tree") renderTree(); renderDrawer(); }
function openSibling(i, tab = "story") { drawer = { type: "sib", i, tab }; renderDrawer(); }
function openPlace(id) { drawer = { type: "place", id, q: "" }; renderDrawer(); markPin(id); }

function artifactsFor(fn) { return F.ARTIFACTS.map((a, i) => ({ a, i })).filter(({ a }) => fn(a)); }
function thumbHTML(a, i) {
  if (a.kind === "image") return `<div class="thumb" data-art="${i}" title="${esc(a.title)}"><img src="${a.src}" alt="${esc(a.title)}" loading="lazy" /></div>`;
  const s = Math.min(76 / a.w, 76 / a.h);
  return `<div class="thumb" data-art="${i}" title="${esc(a.title)}"><div class="mini-doc" style="width:${a.w}px;height:${a.h}px;transform:translate(-50%,-50%) scale(${s})">${docHTML(a)}</div></div>`;
}
function placeName(id) { return (F.PLACES[id] || {}).name || id; }
function eventsHTML(list) {
  if (!list.length) return `<p class="empty-note">No dated events recorded yet.</p>`;
  return `<ul class="events">${list.map(ev => `<li><span class="dt">${esc(ev.date || "—")}</span><span>${esc(ev.type)}${ev.place ? `<div class="pl"><a data-place="${ev.place}">${esc(placeName(ev.place))}</a></div>` : ""}${ev.placeText ? `<div class="pl">${esc(ev.placeText)}</div>` : ""}</span></li>`).join("")}</ul>`;
}
function srcHTML(p) {
  const list = (p.src || []).map(id => F.SOURCES[id]).filter(Boolean);
  let h = `<ul class="src-list">` + list.map(s => `<li><b>${s.url ? `<a href="${s.url}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title)}</b><p>${esc(s.detail)}</p><span class="badge ${s.type}">${s.type === "family" ? "Family testimony" : s.type === "record" ? "Record" : "Context"}</span></li>`).join("");
  if (p.srcText) h += `<li><b>${esc(p.srcText)}</b><span class="badge ${p.conf}">${p.conf === "record" ? "Record" : "Family testimony"}</span></li>`;
  return h + `</ul>`;
}
function famRow(n, label) {
  const p = person(n);
  return `<div class="fam-row ${p ? "" : "ghost"}" data-n="${n}"><div class="avatar sm">${p ? initials(p.name) : "+"}</div><div><div class="nm">${p ? esc(p.name) : `Add ${n % 2 === 0 ? "father" : "mother"}`}</div><div class="rl">${esc(label || relLabel(n))}${p && dates(p) ? " · " + esc(dates(p)) : ""}</div></div><span class="chev">›</span></div>`;
}

function renderDrawer() {
  if (!drawer) { dr.hidden = true; return; }
  dr.hidden = false;
  if (drawer.type === "place") return renderPlaceDrawer();
  const isSib = drawer.type === "sib";
  const n = drawer.n, p = isSib ? F.SIBLINGS[drawer.i] : person(n);
  const top = `<div class="dr-top">${!isSib ? `<div class="dd" id="drMoreDD" style="position:relative"><button class="icon-btn" id="drMore">${ICON.more}</button><div class="menu" hidden style="top:34px;right:0;bottom:auto"><button data-a="link">Copy link</button>${edits[n] ? `<button data-a="rm" class="danger">Remove my edits</button>` : ""}</div></div>` : ""}<button class="icon-btn" id="drClose">${ICON.x}</button></div>`;
  if (!p) {
    const child = n >> 1;
    dr.innerHTML = top + `
      <div class="p-head"><div class="avatar">?</div><div><h2 style="color:var(--faint);font-style:italic">Not yet known</h2><div class="rel">${esc(relLabel(n))}</div></div></div>
      <div class="p-actions"><button class="btn primary" data-act="edit">＋ Add ${n % 2 === 0 ? "father" : "mother"}</button><button class="btn" data-act="show">${ICON.target} Show in tree</button></div>
      <p class="story">No record we've found names the ${n % 2 === 0 ? "father" : "mother"} of <a class="person-link" data-n="${child}" style="cursor:pointer;text-decoration:underline">${esc(pName(child))}</a> yet.</p>
      <div class="sec-h"><h4>Where to look</h4></div>
      <ul class="events">
        <li><span class="dt">Ask</span><span>The eldest relatives: names, gotram, native village, horoscopes (jatakam)</span></li>
        <li><span class="dt">Land</span><span>Meebhoomi Adangal / 1-B and IGRS deeds. Deeds name each party's father (S/o).</span></li>
        <li><span class="dt">Temples</span><span>Family registers kept by priests at pilgrimage towns</span></li>
        <li><span class="dt">DNA</span><span>Matches with Atluri, Kotturu or Jasti cousins abroad</span></li>
      </ul>`;
    wireDrawer(); return;
  }
  const tabs = isSib ? ["story", "family", "sources"] : ["story", "family", "sources", "notes"];
  const relLine = isSib ? p.rel : relLabel(n);
  let body = "";
  const tab = drawer.tab;
  if (tab === "story") {
    if (!isSib && n > 1) {
      const chain = []; for (let c = n; c >= 1; c >>= 1) chain.push(c);
      body += `<div class="paths ${drawer.paths ? "open" : ""}" id="pathsBtn">${ICON.link}<span>1 family path to ${esc(F.rootName)}</span><span class="chev">›</span></div>`;
      if (drawer.paths) body += `<div class="path-list">${chain.map(c => `<a data-n="${c}">${esc(pName(c))}</a>`).join(" → ")}</div>`;
    }
    body += `<p class="story">${esc(p.story || "No story recorded yet.")}</p>`;
    const arts = isSib ? [] : artifactsFor(a => (a.people || []).includes(n));
    if (arts.length) body += `<div class="sec-h"><h4>Artifacts</h4><button data-go="artifacts">${arts.length} ${arts.length === 1 ? "item" : "items"} ›</button></div><div class="thumbs">${arts.slice(0, 8).map(({ a, i }) => thumbHTML(a, i)).join("")}</div>`;
    const evs = [...(p.events || [])];
    if (p.born && !evs.some(e => e.type === "Birth")) evs.unshift({ date: p.born, type: "Birth", placeText: p.place });
    if (p.died) evs.push({ date: p.died, type: "Death" });
    if (!p.born && p.place && !evs.length) evs.push({ type: "Place", placeText: p.place });
    body += `<div class="sec-h"><h4>Life events</h4></div>` + eventsHTML(evs);
  } else if (tab === "family") {
    if (isSib) body += `<div class="sec-h"><h4>Parents</h4></div>${famRow(2, "Father")}${famRow(3, "Mother")}<div class="sec-h"><h4>Sibling</h4></div>${famRow(1, "Sibling")}`;
    else {
      body += `<div class="sec-h"><h4>Parents</h4></div>${famRow(2 * n)}${famRow(2 * n + 1)}`;
      if (n > 1) { const sp = n % 2 === 0 ? n + 1 : n - 1; body += `<div class="sec-h"><h4>Spouse</h4></div>${famRow(sp, n % 2 === 0 ? "Wife" : "Husband")}<div class="sec-h"><h4>Child</h4></div>${famRow(n >> 1, n >> 1 === 1 ? "Child" : relLabel(n >> 1))}`; }
      if (n === 1) body += `<div class="sec-h"><h4>Siblings</h4></div>` + F.SIBLINGS.map((s, i) => `<div class="fam-row" data-sib="${i}"><div class="avatar sm">${initials(s.name)}</div><div><div class="nm">${esc(s.name)}</div><div class="rl">${esc(s.rel)}</div></div><span class="chev">›</span></div>`).join("");
    }
  } else if (tab === "sources") body += srcHTML(p);
  else if (tab === "notes") body += `<textarea class="notes" id="notesTa" placeholder="Private notes about ${esc(p.name)}. Saved in this browser.">${esc(notes[n] || "")}</textarea>`;

  dr.innerHTML = top + `
    <div class="p-head"><div class="avatar">${initials(p.name)}</div><div><h2>${esc(p.name)}</h2><div class="rel">${esc(relLine)}${dates(p) ? " · " + esc(dates(p)) : ""}${p.maiden ? ` · née ${esc(p.maiden)}` : ""}</div>${p.tel ? `<div class="tel">${esc(p.tel)}</div>` : ""}</div></div>
    ${isSib ? `<div style="height:16px"></div>` : `<div class="p-actions"><button class="btn primary" data-act="show">${ICON.target} Show in tree</button><button class="btn" data-act="edit">✎ Edit</button></div>`}
    <div class="subtabs">${tabs.map(t => `<button data-tab="${t}" class="${t === tab ? "on" : ""}">${t[0].toUpperCase() + t.slice(1)}</button>`).join("")}</div>
    <div id="drBody">${body}</div>`;
  wireDrawer();
}

function wireDrawer() {
  $("#drClose").onclick = closeDrawer;
  const more = $("#drMore");
  if (more) { const m = more.nextElementSibling; more.onclick = e => { e.stopPropagation(); m.hidden = !m.hidden; };
    $$("button[data-a]", m).forEach(b => b.onclick = () => { m.hidden = true;
      if (b.dataset.a === "link") { const url = location.origin + location.pathname + "#tree/p" + drawer.n; navigator.clipboard?.writeText(url); toast("Link copied"); }
      if (b.dataset.a === "rm") { delete edits[drawer.n]; saveEdits(); renderAll(); toast("Your edits were removed"); } }); }
  $$("[data-act='show']", dr).forEach(b => b.onclick = () => showInTree(drawer.n));
  $$("[data-act='edit']", dr).forEach(b => b.onclick = () => openEdit(drawer.n));
  $$("[data-tab]", dr).forEach(b => b.onclick = () => { drawer.tab = b.dataset.tab; renderDrawer(); });
  const pb = $("#pathsBtn"); if (pb) pb.onclick = () => { drawer.paths = !drawer.paths; renderDrawer(); };
  $$("[data-n]", dr).forEach(x => x.onclick = () => openPerson(+x.dataset.n));
  $$("[data-sib]", dr).forEach(x => x.onclick = () => openSibling(+x.dataset.sib));
  $$("[data-art]", dr).forEach(x => x.onclick = () => openLightbox(+x.dataset.art));
  $$("[data-place]", dr).forEach(x => x.onclick = () => { const id = x.dataset.place; setView("places"); setTimeout(() => { focusPlace(id); openPlace(id); }, 60); });
  $$("[data-go]", dr).forEach(x => x.onclick = () => setView(x.dataset.go));
  const ta = $("#notesTa"); if (ta) ta.oninput = () => { notes[drawer.n] = ta.value; saveNotes(); };
}

/* place drawer */
function haversine(a, b) { const R = 6371, dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon); const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
function placePeople(id) {
  const out = [];
  knownSlots().forEach(n => { const p = person(n); const evs = (p.events || []).filter(e => e.place === id); if (evs.length) out.push({ n, p, evs }); });
  F.SIBLINGS.forEach((s, i) => { const evs = (s.events || []).filter(e => e.place === id); if (evs.length) out.push({ sib: i, p: s, evs }); });
  return out;
}
function placeEvents(id) { return F.EVENTS.filter(e => e.place === id); }
function placeCount(id) { return placePeople(id).length + placeEvents(id).length; }
function renderPlaceDrawer() {
  const id = drawer.id, pl = F.PLACES[id];
  const near = Object.entries(F.PLACES).filter(([k, v]) => k !== id && haversine(pl, v) < 300);
  const yrs = placeEvents(id).map(e => parseInt(e.year)).filter(y => !isNaN(y));
  const range = yrs.length ? (Math.min(...yrs) === Math.max(...yrs) ? `${yrs[0]}` : `${Math.min(...yrs)} – ${Math.max(...yrs)}`) : pl.region === "Present day" ? "Today" : "";
  const arts = artifactsFor(a => (a.places || []).includes(id));
  const q = (drawer.q || "").toLowerCase();
  const people = placePeople(id).filter(x => !q || (x.p.name + x.evs.map(e => e.type + (e.date || "")).join(" ")).toLowerCase().includes(q));
  const evs = placeEvents(id).filter(e => !q || (e.title + e.year + e.story).toLowerCase().includes(q));
  dr.innerHTML = `
    <div class="dr-top"><div class="left">${near.length ? `<div class="dd" style="position:relative"><button id="nearBtn" style="display:flex;align-items:center;gap:4px">${near.length} nearby ${near.length === 1 ? "place" : "places"} ${ICON.chev}</button><div class="menu near" hidden>${near.map(([k, v]) => `<button data-pl="${k}">${esc(v.name)} <span style="color:var(--faint);margin-left:auto">${Math.round(haversine(pl, v))} km</span></button>`).join("")}</div></div>` : ""}</div><button class="icon-btn" id="drClose">${ICON.x}</button></div>
    <h2 style="font:400 30px/1.1 var(--serif);margin:6px 0 4px">${esc(pl.name)}</h2>
    <div style="font-size:12.5px;color:var(--muted)">${esc(pl.region)}${range ? " · " + esc(range) : ""}${pl.approx ? " · approximate pin" : ""}</div>
    <p class="story" style="font-size:13px;color:var(--muted)">${esc(pl.desc)}</p>
    ${arts.length ? `<div class="thumbs two" style="margin-top:12px">${arts.slice(0, 4).map(({ a, i }) => thumbHTML(a, i)).join("")}</div>` : ""}
    <div class="sec-h"><h4>People &amp; events</h4></div>
    <label class="filter-in">${ICON.search}<input id="plFilter" placeholder="Filter by name, year, or event" value="${esc(drawer.q || "")}" /></label>
    ${people.map(x => `<div class="pe-person"><div class="fam-row" ${x.sib != null ? `data-sib="${x.sib}"` : `data-n="${x.n}"`}><div class="avatar sm">${initials(x.p.name)}</div><div><div class="nm">${esc(x.p.name)}</div><div class="rl">${esc(x.sib != null ? x.p.rel : relLabel(x.n))}</div></div><span class="chev">›</span></div>
      <div class="pe-ev">${x.evs.map(e => `<div>${e.date ? esc(e.date) + " · " : ""}${esc(e.type)}<div class="pl">${esc(pl.name)}</div></div>`).join("")}</div></div>`).join("")}
    ${evs.map(e => `<div class="pe-person"><div class="fam-row" data-ev="${F.EVENTS.indexOf(e)}"><div class="avatar sm" style="background:#EFEDE7">${esc(String(e.year).slice(0, 4))}</div><div><div class="nm">${esc(e.title)}</div><div class="rl">${esc(e.year)} · ${e.kind === "record" ? "Record" : e.kind === "family" ? "Family" : "History"}</div></div><span class="chev">›</span></div></div>`).join("")}
    ${!people.length && !evs.length ? `<p class="empty-note">${q ? "Nothing matches." : "No people or events are recorded here yet."}</p>` : ""}`;
  $("#drClose").onclick = closeDrawer;
  const nb = $("#nearBtn"); if (nb) { const m = nb.nextElementSibling; nb.onclick = e => { e.stopPropagation(); m.hidden = !m.hidden; }; $$("[data-pl]", m).forEach(b => b.onclick = () => { focusPlace(b.dataset.pl); openPlace(b.dataset.pl); }); }
  const f = $("#plFilter"); f.oninput = () => { drawer.q = f.value; const pos = f.selectionStart; renderPlaceDrawer(); const f2 = $("#plFilter"); f2.focus(); f2.setSelectionRange(pos, pos); };
  $$("[data-n]", dr).forEach(x => x.onclick = () => openPerson(+x.dataset.n));
  $$("[data-sib]", dr).forEach(x => x.onclick = () => openSibling(+x.dataset.sib));
  $$("[data-art]", dr).forEach(x => x.onclick = () => openLightbox(+x.dataset.art));
  $$("[data-ev]", dr).forEach(x => x.onclick = () => { const e = F.EVENTS[+x.dataset.ev]; if (e.art) openLightbox(F.ARTIFACTS.findIndex(a => a.id === e.art)); else { setView("timeline"); } });
}

/* ======================================================================
   ARTIFACTS
   ====================================================================== */
let galleryMode = "gallery", galleryZoom = 1;
function docHTML(a) {
  const ft = `<div class="ft">${esc(a.credit)}</div>`;
  if (a.style === "ledger") return `<div class="doc ledger" style="width:${a.w}px;height:${a.h}px"><div class="hd">Census of India 2011<b>District Census Handbook</b>Krishna · Andhra Pradesh</div><table>${a.fields.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("")}</table>${ft}</div>`;
  if (a.style === "strip") return `<div class="doc strip" style="width:${a.w}px;height:${a.h}px"><span>${a.line}</span></div>`;
  if (a.style === "card") return `<div class="doc card" style="width:${a.w}px;height:${a.h}px"><div class="hd">Family record<b>Atluri · Kotturu · Jasti</b></div>${a.rows.map(([k, v]) => `<div class="r"><span>${k}</span><span>${v}</span></div>`).join("")}</div>`;
  if (a.id === "go104") return `<div class="doc order" style="width:${a.w}px;height:${a.h}px"><div class="hd">Government of Andhra Pradesh<b>G.O. Ms. No. 104</b></div><p>Municipal Administration &amp; Urban Development Department.<br/>Dated <span data-a="date">23-03-2017</span>.</p><p>Record summary: Prasadampadu, Vijayawada (Rural) mandal, is included in the <span data-a="metro">Vijayawada metropolitan area</span>.</p>${ft}</div>`;
  return `<div class="doc order" style="width:${a.w}px;height:${a.h}px"><div class="hd">Government of India<b>Act No. 18 of 1969</b></div><p>The Registration of Births and Deaths Act, 1969.</p><p>Record summary: <span data-a="c">the registration of births and deaths is made compulsory</span> throughout India.</p>${ft}</div>`;
}
function mediaThumb(a, maxW, maxH) {
  if (a.kind === "image") return `<img src="${a.src}" alt="${esc(a.title)}" loading="lazy" style="max-width:${maxW}px;max-height:${maxH}px" />`;
  const s = Math.min(maxW / a.w, maxH / a.h);
  return `<div class="g-doc" style="width:${a.w * s}px;height:${a.h * s}px"><div class="doc-wrap" style="transform:scale(${s});transform-origin:top left;width:${a.w}px;height:${a.h}px">${docHTML(a)}</div></div>`;
}
function renderGallery() {
  const g = $("#gallery"), cell = 210 * galleryZoom;
  g.className = galleryMode === "icons" ? "icons" : "";
  g.style.setProperty("--cell", cell + "px");
  const mw = galleryMode === "icons" ? 74 : cell, mh = galleryMode === "icons" ? 74 : cell * .82;
  g.innerHTML = F.ARTIFACTS.map((a, i) => `<div class="g-item" data-art="${i}"><div class="g-media">${mediaThumb(a, mw, mh)}</div><div class="cap">${esc(a.title)}</div></div>`).join("");
  $$(".g-item", g).forEach(x => x.onclick = () => openLightbox(+x.dataset.art));
}

/* ======================================================================
   LIGHTBOX
   ====================================================================== */
const lb = { i: 0, k: 1, tx: 0, ty: 0, anno: null, mode: "annotations", lang: "en", compare: null, side: window.innerWidth > 760 };
const lbEl = $("#lightbox");
function openLightbox(i) { Object.assign(lb, { i, k: 1, tx: 0, ty: 0, anno: null, mode: "annotations", lang: "en", compare: null }); lbEl.hidden = false; renderLightbox(); }
function closeLightbox() { lbEl.hidden = true; }
function pad4(n) { return String(n).padStart(4, "0"); }
function lbMediaHTML(a, withBoxes) {
  if (a.kind === "image") return `<div class="lb-media" data-id="${a.id}"><img src="${a.src}" alt="${esc(a.title)}" draggable="false" />${withBoxes ? (a.annotations || []).map((n, j) => n.box ? `<div class="box" data-j="${j}" style="left:${n.box[0] * 100}%;top:${n.box[1] * 100}%;width:${n.box[2] * 100}%;height:${n.box[3] * 100}%"></div>` : "").join("") : ""}</div>`;
  return `<div class="lb-media doc-media" data-id="${a.id}" data-w="${a.w}" data-h="${a.h}">${docHTML(a)}</div>`;
}
function sizeDocs() {
  $$(".lb-media.doc-media", lbEl).forEach(m => {
    const pane = m.parentElement, W = pane.clientWidth, H = pane.clientHeight - (m.parentElement.classList.contains("pane") ? 30 : 0);
    const w = +m.dataset.w, h = +m.dataset.h, s = Math.min(W / w, H / h, 1.5);
    m.style.width = w * s + "px"; m.style.height = h * s + "px";
    const d = m.firstElementChild; d.style.transform = `scale(${s})`; d.style.transformOrigin = "top left";
  });
}
function renderLightbox() {
  const A = F.ARTIFACTS, a = A[lb.i];
  $("#lbCount").textContent = `${pad4(lb.i + 1)} / ${pad4(A.length)}`;
  const canvas = $("#lbCanvas");
  if (lb.compare != null) {
    const b = A[lb.compare];
    canvas.innerHTML = `<div class="pane">${lbMediaHTML(a, false)}<div class="pane-cap">${esc(a.title)}</div></div><div class="pane">${lbMediaHTML(b, false)}<div class="pane-cap">${esc(b.title)}</div></div>`;
  } else canvas.innerHTML = lbMediaHTML(a, true);
  requestAnimationFrame(() => { sizeDocs(); applyLbTransform(true); });
  $("#lbCaption").innerHTML = `<div class="t">${esc(a.title)}</div><div class="s">${esc(a.credit)}</div>`;
  $("#lbInspector").classList.toggle("off", !lb.side);
  $("#lbSide").classList.toggle("on", lb.side);
  renderInspector();
}
function renderInspector() {
  const a = F.ARTIFACTS[lb.i], ins = $("#lbInspector");
  const langs = Object.keys(a.text || { en: [] });
  const langSel = `<select id="lbLang">${langs.map(l => `<option value="${l}" ${l === lb.lang ? "selected" : ""}>${l === "en" ? "English" : "తెలుగు (Telugu)"}</option>`).join("")}</select>`;
  const src = F.SOURCES[a.source];
  if (lb.mode === "parsed") {
    const paras = (a.text && (a.text[lb.lang] || a.text.en)) || [];
    ins.innerHTML = `<button id="lbBack" style="font-size:12.5px;color:#a19e95;text-align:left">‹ Back to artifact</button>
      <div class="pt-head"><h3>Parsed text</h3>${langSel}</div>
      <div class="pt-body">${paras.map(p => `<p class="${lb.lang === "te" ? "te" : ""}">${esc(p)}</p>`).join("")}</div>
      <div class="lb-credit">${esc(a.credit)}${src && src.url ? `<br/><a href="${src.url}" target="_blank" rel="noopener">View source ↗</a>` : ""}</div>`;
    $("#lbBack").onclick = () => { lb.mode = "annotations"; renderInspector(); };
  } else {
    ins.innerHTML = `<div class="eb">${esc(a.date)} · ${esc(a.eyebrow)}</div><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p>
      ${(a.annotations || []).map((n, j) => `<button class="anno ${lb.anno === j ? "on" : ""}" data-j="${j}"><span class="ic">⌖</span>${esc(n.label)}</button>${lb.anno === j ? `<div class="anno-note">${esc(n.note)}</div>` : ""}`).join("")}
      ${(a.compare || []).map((c, j) => `<button class="anno ${lb.compare != null ? "on" : ""}" data-c="${j}"><span class="ic">⊞</span>Compare · ${esc(c.label)}</button>`).join("")}
      ${(a.people || []).length ? `<div style="margin:14px 0 4px;font-size:12px;color:#8f8c84">People</div><div style="display:flex;flex-wrap:wrap;gap:6px">${a.people.filter(n => person(n)).map(n => `<button class="anno" style="width:auto;margin:0" data-pn="${n}">${esc(person(n).name)}</button>`).join("")}</div>` : ""}
      <div class="lb-credit">${src && src.url ? `<a href="${src.url}" target="_blank" rel="noopener">${esc(src.title)} ↗</a>` : esc(src ? src.title : "")}</div>
      <div class="lb-foot"><button id="lbParsed">Parsed text</button>${langSel}</div>`;
    $$("[data-j]", ins).forEach(b => b.onclick = () => focusAnno(+b.dataset.j));
    $$("[data-c]", ins).forEach(b => b.onclick = () => { const c = a.compare[+b.dataset.c]; lb.compare = lb.compare != null ? null : F.ARTIFACTS.findIndex(x => x.id === c.with); lb.anno = null; lb.k = 1; lb.tx = lb.ty = 0; renderLightbox(); });
    $$("[data-pn]", ins).forEach(b => b.onclick = () => { closeLightbox(); setView("tree"); openPerson(+b.dataset.pn); showInTree(+b.dataset.pn); });
    $("#lbParsed").onclick = () => { lb.mode = "parsed"; renderInspector(); };
  }
  const ls = $("#lbLang"); if (ls) ls.onchange = () => { lb.lang = ls.value; lb.mode = "parsed"; renderInspector(); };
}
function focusAnno(j) {
  const a = F.ARTIFACTS[lb.i], n = a.annotations[j];
  if (lb.compare != null) { lb.compare = null; renderLightbox(); }
  lb.anno = lb.anno === j ? null : j;
  $$(".lb-media .box", lbEl).forEach(b => b.classList.toggle("on", +b.dataset.j === lb.anno));
  $$(".lb-media [data-a]", lbEl).forEach(s => s.classList.toggle("hl", lb.anno != null && s.dataset.a === n.id));
  if (lb.anno != null && n.box) {
    const [bx, by, bw, bh] = n.box, m = $(".lb-media", lbEl), mw = m.offsetWidth, mh = m.offsetHeight;
    const k = clamp(Math.min(.5 / bw, .5 / bh), 1, 3.2);
    lb.k = k; lb.tx = -((bx + bw / 2) - .5) * mw * k; lb.ty = -((by + bh / 2) - .5) * mh * k;
  } else { lb.k = 1; lb.tx = lb.ty = 0; }
  applyLbTransform(false);
  renderInspector();
}
function applyLbTransform(instant) {
  const ms = $$(".lb-media", lbEl);
  ms.forEach(m => { m.classList.toggle("nodelay", !!instant); m.style.transform = lb.compare != null ? "" : `translate(${lb.tx}px,${lb.ty}px) scale(${lb.k})`; });
  $("#lbZ").textContent = Math.round(lb.k * 100) + "%";
}
function lbNav(d) { const N = F.ARTIFACTS.length; Object.assign(lb, { i: (lb.i + d + N) % N, k: 1, tx: 0, ty: 0, anno: null, compare: null, mode: "annotations", lang: "en" }); renderLightbox(); }
$("#lbClose").onclick = closeLightbox;
$("#lbPrev").onclick = () => lbNav(-1); $("#lbNext").onclick = () => lbNav(1);
$("#lbSide").onclick = $("#lbInfo").onclick = () => { lb.side = !lb.side; renderLightbox(); };
$("#lbZin").onclick = () => { lb.k = clamp(lb.k * 1.25, .5, 5); applyLbTransform(false); };
$("#lbZout").onclick = () => { lb.k = clamp(lb.k / 1.25, .5, 5); if (lb.k <= 1) { lb.tx = lb.ty = 0; } applyLbTransform(false); };
(() => {
  const st = $("#lbStage"); let d = null;
  st.addEventListener("pointerdown", e => { if (e.target.closest("button")) return; d = { x: e.clientX, y: e.clientY, tx: lb.tx, ty: lb.ty }; });
  st.addEventListener("pointermove", e => { if (!d) return; lb.tx = d.tx + e.clientX - d.x; lb.ty = d.ty + e.clientY - d.y; applyLbTransform(true); });
  const up = () => { d = null; }; st.addEventListener("pointerup", up); st.addEventListener("pointerleave", up);
  st.addEventListener("wheel", e => { e.preventDefault(); lb.k = clamp(lb.k * Math.exp(-e.deltaY * .0018), .5, 5); applyLbTransform(true); }, { passive: false });
})();

/* ======================================================================
   TIMELINE
   ====================================================================== */
let tlMode = "stories", tlZoom = 1;
function namesList(ns) { const names = ns.filter(n => person(n)).map(n => `<span data-n="${n}" style="cursor:pointer">${esc(person(n).name)}</span>`); return names.length <= 2 ? names.join(" and ") : names.slice(0, -1).join(", ") + ", and " + names[names.length - 1]; }
function renderTimeline() {
  const t = $("#timeline");
  t.style.zoom = tlZoom;
  const list = tlMode === "stories" ? F.EVENTS.filter(e => !e.compact) : F.EVENTS;
  t.innerHTML = list.map(e => {
    const a = e.art ? F.ARTIFACTS.findIndex(x => x.id === e.art) : -1;
    const small = isNaN(parseInt(e.year));
    const chips = (e.people || []).filter(n => person(n));
    if (tlMode === "all" || !e.art) return `<div class="tl-item compact"><div class="tl-year ${small ? "small" : ""}">${esc(e.year)}</div><div class="tl-dot"></div><div class="tl-body"><div class="kind">${e.kind === "record" ? "Record" : e.kind === "family" ? "Family" : "History"}${e.place ? " · " + esc(placeName(e.place)) : ""}</div><h3>${esc(e.title)}</h3><p>${esc(e.story)}</p></div></div>`;
    return `<div class="tl-item"><div class="tl-year ${small ? "small" : ""}">${esc(e.year)}</div><div class="tl-dot"></div>
      <div class="tl-thumb" data-art="${a}">${mediaThumb(F.ARTIFACTS[a], 160, 190)}</div>
      <div class="tl-body"><h3>${esc(e.title)}</h3><p>${esc(e.story)}</p>
      ${chips.length ? `<div class="chips"><div class="stack">${chips.slice(0, 4).map(n => `<div class="avatar xs" style="background:${n === 1 ? "#E6E8E3" : wedgeColor(n)}">${initials(person(n).name)}</div>`).join("")}</div><span class="names">${namesList(chips)}</span></div>` : ""}</div></div>`;
  }).join("");
  $$("[data-art]", t).forEach(x => x.onclick = () => openLightbox(+x.dataset.art));
  $$("[data-n]", t).forEach(x => x.onclick = () => { setView("tree"); openPerson(+x.dataset.n); showInTree(+x.dataset.n); });
}

/* ======================================================================
   PLACES (Leaflet, loaded on demand)
   ====================================================================== */
let map = null, pinLayer = null, placeFilter = "all", baseZoom = 2, selPlace = null;
function loadLeaflet() { return new Promise((res, rej) => { if (window.L) return res(); const s = document.createElement("script"); s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"; s.crossOrigin = ""; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
function initMap() {
  if (map) { setTimeout(() => map.invalidateSize(), 30); return; }
  loadLeaflet().then(() => {
    map = L.map("map", { zoomControl: false, worldCopyJump: true, minZoom: 2, maxZoom: 16, zoomSnap: .25 });
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", { attribution: "Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors", maxZoom: 16 }).addTo(map);
    pinLayer = L.layerGroup().addTo(map);
    map.on("zoomend", () => { drawPins(); updateMapPct(); });
    fitMap(false);
    drawPins();
  }).catch(() => { $("#map").innerHTML = `<p style="padding:120px 40px;text-align:center;color:var(--muted)">The map couldn't load. Check your connection.</p>`; });
}
function visiblePlaces() { return Object.entries(F.PLACES).filter(([, p]) => placeFilter === "all" || p.line === placeFilter); }
function fitMap(anim) { if (!map) return; const b = L.latLngBounds(Object.values(F.PLACES).map(p => [p.lat, p.lon])); map.fitBounds(b, { padding: [90, 90], animate: anim, maxZoom: 5 }); baseZoom = map.getZoom(); updateMapPct(); }
function updateMapPct() { const s = $("#mPct"); if (s && map) s.textContent = Math.round(2 ** (map.getZoom() - baseZoom) * 100) + "%"; }
function focusPlace(id) { if (!map) return; const p = F.PLACES[id]; map.flyTo([p.lat, p.lon], Math.max(map.getZoom(), p.region === "Present day" ? 4 : 10), { duration: .8 }); }
function markPin(id) { selPlace = id; $$(".cl").forEach(c => c.classList.toggle("sel", c.dataset.ids && c.dataset.ids.split(",").includes(id))); }
function drawPins() {
  if (!map) return;
  pinLayer.clearLayers();
  const pts = visiblePlaces().map(([id, p]) => ({ id, p, c: Math.max(placeCount(id), 1), pt: map.latLngToLayerPoint([p.lat, p.lon]) })).sort((a, b) => b.c - a.c);
  const used = new Set(), clusters = [];
  pts.forEach(a => { if (used.has(a.id)) return; const members = pts.filter(b => !used.has(b.id) && a.pt.distanceTo(b.pt) < 48); members.forEach(m => used.add(m.id)); clusters.push({ lead: a, members }); });
  clusters.forEach(cl => {
    const sum = cl.members.reduce((s, m) => s + m.c, 0), ids = cl.members.map(m => m.id);
    const label = cl.members.length > 1 ? cl.lead.p.region.split(" · ").pop() : cl.lead.p.name;
    const icon = L.divIcon({ className: "", iconSize: [0, 0], html: `<div class="cl ${ids.includes(selPlace) ? "sel" : ""}" data-ids="${ids.join(",")}"><div class="dot">${sum}</div><div class="lb">${esc(label)}</div></div>` });
    const mk = L.marker([cl.lead.p.lat, cl.lead.p.lon], { icon, riseOnHover: true }).addTo(pinLayer);
    mk.on("click", () => {
      if (cl.members.length > 1) map.flyToBounds(L.latLngBounds(cl.members.map(m => [m.p.lat, m.p.lon])), { padding: [140, 140], maxZoom: 12, duration: .8 });
      else { openPlace(cl.lead.id); }
    });
  });
}

/* ======================================================================
   SUMMARY
   ====================================================================== */
function inkMap() {
  const L0 = 79.75, L1 = 81.35, B0 = 15.85, B1 = 17.62, k = 300;
  const X = lon => ((lon - L0) * k).toFixed(1), Y = lat => ((B1 - lat) * k).toFixed(1);
  const W = (L1 - L0) * k, H = (B1 - B0) * k;
  const river = [[16.80, 79.75], [16.73, 80.03], [16.66, 80.22], [16.573, 80.358], [16.507, 80.605], [16.36, 80.80], [16.15, 80.95], [15.95, 81.05]];
  const rpath = "M" + river.map(([la, lo]) => `${X(lo)},${Y(la)}`).join(" L");
  const towns = [
    { n: "Narasaraopet", s: "Atluru nearby", la: 16.236, lo: 80.050, big: true, dx: -10, anchor: "end" },
    { n: "Guntur", la: 16.307, lo: 80.437, dx: 8 },
    { n: "Vijayawada", la: 16.506, lo: 80.648, dx: -10, anchor: "end", dy: -8 },
    { n: "Prasadampadu", la: 16.519, lo: 80.689, big: true, dx: 10, dy: 4 },
    { n: "Eluru", la: 16.711, lo: 81.095, dx: 8 },
    { n: "Machilipatnam", la: 16.188, lo: 81.139, dx: -8, anchor: "end" },
    { n: "Khammam", la: 17.247, lo: 80.151, dx: 8 },
    { n: "Kamepalli", s: "Jastipalli nearby", la: 17.45, lo: 80.268, big: true, dx: 10 }
  ];
  const sb = 25 / 106.6 * k;
  return `<svg viewBox="-10 -10 ${W + 20} ${H + 20}" role="img" aria-label="Map of the family's places in Andhra Pradesh and Telangana" style="width:100%;height:auto;font-family:Newsreader,Georgia,serif">
    <rect x="-10" y="-10" width="${W + 20}" height="${H + 20}" fill="#fff"/>
    <path d="${rpath}" fill="none" stroke="#1e1d1a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="${X(80.25)}" y="${Y(16.70)}" font-size="13" font-style="italic" fill="#1e1d1a" transform="rotate(-14 ${X(80.25)} ${Y(16.70)})">Krishna River</text>
    <line x1="${X(80.648)}" y1="${Y(16.506)}" x2="${X(81.095)}" y2="${Y(16.711)}" stroke="#1e1d1a" stroke-width="1.2" stroke-dasharray="5 4"/>
    <text x="${X(80.86)}" y="${Y(16.66)}" font-size="11" fill="#555" transform="rotate(-24 ${X(80.86)} ${Y(16.66)})">Vijayawada–Eluru road</text>
    ${towns.map(t => `<circle cx="${X(t.lo)}" cy="${Y(t.la)}" r="${t.big ? 4.5 : 3}" fill="${t.big ? "#1e1d1a" : "#fff"}" stroke="#1e1d1a" stroke-width="1.4"/>
      <text x="${+X(t.lo) + (t.dx || 8)}" y="${+Y(t.la) + (t.dy || 4)}" font-size="${t.big ? 15 : 12.5}" text-anchor="${t.anchor || "start"}" fill="#1e1d1a">${t.n}</text>
      ${t.s ? `<text x="${+X(t.lo) + (t.dx || 8)}" y="${+Y(t.la) + (t.dy || 4) + 15}" font-size="11.5" font-style="italic" text-anchor="${t.anchor || "start"}" fill="#4A7BA7">${t.s}</text>` : ""}`).join("")}
    <text x="${X(81.0)}" y="${Y(15.95)}" font-size="13" font-style="italic" letter-spacing="2" fill="#777">Bay of Bengal</text>
    <g transform="translate(20 ${H - 30})"><line x1="0" y1="0" x2="${sb}" y2="0" stroke="#1e1d1a" stroke-width="1.5"/><line x1="0" y1="-4" x2="0" y2="4" stroke="#1e1d1a"/><line x1="${sb}" y1="-4" x2="${sb}" y2="4" stroke="#1e1d1a"/><text x="${sb / 2}" y="16" font-size="11" text-anchor="middle">25 km</text></g>
    <g transform="translate(${W - 24} 28)"><path d="M0 -18 L6 6 L0 2 L-6 6 Z" fill="#1e1d1a"/><text y="22" font-size="12" text-anchor="middle">N</text></g>
  </svg>`;
}
const fn = (i) => `<sup data-fn="${i}">${i}</sup>`;
const pl = (n, t) => `<span class="person-link" data-n="${n}">${t || esc(person(n).name)}</span>`;
function renderSummary() {
  const s = $("#summary");
  s.innerHTML = `
  <h1>${esc(F.familyName)}</h1>
  <div class="chapter" id="ch1"><div class="rule"></div>
    <div class="eb">Atluri · Chapter 1 · Origins</div><h2>A name from Palnadu</h2>
    <p class="lead">Every Telugu family carries a village in its name. For the Atluris, that village is Atluru.</p>
    <p>Telugu house names, the surname that comes first in a name like Atluri Rambabu, usually come from a place where the family once lived. Community registries of these names list Atluri in one line: <i>Atluru village, Nasaraopeta</i>, the old name of Narasaraopet.${fn(1)}</p>
    <p>On the 1908 Imperial Gazetteer map of the Madras Presidency, Narasaraopet sits in Guntur district at the edge of the Palnad country, about seventy kilometres southwest of Bezwada, today's Vijayawada.${fn(2)}</p>
    <p>We haven't found any record of when an Atluri ancestor left Atluru for the country around Bezwada, or who it was. Those generations still live only in family memory.</p>
    <figure>${inkMap()}<figcaption>From Atluru near Narasaraopet to Prasadampadu on the Eluru road, with Jastipalli to the north. Towns are placed to scale; the river's course is approximate.</figcaption></figure>
  </div>
  <div class="chapter" id="ch2"><div class="rule"></div>
    <div class="eb">Atluri · Chapter 2 · Prasadampadu</div><h2>The village on the Eluru road</h2>
    <p class="lead">The earliest Atluris the family names are ${pl(4)} and ${pl(5)}.</p>
    <p>Their son ${pl(2)} comes from Prasadampadu, a village just east of Vijayawada on the road to Eluru.${fn(3)} A few kilometres to the west, the Prakasam Barrage was completed across the Krishna in 1957.${fn(4)}</p>
    <p>At the 2011 census, Prasadampadu had 13,941 people on 2.40 square kilometres.${fn(3)} In March 2017 a government order made it part of the Vijayawada metropolitan area.${fn(5)} In 2022 it moved from Krishna district to the newly formed NTR district.</p>
    <figure><img src="assets/prasadampadu-ah45.jpg" alt="AH-45 highway in Prasadampadu" loading="lazy" /><figcaption>The road through Prasadampadu, January 2017. Photograph by IM3847, CC BY-SA 4.0.</figcaption></figure>
  </div>
  <div class="chapter" id="ch3"><div class="rule"></div>
    <div class="eb">Kotturu · Jasti · Chapter 3</div><h2>Radhika's people</h2>
    <p class="lead">On the other side of the tree, two families meet in ${pl(3, "Radhika")}.</p>
    <p>Radhika is the daughter of ${pl(6)}. Her mother was a daughter of ${pl(14)}. That makes Raghavaiah ${esc(F.rootName)}'s great-grandfather, and the oldest person named in this tree so far.${fn(6)}</p>
    <p>By the same registry tradition, the Jasti house name comes from Jastipalli, a village near Kamepalli in what is now Khammam district, north of the Krishna.${fn(7)} On the 1908 map, that country lies around Khammamett.${fn(2)}</p>
    <p>This chapter still needs the first name of Raghavaiah's daughter, Radhika's mother, and the native village of the Kotturu family.</p>
  </div>
  <div class="chapter" id="ch4"><div class="rule"></div>
    <div class="eb">Atluri · Chapter 4 · 2002 –</div><h2>Across the ocean</h2>
    <p>${pl(2, "Rambabu Atluri")} and ${pl(3, "Radhika Kotturu")} made their home in the United States, where they raised ${pl(1, "Aarya")}, born in 2002, and Aarya's brother Maurya.${fn(6)}</p>
    <p>That's where this archive begins: eight names, four generations and three family lines that come together in one household.</p>
    <p>Birth and death registration only became compulsory in India in 1969.${fn(8)} The generations before the grandparents won't be found in civil registers. They're kept elsewhere: in the memories of the eldest relatives, in horoscopes, in the land records of Prasadampadu, and in the registers of temple priests. Each name found there adds another ring to the tree.</p>
  </div>
  <div class="notes"><h3>Notes</h3><ol>
    <li id="fn1"><a href="${F.SOURCES.S4.url}" target="_blank" rel="noopener">Kamma Bidda, “Surnames &amp; Villages.”</a> Community-compiled.</li>
    <li id="fn2"><a href="${F.SOURCES.S6.url}" target="_blank" rel="noopener">Imperial Gazetteer Atlas of India (1908), Plate 42.</a></li>
    <li id="fn3"><a href="${F.SOURCES.S2.url}" target="_blank" rel="noopener">Wikipedia, “Prasadampadu”</a>; Census of India 2011, District Census Handbook, Krishna.</li>
    <li id="fn4"><a href="${F.SOURCES.S7.url}" target="_blank" rel="noopener">Wikipedia, “Vijayawada.”</a></li>
    <li id="fn5">G.O. Ms. No. 104, Municipal Administration &amp; Urban Development Department, 23 March 2017, as cited by Wikipedia.</li>
    <li id="fn6">Family record given by Aarya Atluri, December 2026.</li>
    <li id="fn7"><a href="${F.SOURCES.S5.url}" target="_blank" rel="noopener">“Surname (House name) Village/Place of kamma people.”</a> Community-compiled.</li>
    <li id="fn8"><a href="${F.SOURCES.S8.url}" target="_blank" rel="noopener">Registration of Births and Deaths Act, 1969.</a></li>
  </ol></div>`;
  $$(".person-link", s).forEach(x => x.onclick = () => { setView("tree"); openPerson(+x.dataset.n); showInTree(+x.dataset.n); });
  $$("sup[data-fn]", s).forEach(x => x.onclick = () => $("#fn" + x.dataset.fn).scrollIntoView({ behavior: "smooth", block: "center" }));
  const chapters = $$(".chapter", s), rail = $("#rail");
  rail.innerHTML = chapters.map((c, i) => `<button data-c="${c.id}" title="Chapter ${i + 1}"></button>`).join("");
  $$("button", rail).forEach(b => b.onclick = () => $("#" + b.dataset.c).scrollIntoView({ behavior: "smooth" }));
  const sc = $("#view-summary");
  const upd = () => { let cur = chapters[0].id; chapters.forEach(c => { if (c.getBoundingClientRect().top < window.innerHeight * .4) cur = c.id; }); $$("button", rail).forEach(b => b.classList.toggle("on", b.dataset.c === cur)); };
  sc.onscroll = upd; upd();
}
function downloadSummary() {
  const css = `body{font-family:Georgia,serif;max-width:660px;margin:60px auto;padding:0 24px;color:#1e1d1a;line-height:1.62;font-size:18px}h1{text-align:center;font-weight:400;font-size:46px}h2{text-align:center;font-weight:400}.eb{text-align:center;font-style:italic;color:#4A7BA7;font-size:14px}.rule{width:34px;height:1px;background:#ccc;margin:30px auto}sup{color:#4A7BA7;font-size:10px}figcaption{text-align:center;font-style:italic;color:#4A7BA7;font-size:14px}img{width:100%}.notes{font-family:sans-serif;font-size:13px;color:#555}.lead{font-style:italic}`;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${F.familyName}</title><style>${css}</style></head><body>${$("#summary").innerHTML.replace(/src="assets\//g, 'src="' + location.origin + location.pathname.replace(/[^/]*$/, "") + 'assets/')}</body></html>`;
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); a.download = "the-atluri-family.html"; a.click(); URL.revokeObjectURL(a.href);
}

/* ======================================================================
   SEARCH PALETTE
   ====================================================================== */
const pal = $("#palette"), palIn = $("#palInput"), palList = $("#palList");
let palItems = [], palSel = 0;
function openPalette() { pal.hidden = false; palIn.value = ""; renderPalette(); setTimeout(() => palIn.focus(), 10); }
function closePalette() { pal.hidden = true; }
function renderPalette() {
  const q = palIn.value.trim().toLowerCase();
  const m = s => !q || String(s).toLowerCase().includes(q);
  const groups = [
    ["People", [...knownSlots().map(n => ({ t: person(n).name, s: relLabel(n), k: person(n).tel, go: () => { setView("tree"); openPerson(n); showInTree(n); } })),
                ...F.SIBLINGS.map((x, i) => ({ t: x.name, s: x.rel, k: x.tel, go: () => { setView("tree"); openSibling(i); } }))]],
    ["Places", Object.entries(F.PLACES).map(([id, p]) => ({ t: p.name, s: p.region, k: p.tel, go: () => { setView("places"); setTimeout(() => { focusPlace(id); openPlace(id); }, 300); } }))],
    ["Artifacts", F.ARTIFACTS.map((a, i) => ({ t: a.title, s: a.eyebrow, go: () => openLightbox(i) }))],
    ["Events", F.EVENTS.map(e => ({ t: e.title, s: e.year, k: e.story, go: () => setView("timeline") }))]
  ];
  palItems = []; let h = "";
  groups.forEach(([g, items]) => { const f = items.filter(i => m(i.t) || m(i.s) || m(i.k || "")); if (!f.length) return; h += `<div class="pal-g">${g}</div>`; f.slice(0, 8).forEach(i => { h += `<div class="pal-i" data-i="${palItems.length}"><span>${esc(i.t)}</span><span class="s">${esc(i.s)}</span></div>`; palItems.push(i); }); });
  palList.innerHTML = h || `<div class="pal-g">No results</div>`;
  palSel = 0; markPal();
  $$(".pal-i", palList).forEach(x => { x.onclick = () => { closePalette(); palItems[+x.dataset.i].go(); }; x.onmouseenter = () => { palSel = +x.dataset.i; markPal(); }; });
}
function markPal() { $$(".pal-i", palList).forEach(x => x.classList.toggle("on", +x.dataset.i === palSel)); const on = $(".pal-i.on", palList); on && on.scrollIntoView({ block: "nearest" }); }
palIn.oninput = renderPalette;
palIn.onkeydown = e => {
  if (e.key === "ArrowDown") { palSel = Math.min(palSel + 1, palItems.length - 1); markPal(); e.preventDefault(); }
  if (e.key === "ArrowUp") { palSel = Math.max(palSel - 1, 0); markPal(); e.preventDefault(); }
  if (e.key === "Enter" && palItems[palSel]) { closePalette(); palItems[palSel].go(); }
};
pal.onclick = e => { if (e.target === pal) closePalette(); };
$("#searchBtn").onclick = openPalette;

document.addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); pal.hidden ? openPalette() : closePalette(); return; }
  if (e.key === "Escape") {
    if (!pal.hidden) return closePalette();
    if (!lbEl.hidden) { if (lb.compare != null) { lb.compare = null; renderLightbox(); } else closeLightbox(); return; }
    if (drawer) return closeDrawer();
  }
  if (!lbEl.hidden && e.key === "ArrowRight") lbNav(1);
  if (!lbEl.hidden && e.key === "ArrowLeft") lbNav(-1);
});

/* ======================================================================
   EDITING
   ====================================================================== */
const dlg = $("#editDlg"); let editing = null;
function frontier() { const out = []; knownSlots().forEach(n => [2 * n, 2 * n + 1].forEach(c => { if (!person(c) && gen(c) <= 14) out.push(c); })); return out; }
function openEdit(n) {
  const fromPlus = n == null;
  const fr = frontier();
  if (fromPlus) n = fr[0];
  editing = n;
  $("#slotRow").hidden = !fromPlus;
  if (fromPlus) { $("#f-slot").innerHTML = fr.map(c => `<option value="${c}">${c % 2 === 0 ? "Father" : "Mother"} of ${esc(pName(c >> 1))} (${esc(relLabel(c))})</option>`).join(""); $("#f-slot").onchange = e => { editing = +e.target.value; fillEdit(); }; }
  fillEdit();
  dlg.showModal();
}
function fillEdit() {
  const n = editing, cur = person(n) || {};
  $("#dlgTitle").textContent = person(n) ? "Edit details" : "Add ancestor";
  $("#dlgSub").textContent = relLabel(n) + (n > 1 ? ` · ${n % 2 === 0 ? "father" : "mother"} of ${pName(n >> 1)}` : "");
  $("#f-name").value = cur.partial ? "" : (cur.name || "");
  $("#f-name").placeholder = cur.maiden ? `First name (née ${cur.maiden})` : "e.g. Atluri Venkata Subbaiah";
  $("#f-tel").value = cur.partial ? "" : (cur.tel || "");
  $("#f-born").value = cur.born || ""; $("#f-died").value = cur.died || "";
  $("#f-place").value = cur.place || "";
  $("#f-conf").value = cur.conf === "record" ? "record" : "family";
  $("#f-src").value = cur.srcText || "";
  $("#f-story").value = cur.story || "";
  $("#dlgClear").style.display = edits[n] ? "" : "none";
}
$("#editForm").addEventListener("submit", e => {
  if (!e.submitter || e.submitter.value !== "save") return;
  const base = F.PEOPLE[editing] || {};
  const v = id => $(id).value.trim();
  let name = v("#f-name");
  if (base.maiden && name && !name.includes(base.maiden) && base.partial) name = name; // keep as typed
  edits[editing] = { ...base, partial: false, name, tel: v("#f-tel") || (base.partial ? "" : base.tel), born: v("#f-born"), died: v("#f-died"), place: v("#f-place"), conf: v("#f-conf"), srcText: v("#f-src"), story: v("#f-story") || base.story, src: base.src || [], events: base.events || [] };
  saveEdits(); renderAll(); openPerson(editing); toast("Saved in this browser. Use Export to share.");
});
$("#dlgClear").onclick = () => { delete edits[editing]; saveEdits(); dlg.close(); renderAll(); openPerson(editing); toast("Removed"); };
$("#plusBtn").onclick = () => openEdit(null);

/* brand menu */
const bm = $("#brandMenu");
$("#brandBtn").onclick = e => { e.stopPropagation(); closeMenus(bm); bm.hidden = !bm.hidden; };
$$("button[data-act]", bm).forEach(b => b.onclick = () => {
  bm.hidden = true;
  const a = b.dataset.act;
  if (a === "export") { const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), edits, notes }, null, 2)], { type: "application/json" }); const l = document.createElement("a"); l.href = URL.createObjectURL(blob); l.download = "atluri-family-additions.json"; l.click(); URL.revokeObjectURL(l.href); }
  if (a === "about") $("#aboutDlg").showModal();
  if (a === "reset" && confirm("Remove everything you've added in this browser?")) { edits = {}; notes = {}; saveEdits(); saveNotes(); renderAll(); toast("Cleared"); }
});
$("#importFile").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const j = JSON.parse(await f.text()); edits = { ...edits, ...(j.edits || {}) }; notes = { ...notes, ...(j.notes || {}) }; saveEdits(); saveNotes(); renderAll(); toast(`Imported ${Object.keys(j.edits || {}).length} people`); } catch (_) { toast("That file couldn't be read"); } e.target.value = ""; bm.hidden = true; };

function renderAll() { if (view === "tree") renderTree(); if (view === "timeline") renderTimeline(); if (view === "summary") renderSummary(); if (drawer) renderDrawer(); if (map) drawPins(); }

/* tabs */
$$("#tabs button").forEach(b => b.onclick = () => setView(b.dataset.v));
let rsT; window.addEventListener("resize", () => { if (view === "tree") { clearTimeout(rsT); rsT = setTimeout(() => fitTree(false), 120); } if (!lbEl.hidden) { sizeDocs(); } });

/* boot */
const [hv, hp] = location.hash.slice(1).split("/");
setView(["tree", "artifacts", "timeline", "places", "summary"].includes(hv) ? hv : "tree", false);
if (hv === "tree" && hp && /^p\d+$/.test(hp)) { const n = +hp.slice(1); openPerson(n); setTimeout(() => showInTree(n), 100); }
})();
