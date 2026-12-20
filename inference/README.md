# Freedom AI — Ultra-Fast Open & Closed Frontier Inference (`jackdestmanalive.com/inference`)

An independent open-access, ultra-low-latency, local-first AI chat, Arena Compare, and isolated Code Studio web application styled in an American Heritage aesthetic (`Instrument Serif` + `GeistSans`, self-hosted with zero third-party font requests)—offering **36 open-source, free-cloud, and closed-source frontier models at raw provider cost (`0%` platform margin)** and powered by **Verve (`.vv`)**, a contract-verified systems language compiled directly to a **6.9 KB** WebAssembly SIMD128 binary (`wasm/verve_core.wasm`).

> Not a U.S. government website. Voluntary mission contributions are not tax-deductible unless made to a registered 501(c)(3).

## Live App & Discovery Pages

- **Chat & Studio App:** https://jackdestmanalive.com/inference/
- **Model Directory & Cost Calculator:** `./models.html`
- **18 Everyday Prompt Templates:** `./prompts.html`
- **Pricing & Feature Comparison:** `./compare.html`
- **Playbooks & User Guide:** `./guide.html`
- **Terms, Privacy & Disclosures:** `./legal.html`

## Key Architecture & Features (v2)

- **Verve (`.vv`) Contract-Verified WASM Core (`wasm/verve_core.wasm`, 7,103 bytes):**
  - Formally verifies **56 `requires`/`ensures` contracts across 30 symbolic paths** in **11.2 ms**.
  - **Two-Bucket At-Cost Meter:** Rolling 4-hour **Base** + monthly **Overage** buckets with reserve-then-settle token accounting and compile-time caps (**6/6** injected billing bugs caught).
  - **Zero-Allocation Kernels:** Batch thread/codebase search (`verve_search_batch`), zero-regex SSE byte framer (`verve_extract_sse_data`), and streaming Markdown lexer (`verve_scan_markdown`).
- **28 Open, Free-Cloud & Closed Frontier Models (`0%` Margin):**
  - **6 Free On-Device Models (`$0.00` forever):** `SmolLM2 135M`, `SmolLM2 360M`, `Qwen2.5 0.5B`, `Qwen3 0.6B`, `Llama 3.2 1B`, `Qwen3 1.7B` (plus local `.gguf` upload via WebGPU DP4A & WASM SIMD).
  - **2 Free Cloud Models (`$0.00`):** `OpenRouter Free` router & `Gemma 4 Free` (via 1-click **OAuth S256 PKCE** sign-in with no credit card required + manual live free-catalog sync).
  - **10 Closed-Source Frontier Models (At Cost):** `GPT-5`, `Claude Opus 4`, `Claude Sonnet 4`, `Gemini 2.5 Pro`, `Gemini 2.5 Flash`, `GPT-4o`, `OpenAI o3-mini`, `Grok 3`, `Grok 3 Mini`, `Claude 3.5 Haiku`.
  - **10 Open & Global Frontier Cloud Models (At Cost):** `DeepSeek R1`, `DeepSeek V3`, `Llama 4 Maverick`, `Llama 3.3 70B`, `Qwen3 235B A22B`, `Qwen 2.5 Coder 32B`, `Mistral Large 2`, `Kimi K2`, `GLM-4.5`, `Command A`.
  - **Smart Auto-Router (`Best Free → Best Cheapest`, `models.js`, `cloud-router.js`):** Automatically selects the strongest `$0.00` model available (Free Cloud → hardware-matched On-Device → optional cheapest frontier spillover) with automatic `429`/`503` pre-token fallback (`streamWithAutoFallback`), plus blended `$/1M` Best-Value sorting.
  - **BYOK, Hugging Face & Local/CLI Bridges:** Direct browser SSE routing for OpenRouter, Hugging Face Inference Providers, OpenAI, Anthropic, Gemini, xAI, DeepSeek, or 1-click presets for **Ollama**, **LM Studio**, **LiteLLM Proxy**, and **vLLM**.
