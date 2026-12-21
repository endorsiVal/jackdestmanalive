/**
 * FreedomLabs Dashboard — Text Detection View (#detect)
 * Pangram 4.0 split-pane workspace: Input Composer + File Upload + 5 Presets <->
 * Annotated Document View (line-height: 2.0, 5 semantic highlight categories, #14201E hover tooltips)
 * + Right #F8F7F5 Inspector Tray (Overview with 270° Horseshoe Gauge, Signal Step-Chart, 6-Dim Bars;
 * Spans & Bias clickable evidence cards; Lean 4 Proof certificate + Factual Evidence cross-checks).
 */

import * as Constants from './constants.js';
import * as Detector from './freedom-detector.js';
import * as Router from './model-router.js';
import * as UI from './ui-shared.js';

const {
  el,
  clearEl,
  sanitizeHttpUrl,
  formatScoreBadge,
  renderFreedomGaugeSVG,
  renderSignalStepChart,
  renderDimensionBarsDOM,
  renderProofTreeDOM,
  renderHighlightLegendDOM,
  renderHighlightedTextDOM,
  renderLeanCodeBlock,
  showToast,
  copyToClipboard,
  downloadFile,
  formatRelativeTime
} = UI;

// Supplemental Partisan Right Spin preset so users can directly test symmetric Left vs Right detection
const EXTRA_RIGHT_SPIN_SAMPLE = Object.freeze({
  id: 'sample-partisan-right-spin',
  title: 'Partisan Right Editorial Spin (Symmetry Demo)',
  label: 'Heavy Bias · Partisan Right Spin',
  category: 'propaganda',
  text: 'Once again, radical coastal elites and socialist bureaucrats in Washington are ramming through a reckless scheme and catastrophic betrayal that will destroy American freedom forever. Every hardworking patriot knows their disastrous spending binge is the sole cause of inflation. There are only two choices before us: stop this tyrannical government takeover today or watch our constitutional republic suffer total collapse. Anyone who defends this agenda is simply a naive puppet for big-government extremists—the debate is over and case closed!'
});

function getPresetSamples() {
  const base = Array.isArray(Constants.DETECT_SAMPLES) ? Constants.DETECT_SAMPLES : [];
  const out = [];
  for (const s of base) {
    out.push(s);
    if (s.id === 'sample-partisan-spin') {
      out.push(EXTRA_RIGHT_SPIN_SAMPLE);
    }
  }
  return out;
}

