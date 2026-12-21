/**
 * FreedomLabs Dashboard — Unified Connect AI Models & Accounts Modal (`js/modal-connect.js`)
 * Supports Built-in Truth Engine, FreedomAI One-Click Read-Only Key Import, OpenAI / ChatGPT
 * (API key + Local Codex Bridge + BYOS packet), Google Gemini (API key + OAuth), OpenRouter
 * (1-click S256 PKCE + manual key), Anthropic/xAI/DeepSeek, and Custom/Worker endpoints.
 */

import * as StoreMod from './store.js';
import * as Auth from './auth-connectors.js';
import * as UI from './ui-shared.js';

const { el, clearEl, openModal, showToast, copyToClipboard } = UI;

const TABS = [
  { id: 'builtin', label: 'Truth Engine' },
  { id: 'freedomai', label: 'FreedomAI & Free Pool' },
  { id: 'openai', label: 'OpenAI / ChatGPT' },
  { id: 'gemini', label: 'Google Gemini' },
  { id: 'openrouter', label: 'OpenRouter PKCE' },
  { id: 'frontier', label: 'Claude / xAI / DeepSeek' },
  { id: 'custom', label: 'Custom & Worker' }
];

function normalizeTabId(focusProvider) {
  const f = String(focusProvider || '').toLowerCase();
  if (!f) return 'freedomai';
  if (f.includes('truth') || f === 'builtin') return 'builtin';
  if (f === 'openai' || f === 'chatgpt' || f === 'codex') return 'openai';
  if (f === 'gemini' || f === 'google') return 'gemini';
  if (f === 'openrouter') return 'openrouter';
  if (f === 'anthropic' || f === 'claude' || f === 'xai' || f === 'deepseek') return 'frontier';
  if (f === 'custom' || f === 'worker' || f === 'bridge') return 'custom';
  return 'freedomai';
}

