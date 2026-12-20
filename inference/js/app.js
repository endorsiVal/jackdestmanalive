/**
 * Ultra-Minimal UI Controller for jackdestmanalive.com/inference.
 * Zero-friction local AI chat, interactive Token X-Ray Probability Inspector,
 * beginner-friendly Lab parameter drawer, A/B Replay, and On-Device Benchmark Suite.
 */

import { MODEL_CATALOG, STARTER_PROMPTS, getModelById } from './models.js';
import { LocalInferenceEngine } from './engine.js';
import { clearCachedModels, listCachedModels } from './gguf.js';

const engine = new LocalInferenceEngine();

// Application State
const state = {
  selectedModelId: MODEL_CATALOG[0].id,
  loadedModelId: null,
  loadedBackendPref: 'auto',
  localFile: null,
  messages: [],        // { role, content, tokens?, meta? }
  xrayEnabled: false,
  labOpen: false,
  benchOpen: false,
  loading: false,
  cachedMap: new Map(),
  params: {
    temperature: 0.6,
    topP: 0.9,
    maxTokens: 384,
    repetitionPenalty: 1.08,
    speculative: true,
    enableThinking: false,
    backend: 'auto',
    systemPrompt: MODEL_CATALOG[0].defaultSystem,
  },
};

// DOM Elements
const $ = (id) => document.getElementById(id);
const els = {
  modelSelect: $('model-select'),
  fileInput: $('gguf-file-input'),
  liveStatus: $('live-status'),
  btnXray: $('btn-xray'),
  btnLab: $('btn-lab'),
  btnBench: $('btn-bench'),
  btnClear: $('btn-clear'),
  btnTheme: $('btn-theme'),
  progressTrack: $('progress-track'),
  progressFill: $('progress-fill'),
  stage: $('stage'),
  emptyState: $('empty-state'),
  starterList: $('starter-list'),
  hwHint: $('hw-hint'),
  messages: $('messages'),
  loadBanner: $('load-banner'),
  loadBannerText: $('load-banner-text'),
  composerForm: $('composer-form'),
  promptInput: $('prompt-input'),
  btnLoadFile: $('btn-load-file'),
  btnSend: $('btn-send'),
  sendIcon: $('send-icon'),
  labDrawer: $('lab-drawer'),
  btnCloseLab: $('btn-close-lab'),
  paramTemp: $('param-temp'),
  valTemp: $('val-temp'),
  paramTopp: $('param-topp'),
  valTopp: $('val-topp'),
  paramMaxtok: $('param-maxtok'),
  valMaxtok: $('val-maxtok'),
  paramRep: $('param-rep'),
  valRep: $('val-rep'),
  paramSpec: $('param-spec'),
  paramThinking: $('param-thinking'),
  thinkingSection: $('thinking-section'),
  paramBackend: $('param-backend'),
  backendDetail: $('backend-detail'),
  paramSystem: $('param-system'),
  btnClearCache: $('btn-clear-cache'),
  cacheInfo: $('cache-info'),
  benchModal: $('bench-modal'),
  btnCloseBench: $('btn-close-bench'),
  btnRunBench: $('btn-run-bench'),
  benchProgress: $('bench-progress'),
  benchResults: $('bench-results'),
  xrayPopover: $('xray-popover'),
  dropOverlay: $('drop-overlay'),
};

// ---------------------------------------------------------------------------
// Theme & Initialization
// ---------------------------------------------------------------------------