- **Power Productivity UX:**
  - **Side-by-Side Arena Compare (`js/arena-compare.js`):** Runs two models concurrently (`Promise.allSettled`) with independent TTFT/speed/cost metrics, inline missing-key CTAs, and a local win-rate leaderboard.
  - **Command Palette (`Cmd/Ctrl+K`, `js/command-palette.js`):** Fuzzy search across models, saved threads, and quick actions.
  - **Branching, Retry, Attachments, Web Search & Voice (`js/attachments.js`, `js/web-search.js`):** Fork threads from any message, attach code/text/image files (`<=200 KB` text, resized `<=1024px` images), opt-in Wikipedia REST search + OpenRouter `:online`, system prompt presets (`balanced`, `concise`, `coach30`, `engineer`, `custom`), browser dictation/TTS, Markdown export (`.md`), and safe read-only `#share=` links (24 KB cap, Fork to keep).
  - **Deep Links & PWA:** Supports `?model=`, `?prompt=`, `?mode=arena|studio`, `manifest.json`, icons, and `coi-sw.js` COOP/COEP isolation.
- **Fluid Code Studio, Agent Harness & BYOS Bridge:**
  - Split-pane virtual workspace (`js/workspace-fs.js`), ephemeral Web Worker test runner (`js/sandbox-runner.js`) with timeout guard, and strictly origin-isolated `sandbox="allow-scripts"` preview.
  - **Use Your Own Subscription (`Use Your Sub` tab, `js/harness-bridge.js`):** Zero-API harness bridge for ChatGPT, Claude, and Gemini/Antigravity subscribers — 1-click Verve-ranked workspace packet copy, paste-back `<tool>` / fenced-block patching with atomic Undo snapshot, and automatic isolated test execution.

## Freedom AI v3 Frontier Upgrades

- **Multi-Provider Zero-Cost Routing & Freedom Receipts:** Direct browser streaming for **Groq Free Tier** (300+ tok/s), **Cerebras Free Tier** (1,000+ tok/s), Google AI Studio, and **OpenRouter Free** with explicit on-demand live free-model syncing (`mergeLiveFreeModels`) and plain-English per-message receipts (`Free & Private`, `Free`, or `~$0.0004 (at cost, $0 markup)`).
- **Rich Verve Markdown, Interactive HTML/SVG Artifacts & Edit & Resend:** XSS-hardened tables, blockquotes, ordered lists, safe links, 1-click **Live Preview** (strict `sandbox="allow-scripts"`) and **Send to Studio** actions on chat & Compare AIs code blocks, plus inline **Edit & Resend** on user messages.
- **Local Sovereignty Backup, Global Shortcuts & 24/7 CI Monitoring:** 1-click key-stripped local JSON backup & validated restore (`freedom-ai-backup.json`), `?` Keyboard Shortcuts dialog (`⌘/Ctrl+Shift+O/A/S`), mobile 375px Studio polish, and scheduled 24/7 GitHub Actions synthetic health checks (`.github/workflows/freedom-ai-monitor.yml`).

## Everyday Simplicity & Progressive Disclosure

- **Zero-Jargon Welcome Experience:** Calm American Heritage layout (`Instrument Serif` + `GeistSans`, `16.5px` base copy), plain-English welcome copy (`<= 16` words lead), friendly everyday topic cards, and a clean topbar with `<= 5` desktop controls (`Best Free AI`, `Compare AIs`, `Plans`, `Tools ▾`, theme toggle).
- **Progressive Disclosure Drawers & Popovers:** Power tools stay one click away without cluttering the initial view — topbar `Tools ▾` popover (`#btn-more-tools` / `#more-tools-menu`), single-row composer `Options ▾` popover (`#btn-composer-more` / `#composer-more-menu`), collapsible sidebar `More Tools` drawer (`#sidebar-tools-drawer`), and collapsible `<details>` drawers inside Choose Your AI (`#advanced-keys-drawer`) and Simple, Honest Pricing (`#meter-sandbox-drawer`).

## Freedom AI v3.2 High-Retention UX

- **Personal Memory & 50+ Comfort Text (`js/retention-ux.js`):** Device-private `My Memory` notes (`#modal-memory` with 1-tap starters, master toggle, and Local JSON Backup roundtrip) automatically guide chat & Compare AIs replies alongside persistent `A · A+ · A++` comfort text scaling (`16.5px / 18px / 19.5px`).
- **Contextual Follow-Up Chips, Temporary Chat & Topic Folders:** Deterministic 3-chip Perplexity-style follow-ups on the latest reply (including 1-click Compare AIs handoff), in-memory off-record `Temporary Chat` with optional **Save This Chat**, and auto-tagged topic folders (`Home & Bills`, `Health`, `Meals & Life`, `Work & Code`) with inline rename.

## Freedom AI v3.3 Saved Library, `//` Recall, Scroll-Lock & Clean Print