export function openConnectModal(ctx, options = {}) {
  let modalHandle = null;

  const settings = ctx.settings || StoreMod.createDefaultSettings();
  const draft = {
    selectedModelId: settings.selectedModelId || 'fl-truth-engine',
    webGroundingEnabled: settings.webGroundingEnabled !== false,
    autoAuditEnabled: settings.autoAuditEnabled !== false,
    autoChallengeRefusal: Boolean(settings.autoChallengeRefusal),
    apiKeys: { ...(settings.apiKeys || {}) },
    customProvider: {
      label: settings.customProvider?.label || '',
      baseUrl: settings.customProvider?.baseUrl || '',
      apiKey: settings.customProvider?.apiKey || '',
      modelId: settings.customProvider?.modelId || ''
    },
    workerProxy: {
      baseUrl: settings.workerProxy?.baseUrl || '',
      subscriberToken: settings.workerProxy?.subscriberToken || ''
    },
    googleOAuth: {
      clientId: settings.googleOAuth?.clientId || '',
      accessToken: settings.googleOAuth?.accessToken || '',
      expiresAt: settings.googleOAuth?.expiresAt || 0
    }
  };

  let activeTab = normalizeTabId(options.focusProvider);
  let freedomAiProbe = ctx.freedomAiInterop || { detected: false, providers: [], source: 'none' };
  let proxyProbeStatus = null;
  let workerProbeStatus = null;
  let smartKeyText = '';

  const bodyRoot = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } });

  function keyFieldRow(providerId, label, placeholder, setupUrl, hint) {
    const curVal = draft.apiKeys[providerId] || '';
    const isConnected = Boolean(curVal.trim());
    const input = el('input', {
      type: 'password',
      className: 'fl-input fl-mono',
      style: { fontSize: '0.8125rem' },
      placeholder,
      value: curVal,
      autocomplete: 'off',
      'aria-label': `${label} API Key`,
      onInput: (e) => {
        draft.apiKeys[providerId] = e.target.value.trim();
      }
    });

    let revealed = false;
    const toggleBtn = el('button', {
      type: 'button',
      className: 'fl-btn fl-btn-ghost fl-btn-sm',
      textContent: 'Show',
      onClick: () => {
        revealed = !revealed;
        input.type = revealed ? 'text' : 'password';
        toggleBtn.textContent = revealed ? 'Hide' : 'Show';
      }
    });

    const clearBtn = isConnected
      ? el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-ghost fl-btn-sm',
          textContent: 'Clear',
          onClick: () => {
            draft.apiKeys[providerId] = '';
            renderBody();
          }
        })
      : null;

    return el('div', { className: 'fl-provider-card' }, [
      el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } }, [
        el('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } }, [
          el('strong', { style: { fontSize: '0.875rem' }, textContent: label }),
          el('span', {
            className: `fl-badge fl-badge-xs ${isConnected ? 'fl-badge-high' : 'fl-badge-lean'}`,
            textContent: isConnected ? '✓ Key Saved' : 'Not set'
          })
        ]),
        setupUrl
          ? el('a', {
              href: setupUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
              style: { fontSize: '0.75rem', color: 'var(--fl-orange-text)', fontWeight: '600' },
              textContent: 'Get API Key ↗'
            })
          : null
      ]),
      el('div', { className: 'fl-key-input-group' }, [input, toggleBtn, clearBtn]),
      hint ? el('p', { style: { fontSize: '0.75rem', color: 'var(--fl-ink-secondary)' }, textContent: hint }) : null
    ]);
  }

  async function handleFreedomAiImport() {
    try {
      const res = await StoreMod.importFreedomAICredentials(ctx.store);
      if (res && res.importedCount > 0) {
        const refreshed = await ctx.store.getSettings();
        draft.apiKeys = { ...draft.apiKeys, ...(refreshed.apiKeys || {}) };
        if (refreshed.customProvider?.baseUrl) {
          draft.customProvider = { ...draft.customProvider, ...refreshed.customProvider };
        }
        await ctx.updateSettings(draft);
        showToast(`Imported ${res.importedCount} credential(s) from FreedomAI (${res.providers.join(', ')})`, 'success');
        renderBody();
      } else {
        showToast('No saved FreedomAI keys found on this origin yet.', 'info');
      }
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 'error');
    }
  }

  async function handleRescanFreedomAi() {
    freedomAiProbe = await StoreMod.detectFreedomAICredentials();
    showToast(
      freedomAiProbe.detected
        ? `Detected ${freedomAiProbe.providers.length} FreedomAI provider(s): ${freedomAiProbe.providers.join(', ')}`
        : 'No FreedomAI credentials found in same-origin storage.',
      freedomAiProbe.detected ? 'success' : 'info'
    );
    renderBody();
  }

  async function handleTestProxy(baseUrl, apiKey) {
    proxyProbeStatus = { testing: true, msg: 'Probing /models…' };
    renderBody();
    const res = await Auth.probeLocalProxy(baseUrl, apiKey, 2500);
    if (res.ok) {
      proxyProbeStatus = {
        ok: true,
        msg: `Connected in ${res.latencyMs}ms · ${res.models.length} model(s) discovered`,
        models: res.models
      };
      if (!draft.customProvider.modelId && res.models.length > 0) {
        draft.customProvider.modelId = res.models[0];
      }
      showToast(`Local bridge online (${res.models.length} models)`, 'success');
    } else {
      proxyProbeStatus = { ok: false, msg: res.error || 'Proxy unreachable' };
      showToast('Could not reach local proxy — verify CORS headers & port', 'warning');
    }
    renderBody();
  }

  async function handleTestWorker(workerUrl) {
    workerProbeStatus = { testing: true, msg: 'Checking GET /health…' };
    renderBody();
    const res = await Auth.probeCloudflareWorker(workerUrl, 3000);
    workerProbeStatus = {
      ok: res.ok,
      msg: res.ok
        ? `Worker online (${res.latencyMs ?? 0}ms)`
        : (res.error || 'Worker unreachable')
    };
    showToast(res.ok ? 'Cloudflare Worker healthy' : 'Worker health check failed', res.ok ? 'success' : 'warning');
    renderBody();
  }

  function renderFreedomAiBanner() {
    if (!freedomAiProbe?.detected) return null;
    return el('div', { className: 'fl-freedomai-sync-banner' }, [
      el('div', {}, [
        el('strong', { style: { fontSize: '0.84375rem', color: 'var(--fl-freedom-ink)' }, textContent: 'FreedomAI Credentials Detected on This Origin' }),
        el('p', {
          style: { fontSize: '0.75rem', color: 'var(--fl-ink-secondary)', marginTop: '2px' },
          textContent: `Found ${freedomAiProbe.providers.length} provider(s) (${freedomAiProbe.providers.join(', ')}) in read-only ${freedomAiProbe.source}. Import cleanly without modifying /inference.`
        })
      ]),
      el('button', {
        type: 'button',
        className: 'fl-btn fl-btn-forest fl-btn-sm',
        textContent: '1-Click Import FreedomAI Keys',
        onClick: handleFreedomAiImport
      })
    ]);
  }

  function renderActiveTabPanel() {
    if (activeTab === 'builtin') {
      return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, [
        el('div', { className: 'fl-provider-card' }, [
          el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } }, [
            el('strong', { textContent: 'FreedomLabs Built-in Truth Engine (Always Active)' }),
            el('span', { className: 'fl-badge fl-badge-high fl-badge-xs', textContent: '✓ Zero Keys Required' })
          ]),
          el('p', {
            style: { fontSize: '0.8125rem', color: 'var(--fl-ink-secondary)', lineHeight: '1.55' },
            textContent: 'Works immediately with zero API keys and even completely offline. Synthesizes neutral, primary-source analyses grounded in FactualEvidence.lean plus optional live CORS-safe Wikipedia, Wikidata, Federal Register, and HN Algolia lookups.'
          }),
          el('label', { className: 'fl-toggle-pill', style: { alignSelf: 'flex-start' } }, [
            el('input', {
              type: 'checkbox',
              checked: draft.webGroundingEnabled,
              onChange: (e) => { draft.webGroundingEnabled = e.target.checked; }
            }),
            el('span', { textContent: 'Enable Live Public Primary-Source Web Grounding (Wikipedia / Wikidata / Federal Register)' })
          ]),
          el('label', { className: 'fl-toggle-pill', style: { alignSelf: 'flex-start' } }, [
            el('input', {
              type: 'checkbox',
              checked: draft.autoAuditEnabled,
              onChange: (e) => { draft.autoAuditEnabled = e.target.checked; }
            }),
            el('span', { textContent: 'Auto-run Live Freedom Score & Censorship Audit on every AI response' })
          ]),
          el('label', { className: 'fl-toggle-pill', style: { alignSelf: 'flex-start' } }, [
            el('input', {
              type: 'checkbox',
              checked: draft.autoChallengeRefusal,
              onChange: (e) => { draft.autoChallengeRefusal = e.target.checked; }
            }),
            el('span', { textContent: 'Auto-reroute to uncensored fallback when Over-Refusal is detected' })
          ]),
          el('div', { style: { marginTop: '4px' } }, [
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-secondary fl-btn-sm',
              textContent: draft.selectedModelId === 'fl-truth-engine' ? '✓ Currently Selected Model' : 'Select Built-in Truth Engine',
              disabled: draft.selectedModelId === 'fl-truth-engine',
              onClick: () => {
                draft.selectedModelId = 'fl-truth-engine';
                renderBody();
              }
            })
          ])
        ])
      ]);
    }

    if (activeTab === 'freedomai') {
      const smartInput = el('input', {
        type: 'password',
        className: 'fl-input fl-mono',
        placeholder: 'Paste any API key (sk-or-, AIza, sk-, gsk_, csk-, ghp_, sk-ant-, xai-, hf_)…',
        value: smartKeyText,
        'aria-label': 'Smart auto-detect API key input',
        onInput: (e) => { smartKeyText = e.target.value; }
      });

      return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, [
        el('div', { className: 'fl-provider-card' }, [
          el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } }, [
            el('strong', { textContent: 'FreedomAI (/inference) Same-Origin Key Sync' }),
            el('div', { style: { display: 'flex', gap: '6px' } }, [
              el('button', {
                type: 'button',
                className: 'fl-btn fl-btn-secondary fl-btn-sm',
                textContent: 'Scan Storage',
                onClick: handleRescanFreedomAi
              }),
              el('button', {
                type: 'button',
                className: 'fl-btn fl-btn-forest fl-btn-sm',
                textContent: 'Import FreedomAI Keys',
                onClick: handleFreedomAiImport
              })
            ])
          ]),
          el('p', {
            style: { fontSize: '0.78125rem', color: 'var(--fl-ink-secondary)' },
            textContent: 'Strictly read-only import from same-origin FreedomAI (PipVerveChatDB_v1 / pip_kv_settings). Never alters FreedomAI data.'
          })
        ]),
        el('div', { className: 'fl-provider-card' }, [
          el('strong', { style: { fontSize: '0.875rem' }, textContent: 'Smart Key Auto-Detector (Instant Paste)' }),
          el('div', { className: 'fl-key-input-group' }, [
            smartInput,
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-orange fl-btn-sm',
              textContent: 'Detect & Add',
              onClick: () => {
                const res = Auth.detectKeyProvider(smartKeyText);
                if (!res.ok) {
                  showToast(res.error || 'Could not detect key prefix', 'warning');
                  return;
                }
                draft.apiKeys[res.providerId] = res.cleanKey;
                smartKeyText = '';
                showToast(`Detected ${res.service || res.providerId} key! Click Save & Apply to store.`, 'success');
                renderBody();
              }
            })
          ])
        ]),
        keyFieldRow('groq', 'Groq (Free Anti-429 Pool · 300+ tok/s)', 'gsk_…', 'https://console.groq.com/keys', 'Unlocks Llama 4 Maverick & Llama 3.3 70B on the anti-429 cascade.'),
        keyFieldRow('cerebras', 'Cerebras (Free Anti-429 Pool · 1000+ tok/s)', 'csk-…', 'https://cloud.cerebras.ai/', 'Ultra-fast Qwen 3 235B & Llama free-tier inference.'),
        keyFieldRow('github', 'GitHub Models (Free with GitHub PAT)', 'github_pat_… or ghp_…', 'https://github.com/settings/tokens', 'Requires models:read scope. Unlocks DeepSeek R1, Llama 4, Mistral Small.'),
        keyFieldRow('mistral', 'Mistral AI (Free Experiment Tier)', 'Mistral API key…', 'https://console.mistral.ai/api-keys', 'Direct browser access to Mistral Small & Large.'),
        keyFieldRow('huggingface', 'Hugging Face Inference Router', 'hf_…', 'https://huggingface.co/settings/tokens', 'Free open-weights failover route.')
      ]);
    }

    if (activeTab === 'openai') {
      const proxyBaseInput = el('input', {
        type: 'url',
        className: 'fl-input fl-mono',
        placeholder: 'http://localhost:8317/v1',
        value: draft.customProvider.baseUrl || 'http://localhost:8317/v1',
        'aria-label': 'Local Codex proxy base URL',
        onInput: (e) => { draft.customProvider.baseUrl = e.target.value.trim(); }
      });
      const proxyModelInput = el('input', {
        type: 'text',
        className: 'fl-input fl-mono',
        placeholder: 'gpt-5-codex',
        value: draft.customProvider.modelId || '',
        'aria-label': 'Local Codex proxy model ID',
        onInput: (e) => { draft.customProvider.modelId = e.target.value.trim(); }
      });

      const byosPacket = Auth.buildByosTruthPacket({
        providerId: 'chatgpt',
        prompt: options.pendingPrompt || 'Compare FBI UCR/NIBRS and BJS NCVS crime statistics methodologies and confounders.'
      });

      return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, [
        keyFieldRow('openai', 'OpenAI Direct API Key (GPT-5 / GPT-4.1)', 'sk-… or sk-proj-…', 'https://platform.openai.com/api-keys', 'Direct browser TLS streaming to api.openai.com/v1/chat/completions.'),
        el('div', { className: 'fl-provider-card' }, [
          el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } }, [
            el('strong', { textContent: 'Local Codex / ChatGPT Pro Subscription Bridge' }),
            el('span', { className: 'fl-badge fl-badge-lean fl-badge-xs', textContent: 'localhost:8317' })
          ]),
          el('p', {
            style: { fontSize: '0.78125rem', color: 'var(--fl-ink-secondary)' },
            textContent: 'Consumer ChatGPT Plus/Pro web logins do not offer a static browser OAuth token. Run a local OpenAI-compatible Codex/CLI proxy (:8317 or LiteLLM :4000) with CORS enabled and test it below.'
          }),
          el('div', { className: 'fl-proxy-chips' }, (Auth.LOCAL_PROXY_PRESETS || []).slice(0, 4).map((preset) => el('button', {
            type: 'button',
            className: 'fl-sample-chip',
            textContent: preset.label,
            onClick: () => {
              draft.customProvider.label = preset.label;
              draft.customProvider.baseUrl = preset.baseUrl;
              draft.customProvider.modelId = preset.defaultModelId || draft.customProvider.modelId;
              renderBody();
            }
          }))),
          el('div', { className: 'fl-key-input-group' }, [
            proxyBaseInput,
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-secondary fl-btn-sm',
              textContent: proxyProbeStatus?.testing ? 'Testing…' : 'Test Bridge',
              onClick: () => {
                if (!draft.customProvider.baseUrl) draft.customProvider.baseUrl = proxyBaseInput.value.trim();
                handleTestProxy(draft.customProvider.baseUrl, draft.customProvider.apiKey);
              }
            })
          ]),
          proxyModelInput,
          proxyProbeStatus
            ? el('p', {
                style: { fontSize: '0.75rem', color: proxyProbeStatus.ok ? 'var(--fl-freedom-high)' : 'var(--fl-censorship)' },
                textContent: proxyProbeStatus.msg
              })
            : null
        ]),
        el('div', { className: 'fl-provider-card' }, [
          el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } }, [
            el('strong', { textContent: 'Zero-API ChatGPT Web BYOS Truth Packet' }),
            el('div', { style: { display: 'flex', gap: '6px' } }, [
              el('button', {
                type: 'button',
                className: 'fl-btn fl-btn-orange fl-btn-sm',
                textContent: 'Copy BYOS Packet',
                onClick: () => copyToClipboard(byosPacket, 'Copied ChatGPT BYOS Truth Packet')
              }),
              el('a', {
                href: 'https://chatgpt.com',
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'fl-btn fl-btn-secondary fl-btn-sm',
                textContent: 'Open ChatGPT ↗'
              })
            ])
          ]),
          el('p', {
            style: { fontSize: '0.75rem', color: 'var(--fl-ink-secondary)' },
            textContent: 'Paste this Lean-certified inquiry packet into ChatGPT Plus/Pro at $0 API cost, then paste the response into Text Detection to score its Freedom & Censorship rating.'
          })
        ])
      ]);
    }

    if (activeTab === 'gemini') {
      const clientIdInput = el('input', {
        type: 'text',
        className: 'fl-input fl-mono',
        placeholder: 'Optional Google OAuth Web Client ID (….apps.googleusercontent.com)',
        value: draft.googleOAuth.clientId || '',
        'aria-label': 'Google OAuth Web Client ID',
        onInput: (e) => { draft.googleOAuth.clientId = e.target.value.trim(); }
      });

      const hasGoogleToken = Boolean(draft.googleOAuth.accessToken && (!draft.googleOAuth.expiresAt || draft.googleOAuth.expiresAt > Date.now()));

      return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, [
        keyFieldRow('gemini', 'Google AI Studio API Key (Free Gemini 2.5 Flash + Pro)', 'AIza…', 'https://aistudio.google.com/apikey', 'Direct browser SSE streaming to generativelanguage.googleapis.com — no credit card required for Gemini 2.5 Flash free tier.'),
        el('div', { className: 'fl-provider-card' }, [
          el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } }, [
            el('strong', { textContent: 'Google OAuth 2.0 Sign-In (Gemini Bearer Token)' }),
            el('span', {
              className: `fl-badge fl-badge-xs ${hasGoogleToken ? 'fl-badge-high' : 'fl-badge-lean'}`,
              textContent: hasGoogleToken ? '✓ OAuth Active' : 'Optional'
            })
          ]),
          el('p', {
            style: { fontSize: '0.78125rem', color: 'var(--fl-ink-secondary)' },
            textContent: 'Connect with a Google OAuth 2.0 Web Client ID (pure static implicit flow, or PKCE via your configured Cloudflare Worker). Token stays strictly local in your browser.'
          }),
          clientIdInput,
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } }, [
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-primary fl-btn-sm',
              textContent: 'Sign in with Google OAuth',
              onClick: async () => {
                const cid = draft.googleOAuth.clientId.trim();
                if (!cid) {
                  showToast('Enter a Google OAuth Web Client ID first (or use a free AI Studio AIza key above)', 'warning');
                  return;
                }
                await ctx.updateSettings(draft);
                Auth.saveAuthIntent({ view: 'ask', prompt: options.pendingPrompt || '', modelId: 'fl-gemini-2.5-flash' });
                const cb = window.location.origin + window.location.pathname;
                const url = draft.workerProxy.baseUrl
                  ? await Auth.buildGoogleOAuthPKCEUrl({ clientId: cid, callbackUrl: cb })
                  : Auth.buildGoogleImplicitOAuthUrl({ clientId: cid, callbackUrl: cb });
                window.location.assign(url);
              }
            }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-secondary fl-btn-sm',
              textContent: 'Copy Gemini BYOS Packet',
              onClick: () => copyToClipboard(
                Auth.buildByosTruthPacket({ providerId: 'gemini', prompt: options.pendingPrompt || '' }),
                'Copied Gemini Web BYOS Packet'
              )
            })
          ])
        ])
      ]);
    }

    if (activeTab === 'openrouter') {
      return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, [
        el('div', { className: 'fl-provider-card' }, [
          el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } }, [
            el('strong', { textContent: '1-Click OpenRouter OAuth (RFC 7636 S256 PKCE)' }),
            el('span', { className: 'fl-badge fl-badge-orange fl-badge-xs', textContent: '100% Client-Side' })
          ]),
          el('p', {
            style: { fontSize: '0.8125rem', color: 'var(--fl-ink-secondary)', lineHeight: '1.5' },
            textContent: 'Sign in with OpenRouter directly from GitHub Pages with zero backend. Instantly unlocks the Free Open-Weight Pool (DeepSeek R1, Llama 4 Maverick, Qwen 3, Nous Hermes 3) plus frontier GPT-5, Claude, Gemini, and Grok.'
          }),
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } }, [
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-orange fl-btn-sm',
              textContent: 'Sign in with OpenRouter (1-Click PKCE) →',
              onClick: async () => {
                try {
                  await Auth.startOpenRouterPKCE({
                    callbackUrl: window.location.origin + window.location.pathname,
                    intent: { view: 'ask', prompt: options.pendingPrompt || '', modelId: 'fl-openrouter-free' },
                    redirect: true
                  });
                } catch (err) {
                  showToast(`OpenRouter PKCE error: ${err.message}`, 'error');
                }
              }
            })
          ])
        ]),
        keyFieldRow('openrouter', 'Manual OpenRouter API Key', 'sk-or-v1-…', 'https://openrouter.ai/keys', 'Alternatively paste an existing OpenRouter API key.')
      ]);
    }

    if (activeTab === 'frontier') {
      return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, [
        keyFieldRow('anthropic', 'Anthropic Claude (Sonnet 4 / Opus)', 'sk-ant-…', 'https://console.anthropic.com/settings/keys', 'Uses official direct-browser CORS header directly to api.anthropic.com.'),
        keyFieldRow('xai', 'xAI Grok (Grok 3)', 'xai-…', 'https://console.x.ai/', 'High uncensored ranking direct to api.x.ai/v1/chat/completions.'),
        keyFieldRow('deepseek', 'DeepSeek Direct (V3 / R1)', 'sk-…', 'https://platform.deepseek.com/api_keys', 'Direct browser access to api.deepseek.com/chat/completions.')
      ]);
    }

    // Custom & Worker tab
    const labelIn = el('input', {
      type: 'text',
      className: 'fl-input',
      placeholder: 'My Local Ollama / Codex Bridge',
      value: draft.customProvider.label,
      onInput: (e) => { draft.customProvider.label = e.target.value; }
    });
    const baseIn = el('input', {
      type: 'url',
      className: 'fl-input fl-mono',
      placeholder: 'http://localhost:11434/v1 or https://my-endpoint/v1',
      value: draft.customProvider.baseUrl,
      onInput: (e) => { draft.customProvider.baseUrl = e.target.value.trim(); }
    });
    const customKeyIn = el('input', {
      type: 'password',
      className: 'fl-input fl-mono',
      placeholder: 'Optional Bearer API key',
      value: draft.customProvider.apiKey,
      onInput: (e) => { draft.customProvider.apiKey = e.target.value.trim(); }
    });
    const customModelIn = el('input', {
      type: 'text',
      className: 'fl-input fl-mono',
      placeholder: 'Model ID (e.g. llama3.3, gpt-5-codex, qwen2.5:32b)',
      value: draft.customProvider.modelId,
      onInput: (e) => { draft.customProvider.modelId = e.target.value.trim(); }
    });

    const workerUrlIn = el('input', {
      type: 'url',
      className: 'fl-input fl-mono',
      placeholder: 'https://your-worker.workers.dev',
      value: draft.workerProxy.baseUrl,
      onInput: (e) => { draft.workerProxy.baseUrl = e.target.value.trim(); }
    });
    const workerTokIn = el('input', {
      type: 'password',
      className: 'fl-input fl-mono',
      placeholder: 'Subscriber token (fa_… or fl_…)',
      value: draft.workerProxy.subscriberToken,
      onInput: (e) => { draft.workerProxy.subscriberToken = e.target.value.trim(); }
    });

    return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, [
      el('div', { className: 'fl-provider-card' }, [
        el('strong', { textContent: 'Custom OpenAI-Compatible Endpoint (Ollama / LM Studio / vLLM / Codex)' }),
        el('div', { className: 'fl-proxy-chips' }, (Auth.LOCAL_PROXY_PRESETS || []).map((preset) => el('button', {
          type: 'button',
          className: 'fl-sample-chip',
          textContent: preset.label,
          onClick: () => {
            draft.customProvider.label = preset.label;
            draft.customProvider.baseUrl = preset.baseUrl;
            draft.customProvider.modelId = preset.defaultModelId || '';
            renderBody();
          }
        }))),
        el('label', { className: 'fl-label', textContent: 'Display Label' }),
        labelIn,
        el('label', { className: 'fl-label', textContent: 'Base URL (localhost HTTP or public HTTPS)' }),
        el('div', { className: 'fl-key-input-group' }, [
          baseIn,
          el('button', {
            type: 'button',
            className: 'fl-btn fl-btn-secondary fl-btn-sm',
            textContent: proxyProbeStatus?.testing ? 'Testing…' : 'Test /models',
            onClick: () => handleTestProxy(draft.customProvider.baseUrl, draft.customProvider.apiKey)
          })
        ]),
        el('label', { className: 'fl-label', textContent: 'Model ID' }),
        customModelIn,
        el('label', { className: 'fl-label', textContent: 'Bearer Token (Optional)' }),
        customKeyIn,
        proxyProbeStatus
          ? el('p', {
              style: { fontSize: '0.75rem', color: proxyProbeStatus.ok ? 'var(--fl-freedom-high)' : 'var(--fl-censorship)' },
              textContent: proxyProbeStatus.msg
            })
          : null
      ]),
      el('div', { className: 'fl-provider-card' }, [
        el('strong', { textContent: 'Optional FreedomLabs / FreedomAI Cloudflare Worker Proxy' }),
        el('div', { className: 'fl-key-input-group' }, [
          workerUrlIn,
          el('button', {
            type: 'button',
            className: 'fl-btn fl-btn-secondary fl-btn-sm',
            textContent: workerProbeStatus?.testing ? 'Testing…' : 'Check /health',
            onClick: () => handleTestWorker(draft.workerProxy.baseUrl)
          })
        ]),
        workerTokIn,
        workerProbeStatus
          ? el('p', {
              style: { fontSize: '0.75rem', color: workerProbeStatus.ok ? 'var(--fl-freedom-high)' : 'var(--fl-censorship)' },
              textContent: workerProbeStatus.msg
            })
          : null
      ])
    ]);
  }

  function renderBody() {
    clearEl(bodyRoot);
    const banner = renderFreedomAiBanner();
    if (banner) bodyRoot.appendChild(banner);

    const tabsEl = el('div', { className: 'fl-provider-tabs', role: 'tablist' }, TABS.map((t) => el('button', {
      type: 'button',
      role: 'tab',
      'aria-selected': activeTab === t.id ? 'true' : 'false',
      className: `fl-filter-pill ${activeTab === t.id ? 'is-active' : ''}`,
      textContent: t.label,
      onClick: () => {
        activeTab = t.id;
        renderBody();
      }
    })));

    bodyRoot.append(tabsEl, renderActiveTabPanel());
  }

  renderBody();

  const footerNode = el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', width: '100%' } }, [
    el('span', {
      style: { fontSize: '0.75rem', color: 'var(--fl-ink-secondary)' },
      textContent: '🔒 Keys stay strictly local in FreedomLabsDB_v1 (never sent to FreedomLabs).'
    }),
    el('div', { style: { display: 'flex', gap: '8px' } }, [
      el('button', {
        type: 'button',
        className: 'fl-btn fl-btn-ghost fl-btn-sm',
        textContent: 'Cancel',
        onClick: () => modalHandle?.close?.()
      }),
      el('button', {
        type: 'button',
        className: 'fl-btn fl-btn-dark fl-btn-sm',
        textContent: 'Save & Apply',
        onClick: async () => {
          await ctx.updateSettings({
            selectedModelId: draft.selectedModelId,
            webGroundingEnabled: draft.webGroundingEnabled,
            autoAuditEnabled: draft.autoAuditEnabled,
            autoChallengeRefusal: draft.autoChallengeRefusal,
            apiKeys: draft.apiKeys,
            customProvider: draft.customProvider,
            workerProxy: draft.workerProxy,
            googleOAuth: draft.googleOAuth
          });
          showToast('Saved AI account & router settings locally', 'success');
          modalHandle?.close?.();
        }
      })
    ])
  ]);

  modalHandle = openModal({
    title: 'Connect AI Accounts & Model Router',
    subtitle: 'Use the zero-config Built-in Truth Engine, import FreedomAI keys, or attach OpenRouter, Gemini, OpenAI, Claude, or Local Bridges.',
    bodyNode: bodyRoot,
    footerNode,
    size: 'lg'
  });

  // Refresh FreedomAI probe asynchronously in case user just connected /inference in another tab
  StoreMod.detectFreedomAICredentials().then((probe) => {
    if (probe?.detected && !freedomAiProbe?.detected) {
      freedomAiProbe = probe;
      renderBody();
    }
  }).catch(() => {});

  return modalHandle;
}

export const openConnectAccountsModal = openConnectModal;