function initTheme() {
  const saved = localStorage.getItem('inference_theme');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = saved || (prefersDark ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('inference_theme', next);
}

async function refreshCacheState() {
  state.cachedMap = await listCachedModels();
  renderModelSelect();
  if (state.cachedMap.size === 0) {
    els.cacheInfo.textContent = 'No models cached yet. Downloaded models stay stored locally for offline use.';
  } else {
    let totalBytes = 0;
    for (const sz of state.cachedMap.values()) totalBytes += sz;
    els.cacheInfo.textContent = `${state.cachedMap.size} model${state.cachedMap.size > 1 ? 's' : ''} cached locally (${(totalBytes / 1e6).toFixed(0)} MB) · instant offline reload.`;
  }
}

function renderModelSelect() {
  const prev = state.selectedModelId;
  els.modelSelect.innerHTML = '';
  for (const m of MODEL_CATALOG) {
    const opt = document.createElement('option');
    opt.value = m.id;
    const isCached = state.cachedMap.has(m.id);
    opt.textContent = `${m.name} · ${m.sizeLabel}${isCached ? ' ✓' : ''}`;
    els.modelSelect.appendChild(opt);
  }
  if (state.localFile) {
    const opt = document.createElement('option');
    opt.value = '__local__';
    opt.textContent = `${state.localFile.name} · ${(state.localFile.size / 1e6).toFixed(0)} MB`;
    els.modelSelect.appendChild(opt);
  }
  const customOpt = document.createElement('option');
  customOpt.value = '__pick_file__';
  customOpt.textContent = '+ Open local .gguf file…';
  els.modelSelect.appendChild(customOpt);
  els.modelSelect.value = state.localFile && prev === '__local__' ? '__local__' : prev;
}

let userEditedSystemPrompt = false;

function applyModelDefaults(modelInfo) {
  if (!modelInfo) return;
  if (!userEditedSystemPrompt && modelInfo.defaultSystem !== undefined) {
    state.params.systemPrompt = modelInfo.defaultSystem;
    if (els.paramSystem) els.paramSystem.value = modelInfo.defaultSystem;
  }
  if (modelInfo.defaultTemperature !== undefined) {
    state.params.temperature = modelInfo.defaultTemperature;
    if (els.paramTemp) els.paramTemp.value = String(modelInfo.defaultTemperature);
    if (els.valTemp) els.valTemp.textContent = modelInfo.defaultTemperature.toFixed(2);
  }
  if (modelInfo.defaultTopP !== undefined) {
    state.params.topP = modelInfo.defaultTopP;
    if (els.paramTopp) els.paramTopp.value = String(modelInfo.defaultTopP);
    if (els.valTopp) els.valTopp.textContent = modelInfo.defaultTopP.toFixed(2);
  }
  if (modelInfo.defaultRepetitionPenalty !== undefined) {
    state.params.repetitionPenalty = modelInfo.defaultRepetitionPenalty;
    if (els.paramRep) els.paramRep.value = String(modelInfo.defaultRepetitionPenalty);
    if (els.valRep) els.valRep.textContent = modelInfo.defaultRepetitionPenalty.toFixed(2);
  }
  if (els.thinkingSection) {
    els.thinkingSection.hidden = !modelInfo.supportsThinking;
  }
  renderStarters();
}

function renderStarters() {
  els.starterList.innerHTML = '';
  const activeModel = state.selectedModelId !== '__local__' ? getModelById(state.selectedModelId) : null;
  const starters = (activeModel && activeModel.starterPrompts) ? activeModel.starterPrompts : STARTER_PROMPTS;
  for (const s of starters) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'starter-btn';
    btn.textContent = s.label;
    btn.addEventListener('click', () => {
      els.promptInput.value = s.prompt;
      autoResizeInput();
      handleSend();
    });
    els.starterList.appendChild(btn);
  }
}

async function initHardwareHint() {
  const hw = await engine.detectHardware();
  const parts = [];
  if (hw.webgpuHardware) {
    parts.push(`WebGPU ready (${hw.webgpuAdapter || 'Hardware GPU'})`);
  } else {
    parts.push(`WASM Relaxed-SIMD (${hw.cores} cores${hw.crossOriginIsolated ? ' · SAB' : ''})`);
  }
  parts.push('100% local · $0');
  els.hwHint.textContent = parts.join(' · ');
  if (hw.webgpuHardware) {
    els.backendDetail.textContent = `Detected hardware GPU (${hw.webgpuAdapter}). Auto uses hyper-fused WebGPU DP4A kernels.`;
  } else {
    els.backendDetail.textContent = `No hardware WebGPU GPU detected. Auto uses Rust WASM Relaxed-SIMD across ${hw.cores} cores${hw.crossOriginIsolated ? ' with SharedArrayBuffer spin-barrier' : ''}.`;
  }
}

// ---------------------------------------------------------------------------
// Progress & Model Loading
// ---------------------------------------------------------------------------

function setProgress(pct, label = '') {
  if (pct === null) {
    els.progressTrack.classList.remove('active');
    els.progressFill.style.width = '0%';
    els.loadBanner.hidden = true;
    return;
  }
  els.progressTrack.classList.add('active');
  els.progressFill.style.width = `${Math.max(2, Math.min(100, pct))}%`;
  if (label) {
    els.loadBanner.hidden = false;
    els.loadBannerText.textContent = label;
  }
}

