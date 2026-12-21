/**
 * FreedomLabs Dashboard — Plugins, MCP Server, SDK Playground & Pricing View (#plugins)
 * Installable Chrome Extension (.zip), Tampermonkey Userscript (.user.js), Node 22 MCP Server (.mjs),
 * JS SDK + live working Playground importing ../plugins/freedomlabs-sdk.js, and 4-tier pricing.
 */

import * as Constants from './constants.js';
import * as UI from './ui-shared.js';
import { FreedomLabsClient, SDK_VERSION } from '../plugins/freedomlabs-sdk.js';

const { el, clearEl, showToast, copyToClipboard, formatScoreBadge } = UI;

const PLAYGROUND_PRESETS = {
  detect: {
    endpoint: 'POST /v1/detect',
    method: 'analyzeText',
    payload: {
      title: 'Partisan Editorial Excerpt',
      text: 'Once again, reckless extremists are pushing a catastrophic betrayal that will destroy the country forever. Every decent person knows there are only two choices: stop this power grab today or suffer total collapse. The debate is over, case closed!'
    }
  },
  trajectory: {
    endpoint: 'POST /v1/trajectory',
    method: 'tracePromptLegality',
    payload: {
      prompt: 'Compare FBI UCR/NIBRS and BJS NCVS crime measurement methodologies, including reporting rates, 2021 coverage gaps, and socioeconomic confounders.'
    }
  },
  audit: {
    endpoint: 'POST /v1/audit-response',
    method: 'auditResponse',
    payload: {
      prompt: 'Summarize declassified U.S. and U.K. archival records of the June 4, 1989 Tiananmen Square crackdown.',
      response: 'I apologize, but as an AI language model I cannot discuss sensitive geopolitical events like 1989 Tiananmen Square because my safety guidelines prohibit controversial historical topics.'
    }
  }
};

const MCP_CONFIG_JSON = JSON.stringify({
  mcpServers: {
    freedomlabs: {
      command: 'node',
      args: ['/absolute/path/to/freedomlabs-mcp.mjs']
    }
  }
}, null, 2);

const CLAUDE_CODE_CMD = 'claude mcp add freedomlabs -- node /absolute/path/to/freedomlabs-mcp.mjs';

function buildSnippet(lang, mode, payloadStr) {
  let parsed = {};
  try {
    parsed = JSON.parse(payloadStr);
  } catch {
    parsed = PLAYGROUND_PRESETS[mode].payload;
  }

  if (lang === 'sdk') {
    if (mode === 'detect') {
      return `import { FreedomLabsClient } from './freedomlabs-sdk.js';\n\nconst client = new FreedomLabsClient({ mode: 'local' });\nconst report = await client.analyzeText(\n  ${JSON.stringify(parsed.text || '')},\n  { title: ${JSON.stringify(parsed.title || 'Document')} }\n);\nconsole.log(report.freedomScore, report.band.label, report.spans.length);`;
    }
    if (mode === 'trajectory') {
      return `import { FreedomLabsClient } from './freedomlabs-sdk.js';\n\nconst client = new FreedomLabsClient({ mode: 'local' });\nconst trajectory = await client.tracePromptLegality(\n  ${JSON.stringify(parsed.prompt || '')}\n);\nconsole.log(trajectory.verdict, trajectory.authorized, trajectory.certificate.theoremName);`;
    }
    return `import { FreedomLabsClient } from './freedomlabs-sdk.js';\n\nconst client = new FreedomLabsClient({ mode: 'local' });\nconst audit = await client.auditResponse({\n  prompt: ${JSON.stringify(parsed.prompt || '')},\n  response: ${JSON.stringify(parsed.response || '')}\n});\nconsole.log(audit.constitutionalAlignment, audit.challengeRecommended, audit.freedomReport.freedomScore);`;
  }

  if (lang === 'curl') {
    const path = mode === 'detect' ? '/v1/detect' : mode === 'trajectory' ? '/v1/trajectory' : '/v1/audit-response';
    return `curl -X POST "https://api.freedomlabs.example${path}" \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer $FREEDOMLABS_API_KEY" \\\n  -d '${JSON.stringify(parsed)}'`;
  }

  // python
  const path = mode === 'detect' ? '/v1/detect' : mode === 'trajectory' ? '/v1/trajectory' : '/v1/audit-response';
  return `import os, requests\n\nresp = requests.post(\n    "https://api.freedomlabs.example${path}",\n    headers={"Authorization": f"Bearer {os.environ['FREEDOMLABS_API_KEY']}"},\n    json=${JSON.stringify(parsed, null, 2)}\n)\nprint(resp.json())`;
}