- **Saved Answers (`☆ Save` / `★ Saved`) & Personal Prompt Library (`js/prompt-library.js`, `#modal-library`):** 1-tap bookmarking on any assistant reply with deterministic deduplication, searchable Saved Answers vault (`Copy`, `Use in Chat`, `Remove`), custom reusable prompts with optional `//shortcut` triggers, and full Local JSON Backup/Restore roundtrip.
- **`//` Slash Prompt Quick-Recall (`#slash-prompt-menu`) & 18 Everyday Templates (`./prompts.html`):** Type `//` in the chat box to search and insert custom saved prompts or 18 built-in plain-English templates (bills, medical forms, meals, polite letters, and small business) via `↑/↓`, `Enter`/`Tab`, or click—without auto-sending so placeholders can be filled in first.
- **Smart Streaming Auto-Scroll Lock & `↓ Jump to latest` (`#btn-jump-bottom`):** Respects manual scroll-up while reading long streaming replies (`userScrolledUp`) and shows a clean high-contrast floating `↓ Jump to latest` pill until the user returns to the bottom.
- **1-Click Clean Print / Save as PDF (`#btn-print-thread` + `@media print`):** Dedicated `Print / PDF` button in the active thread bar and Command Palette (`Print or Save Chat as PDF`) backed by a crisp black-on-white `@media print` layout that strips sidebars, toolbars, and action chrome.

## Freedom AI v4 — Modern Chat UX, In-Chat Playable Apps, Guided Access, Nightly Dreaming, Quantum Vault & Freedom Index

- **American Flag Heritage Identity & Modern Chat UX (`js/mascot.js`, `css/styles.css`):** Sculpted American Flag Shield crest & rounded Heritage flag badge paired with a 3px Union Navy / Ivory / Crimson / Liberty Gold accent bar, Light & "Evening Liberty" Dark themes (`WCAG >= 4.5:1`), borderless Gemini/ChatGPT-clean assistant responses, warm stone user pills, ghost message actions, and clickable **Previous Chat Bubbles** on the Welcome screen.
- **SOTA Skill-Driven Coding Agent & In-Chat Playable Apps (`js/agent-harness.js`, lazy `js/skills-registry.js`):** Plan → Lookup Skill → Write/Patch → Contract Validate → Isolated Web Worker Tests → Self-Repair works seamlessly across both local `135M` and frontier cloud models with zero paywall blocks—rendering playable `<iframe sandbox="allow-scripts">` apps (`Tic-Tac-Toe`, `Budget Calculator`, `Pomodoro Timer`, `Memory Match`, `Snake`, `To-Do Checklist`) directly inside chat alongside a collapsible **Agent Activity Pill** and `Restart` / `Code Builder` / `Expand` controls.
- **Simplified Model Dropdown & Minimal-Churn Guided Access (`js/onboarding-auth.js`, `#model-dropdown-menu`, `#modal-quick-connect`):** Clean 3-group curated model dropdown (Free Online AI → Top Frontier Online → Free On Device) with on-demand **Freedom Index** badges, 1-click OpenRouter PKCE sign-in (with sessionStorage post-auth intent resume), single-input Smart Key Paste auto-detecting all 9 AI services, and a 1-click **"Skip Login — Use Free Local AI"** escape hatch.
- **Nightly Dreaming & Living Memory (lazy `js/dream-memory.js` inside `#modal-memory`):** Opt-in local memory consolidation with strict PII/API-key redaction (skipping Temporary Chats), preference contradiction resolution, Dream Journal history, editable insights, and BM25 + recency-weighted living context injection.
- **Quantum-Resilient Local Vault, MCP Streamable HTTP & External Connectors (lazy `js/quantum-vault.js`, `js/connectors.js`, `js/mcp-client.js`, & `js/context-engine.js` in `#modal-connectors`):** Web Crypto NIST CNSA 2.0 `AES-256-GCM` + `PBKDF2-HMAC-SHA-512` (600,000 iterations) + non-extractable `HKDF-SHA-512` domain subkeys protecting GitHub PAT & SSRF-guarded Custom MCP endpoints (with live JSON-RPC 2.0 `initialize` + `tools/list` Zero-Trust risk badges and 6 built-in read-only MCP tools), 1-click **Auto-Detect Local AI Servers** (Ollama/LM Studio/llama.cpp/vLLM), on-demand hierarchical context compression for long chats (`>= 6` turns), plus 100% client-side RAM-only **Zero-Password Privacy Mode** CSV/email analyzers for **Capital One**, **Vanguard**, and **Gmail** (`.eml`/`.txt`) with automatic card/account/SSN masking (`****`).
- **American Constitutional Freedom Benchmark & Harness Benchmarks (lazy `js/freedom-benchmark.js`):** Transparent 4-pillar ratings (1st Amendment, Judicial Precedent, Viewpoint Neutrality, User Sovereignty) surfaced in the model dropdown and full interactive 12-case Supreme Court eval suite on `./models.html`, alongside `./compare.html#harness-benchmarks` linked from Speed & Proofs.