async function ensureModelLoaded() {
  const targetId = state.selectedModelId;
  const needReload = !engine.isLoaded() ||
    state.loadedModelId !== targetId ||
    state.loadedBackendPref !== state.params.backend;

  if (!needReload) return true;
  if (state.loading) return false;

  state.loading = true;
  els.btnSend.disabled = true;

  const isLocal = targetId === '__local__' && state.localFile;
  const modelInfo = isLocal ? null : getModelById(targetId);
  const displayName = isLocal ? state.localFile.name : modelInfo.name;

  try {
    setProgress(4, `Loading ${displayName}…`);
    els.liveStatus.textContent = `loading…`;

    const res = await engine.loadModel({
      modelInfo,
      file: isLocal ? state.localFile : null,
      preferredBackend: state.params.backend,
      maxSeq: 2048,
      onProgress: (p) => {
        if (p.phase === 'download') {
          const pct = p.total > 0 ? (p.loaded / p.total) * 82 : 10;
          const mb = (p.loaded / 1e6).toFixed(0);
          const tot = (p.total / 1e6).toFixed(0);
          const spd = p.mbps ? ` · ${p.mbps.toFixed(1)} MB/s` : '';
          setProgress(pct, `Downloading ${displayName} · ${mb}/${tot} MB${spd} (caching locally)`);
        } else if (p.phase === 'cache') {
          setProgress(70, `Loaded ${displayName} from local cache…`);
        } else if (p.phase === 'parse') {
          setProgress(85, `Parsing GGUF & tokenizer…`);
        } else if (p.phase === 'prepare') {
          const pct = 86 + (p.loaded / Math.max(1, p.total)) * 13;
          setProgress(pct, `Repacking weights to aligned Q4A · layer ${p.loaded}/${p.total}`);
        }
      },
    });

    state.loadedModelId = targetId;
    state.loadedBackendPref = state.params.backend;
    els.liveStatus.textContent = `${res.backend.label}`;
    els.thinkingSection.hidden = !(modelInfo ? modelInfo.supportsThinking : /qwen3/i.test(res.config.arch));
    setProgress(null);
    await refreshCacheState();
    return true;
  } catch (err) {
    setProgress(null);
    els.liveStatus.textContent = 'load error';
    appendSystemNotice(`Could not load ${displayName}: ${err.message}`);
    return false;
  } finally {
    state.loading = false;
    els.btnSend.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Minimal Safe Markdown & Thinking-Trace Renderer
// ---------------------------------------------------------------------------

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderMarkdown(raw) {
  // Extract optional Qwen3 <think>...</think> block
  let thinkHtml = '';
  let body = raw;
  const thinkOpen = body.indexOf('<think>');
  if (thinkOpen !== -1) {
    const thinkClose = body.indexOf('</think>', thinkOpen + 7);
    if (thinkClose !== -1) {
      const thought = body.slice(thinkOpen + 7, thinkClose).trim();
      body = (body.slice(0, thinkOpen) + body.slice(thinkClose + 8)).trimStart();
      if (thought) {
        thinkHtml = `<details class="think-block"><summary>Thought process</summary><div class="think-content">${escapeHtml(thought)}</div></details>`;
      }
    } else {
      // Currently streaming inside <think>
      const thought = body.slice(thinkOpen + 7).trimStart();
      body = body.slice(0, thinkOpen);
      thinkHtml = `<details class="think-block" open><summary>Thinking…</summary><div class="think-content">${escapeHtml(thought)}</div></details>`;
    }
  }

  // Split fenced code blocks first
  const segments = body.split(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g);
  let html = '';
  for (let i = 0; i < segments.length; i++) {
    if (i % 3 === 0) {
      const text = segments[i];
      if (!text) continue;
      // Split paragraphs
      const paras = text.split(/\n{2,}/);
      for (const para of paras) {
        const trimmed = para.trim();
        if (!trimmed) continue;
        // Check bullet list
        const lines = trimmed.split('\n');
        if (lines.every((l) => /^[-*•]\s+/.test(l.trim()))) {
          html += '<ul>' + lines.map((l) => `<li>${formatInline(l.trim().replace(/^[-*•]\s+/, ''))}</li>`).join('') + '</ul>';
        } else if (lines.every((l) => /^\d+\.\s+/.test(l.trim()))) {
          html += '<ol>' + lines.map((l) => `<li>${formatInline(l.trim().replace(/^\d+\.\s+/, ''))}</li>`).join('') + '</ol>';
        } else {
          html += `<p>${lines.map(formatInline).join('<br />')}</p>`;
        }
      }
    } else if (i % 3 === 2) {
      html += `<pre><code>${escapeHtml(segments[i].replace(/\n$/, ''))}</code></pre>`;
    }
  }

  return thinkHtml + html;
}

function formatInline(s) {
  let out = escapeHtml(s);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return out;
}

// ---------------------------------------------------------------------------
// Token X-Ray Inspector Popover
// ---------------------------------------------------------------------------

function showXrayPopover(spanEl, rec) {
  const pop = els.xrayPopover;
  const displayTok = rec.display.replace(/\n/g, '↵').replace(/ /g, '·');
  const pct = (rec.prob * 100).toFixed(1);
  const ent = rec.entropy.toFixed(2);

  let candHtml = '';
  for (const c of rec.candidates) {
    const cp = (c.prob * 100).toFixed(1);
    const label = escapeHtml(c.text.replace(/\n/g, '↵').replace(/ /g, '·'));
    candHtml += `
      <div class="xray-cand">
        <div class="xray-cand-label">
          <span class="xray-cand-text">${label || '∅'}</span>
          <div class="xray-bar-track"><div class="xray-bar-fill" style="width:${Math.max(2, c.prob * 100)}%"></div></div>
        </div>
        <span class="xray-cand-pct">${cp}%</span>
      </div>`;
  }

  pop.innerHTML = `
    <div class="xray-head">
      <span class="xray-tok">"${escapeHtml(displayTok)}"</span>
      <span class="xray-id">#${rec.id}</span>
    </div>
    <div class="xray-stats">
      <span>p=${pct}%</span>
      <span>H=${ent}b</span>
      ${rec.speculated ? '<span class="xray-spec-tag">draft accepted</span>' : ''}
    </div>
    ${candHtml}
  `;

  pop.hidden = false;
  const rect = spanEl.getBoundingClientRect();
  const pw = 268;
  const ph = pop.offsetHeight || 180;
  let left = rect.left;
  if (left + pw > window.innerWidth - 12) left = window.innerWidth - pw - 12;
  if (left < 12) left = 12;
  let top = rect.bottom + 6;
  if (top + ph > window.innerHeight - 12) top = Math.max(12, rect.top - ph - 6);
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

function hideXrayPopover() {
  els.xrayPopover.hidden = true;
  document.querySelectorAll('.tok-span.selected').forEach((n) => n.classList.remove('selected'));
}

function renderAssistantContent(bodyEl, msg) {
  if (state.xrayEnabled && msg.tokens && msg.tokens.length > 0) {
    bodyEl.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'xray-stream';
    for (const rec of msg.tokens) {
      const sp = document.createElement('span');
      sp.className = `tok-span${rec.speculated ? ' speculated' : ''}`;
      sp.textContent = rec.piece;
      sp.addEventListener('click', (e) => {
        e.stopPropagation();
        document.querySelectorAll('.tok-span.selected').forEach((n) => n.classList.remove('selected'));
        sp.classList.add('selected');
        showXrayPopover(sp, rec);
      });
      sp.addEventListener('mouseenter', () => showXrayPopover(sp, rec));
      wrap.appendChild(sp);
    }
    bodyEl.appendChild(wrap);
  } else {
    bodyEl.innerHTML = renderMarkdown(msg.content || '');
  }
}

function rerenderAllAssistantMessages() {
  const nodes = els.messages.querySelectorAll('.msg-assistant');
  let aiIdx = 0;
  for (const m of state.messages) {
    if (m.role !== 'assistant') continue;
    const node = nodes[aiIdx++];
    if (!node) continue;
    const bodyEl = node.querySelector('.msg-body');
    if (bodyEl) renderAssistantContent(bodyEl, m);
  }
}

// ---------------------------------------------------------------------------
// Messaging & Streaming Generation
// ---------------------------------------------------------------------------

function appendSystemNotice(text) {
  els.emptyState.hidden = true;
  const div = document.createElement('div');
  div.className = 'msg';
  div.innerHTML = `<div class="msg-meta">${escapeHtml(text)}</div>`;
  els.messages.appendChild(div);
  els.stage.scrollTop = els.stage.scrollHeight;
}

function createMessageDom(msg, index) {
  const wrap = document.createElement('article');
  wrap.className = `msg msg-${msg.role}`;
  if (msg.role === 'user') {
    const bub = document.createElement('div');
    bub.className = 'msg-bubble';
    bub.textContent = msg.content;
    wrap.appendChild(bub);
  } else {
    const body = document.createElement('div');
    body.className = 'msg-body';
    renderAssistantContent(body, msg);
    const meta = document.createElement('div');
    meta.className = 'msg-meta';
    wrap.appendChild(body);
    wrap.appendChild(meta);
    updateMetaEl(meta, msg.meta, index);
  }
  els.messages.appendChild(wrap);
  return wrap;
}

function updateMetaEl(metaEl, meta, msgIndex) {
  if (!meta) {
    metaEl.innerHTML = '';
    return;
  }
  const parts = [];
  if (meta.tokens) parts.push(`${meta.tokens} tok`);
  if (meta.tps) parts.push(`${meta.tps.toFixed(1)} tok/s`);
  if (meta.ttftMs !== undefined) parts.push(`${Math.round(meta.ttftMs)}ms TTFT`);
  if (meta.reusedTokens > 0) parts.push(`${meta.reusedTokens} KV cached`);
  if (meta.tau && meta.tau > 1.05) parts.push(`τ=${meta.tau.toFixed(2)}`);

  metaEl.innerHTML = '';
  const span = document.createElement('span');
  span.textContent = parts.join(' · ');
  metaEl.appendChild(span);

  if (meta.done && msgIndex === state.messages.length - 1) {
    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'meta-action';
    replayBtn.textContent = 'Replay';
    replayBtn.title = 'Re-run with current model or Lab parameters';
    replayBtn.addEventListener('click', () => replayLastTurn());
    metaEl.appendChild(replayBtn);
  }
}

async function handleSend() {
  if (engine.isGenerating()) {
    engine.abort();
    return;
  }
  const text = els.promptInput.value.trim();
  if (!text) return;

  els.emptyState.hidden = true;
  els.promptInput.value = '';
  autoResizeInput();

  const userMsg = { role: 'user', content: text };
  state.messages.push(userMsg);
  createMessageDom(userMsg, state.messages.length - 1);
  els.stage.scrollTop = els.stage.scrollHeight;

  await runAssistantTurn();
}

async function replayLastTurn() {
  if (engine.isGenerating() || state.loading) return;
  if (state.messages.length < 2) return;
  if (state.messages[state.messages.length - 1].role === 'assistant') {
    state.messages.pop();
    els.messages.lastElementChild?.remove();
  }
  await runAssistantTurn();
}

async function runAssistantTurn() {
  const ok = await ensureModelLoaded();
  if (!ok) return;

  const aiMsg = { role: 'assistant', content: '', tokens: [], meta: null };
  state.messages.push(aiMsg);
  const aiIndex = state.messages.length - 1;
  const aiDom = createMessageDom(aiMsg, aiIndex);
  const bodyEl = aiDom.querySelector('.msg-body');
  const metaEl = aiDom.querySelector('.msg-meta');

  els.sendIcon.textContent = '■';
  els.btnSend.setAttribute('aria-label', 'Stop generation');
  els.stage.scrollTop = els.stage.scrollHeight;

  let ttftMs = 0;
  let reusedTokens = 0;
  let rafScheduled = false;

  const scheduleRender = () => {
    if (rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(() => {
      rafScheduled = false;
      renderAssistantContent(bodyEl, aiMsg);
      const nearBottom = (els.stage.scrollHeight - els.stage.scrollTop - els.stage.clientHeight) < 120;
      if (nearBottom) els.stage.scrollTop = els.stage.scrollHeight;
    });
  };

  try {
    const historyForModel = state.messages.slice(0, aiIndex);
    const result = await engine.generate(historyForModel, {
      systemPrompt: state.params.systemPrompt,
      enableThinking: state.params.enableThinking,
      temperature: state.params.temperature,
      topP: state.params.topP,
      repetitionPenalty: state.params.repetitionPenalty,
      maxTokens: state.params.maxTokens,
      speculative: state.params.speculative,
      onPrefillDone: (pf) => {
        ttftMs = pf.ttftMs;
        reusedTokens = pf.reusedTokens;
        els.liveStatus.textContent = `${Math.round(ttftMs)}ms TTFT · ${engine.backendInfo.label}`;
      },
      onToken: (tok) => {
        aiMsg.content += tok.piece;
        aiMsg.tokens.push(tok);
        els.liveStatus.textContent = `${tok.decodeTps.toFixed(1)} tok/s · ${engine.backendInfo.label}`;
        scheduleRender();
      },
    });

    aiMsg.content = result.text;
    aiMsg.meta = {
      tokens: result.tokens.length,
      tps: result.decodeTps,
      ttftMs,
      reusedTokens,
      tau: result.specStats ? result.specStats.meanTokPerStep : 1.0,
      done: true,
    };
    renderAssistantContent(bodyEl, aiMsg);
    updateMetaEl(metaEl, aiMsg.meta, aiIndex);
    if (result.tokens.length > 0) {
      els.liveStatus.textContent = `${result.decodeTps.toFixed(1)} tok/s · ${engine.backendInfo.label}`;
    }
  } catch (err) {
    aiMsg.content = `Error: ${err.message}`;
    renderAssistantContent(bodyEl, aiMsg);
  } finally {
    els.sendIcon.textContent = '↑';
    els.btnSend.setAttribute('aria-label', 'Send message');
    els.stage.scrollTop = els.stage.scrollHeight;
  }
}

function clearConversation() {
  if (engine.isGenerating()) engine.abort();
  state.messages = [];
  engine.resetConversation();
  els.messages.innerHTML = '';
  els.emptyState.hidden = false;
  hideXrayPopover();
}

// ---------------------------------------------------------------------------
// Lab Drawer & Benchmark Modal
// ---------------------------------------------------------------------------

function setLabOpen(open) {
  state.labOpen = open;
  els.labDrawer.classList.toggle('open', open);
  els.labDrawer.setAttribute('aria-hidden', String(!open));
  els.btnLab.setAttribute('aria-expanded', String(open));
  els.btnLab.classList.toggle('active', open);
}

function setBenchOpen(open) {
  state.benchOpen = open;
  els.benchModal.hidden = !open;
  els.btnBench.classList.toggle('active', open);
}

async function runBenchmarkUI() {
  if (engine.isGenerating() || state.loading) return;
  els.btnRunBench.disabled = true;
  els.benchResults.hidden = true;
  els.benchProgress.textContent = 'Loading model…';

  try {
    const ok = await ensureModelLoaded();
    if (!ok) {
      els.benchProgress.textContent = 'Model load failed.';
      return;
    }
    const r = await engine.runLiveBenchmark({
      onStep: (s) => { els.benchProgress.textContent = s; },
    });
    els.benchProgress.textContent = 'Complete';
    els.benchResults.hidden = false;
    els.benchResults.innerHTML = `
      <div class="bench-row"><span class="bench-k">Model &amp; Engine</span><span class="bench-v">${escapeHtml(r.model)} · ${escapeHtml(r.backend)}</span></div>
      <div class="bench-row"><span class="bench-k">Prefill Throughput</span><span class="bench-v">${r.prefillTps} tok/s (${r.coldTtftMs} ms TTFT)</span></div>
      <div class="bench-row"><span class="bench-k">Plain Decode (M=1)</span><span class="bench-v">${r.plainDecodeTps} tok/s (${r.plainMsPerTok} ms/tok)</span></div>
      <div class="bench-row"><span class="bench-k">Speculative Decode (Grounded)</span><span class="bench-v good">${r.groundedSpecTps} tok/s (${r.specSpeedup}× · τ=${r.specTau})</span></div>
      <div class="bench-row"><span class="bench-k">Speculative Bit-Exact Match</span><span class="bench-v ${r.specExactMatch ? 'good' : ''}">${r.specExactMatch ? '100% Exact' : 'Diverged'}</span></div>
      <div class="bench-row"><span class="bench-k">Multi-Turn KV Reuse</span><span class="bench-v good">${r.reusedTokens}/${r.totalTurn2Prompt} reused · ${r.warmTtftMs} ms TTFT</span></div>
      <div class="bench-row"><span class="bench-k">Est. Weight Bandwidth</span><span class="bench-v">${r.estBandwidthGBs} GB/s</span></div>
    `;
  } catch (err) {
    els.benchProgress.textContent = `Error: ${err.message}`;
  } finally {
    els.btnRunBench.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Input & Event Wiring
// ---------------------------------------------------------------------------

function autoResizeInput() {
  const el = els.promptInput;
  el.style.height = 'auto';
  el.style.height = `${Math.min(180, el.scrollHeight)}px`;
}

function handleLocalGGUF(file) {
  if (!file || !file.name.toLowerCase().endsWith('.gguf')) {
    appendSystemNotice('Please drop a valid .gguf model file.');
    return;
  }
  state.localFile = file;
  state.selectedModelId = '__local__';
  renderModelSelect();
  ensureModelLoaded();
}

function wireEvents() {
  els.btnTheme.addEventListener('click', toggleTheme);
  els.btnClear.addEventListener('click', clearConversation);

  els.btnXray.addEventListener('click', () => {
    state.xrayEnabled = !state.xrayEnabled;
    els.btnXray.setAttribute('aria-pressed', String(state.xrayEnabled));
    hideXrayPopover();
    rerenderAllAssistantMessages();
  });

  els.btnLab.addEventListener('click', () => setLabOpen(!state.labOpen));
  els.btnCloseLab.addEventListener('click', () => setLabOpen(false));

  els.btnBench.addEventListener('click', () => setBenchOpen(true));
  els.btnCloseBench.addEventListener('click', () => setBenchOpen(false));
  els.benchModal.addEventListener('click', (e) => {
    if (e.target === els.benchModal) setBenchOpen(false);
  });
  els.btnRunBench.addEventListener('click', runBenchmarkUI);

  els.modelSelect.addEventListener('change', () => {
    const val = els.modelSelect.value;
    if (val === '__pick_file__') {
      els.modelSelect.value = state.selectedModelId;
      els.fileInput.click();
      return;
    }
    state.selectedModelId = val;
    if (val !== '__local__') {
      const m = getModelById(val);
      applyModelDefaults(m);
    } else {
      renderStarters();
    }
  });

  els.btnLoadFile.addEventListener('click', () => els.fileInput.click());
  els.fileInput.addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) handleLocalGGUF(f);
    e.target.value = '';
  });

  els.composerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleSend();
  });

  els.promptInput.addEventListener('input', autoResizeInput);
  els.promptInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  });

  // Lab sliders & controls
  els.paramTemp.addEventListener('input', () => {
    state.params.temperature = parseFloat(els.paramTemp.value);
    els.valTemp.textContent = state.params.temperature.toFixed(2);
  });
  els.paramTopp.addEventListener('input', () => {
    state.params.topP = parseFloat(els.paramTopp.value);
    els.valTopp.textContent = state.params.topP.toFixed(2);
  });
  els.paramMaxtok.addEventListener('input', () => {
    state.params.maxTokens = parseInt(els.paramMaxtok.value, 10);
    els.valMaxtok.textContent = String(state.params.maxTokens);
  });
  els.paramRep.addEventListener('input', () => {
    state.params.repetitionPenalty = parseFloat(els.paramRep.value);
    els.valRep.textContent = state.params.repetitionPenalty.toFixed(2);
  });
  els.paramSpec.addEventListener('change', () => {
    state.params.speculative = els.paramSpec.checked;
  });
  els.paramThinking.addEventListener('change', () => {
    state.params.enableThinking = els.paramThinking.checked;
  });
  els.paramBackend.addEventListener('change', () => {
    state.params.backend = els.paramBackend.value;
  });
  els.paramSystem.addEventListener('input', () => {
    userEditedSystemPrompt = true;
    state.params.systemPrompt = els.paramSystem.value;
  });
  els.btnClearCache.addEventListener('click', async () => {
    await clearCachedModels();
    await refreshCacheState();
  });

  // Dismiss X-Ray popover & modals on click/Escape
  document.addEventListener('click', (e) => {
    if (!els.xrayPopover.hidden && !els.xrayPopover.contains(e.target) && !e.target.classList.contains('tok-span')) {
      hideXrayPopover();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideXrayPopover();
      if (state.benchOpen) setBenchOpen(false);
      else if (state.labOpen) setLabOpen(false);
    }
  });

  // Window-wide .gguf drag & drop
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth++;
    els.dropOverlay.hidden = false;
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) els.dropOverlay.hidden = true;
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    els.dropOverlay.hidden = true;
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handleLocalGGUF(f);
  });
}

// Expose safe test/debug hook on window for automated Playwright verification
window.__INFERENCE__ = { engine, state, ensureModelLoaded, runBenchmarkUI };

// Boot
initTheme();
renderModelSelect();
applyModelDefaults(MODEL_CATALOG[0]);
wireEvents();
refreshCacheState();
initHardwareHint();