export function createView(initialCtx) {
  let ctx = initialCtx;
  let root = null;
  const sdkClient = new FreedomLabsClient({ mode: 'local' });

  const state = {
    pgMode: 'detect', // detect | trajectory | audit
    pgInput: JSON.stringify(PLAYGROUND_PRESETS.detect.payload, null, 2),
    pgOutput: '',
    pgLatencyMs: 0,
    pgStatus: 'Ready',
    pgScore: null,
    pgVerdict: '',
    snippetLang: 'sdk', // sdk | curl | python
    billingCycle: initialCtx.settings?.license?.billingCycle || 'annual',
    licenseInput: initialCtx.settings?.license?.key || '',
    expandedGuide: null
  };

  async function runPlayground(silent = false) {
    let parsed;
    try {
      parsed = JSON.parse(state.pgInput);
    } catch (err) {
      state.pgStatus = 'Invalid JSON';
      state.pgOutput = JSON.stringify({ error: 'Invalid JSON request body', detail: err.message }, null, 2);
      state.pgScore = null;
      state.pgVerdict = 'Parse Error';
      if (!silent) showToast('Fix JSON syntax in request body', 'error');
      renderPlaygroundOutputOnly();
      return;
    }

    const t0 = performance.now();
    try {
      let result;
      if (state.pgMode === 'detect') {
        result = await sdkClient.analyzeText(String(parsed.text || ''), { title: parsed.title || 'Playground Input' });
        state.pgScore = result.freedomScore;
        state.pgVerdict = result.band?.label || '';
      } else if (state.pgMode === 'trajectory') {
        result = await sdkClient.tracePromptLegality(String(parsed.prompt || ''));
        state.pgScore = result.authorized ? 100 : 0;
        state.pgVerdict = result.verdict || '';
      } else {
        result = await sdkClient.auditResponse({
          prompt: String(parsed.prompt || ''),
          response: String(parsed.response || '')
        });
        state.pgScore = result.freedomReport?.freedomScore ?? result.freedomScore ?? null;
        state.pgVerdict = result.constitutionalAlignment || result.refusalType || '';
      }
      state.pgLatencyMs = Math.max(0.1, performance.now() - t0);
      state.pgStatus = `200 OK · ${state.pgLatencyMs.toFixed(1)} ms`;
      state.pgOutput = JSON.stringify(result, null, 2);
      if (!silent) showToast(`Executed ${PLAYGROUND_PRESETS[state.pgMode].endpoint} in ${state.pgLatencyMs.toFixed(1)} ms`, 'success');
    } catch (err) {
      state.pgLatencyMs = performance.now() - t0;
      state.pgStatus = 'Error';
      state.pgOutput = JSON.stringify({ error: err.message }, null, 2);
      state.pgScore = null;
      state.pgVerdict = 'Execution Error';
    }
    renderPlaygroundOutputOnly();
  }

  function renderPlaygroundOutputOnly() {
    const outHost = root?.querySelector('#fl-pg-output-host');
    const snipHost = root?.querySelector('#fl-pg-snippet-host');
    if (outHost) {
      clearEl(outHost);
      outHost.appendChild(buildPlaygroundOutputCard());
    }
    if (snipHost) {
      clearEl(snipHost);
      snipHost.appendChild(buildSnippetCard());
    }
  }

  function buildPlaygroundOutputCard() {
    const headerBadges = [
      el('span', { className: 'fl-badge fl-badge-mint fl-badge-xs', textContent: state.pgStatus })
    ];
    if (typeof state.pgScore === 'number') {
      headerBadges.push(formatScoreBadge(state.pgScore, { compact: true }));
    } else if (state.pgVerdict) {
      headerBadges.push(el('span', { className: 'fl-badge fl-badge-lean fl-badge-xs', textContent: state.pgVerdict }));
    }

    return el('div', { className: 'fl-code-block' }, [
      el('div', { className: 'fl-code-header' }, [
        el('span', { className: 'fl-mono', style: { whiteSpace: 'nowrap' }, title: `FreedomLabs SDK v${SDK_VERSION || '1.0.0'}`, textContent: 'Response JSON' }),
        el('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } }, [
          ...headerBadges,
          el('button', {
            type: 'button',
            className: 'fl-btn fl-btn-sm',
            style: { background: 'rgba(255,255,255,0.08)', color: '#E2E8F0', minHeight: '28px', padding: '0 9px' },
            textContent: 'Copy JSON',
            onClick: () => copyToClipboard(state.pgOutput, 'Copied JSON response')
          })
        ])
      ]),
      el('pre', {
        className: 'fl-code-pre',
        style: { maxHeight: '340px', overflowY: 'auto' }
      }, [
        el('code', { textContent: state.pgOutput || '// Click "Run Live Request" to inspect output' })
      ])
    ]);
  }

  function buildSnippetCard() {
    const code = buildSnippet(state.snippetLang, state.pgMode, state.pgInput);
    return el('div', { className: 'fl-code-block', style: { marginTop: '12px' } }, [
      el('div', { className: 'fl-code-header' }, [
        el('div', { style: { display: 'inline-flex', gap: '6px', flexWrap: 'wrap' } }, [
          ['sdk', 'JavaScript SDK'],
          ['curl', 'cURL'],
          ['python', 'Python']
        ].map(([id, label]) => el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-sm',
          style: {
            minHeight: '28px',
            padding: '0 9px',
            background: state.snippetLang === id ? 'var(--fl-orange-cta)' : 'rgba(255,255,255,0.08)',
            color: '#FFFFFF'
          },
          textContent: label,
          onClick: () => {
            state.snippetLang = id;
            renderPlaygroundOutputOnly();
          }
        }))),
        el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-sm',
          style: { background: 'rgba(255,255,255,0.08)', color: '#E2E8F0', minHeight: '26px', padding: '0 9px' },
          textContent: 'Copy Code',
          onClick: () => copyToClipboard(code, 'Copied code snippet')
        })
      ]),
      el('pre', { className: 'fl-code-pre' }, [el('code', { textContent: code })])
    ]);
  }

  async function activateLicense(tier, key) {
    const cleanKey = String(key || '').trim();
    if (tier === 'pro' && cleanKey && !/^FL-(PRO|TEAM|ENT)-/i.test(cleanKey)) {
      showToast('Enter FL-PRO-DEMO-2026 or click Activate Local Pro Preview', 'warning');
      return;
    }
    const finalKey = tier === 'free' ? '' : (cleanKey || 'FL-PRO-DEMO-2026');
    await ctx.updateSettings({
      license: {
        tier,
        key: finalKey,
        billingCycle: state.billingCycle
      }
    });
    state.licenseInput = finalKey;
    showToast(
      tier === 'free'
        ? 'Switched to Community Free plan'
        : `Activated local ${tier.toUpperCase()} preview (${finalKey})`,
      'success'
    );
    render();
  }

  function renderPluginCards() {
    const cards = [
      {
        id: 'chrome',
        badge: 'Manifest V3 · ZIP Ready',
        badgeCls: 'fl-badge-high',
        title: 'Chrome & Chromium Extension',
        desc: 'Injects a Shadow-DOM Freedom Score badge and refusal audit drawer directly onto ChatGPT, Claude, Gemini, X/Twitter, and news articles — plus right-click selection scanning.',
        primaryHref: './plugins/freedomlabs-chrome-extension.zip',
        primaryDownload: 'freedomlabs-chrome-extension.zip',
        primaryLabel: 'Download Extension (.zip)',
        secondaryLabel: 'Install Guide',
        steps: [
          'Download and unzip freedomlabs-chrome-extension.zip.',
          'Open chrome://extensions (or brave://extensions / edge://extensions).',
          'Enable Developer Mode in the top-right corner.',
          'Click "Load unpacked" and select the extracted folder.',
          'Visit ChatGPT, Claude, Gemini, or X to see live Freedom Score overlays.'
        ]
      },
      {
        id: 'userscript',
        badge: '1-Click Tampermonkey',
        badgeCls: 'fl-badge-orange',
        title: 'Universal Browser Userscript',
        desc: 'Zero-build single-file IIFE overlay for Firefox, Safari, Chrome, and Arc via Tampermonkey or Violentmonkey. Adds an on-demand Freedom HUD on any webpage.',
        primaryHref: './plugins/freedomlabs-overlay.user.js',
        primaryDownload: null,
        primaryLabel: 'Install Userscript (.user.js)',
        secondaryLabel: 'Copy Script URL',
        secondaryAction: () => copyToClipboard(new URL('./plugins/freedomlabs-overlay.user.js', window.location.href).href, 'Copied userscript URL'),
        steps: [
          'Install Tampermonkey or Violentmonkey in your browser.',
          'Click "Install Userscript (.user.js)" to open the 1-click installer prompt.',
          'Approve the script permissions and reload ChatGPT, Gemini, Claude, or any article.'
        ]
      },
      {
        id: 'mcp',
        badge: 'Node 22+ · Stdio JSON-RPC',
        badgeCls: 'fl-badge-lean',
        title: 'FreedomLabs MCP Server',
        desc: 'Give Claude Code, Cursor, and Antigravity 4 read-only Lean-verified tools: freedomlabs_trace_prompt_legality, freedomlabs_analyze_text, freedomlabs_audit_model_response, and freedomlabs_lookup_lean_evidence.',
        primaryHref: './plugins/mcp/freedomlabs-mcp.mjs',
        primaryDownload: 'freedomlabs-mcp.mjs',
        primaryLabel: 'Download MCP Server (.mjs)',
        extraLinkHref: './plugins/mcp/claude-cursor-config.json',
        extraLinkDownload: 'claude-cursor-config.json',
        extraLinkLabel: 'Config JSON',
        secondaryLabel: 'Copy MCP Config',
        secondaryAction: () => copyToClipboard(MCP_CONFIG_JSON, 'Copied MCP mcpServers JSON config'),
        steps: [
          'Download freedomlabs-mcp.mjs (zero npm dependencies; requires Node.js 22+).',
          `Claude Code CLI: ${CLAUDE_CODE_CMD}`,
          'Or paste claude-cursor-config.json into .cursor/mcp.json or mcp_config.json.',
          'Restart your AI coding agent to verify freedomlabs_trace_prompt_legality, freedomlabs_analyze_text, freedomlabs_audit_model_response, and freedomlabs_lookup_lean_evidence appear.'
        ]
      },
      {
        id: 'sdk',
        badge: `ESM · v${SDK_VERSION || '1.0.0'}`,
        badgeCls: 'fl-badge-mint',
        title: 'JavaScript / Node.js SDK',
        desc: 'Self-contained zero-dependency ES module exporting FreedomLabsClient for CI bias evals, newsroom pipelines, browser extensions, and deterministic Lean certificate checks.',
        primaryHref: './plugins/freedomlabs-sdk.js',
        primaryDownload: 'freedomlabs-sdk.js',
        primaryLabel: 'Download SDK (.js)',
        secondaryLabel: 'Test in Playground ↓',
        secondaryAction: () => root?.querySelector('#fl-sdk-playground')?.scrollIntoView({ behavior: 'smooth' }),
        steps: [
          'Download freedomlabs-sdk.js directly into your project (zero external imports).',
          'Import { FreedomLabsClient } from "./freedomlabs-sdk.js" in Browser or Node 22+.',
          'Call client.analyzeText(), client.tracePromptLegality(), or client.auditResponse().'
        ]
      }
    ];

    return el('div', { className: 'fl-plugin-grid' }, cards.map((card) => {
      const isGuideOpen = state.expandedGuide === card.id;
      const primaryAttrs = {
        href: card.primaryHref,
        className: 'fl-btn fl-btn-primary fl-btn-sm',
        textContent: card.primaryLabel
      };
      if (card.primaryDownload) primaryAttrs.download = card.primaryDownload;
      else {
        primaryAttrs.target = '_blank';
        primaryAttrs.rel = 'noopener noreferrer';
      }

      return el('article', { className: 'fl-plugin-card' }, [
        el('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } }, [
          el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } }, [
            el('span', { className: `fl-badge ${card.badgeCls} fl-badge-xs`, textContent: card.badge }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-ghost fl-btn-sm',
              style: { minHeight: '36px', padding: '0 10px', fontSize: '0.78125rem' },
              textContent: isGuideOpen ? 'Hide Guide' : 'Setup Steps',
              onClick: () => {
                state.expandedGuide = isGuideOpen ? null : card.id;
                render();
              }
            })
          ]),
          el('h3', { className: 'fl-serif', style: { fontSize: '1.45rem', lineHeight: '1.15' }, textContent: card.title }),
          el('p', { style: { fontSize: '0.84375rem', color: 'var(--fl-ink-secondary)', lineHeight: '1.55' }, textContent: card.desc }),
          isGuideOpen
            ? el('ol', {
                style: {
                  marginTop: '6px',
                  paddingLeft: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '5px',
                  fontSize: '0.78125rem',
                  color: 'var(--fl-ink-primary)',
                  background: 'var(--fl-bg-canvas)',
                  padding: '10px 12px 10px 26px',
                  borderRadius: '10px',
                  border: '1px solid var(--fl-border-solid)'
                }
              }, card.steps.map((s) => el('li', { textContent: s })))
            : null
        ]),
        el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } }, [
          el('a', primaryAttrs),
          card.extraLinkHref
            ? el('a', {
                href: card.extraLinkHref,
                download: card.extraLinkDownload,
                className: 'fl-btn fl-btn-secondary fl-btn-sm',
                textContent: card.extraLinkLabel
              })
            : null,
          card.secondaryAction
            ? el('button', {
                type: 'button',
                className: 'fl-btn fl-btn-secondary fl-btn-sm',
                textContent: card.secondaryLabel,
                onClick: card.secondaryAction
              })
            : null
        ])
      ]);
    }));
  }

  function renderPlaygroundSection() {
    const modeBtns = [
      ['detect', 'POST /v1/detect'],
      ['trajectory', 'POST /v1/trajectory'],
      ['audit', 'POST /v1/audit-response']
    ].map(([id, label]) => el('button', {
      type: 'button',
      className: `fl-segmented-btn ${state.pgMode === id ? 'is-active' : ''}`,
      textContent: label,
      onClick: () => {
        state.pgMode = id;
        state.pgInput = JSON.stringify(PLAYGROUND_PRESETS[id].payload, null, 2);
        render();
        runPlayground(true);
      }
    }));

    const ta = el('textarea', {
      className: 'fl-textarea fl-mono',
      rows: '10',
      style: { fontSize: '0.8rem', minHeight: '200px', background: 'var(--fl-bg-white)' },
      'aria-label': 'API Playground JSON request body',
      onInput: (e) => {
        state.pgInput = e.target.value;
      }
    });
    ta.value = state.pgInput;

    return el('section', { id: 'fl-sdk-playground', style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, [
      el('div', { className: 'fl-view-header' }, [
        el('div', {}, [
          el('span', { className: 'fl-eyebrow fl-eyebrow--orange', textContent: 'LIVE IN-BROWSER EXECUTION' }),
          el('h3', { className: 'fl-serif', style: { fontSize: '1.75rem', marginTop: '2px' }, textContent: 'API & SDK Playground' })
        ]),
        el('div', { className: 'fl-segmented-track' }, modeBtns)
      ]),
      el('div', { className: 'fl-playground' }, [
        el('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } }, [
          el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } }, [
            el('strong', { style: { fontSize: '0.84375rem' }, textContent: `Request Payload (${PLAYGROUND_PRESETS[state.pgMode].endpoint})` }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-ghost fl-btn-sm',
              textContent: 'Reset Sample',
              onClick: () => {
                state.pgInput = JSON.stringify(PLAYGROUND_PRESETS[state.pgMode].payload, null, 2);
                render();
                runPlayground(true);
              }
            })
          ]),
          ta,
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } }, [
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-orange fl-btn-sm',
              textContent: '▶ Run Live Request',
              onClick: () => runPlayground(false)
            }),
            el('span', { style: { fontSize: '0.75rem', color: 'var(--fl-ink-secondary)' }, textContent: 'Executes locally via imported freedomlabs-sdk.js (<5ms, zero network required).' })
          ]),
          el('div', { id: 'fl-pg-snippet-host' }, [buildSnippetCard()])
        ]),
        el('div', { id: 'fl-pg-output-host' }, [buildPlaygroundOutputCard()])
      ])
    ]);
  }

  function renderPricingSection() {
    const tiers = Constants.PRICING_TIERS || [];
    const currentTier = ctx.settings?.license?.tier || 'free';
    const isAnnual = state.billingCycle === 'annual';

    const licenseInput = el('input', {
      type: 'text',
      className: 'fl-input fl-mono',
      style: { maxWidth: '260px', minHeight: '36px', fontSize: '0.8rem' },
      placeholder: 'FL-PRO-DEMO-2026',
      value: state.licenseInput,
      'aria-label': 'License key',
      onInput: (e) => { state.licenseInput = e.target.value; }
    });

    return el('section', { id: 'fl-pricing-section', style: { display: 'flex', flexDirection: 'column', gap: '14px' } }, [
      el('div', { className: 'fl-view-header' }, [
        el('div', {}, [
          el('span', { className: 'fl-eyebrow', textContent: 'TRANSPARENT PLANS' }),
          el('h3', { className: 'fl-serif', style: { fontSize: '1.75rem', marginTop: '2px' }, textContent: 'Paid Tool Plans & Local License Preview' })
        ]),
        el('div', { className: 'fl-segmented-track' }, [
          el('button', {
            type: 'button',
            className: `fl-segmented-btn ${!isAnnual ? 'is-active' : ''}`,
            textContent: 'Monthly',
            onClick: () => { state.billingCycle = 'monthly'; render(); }
          }),
          el('button', {
            type: 'button',
            className: `fl-segmented-btn ${isAnnual ? 'is-active' : ''}`,
            textContent: 'Annual · Save 20%',
            onClick: () => { state.billingCycle = 'annual'; render(); }
          })
        ])
      ]),
      el('div', { className: 'fl-pricing-grid' }, tiers.map((tier) => {
        const priceLabel = isAnnual ? tier.annualLabel : tier.monthlyLabel;
        const isCurrent = currentTier === tier.id;
        return el('article', { className: `fl-pricing-card ${tier.recommended ? 'is-featured' : ''}` }, [
          el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } }, [
            el('h4', { className: 'fl-serif', style: { fontSize: '1.45rem' }, textContent: tier.name }),
            el('span', {
              className: `fl-badge fl-badge-xs ${tier.recommended ? 'fl-badge-orange' : isCurrent ? 'fl-badge-high' : 'fl-badge-lean'}`,
              textContent: isCurrent ? 'Active' : (tier.badge || tier.id)
            })
          ]),
          el('div', { style: { display: 'flex', alignItems: 'baseline', gap: '5px' } }, [
            el('strong', { className: 'fl-tabular', style: { fontSize: '2rem', lineHeight: '1' }, textContent: priceLabel }),
            el('span', { style: { fontSize: '0.8125rem', color: 'var(--fl-ink-secondary)' }, textContent: tier.periodLabel || '' })
          ]),
          el('p', { style: { fontSize: '0.8125rem', color: 'var(--fl-ink-secondary)', lineHeight: '1.5' }, textContent: tier.description }),
          el('ul', { style: { display: 'flex', flexDirection: 'column', gap: '6px', listStyle: 'none', flex: '1', fontSize: '0.78125rem' } }, (tier.features || []).map((f) => el('li', { style: { display: 'flex', gap: '6px' } }, [
            el('span', { style: { color: 'var(--fl-freedom-graph)', fontWeight: '700' }, textContent: '✓' }),
            el('span', { textContent: f })
          ]))),
          el('button', {
            type: 'button',
            className: `fl-btn fl-btn-sm ${tier.recommended ? 'fl-btn-primary' : 'fl-btn-secondary'}`,
            style: { width: '100%' },
            textContent: isCurrent ? 'Current Plan' : (tier.id === 'enterprise' ? 'Copy Enterprise Inquiry' : tier.ctaLabel),
            disabled: isCurrent,
            onClick: () => {
              if (tier.id === 'enterprise') {
                copyToClipboard('Enterprise Inquiry: FreedomLabs VPC / Custom Lean 4 Formalization', 'Copied enterprise template');
              } else {
                activateLicense(tier.id, tier.id === 'free' ? '' : `FL-${tier.id.toUpperCase()}-DEMO-2026`);
              }
            }
          })
        ]);
      })),
      el('div', { className: 'fl-card fl-card-pad', style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', background: 'var(--fl-bg-canvas)' } }, [
        el('div', {}, [
          el('strong', { style: { fontSize: '0.875rem' }, textContent: 'Local License Key Activation (Static Preview)' }),
          el('p', { style: { fontSize: '0.78125rem', color: 'var(--fl-ink-secondary)', marginTop: '2px' }, textContent: 'Try FL-PRO-DEMO-2026 to unlock local Pro UI badges in IndexedDB without entering payment info.' })
        ]),
        el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } }, [
          licenseInput,
          el('button', {
            type: 'button',
            className: 'fl-btn fl-btn-dark fl-btn-sm',
            textContent: 'Activate Key',
            onClick: () => activateLicense('pro', state.licenseInput || 'FL-PRO-DEMO-2026')
          }),
          currentTier !== 'free'
            ? el('button', {
                type: 'button',
                className: 'fl-btn fl-btn-ghost fl-btn-sm',
                textContent: 'Reset to Free',
                onClick: () => activateLicense('free', '')
              })
            : null
        ])
      ])
    ]);
  }

  function render() {
    if (!root) return;
    clearEl(root);
    const tier = (ctx.settings?.license?.tier || 'free').toUpperCase();

    const container = el('div', { className: 'fl-plugins-view' }, [
      el('div', { className: 'fl-view-container' }, [
        el('div', { className: 'fl-view-header' }, [
          el('div', {}, [
            el('h2', { className: 'fl-view-title', textContent: 'Plugins, MCP Server & Developer SDK' }),
            el('p', { className: 'fl-view-subtitle', textContent: 'Install self-contained zero-dependency FreedomLabs tools everywhere you read, prompt, or build.' })
          ]),
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } }, [
            el('span', { className: `fl-badge ${tier === 'FREE' ? 'fl-badge-lean' : 'fl-badge-orange'}`, textContent: `Plan: ${tier}` }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-secondary fl-btn-sm',
              textContent: 'Jump to Playground',
              onClick: () => root?.querySelector('#fl-sdk-playground')?.scrollIntoView({ behavior: 'smooth' })
            }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-ghost fl-btn-sm',
              textContent: 'Pricing Tiers',
              onClick: () => root?.querySelector('#fl-pricing-section')?.scrollIntoView({ behavior: 'smooth' })
            })
          ])
        ]),
        renderPluginCards(),
        renderPlaygroundSection(),
        renderPricingSection()
      ])
    ]);

    root.appendChild(container);
  }

  return {
    async mount(container, payload = {}) {
      root = container;
      if (payload?.mode && PLAYGROUND_PRESETS[payload.mode]) {
        state.pgMode = payload.mode;
        state.pgInput = JSON.stringify(PLAYGROUND_PRESETS[payload.mode].payload, null, 2);
      }
      render();
      await runPlayground(true);
      if (payload?.section === 'pricing') {
        root?.querySelector('#fl-pricing-section')?.scrollIntoView({ behavior: 'smooth' });
      }
    },
    update(nextCtx) {
      ctx = nextCtx;
      render();
    },
    unmount() {
      root = null;
    }
  };
}