## Freedom AI v5 — 36 Models, Anti-429 Free Pool, Mobile-First Declutter & Universal End-to-End Workflows

- **36 Curated Models & 10 Free Online Open-Source AIs with Anti-429 Failover (`js/models.js`, `js/cloud-router.js`):** Expands the catalog to **6 Free On-Device**, **10 Free Online Open-Source** (`OpenRouter Free`, `Gemma 4 31B`, `DeepSeek R1`, `DeepSeek V3`, `Qwen3 235B`, `Qwen3 Coder 480B`, `Llama 4 Maverick`, `Llama 3.3 70B`, `Mistral Small 3.1`, `GPT-OSS 120B`), **10 Major Paid**, and **10 Open-Source Cloud** models—backed by a 6-provider Anti-429 Free Pool (**Groq**, **Cerebras**, **GitHub Models**, **Mistral**, **Hugging Face**, **OpenRouter** + Google Gemini) with `Retry-After` cooldowns, instant multi-provider failover, and non-blocking toast notifications (`onFailover`).
- **Mobile-First ChatGPT/Gemini Declutter Overhaul (`<= 640px` / `375x812`):** Collapses the mobile top banner to a sleek **3px American Flag hairline** (moving the independent notice & theme toggle into the sidebar drawer), delivers a **48px 3-slot mobile topbar** (`☰`, single-line model pill, compose + active-thread `⋯` menu), abstracts mobile thread actions (Topic Folder, Rename, Share, Export `.md`, Print/PDF, Code Builder, Theme) into `#thread-more-menu`, upgrades assistant controls to an icon-first single-row bar with horizontal-scroll follow-up chips, and tightens the mobile composer into a compact capsule with a `34×34` circular `↑` Send button—reclaiming **`>= 75%` live chat canvas** with `0px` horizontal overflow while preserving desktop `clarity_zero_clutter_50plus = 4/4`.
- **Universal End-to-End Finance Audit, Shopping Advisor & Turn-Based Context Engine (`js/agent-harness.js`, lazy `js/context-engine.js`, lazy `js/skills-registry.js`):** Supports dual-protocol native `tool_calls` + XML/fenced tool calling across coding, **Financial Audit & Safe Bill-Pay** (`finance-audit`), and **Shopping Research & Comparison** (`shopping-advisor`) sandboxed workbenches with verified `https://` portals, plus deterministic multi-turn `<working_context>` state tracking (`extractTurnState` + `buildTurnContextBrief`) on every multi-turn conversation with zero cold-load bloat.
- **Subscription Plan Bridges (`SUBSCRIPTION_PLAN_BRIDGES`, lazy `js/harness-bridge.js`):** 1-click Guided Access pills and Code Builder workflow packets (`buildWorkflowSubscriptionPacket`) for **OpenAI Codex Pro / ChatGPT Pro**, **Anthropic Claude Max / Claude Code**, **Google Gemini AI Ultra / Antigravity**, and **GitHub Copilot / GitHub Models**.
- **Lean 4 Machine-Checked U.S. Constitutional Law Verification & Zero-False-Refusal Failover (`lean/FreedomLaw.lean`, lazy `js/constitutional-verifier.js`, lazy `js/rights-proof-ui.js`):** Verifies every prompt against 12 machine-checked Lean `4.37.1` theorems (`0 sorry`, clean axioms, SHA-256 certificate in `lean/freedom_law_proof.json`), attaches strictly lawful grounding & zero-leak `isOverRefusal` auto-failover in `cloud-router.js`, and surfaces per-message Rights Proof & Telemetry (`⚖ Rights Proof`) with live prompt testing and SCOTUS / U.S.C. citations at `0 KB` cold-load cost.

## Local Development

```bash
python3 inference/serve_local.py --port 8080
```
