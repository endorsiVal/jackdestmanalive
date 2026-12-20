/**
 * Pip & Verve — Main Application Controller (`jackdestmanalive.com/inference`)
 *
 * Local-first 0 ms UX combining:
 *   - Verve WASM (`verve_core.wasm`, 7.1 KB) for formally verified two-bucket metering,
 *     zero-allocation thread search, streaming Markdown, SSE framing, and live benchmarks
 *   - LocalInferenceEngine (WebGPU DP4A + WASM Relaxed-SIMD) for $0 private on-device AI
 *   - Direct Browser Cloud Router (OpenRouter / OpenAI / Anthropic / Gemini / DeepSeek)
 *   - Cheerful animated Pip companion + 30+ Everyday "Save Thousands" Playbooks
 */

import { APP_BRAND, PLAN_TIERS, STRIPE_LINKS } from './config.js';
import { LIFE_PLAYBOOKS, MODEL_CATALOG, PIP_DEFAULT_SYSTEM, getModelById } from './models.js';
import { VerveRuntime } from './verve-runtime.js';
import { LocalChatStore } from './db.js';
import { PipCompanion, renderPipSVG } from './mascot.js';
import { LocalInferenceEngine } from './engine.js';
import { resolveCloudCredentials, streamCloudCompletion } from './cloud-router.js';

const $ = (id) => document.getElementById(id);

const fmtUsd = (micros, digits = 2) => `$${(micros / 1_000_000).toFixed(digits)}`;
const fmtWholeUsd = (n) => `$${Math.round(n).toLocaleString('en-US')}`;

class PipVerveApp {
  constructor() {
    this.verve = new VerveRuntime();
    this.store = new LocalChatStore();
    this.localEngine = new LocalInferenceEngine();
    this.pip = new PipCompanion();

    this.settings = LocalChatStore.defaultSettings();
    this.meter = LocalChatStore.defaultMeter('free');
    this.threads = [];
    this.activeThreadId = null;
    this.filteredThreadIds = null;

    this.loadedLocalModelId = null;
    this.loadAbortCtrl = null;
    this.cloudAbortCtrl = null;
    this.isBusy = false;
    this.hwInfo = null;
  }

  async init() {
    // 1. Mount cheerful Pip mascot immediately (0 ms visual paint!)
    this.pip.mount($('sidebar-pip'), { size: 38, idSuffix: 'side' });
    this.pip.mount($('hero-pip'), { size: 94, idSuffix: 'hero' });
    this.pip.setStatusElement($('pip-status-line'));
    this.pip.setState('wave', 'Hi there! Ready to save you time and money today.');

    // 2. Initialize IndexedDB local-first storage + Verve WASM concurrently!
    const [verveRes] = await Promise.all([
      this.verve.init().catch((err) => {
        console.error('[Verve] init failed:', err);
        return null;
      }),
      this.store.init(),
    ]);

    // 3. Hydrate persisted settings, meter state, and threads in < 2 ms
    const savedSettings = await this.store.getKV('settings', null);
    if (savedSettings) {
      this.settings = {
        ...LocalChatStore.defaultSettings(),
        ...savedSettings,
        apiKeys: { ...LocalChatStore.defaultSettings().apiKeys, ...(savedSettings.apiKeys || {}) },
        savingsProfile: { ...LocalChatStore.defaultSettings().savingsProfile, ...(savedSettings.savingsProfile || {}) },
      };
    }
    const savedMeter = await this.store.getKV('meter', null);
    if (savedMeter) {
      this.meter = { ...LocalChatStore.defaultMeter(this.settings.planId), ...savedMeter };
    } else {
      this.meter = LocalChatStore.defaultMeter(this.settings.planId);
    }

    this.threads = await this.store.getAllThreads();

    // 4. Apply rolling 4-hour Base refill via formally verified `meter_refill_base`
    this._applyTimeRefill();

    // 5. Index all threads inside Verve WASM linear memory for 0-alloc instant search
    if (this.verve.ready) {
      this.verve.indexThreads(this.threads);
      const kb = (verveRes.wasmBytes / 1024).toFixed(1);
      $('verve-status-label').textContent = `Verve WASM · ${kb} KB · Verified`;
    } else {
      $('verve-status-label').textContent = 'Verve WASM · Fallback';
    }

    // 6. Apply theme & render initial UI
    this.applyTheme(this.settings.theme);
    this.renderPlaybooks();
    this.renderThreadList();
    this.updateModelChrome();
    this.updateMeterUI();
    this.updateSavingsUI();
    this.renderModelsModal();
    this.renderPlansModal();
    this.renderVerveLabModal();
    this.bindEvents();

    // Multi-tab instant sync
    this.store.onSync(async (msg) => {
      if (msg.type === 'threads') {
        this.threads = await this.store.getAllThreads();
        if (this.verve.ready) this.verve.indexThreads(this.threads);
        this.renderThreadList();
      }
    });

    // Detect device hardware asynchronously (WebGPU / CPU cores / COI)
    this.localEngine.detectHardware().then((hw) => {
      this.hwInfo = hw;
      const pill = $('hw-detect-pill');
      if (pill) {
        pill.textContent = hw.webgpuHardware
          ? `WebGPU GPU · ${hw.cores} threads`
          : `WASM SIMD · ${hw.cores} CPU threads${hw.crossOriginIsolated ? ' (Multi-thread)' : ''}`;
      }
    }).catch(() => {});

    // Expose clean test/debug handle for verification & power users
    window.__pipApp = this;
  }

  _applyTimeRefill() {
    if (!this.verve.ready) return;
    const now = Date.now();
    const elapsedSec = Math.max(0, Math.floor((now - (this.meter.lastRefillMs || now)) / 1000));
    if (elapsedSec > 0) {
      this.meter.baseRemMicros = this.verve.refillBase(
        this.meter.baseRemMicros,
        this.meter.baseCapMicros,
        elapsedSec,
        this.meter.windowSec
      );
      this.meter.lastRefillMs = now;
    }
  }

  applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    this.settings.theme = t;
    document.documentElement.setAttribute('data-theme', t);
  }

  // ================= SIDEBAR & THREAD MANAGEMENT (0 ms Local-First) =================

  renderPlaybooks() {
    const grid = $('playbook-grid');
    grid.innerHTML = LIFE_PLAYBOOKS.map(
      (pb) => `
        <button type="button" class="playbook-card" data-playbook-id="${pb.id}">
          <span class="playbook-tag">${pb.savingsTag}</span>
          <h3>${pb.title}</h3>
          <p>${pb.description}</p>
        </button>`
    ).join('');
  }

  renderThreadList() {
    const listEl = $('thread-list');
    const visible =
      this.filteredThreadIds !== null
        ? this.filteredThreadIds.map((id) => this.threads.find((t) => t.id === id)).filter(Boolean)
        : this.threads;

    $('thread-count-label').textContent = String(visible.length);

    if (visible.length === 0) {
      listEl.innerHTML = `<li class="thread-item" style="cursor:default;color:var(--text-muted);font-size:0.86rem;">
        ${this.filteredThreadIds !== null ? 'No matching chats found.' : 'No saved chats yet — start one below!'}
      </li>`;
      return;
    }

    listEl.innerHTML = visible
      .map((th) => {
        const active = th.id === this.activeThreadId ? 'active' : '';
        const safeTitle = (th.title || 'New Conversation').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return `
          <li class="thread-item ${active}" data-thread-id="${th.id}" tabindex="0" role="button">
            <span class="thread-title">${th.pinned ? '★ ' : ''}${safeTitle}</span>
            <span class="thread-actions">
              <button type="button" class="thread-mini-btn ${th.pinned ? 'pinned' : ''}" data-pin-thread="${th.id}" title="${th.pinned ? 'Unpin' : 'Pin'}">★</button>
              <button type="button" class="thread-mini-btn" data-del-thread="${th.id}" title="Delete conversation">✕</button>
            </span>
          </li>`;
      })
      .join('');
  }

  openThread(threadId) {
    const th = this.threads.find((t) => t.id === threadId);
    if (!th) return;
    this.activeThreadId = th.id;
    this.localEngine.resetConversation();
    $('welcome-view').hidden = true;
    $('chat-messages').hidden = false;
    this.renderMessages(th);
    this.renderThreadList();
    this.closeMobileSidebar();
    this.pip.setState('idle', 'Picked right back up where we left off.');
  }

  startNewChat() {
    this.activeThreadId = null;
    this.localEngine.resetConversation();
    $('welcome-view').hidden = false;
    $('chat-messages').hidden = true;
    $('chat-messages').innerHTML = '';
    this.renderThreadList();
    this.closeMobileSidebar();
    this.pip.setState('wave', 'Fresh page! What would you like to tackle today?');
    $('chat-input').focus();
  }

  getActiveThread() {
    return this.threads.find((t) => t.id === this.activeThreadId) || null;
  }

  async ensureActiveThread(firstMessageText) {
    let th = this.getActiveThread();
    if (th) return th;
    const id = `th_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const cleanTitle = firstMessageText.replace(/\s+/g, ' ').trim().slice(0, 52) || 'New Conversation';
    th = {
      id,
      title: cleanTitle,
      modelId: this.settings.selectedModelId,
      pinned: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
    };
    this.threads.unshift(th);
    this.activeThreadId = id;
    await this.store.saveThread(th);
    if (this.verve.ready) this.verve.indexThreads(this.threads);
    $('welcome-view').hidden = true;
    $('chat-messages').hidden = false;
    this.renderThreadList();
    return th;
  }

  renderMessages(thread) {
    const wrap = $('chat-messages');
    wrap.innerHTML = '';
    for (let i = 0; i < thread.messages.length; i++) {
      wrap.appendChild(this._createMessageEl(thread.messages[i], i));
    }
    this._scrollToBottom();
  }

  _createMessageEl(msg, idx) {
    const row = document.createElement('div');
    row.className = `msg-row ${msg.role}`;
    row.dataset.msgIndex = String(idx);

    if (msg.role === 'assistant') {
      const av = document.createElement('div');
      av.className = 'msg-avatar';
      av.innerHTML = renderPipSVG({ size: 36, idSuffix: `msg_${idx}_${Math.random().toString(36).slice(2, 6)}` });
      row.appendChild(av);
    }

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';

    const content = document.createElement('div');
    content.className = 'msg-content';
    content.innerHTML = msg.role === 'assistant'
      ? this.verve.renderMarkdown(msg.content || '')
      : `<p>${(msg.content || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')}</p>`;
    bubble.appendChild(content);

    if (msg.role === 'assistant') {
      const meta = document.createElement('div');
      meta.className = 'msg-meta-bar';
      meta.innerHTML = `
        <span class="msg-telemetry">${msg.metaText || 'Pip · Ready'}</span>
        <span class="msg-actions">
          <button type="button" class="msg-act-btn" data-copy-msg="${idx}">Copy</button>
          <button type="button" class="msg-act-btn" data-log-msg-save="50">Saved $50!</button>
        </span>`;
      bubble.appendChild(meta);
    }

    row.appendChild(bubble);
    return row;
  }

  _scrollToBottom() {
    const sc = $('chat-scroll');
    sc.scrollTop = sc.scrollHeight;
  }

  // ================= MODEL SELECTION & PROGRESS =================

  updateModelChrome() {
    const m = getModelById(this.settings.selectedModelId);
    const isLoaded = m.tier === 'local' && this.loadedLocalModelId === m.id && this.localEngine.isLoaded();
    const isCloud = m.tier === 'cloud';
    const hasKey = isCloud && Boolean(resolveCloudCredentials(m, this.settings.apiKeys));

    $('active-model-name').textContent = m.name;
    $('active-model-dot').className = `model-dot ${isCloud ? 'cloud' : ''}`;
    $('active-model-sub').textContent = isCloud
      ? (hasKey ? `Cloud · ${m.costLabel} · Key Ready` : `Cloud · Add Key or Use Free Local`)
      : (isLoaded ? `On Device · Ready ($0)` : `Free · On Device (${m.sizeLabel})`);
    $('composer-model-label').textContent = isCloud
      ? `${m.name} · Cloud`
      : `${m.name} · ${isLoaded ? 'Ready ($0)' : 'Free Local'}`;
  }

  renderModelsModal() {
    const locals = MODEL_CATALOG.filter((m) => m.tier === 'local');
    const clouds = MODEL_CATALOG.filter((m) => m.tier === 'cloud');

    const cardHtml = (m) => {
      const sel = m.id === this.settings.selectedModelId ? 'selected' : '';
      const loaded = m.tier === 'local' && this.loadedLocalModelId === m.id && this.localEngine.isLoaded();
      const badge = m.tier === 'cloud'
        ? `<span class="model-choice-badge cloud">${m.costLabel}</span>`
        : `<span class="model-choice-badge">${loaded ? 'Loaded · $0' : `Free · ${m.sizeLabel}`}</span>`;
      return `
        <button type="button" class="model-choice-card ${sel}" data-select-model="${m.id}">
          <div class="model-choice-top">
            <strong>${m.name}</strong>
            ${badge}
          </div>
          <p>${m.tagline}</p>
        </button>`;
    };

    $('local-models-grid').innerHTML = locals.map(cardHtml).join('');
    $('cloud-models-grid').innerHTML = clouds.map(cardHtml).join('');

    $('key-openrouter').value = this.settings.apiKeys.openrouter || '';
    $('key-gemini').value = this.settings.apiKeys.gemini || '';
    $('key-openai').value = this.settings.apiKeys.openai || '';
    $('key-anthropic').value = this.settings.apiKeys.anthropic || '';
    $('key-deepseek').value = this.settings.apiKeys.deepseek || '';
    $('select-local-backend').value = this.settings.preferredBackend || 'auto';
  }

  async ensureLocalModelLoaded(model, customFile = null) {
    if (!customFile && this.loadedLocalModelId === model.id && this.localEngine.isLoaded()) {
      return true;
    }

    const banner = $('load-banner');
    const title = $('load-banner-title');
    const detail = $('load-banner-detail');
    const fill = $('load-progress-fill');
    banner.hidden = false;
    fill.style.width = '4%';
    title.textContent = customFile
      ? `Loading local file: ${customFile.name}`
      : `Loading ${model.name} (${model.sizeLabel}) — Free & Private`;
    detail.textContent = 'Streaming into your browser cache (runs offline afterward)…';
    this.pip.setState('thinking', `Getting ${customFile ? customFile.name : model.name} ready on your device…`);

    this.loadAbortCtrl = new AbortController();
    try {
      const res = await this.localEngine.loadModel({
        modelInfo: customFile ? null : model,
        file: customFile || null,
        preferredBackend: this.settings.preferredBackend || 'auto',
        maxSeq: 2048,
        signal: this.loadAbortCtrl.signal,
        onProgress: (p) => {
          if (p.phase === 'download' || p.phase === 'cache') {
            const pct = p.total > 0 ? Math.min(92, Math.round((p.loaded / p.total) * 90)) : 30;
            fill.style.width = `${Math.max(5, pct)}%`;
            const mbDone = (p.loaded / (1024 * 1024)).toFixed(1);
            const mbTot = (p.total / (1024 * 1024)).toFixed(1);
            detail.textContent = p.cached
              ? `Loaded from instant browser cache (${mbTot} MB)`
              : `Downloading once: ${mbDone} / ${mbTot} MB (${pct}%)`;
          } else if (p.phase === 'parse') {
            fill.style.width = '94%';
            detail.textContent = 'Parsing model weights & tokenizer…';
          } else if (p.phase === 'upload' || p.phase === 'weights') {
            fill.style.width = '98%';
            detail.textContent = 'Initializing high-speed SIMD / WebGPU kernels…';
          }
        },
      });
      fill.style.width = '100%';
      this.loadedLocalModelId = customFile ? res.model.id : model.id;
      if (customFile) {
        // Add custom file temporarily to model catalog UI
        if (!MODEL_CATALOG.find((x) => x.id === res.model.id)) {
          MODEL_CATALOG.unshift({
            ...res.model,
            tier: 'local',
            provider: 'local',
            family: 'Local File',
            costLabel: 'Free · Local File',
            inRatePerM: 0,
            outRatePerM: 0,
            tagline: 'User-loaded local GGUF file',
          });
        }
        this.settings.selectedModelId = res.model.id;
      }
      this.updateModelChrome();
      this.renderModelsModal();
      this.pip.setState('celebrating', `${res.model.name} is ready on ${res.backend.label}!`);
      setTimeout(() => { banner.hidden = true; }, 650);
      return true;
    } catch (err) {
      banner.hidden = true;
      if (err.name === 'AbortError') {
        this.pip.setState('idle', 'Model download cancelled.');
      } else {
        this.pip.setState('idle', `Couldn’t load local model: ${err.message}`);
        console.error('[LocalModel] load error:', err);
      }
      return false;
    } finally {
      this.loadAbortCtrl = null;
    }
  }

  // ================= SEND & STREAM GENERATION =================

  async handleSend(overridePrompt = null) {
    if (this.isBusy) return;
    const input = $('chat-input');
    const text = (overridePrompt !== null ? overridePrompt : input.value).trim();
    if (!text) return;

    const model = getModelById(this.settings.selectedModelId);

    // If cloud model has no BYOK key, open Model/Key modal cleanly so user can add key or pick Free Local
    if (model.tier === 'cloud' && !resolveCloudCredentials(model, this.settings.apiKeys)) {
      this.openModal('modal-models');
      $('byok-saved-msg').textContent = `Add an OpenRouter (or ${model.directProvider}) key above, or pick any Free On-Device model!`;
      return;
    }

    if (overridePrompt === null) {
      input.value = '';
      input.style.height = 'auto';
    }

    const thread = await this.ensureActiveThread(text);
    const userMsg = { role: 'user', content: text, ts: Date.now() };
    thread.messages.push(userMsg);
    const asstMsg = { role: 'assistant', content: '', metaText: 'Pip is thinking…', ts: Date.now() };
    thread.messages.push(asstMsg);
    await this.store.saveThread(thread);

    this.renderMessages(thread);
    const asstIdx = thread.messages.length - 1;
    const msgRow = $('chat-messages').querySelector(`[data-msg-index="${asstIdx}"]`);
    const contentEl = msgRow.querySelector('.msg-content');
    const teleEl = msgRow.querySelector('.msg-telemetry');

    this.isBusy = true;
    $('btn-send').hidden = true;
    $('btn-stop').hidden = false;
    this.pip.setState('thinking', 'Thinking through the clearest, most helpful answer…');

    try {
      if (model.tier === 'local') {
        const loaded = await this.ensureLocalModelLoaded(model);
        if (!loaded) {
          asstMsg.content = 'Local model download was paused. Tap Send whenever you want to try again, or switch models above.';
          asstMsg.metaText = 'Not sent';
          contentEl.innerHTML = this.verve.renderMarkdown(asstMsg.content);
          teleEl.textContent = asstMsg.metaText;
          await this.store.saveThread(thread);
          return;
        }

        const history = thread.messages.slice(0, -1).map((m) => ({ role: m.role, content: m.content }));
        let streamed = '';
        let lastRender = 0;

        const res = await this.localEngine.generate(history, {
          systemPrompt: model.defaultSystem || PIP_DEFAULT_SYSTEM,
          enableThinking: Boolean(this.settings.enableThinking && model.supportsThinking),
          temperature: this.settings.temperature,
          maxTokens: this.settings.maxTokens,
          speculative: true,
          onPrefillDone: (pf) => {
            this.pip.setState('speaking', 'Writing your answer…');
            teleEl.textContent = `${model.name} · TTFT ${pf.ttftMs.toFixed(0)} ms · $0.00 (On Device)`;
          },
          onToken: (tok) => {
            streamed += tok.piece;
            const now = performance.now();
            if (now - lastRender > 42) {
              contentEl.innerHTML = this.verve.renderMarkdown(streamed);
              teleEl.textContent = `${model.name} · ${tok.decodeTps.toFixed(1)} tok/s · $0.00 (Private)`;
              this._scrollToBottom();
              lastRender = now;
            }
          },
        });

        asstMsg.content = res.text || streamed || '(Stopped before generating text)';
        asstMsg.metaText = `${model.name} · ${this.localEngine.backendInfo?.label || 'Local'} · ${(res.decodeTps || 0).toFixed(1)} tok/s · $0.00`;
        this.meter.totalLocalMessages = (this.meter.totalLocalMessages || 0) + 1;
        await this.store.setKV('meter', this.meter);
      } else {
        // ---- FRONTIER CLOUD PATH WITH VERVE FORMALLY VERIFIED TWO-BUCKET RESERVE -> SETTLE ----
        this._applyTimeRefill();
        const estInTok = Math.max(40, Math.ceil(thread.messages.reduce((a, m) => a + m.content.length, 0) / 4) + 120);
        const estOutTok = this.settings.maxTokens || 512;
        const estCostMicros = this.verve.computeCostMicros(estInTok, estOutTok, model.inRatePerM, model.outRatePerM);

        const resv = this.verve.reserve(
          this.meter.baseRemMicros,
          this.meter.overRemMicros,
          estCostMicros,
          this.meter.maxReqMicros
        );
        if (!resv.allowed) {
          const reasonMsg =
            resv.reason === 'cap_exceeded'
              ? `Verve’s verified per-request safety cap (${fmtUsd(this.meter.maxReqMicros)}) blocked this huge request (est. ${fmtUsd(estCostMicros, 4)}) to protect you from bill shock! Switch to a larger plan tier or shorten your paste.`
              : `Your 4-hour Base and Monthly Overage buckets are currently empty. Switch to a Free On-Device model ($0) or upgrade/refill in Plans & Kids Fund.`;
          asstMsg.content = reasonMsg;
          asstMsg.metaText = 'Blocked safely by Verve contract';
          contentEl.innerHTML = this.verve.renderMarkdown(asstMsg.content);
          teleEl.textContent = asstMsg.metaText;
          await this.store.saveThread(thread);
          this.pip.setState('idle', 'Verve protected your account from an unexpected bill.');
          return;
        }

        // Commit verified reservation before network call
        this.meter.baseRemMicros = resv.newBase;
        this.meter.overRemMicros = resv.newOver;
        this.updateMeterUI();

        this.cloudAbortCtrl = new AbortController();
        const history = thread.messages.slice(0, -1).map((m) => ({ role: m.role, content: m.content }));
        let lastRender = 0;

        try {
          const res = await streamCloudCompletion({
            model,
            messages: history,
            systemPrompt: PIP_DEFAULT_SYSTEM,
            temperature: this.settings.temperature,
            maxTokens: estOutTok,
            apiKeys: this.settings.apiKeys,
            verve: this.verve,
            signal: this.cloudAbortCtrl.signal,
            onFirstToken: (info) => {
              this.pip.setState('speaking', 'Streaming frontier answer…');
              teleEl.textContent = `${model.name} · TTFT ${info.ttftMs.toFixed(0)} ms · Verve SSE`;
            },
            onToken: (tok) => {
              const now = performance.now();
              if (now - lastRender > 36) {
                contentEl.innerHTML = this.verve.renderMarkdown(tok.fullText);
                teleEl.textContent = `${model.name} · ${tok.decodeTps.toFixed(0)} tok/s · Verve SSE`;
                this._scrollToBottom();
                lastRender = now;
              }
            },
          });

          const actualCostMicros = this.verve.computeCostMicros(
            res.promptTokens,
            res.outputTokens,
            model.inRatePerM,
            model.outRatePerM
          );
          const settled = this.verve.settle(
            this.meter.baseRemMicros,
            this.meter.overRemMicros,
            this.meter.baseCapMicros,
            this.meter.overCapMicros,
            estCostMicros,
            actualCostMicros,
            resv.overSpent
          );
          this.meter.baseRemMicros = settled.newBase;
          this.meter.overRemMicros = settled.newOver;
          this.meter.totalRequests += 1;
          this.meter.totalSpentMicros += actualCostMicros;
          await this.store.setKV('meter', this.meter);
          this.updateMeterUI();

          asstMsg.content = res.text;
          asstMsg.metaText = `${model.name} (${res.provider}) · ${res.decodeTps.toFixed(0)} tok/s · ${fmtUsd(actualCostMicros, 4)} · Verve-verified`;
        } catch (cloudErr) {
          // Refund full reservation via Verve `settle(..., actual=0)` on failure/abort!
          const refunded = this.verve.settle(
            this.meter.baseRemMicros,
            this.meter.overRemMicros,
            this.meter.baseCapMicros,
            this.meter.overCapMicros,
            estCostMicros,
            0,
            resv.overSpent
          );
          this.meter.baseRemMicros = refunded.newBase;
          this.meter.overRemMicros = refunded.newOver;
          await this.store.setKV('meter', this.meter);
          this.updateMeterUI();
          throw cloudErr;
        } finally {
          this.cloudAbortCtrl = null;
        }
      }

      contentEl.innerHTML = this.verve.renderMarkdown(asstMsg.content);
      teleEl.textContent = asstMsg.metaText;
      await this.store.saveThread(thread);
      if (this.verve.ready) this.verve.indexThreads(this.threads);
      this._scrollToBottom();
      this.pip.setState('celebrating', 'Done! Ask a follow-up anytime or copy this right out.');
      setTimeout(() => {
        if (!this.isBusy) this.pip.setState('idle', 'Ready for your next question.');
      }, 2400);
    } catch (err) {
      asstMsg.content = err.name === 'AbortError'
        ? (asstMsg.content || 'Stopped generation.')
        : `Something went wrong: ${err.message}. Tip: you can always switch to a Free On-Device model with zero API keys!`;
      asstMsg.metaText = err.name === 'AbortError' ? 'Stopped' : 'Error';
      contentEl.innerHTML = this.verve.renderMarkdown(asstMsg.content);
      teleEl.textContent = asstMsg.metaText;
      await this.store.saveThread(thread);
      this.pip.setState('idle', 'Ran into a quick bump — ready when you are.');
    } finally {
      this.isBusy = false;
      $('btn-send').hidden = false;
      $('btn-stop').hidden = true;
    }
  }

  // ================= METER, PLANS & NONPROFIT FUND =================

  updateMeterUI() {
    const spec = PLAN_TIERS[this.meter.planId] || PLAN_TIERS.free;
    $('sidebar-plan-badge').textContent = spec.name;
    $('sidebar-base-text').textContent = `${fmtUsd(this.meter.baseRemMicros)} / ${fmtUsd(this.meter.baseCapMicros)}`;
    $('sidebar-over-text').textContent = `${fmtUsd(this.meter.overRemMicros)} / ${fmtUsd(this.meter.overCapMicros)}`;
    const basePct = this.meter.baseCapMicros > 0 ? Math.min(100, (this.meter.baseRemMicros / this.meter.baseCapMicros) * 100) : 100;
    const overPct = this.meter.overCapMicros > 0 ? Math.min(100, (this.meter.overRemMicros / this.meter.overCapMicros) * 100) : 100;
    $('sidebar-base-bar').style.width = `${basePct.toFixed(1)}%`;
    $('sidebar-over-bar').style.width = `${overPct.toFixed(1)}%`;
  }

  renderPlansModal() {
    const grid = $('plans-grid');
    grid.innerHTML = Object.values(PLAN_TIERS)
      .map((tier) => {
        const isCurrent = tier.id === this.settings.planId;
        const pledgeCents = this.verve.ready
          ? this.verve.calcNonprofitPledgeCents(tier.priceCents, tier.estInfraCents, APP_BRAND.nonprofitPledgeBps)
          : Math.max(0, Math.floor(((tier.priceCents - tier.estInfraCents) * APP_BRAND.nonprofitPledgeBps) / 10000));
        const pledgeNote = tier.priceCents > 0
          ? `<small style="color:var(--sage);font-weight:600;">Pledges $${(pledgeCents / 100).toFixed(2)}/mo to Kids Fund (Verve verified)</small>`
          : `<small style="color:var(--text-muted);">Zero cost · Unlimited local AI</small>`;
        return `
          <div class="plan-card ${isCurrent ? 'active-plan' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong>${tier.name}</strong>
              ${tier.recommended ? '<span class="model-choice-badge">Most Popular</span>' : ''}
            </div>
            <div class="plan-price">${tier.priceLabel}</div>
            ${pledgeNote}
            <p class="plan-desc">${tier.summary}</p>
            <ul class="plan-features">${tier.features.map((f) => `<li>${f}</li>`).join('')}</ul>
            <div class="plan-btn-row">
              ${
                tier.id !== 'free'
                  ? `<button type="button" class="btn-primary" data-checkout-plan="${tier.id}">Subscribe ${tier.priceLabel}</button>`
                  : ''
              }
              <button type="button" class="btn-secondary" data-preview-plan="${tier.id}">
                ${isCurrent ? 'Active in Meter ✓' : 'Preview in Verve Meter'}
              </button>
            </div>
          </div>`;
      })
      .join('');
  }

  async switchPlanTier(planId) {
    if (!PLAN_TIERS[planId]) return;
    this.settings.planId = planId;
    this.meter = LocalChatStore.defaultMeter(planId);
    // 0 ms optimistic local-first UI update before IndexedDB persistence
    this.updateMeterUI();
    this.renderPlansModal();
    $('meter-sandbox-log').textContent = `Switched Verve meter to ${PLAN_TIERS[planId].name}: Base ${fmtUsd(this.meter.baseCapMicros)} / 4hr + Overage ${fmtUsd(this.meter.overCapMicros)} / mo (hard cap ${fmtUsd(this.meter.maxReqMicros)}/req).`;
    await this.store.setKV('settings', this.settings);
    await this.store.setKV('meter', this.meter);
  }

  handleStripeAction(linkKey, label) {
    const url = STRIPE_LINKS[linkKey];
    if (url && /^https:\/\//.test(url)) {
      window.open(url, '_blank', 'noopener');
      return;
    }
    const note = $('checkout-status-note');
    note.hidden = false;
    note.innerHTML = `<strong>${label}:</strong> Live Stripe Payment Links are ready to plug into <code>inference/js/config.js</code> (<code>STRIPE_LINKS.${linkKey}</code>). Meanwhile, you can use unlimited Free On-Device models or Bring Your Own Key right now with $0 markup!`;
  }

  // ================= SAVINGS CALCULATOR (Verve Verified) =================

  updateSavingsUI() {
    const sp = this.settings.savingsProfile;
    $('range-bills').value = sp.billsMo;
    $('range-meals').value = sp.mealsWk;
    $('range-docs').value = sp.docsYr;
    $('range-hours').value = sp.adminHrsWk;

    $('val-bills').textContent = `$${sp.billsMo}/mo`;
    $('val-meals').textContent = `$${sp.mealsWk}/wk`;
    $('val-docs').textContent = `$${sp.docsYr}/yr`;
    $('val-hours').textContent = `${sp.adminHrsWk} hrs/wk`;

    const annualUsd = this.verve.ready
      ? this.verve.calcAnnualSavingsUsd(sp.billsMo, sp.mealsWk, sp.docsYr, sp.adminHrsWk, sp.hourlyVal || 30)
      : sp.billsMo * 12 + sp.mealsWk * 52 + sp.docsYr + sp.adminHrsWk * 30 * 52;

    $('calc-total-usd').textContent = `${fmtWholeUsd(annualUsd)} / year`;
    $('top-savings-value').textContent = `Est. ${fmtWholeUsd(annualUsd)}/yr value`;
    $('calc-logged-line').textContent = `Real savings you’ve logged with Pip so far: ${fmtWholeUsd(sp.loggedSavingsUsd || 0)}`;
  }

  // ================= VERVE PROOF & SPEED LAB =================

  renderVerveLabModal() {
    const rep = this.verve.benchReport;
    const cert = this.verve.proofCert;

    if (this.verve.wasmBytes) {
      $('kpi-wasm-size').textContent = `${(this.verve.wasmBytes / 1024).toFixed(1)} KB`;
    }
    if (rep?.compile_latency_ms?.verve_wasm_verified) {
      $('kpi-compile-ms').textContent = `${rep.compile_latency_ms.verve_wasm_verified} ms`;
    }
    if (cert) {
      $('kpi-contracts').textContent = `${cert.total_contracts} proved`;
    }

    const bTbody = $('world-bench-tbody');
    if (rep && rep.benchmarks) {
      const b = rep.benchmarks;
      const rows = [
        ['CLBG Spectral-Norm (500×10)', `${b.verve_wasm_opt2.spectral_norm_ms} ms`, `${b.verve_native.spectral_norm_ms} ms ★`, `${b.rust_native.spectral_norm_ms} ms`, `${b.c_native.spectral_norm_ms} ms`, `${b.nodejs_v8_js.spectral_norm_ms} ms`, `${b.python_3_12.spectral_norm_ms} ms`],
        ['Quantized Q8 Dot (32.7M MACs)', `${b.verve_wasm_opt2.q8_dot_ms} ms (44× JS)`, `${b.verve_native.q8_dot_ms} ms ★`, `${b.rust_native.q8_dot_ms} ms`, `${b.c_native.q8_dot_ms} ms`, `${b.nodejs_v8_js.q8_dot_ms} ms`, `${b.python_3_12.q8_dot_ms} ms`],
        ['Dense f32 Matmul (192×192)', `${b.verve_wasm_opt2.matmul_ms} ms (14× JS)`, `${b.verve_native.matmul_ms} ms`, `${b.rust_native.matmul_ms} ms`, `${b.c_native.matmul_ms} ms`, `${b.nodejs_v8_js.matmul_ms} ms`, '—'],
        ['Sieve of Eratosthenes (1M)', `${b.verve_wasm_opt2.sieve_ms} ms`, `${b.verve_native.sieve_ms} ms`, `${b.rust_native.sieve_ms} ms`, `${b.c_native.sieve_ms} ms`, `${b.nodejs_v8_js.sieve_ms} ms`, `${b.python_3_12.sieve_ms} ms`],
        ['10k-Msg Full-Text Search (5q)', `${b.verve_wasm_opt2.search_50k_ms} ms ★`, '—', '—', '—', `${b.nodejs_v8_js.search_50k_ms} ms`, `${b.python_3_12.search_50k_ms} ms`],
        ['SSE Stream Framing (MB/s)', `${b.verve_wasm_opt2.sse_mb_s} MB/s ★`, '—', '—', '—', `${b.nodejs_v8_js.sse_mb_s} MB/s`, '—'],
        ['Markdown Tokenize (MB/s)', `${b.verve_wasm_opt2.markdown_mb_s} MB/s ★`, '—', '—', '—', `${b.nodejs_v8_js.markdown_mb_s} MB/s`, '—'],
        ['1M Verified Meter Reserve+Settle', `${b.verve_wasm_opt2.meter_1m_ms} ms`, `${b.verve_native.meter_1m_ms} ms ★`, '—', '—', `${b.nodejs_v8_js.meter_1m_ms} ms`, '—'],
        ['Edit-to-Binary Compile Time', `${rep.compile_latency_ms.verve_wasm_verified} ms ★`, `${rep.compile_latency_ms.verve_native_avx512} ms`, `${rep.compile_latency_ms.rust_rustc_o3} ms`, `${rep.compile_latency_ms.c_gcc_o3} ms`, 'JIT', 'Interpreted'],
      ];
      bTbody.innerHTML = rows
        .map(
          (r) => `<tr>
            <td><strong>${r[0]}</strong></td>
            <td class="${r[1].includes('★') || r[1].includes('×') ? 'highlight-cell' : ''}">${r[1]}</td>
            <td class="${r[2].includes('★') ? 'highlight-cell' : ''}">${r[2]}</td>
            <td>${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td><td>${r[6]}</td>
          </tr>`
        )
        .join('');
    }

    const pTbody = $('proof-cert-tbody');
    if (cert && cert.functions) {
      const verifiedFns = cert.functions.filter((f) => f.status === 'VERIFIED');
      pTbody.innerHTML = verifiedFns
        .map(
          (f) => `<tr>
            <td><code>${f.name}</code></td>
            <td>${f.requires}</td>
            <td>${f.ensures} (+${f.asserts_verified} asserts)</td>
            <td>${f.paths_verified}</td>
            <td><span class="status-badge-ok">VERIFIED</span></td>
            <td>${f.time_us} µs</td>
          </tr>`
        )
        .join('');
    }
  }

  // ================= MODALS & EVENTS =================

  openModal(id) {
    const el = $(id);
    if (el) el.hidden = false;
    this.closeMobileSidebar();
  }

  closeModal(id) {
    const el = $(id);
    if (el) el.hidden = true;
  }

  openMobileSidebar() {
    $('sidebar').classList.add('open');
    $('sidebar-backdrop').classList.add('open');
  }

  closeMobileSidebar() {
    $('sidebar').classList.remove('open');
    $('sidebar-backdrop').classList.remove('open');
  }

  bindEvents() {
    // Sidebar navigation
    $('btn-open-sidebar').addEventListener('click', () => this.openMobileSidebar());
    $('btn-close-sidebar').addEventListener('click', () => this.closeMobileSidebar());
    $('sidebar-backdrop').addEventListener('click', () => this.closeMobileSidebar());
    $('btn-new-chat').addEventListener('click', () => this.startNewChat());
    $('brand-home-btn').addEventListener('click', (e) => { e.preventDefault(); this.startNewChat(); });

    // Instant zero-allocation Verve WASM thread search
    $('thread-search-input').addEventListener('input', (e) => {
      const q = e.target.value;
      if (!q.trim()) {
        this.filteredThreadIds = null;
        $('search-timing').textContent = '';
      } else {
        const res = this.verve.searchThreads(q);
        this.filteredThreadIds = res.ids || [];
        $('search-timing').textContent = `${res.elapsedMs.toFixed(2)} ms`;
      }
      this.renderThreadList();
    });

    // Thread list clicks (open / pin / delete)
    $('thread-list').addEventListener('click', async (e) => {
      const pinBtn = e.target.closest('[data-pin-thread]');
      if (pinBtn) {
        e.stopPropagation();
        const th = this.threads.find((t) => t.id === pinBtn.dataset.pinThread);
        if (th) {
          th.pinned = !th.pinned;
          await this.store.saveThread(th);
          this.threads = await this.store.getAllThreads();
          this.renderThreadList();
        }
        return;
      }
      const delBtn = e.target.closest('[data-del-thread]');
      if (delBtn) {
        e.stopPropagation();
        const delId = delBtn.dataset.delThread;
        await this.store.deleteThread(delId);
        this.threads = this.threads.filter((t) => t.id !== delId);
        if (this.verve.ready) this.verve.indexThreads(this.threads);
        if (this.activeThreadId === delId) this.startNewChat();
        else this.renderThreadList();
        return;
      }
      const item = e.target.closest('[data-thread-id]');
      if (item) this.openThread(item.dataset.threadId);
    });

    // Modal launchers
    $('btn-open-models').addEventListener('click', () => { this.renderModelsModal(); this.openModal('modal-models'); });
    $('btn-composer-model').addEventListener('click', () => { this.renderModelsModal(); this.openModal('modal-models'); });
    $('btn-open-meter-card').addEventListener('click', () => { this.renderPlansModal(); this.openModal('modal-plans'); });
    $('btn-top-plans').addEventListener('click', () => { this.renderPlansModal(); this.openModal('modal-plans'); });
    $('btn-open-savings').addEventListener('click', () => { this.updateSavingsUI(); this.openModal('modal-savings'); });
    $('btn-top-savings').addEventListener('click', () => { this.updateSavingsUI(); this.openModal('modal-savings'); });
    $('btn-open-verve').addEventListener('click', () => { this.renderVerveLabModal(); this.openModal('modal-verve'); });
    $('btn-top-verve').addEventListener('click', () => { this.renderVerveLabModal(); this.openModal('modal-verve'); });
    $('btn-composer-playbooks').addEventListener('click', () => this.startNewChat());

    // Theme toggle
    $('btn-toggle-theme').addEventListener('click', async () => {
      this.applyTheme(this.settings.theme === 'dark' ? 'light' : 'dark');
      await this.store.setKV('settings', this.settings);
    });

    // Modal close buttons + backdrop click + Escape
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => { if (e.target === bg) bg.hidden = true; });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop').forEach((m) => { m.hidden = true; });
        this.closeMobileSidebar();
      }
    });

    // Playbook cards (1-click launch!)
    $('playbook-grid').addEventListener('click', (e) => {
      const card = e.target.closest('[data-playbook-id]');
      if (!card) return;
      const pb = LIFE_PLAYBOOKS.find((p) => p.id === card.dataset.playbookId);
      if (pb) this.handleSend(pb.prompt);
    });

    // Composer form + auto-resize + Enter-to-send
    const chatInput = $('chat-input');
    chatInput.addEventListener('input', () => {
      chatInput.style.height = 'auto';
      chatInput.style.height = `${Math.min(180, chatInput.scrollHeight)}px`;
    });
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.handleSend();
      }
    });
    $('composer-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleSend();
    });

    // Stop / Cancel buttons
    $('btn-stop').addEventListener('click', () => {
      this.localEngine.abort();
      if (this.cloudAbortCtrl) this.cloudAbortCtrl.abort();
      if (this.loadAbortCtrl) this.loadAbortCtrl.abort();
    });
    $('btn-cancel-load').addEventListener('click', () => {
      if (this.loadAbortCtrl) this.loadAbortCtrl.abort();
    });

    // Local .gguf file upload
    $('local-gguf-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      await this.ensureLocalModelLoaded(null, file);
      e.target.value = '';
    });

    // Model selection inside modal
    $('modal-models').addEventListener('click', async (e) => {
      const card = e.target.closest('[data-select-model]');
      if (!card) return;
      this.settings.selectedModelId = card.dataset.selectModel;
      await this.store.setKV('settings', this.settings);
      this.updateModelChrome();
      this.renderModelsModal();
      const chosen = getModelById(this.settings.selectedModelId);
      if (chosen.tier === 'local' || resolveCloudCredentials(chosen, this.settings.apiKeys)) {
        this.closeModal('modal-models');
      }
    });

    // Save BYOK keys locally
    $('btn-save-keys').addEventListener('click', async () => {
      this.settings.apiKeys = {
        openrouter: $('key-openrouter').value.trim(),
        gemini: $('key-gemini').value.trim(),
        openai: $('key-openai').value.trim(),
        anthropic: $('key-anthropic').value.trim(),
        deepseek: $('key-deepseek').value.trim(),
      };
      this.settings.preferredBackend = $('select-local-backend').value;
      await this.store.setKV('settings', this.settings);
      this.updateModelChrome();
      $('byok-saved-msg').textContent = 'Saved securely in your browser only ✓';
      setTimeout(() => { $('byok-saved-msg').textContent = ''; }, 3000);
    });

    // Message actions (Copy text, Copy code block, Log savings!)
    $('chat-messages').addEventListener('click', async (e) => {
      const copyCode = e.target.closest('[data-copy-code]');
      if (copyCode) {
        const code = copyCode.closest('.code-block')?.querySelector('code')?.textContent || '';
        navigator.clipboard?.writeText(code).catch(() => {});
        copyCode.textContent = 'Copied ✓';
        setTimeout(() => { copyCode.textContent = 'Copy'; }, 1500);
        return;
      }
      const copyMsg = e.target.closest('[data-copy-msg]');
      if (copyMsg) {
        const th = this.getActiveThread();
        const msg = th?.messages[Number(copyMsg.dataset.copyMsg)];
        if (msg) {
          navigator.clipboard?.writeText(msg.content).catch(() => {});
          copyMsg.textContent = 'Copied ✓';
          setTimeout(() => { copyMsg.textContent = 'Copy'; }, 1500);
        }
        return;
      }
      const logSave = e.target.closest('[data-log-msg-save]');
      if (logSave) {
        const amt = Number(logSave.dataset.logMsgSave) || 50;
        this.settings.savingsProfile.loggedSavingsUsd = (this.settings.savingsProfile.loggedSavingsUsd || 0) + amt;
        await this.store.setKV('settings', this.settings);
        this.updateSavingsUI();
        logSave.textContent = `Logged +$${amt} ★`;
        this.pip.setState('celebrating', `Woohoo! You just logged +$${amt} in real savings!`);
      }
    });

    // Plans & Verve Meter Sandbox actions
    $('plans-grid').addEventListener('click', (e) => {
      const prevBtn = e.target.closest('[data-preview-plan]');
      if (prevBtn) {
        this.switchPlanTier(prevBtn.dataset.previewPlan);
        return;
      }
      const subBtn = e.target.closest('[data-checkout-plan]');
      if (subBtn) {
        const pid = subBtn.dataset.checkoutPlan;
        const key = pid === 'premier' ? 'premierMonthly' : 'proMonthly';
        this.handleStripeAction(key, `${PLAN_TIERS[pid].name} Subscription (${PLAN_TIERS[pid].priceLabel})`);
      }
    });

    document.querySelectorAll('[data-donate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.handleStripeAction(btn.dataset.donate, `Nonprofit Fund · ${btn.textContent}`);
      });
    });

    $('btn-sim-normal').addEventListener('click', async () => {
      const est = 30_000; // $0.03 reserved
      const act = 18_500; // $0.0185 actual settled
      const t0 = performance.now();
      const resv = this.verve.reserve(this.meter.baseRemMicros, this.meter.overRemMicros, est, this.meter.maxReqMicros);
      if (!resv.allowed) {
        $('meter-sandbox-log').textContent = `[VERVE BLOCKED · ${(performance.now() - t0).toFixed(3)} ms] Reason: ${resv.reason}. Refill or switch plan tier to test more requests.`;
        return;
      }
      const setl = this.verve.settle(resv.newBase, resv.newOver, this.meter.baseCapMicros, this.meter.overCapMicros, est, act, resv.overSpent);
      const dt = (performance.now() - t0).toFixed(3);
      this.meter.baseRemMicros = setl.newBase;
      this.meter.overRemMicros = setl.newOver;
      this.updateMeterUI();
      $('meter-sandbox-log').textContent = `[VERVE VERIFIED · ${dt} ms] Reserved $0.0300 -> Settled $0.0185 (Refunded $0.0115). Remaining: Base ${fmtUsd(setl.newBase)} · Overage ${fmtUsd(setl.newOver)}.`;
      await this.store.setKV('meter', this.meter);
    });

    $('btn-sim-runaway').addEventListener('click', () => {
      const runawayCost = 2_500_000; // $2.50 giant paste!
      const t0 = performance.now();
      const resv = this.verve.reserve(this.meter.baseRemMicros, this.meter.overRemMicros, runawayCost, this.meter.maxReqMicros);
      const dt = (performance.now() - t0).toFixed(3);
      $('meter-sandbox-log').textContent = resv.allowed
        ? `[ALLOWED · ${dt} ms] Within tier cap.`
        : `[VERVE PROTECTED · ${dt} ms] Rejected $2.50 runaway paste before network call! Hard cap = ${fmtUsd(this.meter.maxReqMicros)}/req (Base/Overage untouched: ${fmtUsd(this.meter.baseRemMicros)} / ${fmtUsd(this.meter.overRemMicros)}).`;
    });

    $('btn-sim-refill').addEventListener('click', async () => {
      const before = this.meter.baseRemMicros;
      const after = this.verve.refillBase(before, this.meter.baseCapMicros, 7200, this.meter.windowSec);
      this.meter.baseRemMicros = after;
      this.updateMeterUI();
      $('meter-sandbox-log').textContent = `[VERVE REFILL] +2 hours elapsed -> Base refilled ${fmtUsd(before)} → ${fmtUsd(after)} (clamped safely at ${fmtUsd(this.meter.baseCapMicros)}).`;
      await this.store.setKV('meter', this.meter);
    });

    // Savings Calculator sliders + Log buttons
    const onSlider = async () => {
      this.settings.savingsProfile.billsMo = Number($('range-bills').value);
      this.settings.savingsProfile.mealsWk = Number($('range-meals').value);
      this.settings.savingsProfile.docsYr = Number($('range-docs').value);
      this.settings.savingsProfile.adminHrsWk = Number($('range-hours').value);
      this.updateSavingsUI();
      await this.store.setKV('settings', this.settings);
    };
    ['range-bills', 'range-meals', 'range-docs', 'range-hours'].forEach((id) => {
      $(id).addEventListener('input', onSlider);
    });
    document.querySelectorAll('[data-log-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const delta = Number(btn.dataset.logSave) || 0;
        this.settings.savingsProfile.loggedSavingsUsd = (this.settings.savingsProfile.loggedSavingsUsd || 0) + delta;
        this.updateSavingsUI();
        this.pip.setState('celebrating', `Awesome! You’ve logged ${fmtWholeUsd(this.settings.savingsProfile.loggedSavingsUsd)} saved with Pip!`);
        await this.store.setKV('settings', this.settings);
      });
    });

    // Verve Speed Lab Live Benchmark buttons
    $('btn-run-verve-bench').addEventListener('click', () => {
      const box = $('live-bench-results');
      box.hidden = false;
      box.textContent = 'Running live Verve WASM SIMD128 vs JavaScript benchmark on your hardware…';
      setTimeout(() => {
        try {
          const r = this.verve.runLiveBrowserBenchmark();
          box.innerHTML =
            `<strong>Live On-Device Benchmark Complete (Exact Match: ${r.exactMatch ? 'YES ✓' : 'NO'})</strong><br>` +
            `• Quantized Q8 Dot (8.19M MACs): Verve WASM <strong>${r.q8Dot.verveMs} ms</strong> vs JS ${r.q8Dot.jsMs} ms → <strong>${r.q8Dot.speedup}× faster</strong><br>` +
            `• Dense f32 Matmul (128×128): Verve WASM <strong>${r.matmul.verveMs} ms</strong> vs JS ${r.matmul.jsMs} ms → <strong>${r.matmul.speedup}× faster</strong><br>` +
            `• CLBG Spectral-Norm (250×10): Verve WASM <strong>${r.spectralNorm.verveMs} ms</strong> vs JS ${r.spectralNorm.jsMs} ms → <strong>${r.spectralNorm.speedup}× faster</strong>`;
        } catch (err) {
          box.textContent = `Benchmark error: ${err.message}`;
        }
      }, 30);
    });

    $('btn-run-llm-bench').addEventListener('click', async () => {
      const box = $('live-bench-results');
      box.hidden = false;
      if (!this.localEngine.isLoaded()) {
        box.textContent = 'Load any Free On-Device model first (e.g. SmolLM2 135M) to run the on-device LLM throughput profiler.';
        return;
      }
      box.textContent = 'Running 3-stage on-device LLM hardware profiler…';
      try {
        const rep = await this.localEngine.runLiveBenchmark({
          onStep: (s) => { box.textContent = s; },
        });
        box.innerHTML =
          `<strong>${rep.model} on ${rep.backend}</strong><br>` +
          `• Cold Prefill: <strong>${rep.prefillTps} tok/s</strong> (TTFT ${rep.coldTtftMs} ms) · Warm LCP KV Reuse TTFT: <strong>${rep.warmTtftMs} ms</strong><br>` +
          `• Plain Decode: <strong>${rep.plainDecodeTps} tok/s</strong> · Speculative Decode: <strong>${rep.groundedSpecTps} tok/s (${rep.specSpeedup}× speedup, lossless=${rep.specExactMatch})</strong>`;
      } catch (err) {
        box.textContent = `LLM benchmark error: ${err.message}`;
      }
    });
  }
}

const app = new PipVerveApp();
app.init();