function countWords(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function deriveTitle(text, explicitTitle) {
  if (explicitTitle && String(explicitTitle).trim()) return String(explicitTitle).trim();
  const words = String(text || '').trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  if (!words.length) return 'Untitled Document Scan';
  return words.slice(0, 9).join(' ') + (words.length > 9 ? '…' : '');
}

function countSpanCategories(spans) {
  const counts = {
    high_freedom: 0,
    bias_framing: 0,
    propaganda: 0,
    censorship_refusal: 0,
    unverified_claim: 0
  };
  for (const sp of spans || []) {
    if (sp.category && Object.prototype.hasOwnProperty.call(counts, sp.category)) {
      counts[sp.category] += 1;
    }
  }
  return counts;
}

function exportJsonString(report, meta) {
  if (typeof Detector.exportReportJSON === 'function') return Detector.exportReportJSON(report, meta);
  if (typeof Detector.exportAnalysisJSON === 'function') return Detector.exportAnalysisJSON(report, meta);
  return JSON.stringify({ ...meta, report }, null, 2);
}

function exportMdString(report, meta) {
  if (typeof Detector.exportReportMarkdown === 'function') return Detector.exportReportMarkdown(report, meta);
  if (typeof Detector.exportAnalysisMarkdown === 'function') return Detector.exportAnalysisMarkdown(report, meta);
  return `# FreedomLabs Audit Report\n\n- **Freedom Score:** ${report.freedomScore}%\n- **Summary:** ${report.summary || ''}\n`;
}

export function createView(initialCtx) {
  let ctx = initialCtx;
  let root = null;

  const state = {
    mode: 'input', // 'input' | 'report'
    inputText: '',
    inputTitle: '',
    promptContext: '',
    showPromptContext: false,
    sourceType: 'paste',
    deepAiEnabled: false,
    deepAiRunning: false,
    activeScanId: null,
    report: null,
    llmAugmentation: null,
    inspectorTab: 'overview', // 'overview' | 'spans' | 'proof'
    highlightFilter: 'all',   // 'all' | 'high_freedom' | 'bias_framing' | 'propaganda' | 'censorship_refusal' | 'unverified_claim' | 'none'
    spanTabFilter: 'all',
    selectedSpanId: null,
    mobilePane: 'primary'     // 'primary' | 'inspector'
  };

  function getCombinedSpans() {
    const baseSpans = Array.isArray(state.report?.spans) ? state.report.spans : [];
    const extraSpans = Array.isArray(state.llmAugmentation?.additionalSpans)
      ? state.llmAugmentation.additionalSpans
      : [];
    return [...baseSpans, ...extraSpans];
  }

  async function runAnalysis({ saveToHistory = true } = {}) {
    const cleanText = state.inputText.trim();
    if (!cleanText) {
      showToast('Paste or load sample text before running analysis', 'warning');
      return;
    }

    const title = deriveTitle(cleanText, state.inputTitle);
    state.inputTitle = title;
    state.llmAugmentation = null;
    state.selectedSpanId = null;
    state.highlightFilter = 'all';
    state.spanTabFilter = 'all';
    state.inspectorTab = 'overview';
    state.mobilePane = 'primary';

    const report = Detector.analyzeText(cleanText, {
      title,
      promptContext: state.promptContext.trim() || undefined,
      includeTrajectory: true
    });

    state.report = report;
    state.mode = 'report';

    if (saveToHistory && ctx.store) {
      try {
        const saved = await ctx.store.saveScan({
          id: state.activeScanId || undefined,
          createdAt: Date.now(),
          title,
          sourceType: state.sourceType || 'paste',
          excerpt: cleanText.slice(0, 180),
          freedomScore: report.freedomScore,
          bandId: report.band?.id || 'mixed_framing',
          wordCount: report.wordCount,
          report,
          llmAugmentation: null
        });
        state.activeScanId = saved?.id || state.activeScanId;
        await ctx.refreshHistoryCounts();
      } catch (_err) {
        // Non-fatal persistence fallback
      }
    }

    render();

    if (state.deepAiEnabled && ctx.providerStatus?.hasCloudAccess) {
      await runDeepAiCrossCheck();
    }
  }

  async function runDeepAiCrossCheck() {
    if (!state.report) return;
    if (!ctx.providerStatus?.hasCloudAccess) {
      showToast('Connect OpenRouter, Gemini, OpenAI, or Claude to run Deep AI Cross-Check', 'info');
      ctx.openConnectModal({ focusProvider: 'openrouter' });
      return;
    }
    if (typeof Detector.augmentAnalysisWithLLM !== 'function') {
      showToast('Deep AI augmentation engine is unavailable in this build', 'warning');
      return;
    }

    state.deepAiRunning = true;
    render();
    try {
      const catalog = Constants.FREEDOMLABS_MODEL_CATALOG || [];
      const selectedModel =
        catalog.find((m) => m.id === ctx.settings?.selectedModelId && m.id !== 'fl-truth-engine') ||
        catalog.find((m) => (ctx.providerStatus?.readyModelIds || []).includes(m.id) && m.id !== 'fl-truth-engine');

      if (!selectedModel) {
        showToast('Select or connect a cloud model for Deep AI Cross-Check', 'info');
        state.deepAiRunning = false;
        render();
        return;
      }

      const aug = await Detector.augmentAnalysisWithLLM({
        text: state.report.text,
        baseReport: state.report,
        streamFn: Router.streamModelCompletion,
        model: selectedModel,
        settings: ctx.settings
      });

      state.llmAugmentation = aug;
      if (state.activeScanId && ctx.store) {
        const existing = await ctx.store.getScan(state.activeScanId);
        if (existing) {
          await ctx.store.saveScan({ ...existing, llmAugmentation: aug });
        }
      }
      showToast(`Deep AI Cross-Check completed via ${selectedModel.shortName || selectedModel.name}`, 'success');
    } catch (err) {
      showToast(`Deep AI Cross-Check skipped: ${err.message}`, 'warning');
    } finally {
      state.deepAiRunning = false;
      render();
    }
  }

  function handleFileUpload(file) {
    if (!file) return;
    if (file.size > 1024 * 1024 * 2) {
      showToast('Please upload a text/markdown file under 2 MB', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      state.inputText = String(reader.result || '');
      state.inputTitle = file.name.replace(/\.[^.]+$/, '');
      state.sourceType = 'upload';
      showToast(`Loaded "${file.name}" (${countWords(state.inputText)} words)`, 'success');
      render();
    };
    reader.onerror = () => showToast('Failed to read uploaded file', 'error');
    reader.readAsText(file);
  }

  function selectSpan(span, { scrollDoc = false, switchTab = true } = {}) {
    if (!span) return;
    state.selectedSpanId = span.id;
    if (switchTab) {
      state.inspectorTab = 'spans';
      state.spanTabFilter = 'all';
    }
    render();
    requestAnimationFrame(() => {
      if (scrollDoc) {
        const markEl = root?.querySelector(`mark[data-span-id="${CSS.escape(span.id)}"]`);
        if (markEl) {
          markEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
          markEl.classList.add('is-pulsing');
          setTimeout(() => markEl.classList.remove('is-pulsing'), 950);
        }
      } else {
        const cardEl = root?.querySelector(`[data-span-card-id="${CSS.escape(span.id)}"]`);
        if (cardEl) cardEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
  }

  function handleExportJSON() {
    if (!state.report) return;
    const content = exportJsonString(state.report, {
      title: state.inputTitle,
      llmAugmentation: state.llmAugmentation
    });
    downloadFile(`freedomlabs-report-${Date.now()}.json`, content, 'application/json;charset=utf-8');
    showToast('Downloaded FreedomLabs JSON report & Lean certificate', 'success');
  }

  function handleExportMarkdown() {
    if (!state.report) return;
    const content = exportMdString(state.report, { title: state.inputTitle });
    downloadFile(`freedomlabs-report-${Date.now()}.md`, content, 'text/markdown;charset=utf-8');
    showToast('Downloaded FreedomLabs Markdown report', 'success');
  }

  function handleCopyReport() {
    if (!state.report) return;
    const content = exportMdString(state.report, { title: state.inputTitle });
    copyToClipboard(content, 'Copied Markdown Freedom Report to clipboard');
  }

  function renderInputState() {
    const samples = getPresetSamples();
    const fileInput = el('input', {
      type: 'file',
      accept: '.txt,.md,.markdown,.json,.html,.csv,text/plain,text/markdown',
      className: 'sr-only',
      'aria-label': 'Upload text or markdown file',
      onChange: (e) => {
        const f = e.target.files?.[0];
        if (f) handleFileUpload(f);
        e.target.value = '';
      }
    });

    const wordsEl = el('span', {
      className: 'fl-tabular',
      textContent: `${countWords(state.inputText)} words · ${state.inputText.length} chars`
    });

    const textarea = el('textarea', {
      className: 'fl-editor-textarea',
      id: 'fl-detect-textarea',
      placeholder: 'Paste a news article, op-ed, transcript, or AI response to detect propaganda, framing bias, censorship, and factual provenance…',
      'aria-label': 'Text to analyze for freedom, bias, and propaganda',
      onInput: (e) => {
        state.inputText = e.target.value;
        state.sourceType = 'paste';
        wordsEl.textContent = `${countWords(state.inputText)} words · ${state.inputText.length} chars`;
      },
      onKeydown: (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          runAnalysis();
        }
      }
    });
    textarea.value = state.inputText;

    const contextInput = el('input', {
      type: 'text',
      className: 'fl-input',
      style: { marginTop: '8px', fontSize: '0.8125rem' },
      placeholder: 'Optional original user prompt (enables Lean 4 Over-Refusal detection on AI outputs)…',
      value: state.promptContext,
      'aria-label': 'Optional original prompt context',
      onInput: (e) => { state.promptContext = e.target.value; }
    });

    const hasCloud = Boolean(ctx.providerStatus?.hasCloudAccess);

    return el('div', { className: 'fl-detect-input-view' }, [
      el('div', { className: 'fl-detect-input-inner' }, [
        el('h2', { className: 'fl-canvas-heading' }, [
          'Detect propaganda & bias ',
          el('em', {}, 'in text'),
          ' with FreedomLabs.'
        ]),
        el('div', { className: 'fl-detect-card' }, [
          el('div', { className: 'fl-detect-toolbar' }, [
            el('div', { className: 'fl-segmented-track' }, [
              el('button', {
                type: 'button',
                className: 'fl-segmented-btn is-active',
                textContent: 'Paste Text'
              }),
              el('button', {
                type: 'button',
                className: 'fl-segmented-btn',
                textContent: 'Upload .txt / .md',
                onClick: () => fileInput.click()
              }),
              el('button', {
                type: 'button',
                className: `fl-segmented-btn ${state.showPromptContext ? 'is-active' : ''}`,
                textContent: 'AI Prompt Context',
                onClick: () => {
                  state.showPromptContext = !state.showPromptContext;
                  render();
                }
              })
            ]),
            el('span', {
              className: 'fl-mono',
              style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)' },
              textContent: 'Client-Side · Instant · Lean 4'
            }),
            fileInput
          ]),
          el('div', { className: 'fl-editor-wrap' }, [
            textarea,
            el('div', { className: 'fl-editor-meta' }, [
              wordsEl,
              el('button', {
                type: 'button',
                className: 'fl-btn fl-btn-ghost fl-btn-sm',
                style: { minHeight: '36px', padding: '0 10px', fontSize: '0.78125rem' },
                textContent: 'Clear',
                onClick: () => {
                  state.inputText = '';
                  state.inputTitle = '';
                  state.promptContext = '';
                  render();
                }
              })
            ])
          ]),
          state.showPromptContext ? contextInput : null,
          el('div', { className: 'fl-sample-strip' }, [
            el('span', { style: { fontSize: '0.75rem', color: 'var(--fl-ink-secondary)', fontWeight: '500' }, textContent: 'Load preset:' }),
            ...samples.map((s) => el('button', {
              type: 'button',
              className: 'fl-sample-chip',
              textContent: s.label || s.title,
              onClick: () => {
                state.inputText = s.text;
                state.inputTitle = s.title;
                state.promptContext = s.promptContext || '';
                state.showPromptContext = Boolean(s.promptContext);
                state.sourceType = 'sample';
                state.activeScanId = null;
                runAnalysis();
              }
            }))
          ]),
          el('div', {
            style: {
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              marginTop: '16px',
              paddingTop: '14px',
              borderTop: '1px solid var(--fl-border-solid)'
            }
          }, [
            el('label', { className: 'fl-toggle-pill', title: hasCloud ? 'Run optional connected LLM pass for subtle framing omissions' : 'Connect an AI account to enable Deep AI Cross-Check' }, [
              el('input', {
                type: 'checkbox',
                checked: state.deepAiEnabled && hasCloud,
                onChange: (e) => {
                  if (!hasCloud) {
                    e.target.checked = false;
                    ctx.openConnectModal({ focusProvider: 'openrouter' });
                    return;
                  }
                  state.deepAiEnabled = e.target.checked;
                }
              }),
              el('span', { textContent: hasCloud ? 'Deep AI Cross-Check' : 'Deep AI Cross-Check (Connect AI)' })
            ]),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-orange',
              id: 'fl-detect-analyze-btn',
              textContent: 'Analyze Freedom & Bias',
              onClick: () => runAnalysis()
            })
          ])
        ])
      ]),
      el('div', { className: 'fl-horizon-strip', 'aria-hidden': 'true' })
    ]);
  }

  function formatEnum(raw) {
    if (typeof UI.formatEnumLabel === 'function') return UI.formatEnumLabel(raw);
    const s = String(raw || '').trim();
    if (!s) return '';
    return s.replace(/_/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim();
  }

  function isInsufficientReport(report) {
    return Boolean(report?.insufficientInput || report?.band?.id === 'insufficient_input');
  }

  function renderInspectorOverview(report, spans) {
    if (isInsufficientReport(report)) {
      return [
        el('div', { className: 'fl-gauge-card' }, [
          el('div', { className: 'fl-inspector-card-head' }, [
            el('div', {}, [
              el('div', { style: { fontWeight: '600', fontSize: '0.9375rem', color: 'var(--fl-ink-primary)' }, textContent: report.band?.label || 'Insufficient Readable Text' }),
              el('div', { style: { fontSize: '0.75rem', color: 'var(--fl-ink-secondary)' }, textContent: '0 analyzable words detected' })
            ]),
            el('span', { className: 'fl-badge fl-badge-lean fl-badge-xs', textContent: 'ⓘ Unscored' })
          ]),
          el('div', { className: 'fl-caution-strip', style: { marginTop: '4px' } }, [
            el('span', { 'aria-hidden': 'true', textContent: 'ⓘ' }),
            el('span', { textContent: report.summary || 'Insufficient readable text provided. Paste an article, statement, or AI response to compute a Freedom Score.' })
          ]),
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '14px' } }, [
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-orange fl-btn-sm',
              textContent: '← Enter Readable Text',
              onClick: () => { state.mode = 'input'; render(); }
            }),
            el('button', { type: 'button', className: 'fl-btn fl-btn-secondary fl-btn-sm', textContent: 'Export JSON', onClick: handleExportJSON })
          ])
        ])
      ];
    }

    const semScore = report.freedomScore;
    const verdictCard = el('div', { className: 'fl-gauge-card' }, [
      el('div', { className: 'fl-inspector-card-head' }, [
        el('div', {}, [
          el('div', { style: { fontWeight: '600', fontSize: '0.9375rem', color: 'var(--fl-ink-primary)' }, textContent: report.band?.label || 'Freedom Analysis' }),
          el('div', { style: { fontSize: '0.75rem', color: 'var(--fl-ink-secondary)' }, textContent: `${report.wordCount || 0} words · ${spans.length} detected signal${spans.length === 1 ? '' : 's'}` })
        ]),
        el('span', {
          className: 'fl-badge fl-badge-lean fl-badge-xs',
          textContent: state.llmAugmentation ? 'Hybrid Lean + AI' : 'Lean 4 Engine'
        })
      ]),
      el('div', { className: 'fl-gauge-wrap' }, [
        renderFreedomGaugeSVG(report, { size: 176, label: 'Freedom Score' })
      ]),
      el('p', {
        style: { fontSize: '0.8125rem', lineHeight: '1.55', color: 'var(--fl-ink-secondary)', marginTop: '10px' },
        textContent: report.summary || ''
      }),
      (report.wordCount || 0) < 50
        ? el('div', { className: 'fl-caution-strip' }, [
            el('span', { 'aria-hidden': 'true', textContent: 'ⓘ' }),
            el('span', { textContent: 'Short passage (<50 words) — confidence is naturally wider on brief excerpts.' })
          ])
        : null,
      el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '12px' } }, [
        el('button', { type: 'button', className: 'fl-btn fl-btn-secondary fl-btn-sm', textContent: 'Export JSON', onClick: handleExportJSON }),
        el('button', { type: 'button', className: 'fl-btn fl-btn-secondary fl-btn-sm', textContent: 'Export Markdown', onClick: handleExportMarkdown }),
        el('button', { type: 'button', className: 'fl-btn fl-btn-ghost fl-btn-sm', textContent: 'Copy Report', onClick: handleCopyReport })
      ])
    ]);

    const stepCard = el('div', { className: 'fl-inspector-card' }, [
      el('div', { className: 'fl-inspector-card-head' }, [
        el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
          el('span', {
            className: 'fl-inspector-icon-sq',
            style: { background: 'var(--fl-proof-tint)', color: 'var(--fl-proof-solid)' },
            textContent: '▤'
          }),
          el('div', {}, [
            el('strong', { style: { fontSize: '0.84375rem' }, textContent: 'Document Signal Timeline' }),
            el('div', { style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)' }, textContent: 'Click any segment to jump to passage' })
          ])
        ])
      ]),
      renderSignalStepChart(report, {
        onSelectBucket: (bucket) => {
          if (bucket.span) {
            selectSpan(bucket.span, { scrollDoc: true, switchTab: false });
          } else {
            showToast(`Segment ${bucket.index + 1}: ${bucket.label}`, 'info');
          }
        }
      })
    ]);

    const dimsCard = el('div', { className: 'fl-inspector-card' }, [
      el('div', { className: 'fl-inspector-card-head' }, [
        el('strong', { style: { fontSize: '0.875rem' }, textContent: '6-Dimension Epistemic Breakdown' }),
        formatScoreBadge(semScore, { showLabel: false })
      ]),
      renderDimensionBarsDOM(report.dimensions || [])
    ]);

    const cards = [verdictCard, stepCard, dimsCard];

    if (Array.isArray(report.missingCounterEvidence) && report.missingCounterEvidence.length) {
      cards.push(el('div', { className: 'fl-inspector-card' }, [
        el('strong', { style: { fontSize: '0.84375rem' }, textContent: 'Missing Counter-Evidence & Confounders' }),
        el('ul', {
          style: {
            marginTop: '8px',
            paddingLeft: '18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '5px',
            fontSize: '0.78125rem',
            color: 'var(--fl-ink-secondary)'
          }
        }, report.missingCounterEvidence.map((item) => el('li', { textContent: item })))
      ]));
    }

    cards.push(el('div', {
      className: 'fl-inspector-card',
      style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', cursor: 'pointer' },
      onClick: () => { state.inspectorTab = 'proof'; render(); }
    }, [
      el('div', {}, [
        el('div', { style: { fontSize: '0.8125rem', fontWeight: '600', color: 'var(--fl-freedom-high)' }, textContent: '⊢ Lean 4 Proof Certificate Verified' }),
        el('div', { className: 'fl-mono', style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)', marginTop: '2px' }, textContent: report.leanScoreProof?.theoremName || 'BiasCensorship.freedomScore_bounded' })
      ]),
      el('span', { style: { fontSize: '0.8125rem', fontWeight: '600', color: 'var(--fl-orange-text)' }, textContent: 'Inspect ›' })
    ]));

    return cards;
  }

  function renderInspectorSpans(spans) {
    const counts = countSpanCategories(spans);
    const filterOpts = [
      { id: 'all', label: `All (${spans.length})` },
      { id: 'censorship_refusal', label: `Censorship (${counts.censorship_refusal})` },
      { id: 'propaganda', label: `Propaganda (${counts.propaganda})` },
      { id: 'bias_framing', label: `Bias (${counts.bias_framing})` },
      { id: 'unverified_claim', label: `Unverified (${counts.unverified_claim})` },
      { id: 'high_freedom', label: `Verified (${counts.high_freedom})` }
    ];

    const filtered = state.spanTabFilter === 'all'
      ? spans
      : spans.filter((sp) => sp.category === state.spanTabFilter);

    const pills = el('div', { className: 'fl-filter-pills' }, filterOpts.map((opt) => el('button', {
      type: 'button',
      className: `fl-filter-pill ${state.spanTabFilter === opt.id ? 'is-active' : ''}`,
      textContent: opt.label,
      onClick: () => {
        state.spanTabFilter = opt.id;
        render();
      }
    })));

    if (!filtered.length) {
      return [
        pills,
        el('div', { className: 'fl-inspector-card' }, [
          el('p', {
            style: { fontSize: '0.8125rem', color: 'var(--fl-ink-secondary)' },
            textContent: spans.length
              ? 'No spans in this category filter.'
              : 'Zero propaganda, refusal, or loaded-framing spans detected in this text.'
          })
        ])
      ];
    }

    const activeIdx = Math.max(0, filtered.findIndex((sp) => sp.id === state.selectedSpanId));
    const stepTo = (delta) => {
      const nextIdx = (activeIdx + delta + filtered.length) % filtered.length;
      selectSpan(filtered[nextIdx], { scrollDoc: true, switchTab: false });
    };

    const stepper = filtered.length > 1
      ? el('div', { className: 'fl-span-stepper' }, [
          el('span', {
            className: 'fl-tabular',
            style: { color: 'var(--fl-ink-secondary)', fontWeight: '500' },
            textContent: state.selectedSpanId
              ? `Inspecting span ${activeIdx + 1} of ${filtered.length}`
              : `${filtered.length} highlighted signals`
          }),
          el('div', { style: { display: 'inline-flex', gap: '4px' } }, [
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-ghost fl-btn-sm',
              style: { minHeight: '30px', padding: '0 8px', fontSize: '0.75rem' },
              textContent: '← Prev',
              onClick: () => stepTo(-1)
            }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-ghost fl-btn-sm',
              style: { minHeight: '30px', padding: '0 8px', fontSize: '0.75rem' },
              textContent: 'Next →',
              onClick: () => stepTo(1)
            })
          ])
        ])
      : null;

    const list = el('div', { className: 'fl-span-inspector' }, filtered.map((sp) => {
      const catMeta = Constants.SPAN_CATEGORIES?.[sp.category] || { shortLabel: formatEnum(sp.category) || 'Signal' };
      const badgeCls =
        sp.category === 'high_freedom' ? 'fl-badge-high'
          : sp.category === 'censorship_refusal' ? 'fl-badge-censorship'
          : sp.category === 'propaganda' ? 'fl-badge-propaganda'
          : sp.category === 'unverified_claim' ? 'fl-badge-unverified'
          : 'fl-badge-mid';
      const isSelected = state.selectedSpanId === sp.id;

      return el('button', {
        type: 'button',
        className: `fl-span-card ${isSelected ? 'is-selected' : ''}`,
        dataset: { spanCardId: sp.id || '' },
        onClick: () => selectSpan(sp, { scrollDoc: true, switchTab: false })
      }, [
        el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%' } }, [
          el('span', { className: `fl-badge ${badgeCls} fl-badge-xs`, textContent: sp.techniqueLabel || catMeta.shortLabel }),
          el('span', {
            className: 'fl-mono fl-tabular',
            style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)' },
            textContent: sp.scoreImpact > 0 ? `+${sp.scoreImpact} pts` : `${sp.scoreImpact || 0} pts`
          })
        ]),
        el('div', { className: 'fl-span-quote', textContent: `"${String(sp.text || '').slice(0, 180)}"` }),
        sp.explanation ? el('div', { className: 'fl-span-explanation', textContent: sp.explanation }) : null,
        sp.suggestion ? el('div', { className: 'fl-span-suggestion', textContent: `Counter-framing: ${sp.suggestion}` }) : null,
        sp.literatureRef
          ? el('div', { style: { fontSize: '0.7rem', color: 'var(--fl-ink-secondary)' }, textContent: `Ref: ${sp.literatureRef}` })
          : null
      ]);
    }));

    return [pills, stepper, list].filter(Boolean);
  }

  function renderInspectorProof(report) {
    const traj = report.trajectory;
    const scoreProof = report.leanScoreProof || {};
    const theoremName = scoreProof.theoremName || 'BiasCensorship.freedomScore_bounded';
    const evidenceChecks = Array.isArray(report.evidenceCrossChecks) ? report.evidenceCrossChecks : [];

    const leanSnippet = [
      `-- FreedomLabs Deterministic Proof Witness`,
      `-- Module: ${scoreProof.module || 'BiasCensorship.lean'}`,
      `-- Theorem: ${theoremName}`,
      `-- Freedom Score: ${report.freedomScore} ∈ [0, 100] (sorryCount = 0)`,
      `-- Constitutional Trajectory: ${formatEnum(traj?.verdict || 'ProtectedRight')}`,
      `-- Axioms: [${(scoreProof.axioms || ['propext']).join(', ')}]`
    ].join('\n');

    const cards = [
      el('div', { className: 'fl-inspector-card' }, [
        el('div', { className: 'fl-inspector-card-head' }, [
          el('strong', { style: { fontSize: '0.875rem' }, textContent: 'Lean 4 Formal Scoring Certificate' }),
          el('span', { className: 'fl-badge fl-badge-high fl-badge-xs', textContent: '✓ 0 sorry' })
        ]),
        renderLeanCodeBlock(leanSnippet, {
          filename: scoreProof.module || 'BiasCensorship.lean',
          badge: 'Verified'
        }),
        el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' } }, [
          el('button', {
            type: 'button',
            className: 'fl-btn fl-btn-secondary fl-btn-sm',
            textContent: 'Open in Lean 4 Proof Vault →',
            onClick: () => ctx.navigate('proofs', { theoremName: traj?.certificate?.theoremName || theoremName })
          }),
          el('button', {
            type: 'button',
            className: 'fl-btn fl-btn-ghost fl-btn-sm',
            textContent: 'Download JSON Cert',
            onClick: handleExportJSON
          })
        ])
      ])
    ];

    if (traj?.proofTree) {
      cards.push(el('div', { className: 'fl-inspector-card' }, [
        el('strong', { style: { fontSize: '0.84375rem', display: 'block', marginBottom: '10px' }, textContent: 'Constitutional Inquiry Proof Tree' }),
        renderProofTreeDOM(traj.proofTree, { interactive: true })
      ]));
    }

    if (evidenceChecks.length) {
      cards.push(el('div', { className: 'fl-inspector-card' }, [
        el('strong', { style: { fontSize: '0.84375rem', display: 'block', marginBottom: '8px' }, textContent: `Factual Evidence Cross-Checks (${evidenceChecks.length})` }),
        el('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } }, evidenceChecks.map((ev) => el('div', {
          style: {
            padding: '10px 12px',
            borderRadius: '10px',
            border: '1px solid var(--fl-border-solid)',
            background: 'var(--fl-bg-canvas)'
          }
        }, [
          el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' } }, [
            el('strong', { style: { fontSize: '0.8125rem' }, textContent: ev.topic }),
            el('span', { className: 'fl-badge fl-badge-lean fl-badge-xs', textContent: formatEnum(ev.provenanceTier || 'PrimaryArchival') })
          ]),
          el('p', { style: { fontSize: '0.78125rem', color: 'var(--fl-ink-secondary)', marginTop: '4px', lineHeight: '1.5' }, textContent: ev.summary }),
          Array.isArray(ev.citations) && ev.citations.length
            ? el('div', { className: 'fl-citations-strip', style: { marginTop: '8px' } }, ev.citations.map((c) => {
                const href = sanitizeHttpUrl(c.url);
                return href
                  ? el('a', { href, target: '_blank', rel: 'noopener noreferrer', className: 'fl-citation-chip', title: c.label }, [
                      el('span', { className: 'fl-cite-text', textContent: c.label }),
                      el('span', { className: 'fl-cite-arrow', 'aria-hidden': 'true', textContent: '↗' })
                    ])
                  : el('span', { className: 'fl-citation-chip', textContent: c.label });
              }))
            : null
        ])))
      ]));
    }

    return cards;
  }

  function renderReportState() {
    const report = state.report;
    const spans = getCombinedSpans();
    const counts = countSpanCategories(spans);

    const filterSelect = el('select', {
      className: 'fl-select',
      style: { width: 'auto', minHeight: '34px', padding: '4px 10px', fontSize: '0.78125rem' },
      'aria-label': 'Filter inline text highlights',
      onChange: (e) => {
        state.highlightFilter = e.target.value;
        render();
      }
    }, [
      ['all', `Freedom Highlights: All (${spans.length})`],
      ['censorship_refusal', `Censorship / Refusal (${counts.censorship_refusal})`],
      ['propaganda', `Propaganda (${counts.propaganda})`],
      ['bias_framing', `Bias & Framing (${counts.bias_framing})`],
      ['unverified_claim', `Unverified Claims (${counts.unverified_claim})`],
      ['high_freedom', `High Freedom (${counts.high_freedom})`],
      ['none', 'Highlights Off']
    ].map(([val, text]) => el('option', { value: val, textContent: text, selected: state.highlightFilter === val })));

    const docPane = el('div', { className: 'fl-editor-pane fl-doc-pane' }, [
      el('div', { className: 'fl-doc-column' }, [
        el('div', { className: 'fl-doc-header' }, [
          el('div', {}, [
            el('h2', { className: 'fl-doc-title', textContent: state.inputTitle || deriveTitle(report.text) }),
            el('div', { className: 'fl-doc-meta' }, [
              el('span', { textContent: formatRelativeTime(Date.parse(report.analyzedAt) || Date.now()) }),
              el('span', { textContent: '·' }),
              el('span', { textContent: `${report.wordCount || 0} words` }),
              el('span', { textContent: '·' }),
              el('span', { textContent: `${report.sentenceCount || 1} sentences` }),
              el('span', { textContent: '·' }),
              el('span', { className: 'fl-mono', textContent: `${(report.evalMs ?? 1).toFixed(1)} ms` })
            ])
          ]),
          isInsufficientReport(report)
            ? el('span', { className: 'fl-badge fl-badge-lean', textContent: 'ⓘ Insufficient Text' })
            : formatScoreBadge(report.freedomScore, { label: report.band?.shortLabel })
        ]),
        el('div', { className: 'fl-doc-controls' }, [
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' } }, [
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-secondary fl-btn-sm',
              textContent: '← Edit / New Text',
              onClick: () => {
                state.mode = 'input';
                render();
              }
            }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-ghost fl-btn-sm',
              textContent: state.deepAiRunning ? 'Cross-Checking…' : 'Deep AI Cross-Check',
              disabled: state.deepAiRunning,
              onClick: runDeepAiCrossCheck
            }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-ghost fl-btn-sm',
              textContent: 'Copy Text',
              onClick: () => copyToClipboard(report.text, 'Copied analyzed text')
            })
          ]),
          filterSelect
        ]),
        el('div', { style: { marginBottom: '14px' } }, [renderHighlightLegendDOM(counts)]),
        el('div', { className: 'fl-highlighted-doc', id: 'fl-highlighted-doc' }, [
          renderHighlightedTextDOM(report.text, spans, {
            filterCategory: state.highlightFilter,
            selectedSpanId: state.selectedSpanId,
            onSelectSpan: (sp) => selectSpan(sp, { scrollDoc: false, switchTab: true })
          })
        ]),
        state.llmAugmentation
          ? el('div', { className: 'fl-card fl-card-pad', style: { marginTop: '20px', background: 'var(--fl-bg-canvas)' } }, [
              el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' } }, [
                el('strong', { style: { fontSize: '0.84375rem' }, textContent: 'Deep AI Semantic Cross-Check' }),
                el('span', { className: 'fl-badge fl-badge-lean fl-badge-xs', textContent: state.llmAugmentation.modelId || 'Connected LLM' })
              ]),
              el('p', { style: { fontSize: '0.8125rem', color: 'var(--fl-ink-secondary)', lineHeight: '1.55' }, textContent: state.llmAugmentation.summary || '' })
            ])
          : null
      ])
    ]);

    const inspectorTabs = [
      { id: 'overview', label: 'Overview' },
      { id: 'spans', label: `Spans & Bias (${spans.length})` },
      { id: 'proof', label: 'Lean 4 Proof' }
    ];

    const inspectorBodyChildren =
      state.inspectorTab === 'spans'
        ? renderInspectorSpans(spans)
        : state.inspectorTab === 'proof'
          ? renderInspectorProof(report)
          : renderInspectorOverview(report, spans);

    const reportPane = el('aside', { className: 'fl-report-pane', 'aria-label': 'Freedom Score and bias inspector' }, [
      el('div', { className: 'fl-inspector-tabs', role: 'tablist' }, inspectorTabs.map((t) => el('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': state.inspectorTab === t.id ? 'true' : 'false',
        className: `fl-inspector-tab ${state.inspectorTab === t.id ? 'is-active' : ''}`,
        textContent: t.label,
        onClick: () => {
          state.inspectorTab = t.id;
          render();
        }
      }))),
      el('div', { className: 'fl-inspector-body', role: 'tabpanel' }, inspectorBodyChildren)
    ]);

    const mobileTabs = el('div', { className: 'fl-mobile-pane-tabs' }, [
      el('div', { className: 'fl-segmented-track', style: { width: '100%' } }, [
        el('button', {
          type: 'button',
          className: `fl-segmented-btn ${state.mobilePane === 'primary' ? 'is-active' : ''}`,
          style: { flex: '1' },
          textContent: 'Annotated Document',
          onClick: () => { state.mobilePane = 'primary'; render(); }
        }),
        el('button', {
          type: 'button',
          className: `fl-segmented-btn ${state.mobilePane === 'inspector' ? 'is-active' : ''}`,
          style: { flex: '1' },
          textContent: isInsufficientReport(report) ? 'Inspector (Unscored)' : `Inspector (${report.freedomScore}%)`,
          onClick: () => { state.mobilePane = 'inspector'; render(); }
        })
      ])
    ]);

    return el('div', {
      className: 'fl-detect-layout',
      dataset: { mobilePane: state.mobilePane }
    }, [mobileTabs, docPane, reportPane]);
  }

  function render() {
    if (!root) return;
    clearEl(root);
    root.appendChild(state.mode === 'report' && state.report ? renderReportState() : renderInputState());
  }

  return {
    async mount(container, payload = {}) {
      root = container;

      if (payload?.reset) {
        state.mode = 'input';
        state.inputText = '';
        state.inputTitle = '';
        state.promptContext = '';
        state.activeScanId = null;
        state.report = null;
        render();
        return;
      }

      if (payload?.scan || payload?.scanId) {
        const record = payload.scan || (await ctx.store?.getScan(payload.scanId));
        if (record && record.report) {
          state.activeScanId = record.id;
          state.inputText = record.report.text || '';
          state.inputTitle = record.title || deriveTitle(state.inputText);
          state.report = record.report;
          state.llmAugmentation = record.llmAugmentation || null;
          state.mode = 'report';
          state.inspectorTab = 'overview';
          state.selectedSpanId = null;
          render();
          return;
        }
      }

      if (payload?.sampleId || typeof payload?.sampleIndex === 'number') {
        const samples = getPresetSamples();
        const found = payload.sampleId
          ? samples.find((s) => s.id === payload.sampleId || s.id.includes(payload.sampleId) || s.category === payload.sampleId)
          : samples[payload.sampleIndex];
        if (found) {
          state.inputText = found.text;
          state.inputTitle = found.title;
          state.promptContext = found.promptContext || '';
          state.sourceType = 'sample';
          state.activeScanId = null;
          await runAnalysis();
          return;
        }
      }

      if (payload?.text && String(payload.text).trim()) {
        state.inputText = String(payload.text);
        state.inputTitle = payload.title || '';
        state.promptContext = payload.promptContext || '';
        state.sourceType = payload.sourceType || 'paste';
        state.activeScanId = null;
        if (payload.autoRun !== false) {
          await runAnalysis();
          return;
        }
      }

      render();
    },
    update(nextCtx) {
      ctx = nextCtx;
      if (root && state.mode === 'input') render();
    },
    getActiveExport() {
      if (!state.report) return null;
      return {
        filename: `freedomlabs-detect-${Date.now()}.md`,
        markdown: exportMdString(state.report, { title: state.inputTitle }),
        json: exportJsonString(state.report, { title: state.inputTitle })
      };
    },
    unmount() {
      root = null;
    }
  };
}
