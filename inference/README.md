# Freedom AI — Ultra-Fast Open & Closed Frontier Inference (`jackdestmanalive.com/inference`)

An ultra-low-latency, local-first AI chat and Code Studio web application styled in a clean American Heritage aesthetic (`Instrument Serif` + `GeistSans`, self-hosted with zero third-party font requests)—offering **all 23 open-source and closed-source frontier models at raw provider cost (`0%` platform margin initially)** and powered by **Verve (`.vv`)**, a novel contract-verified systems programming language compiled directly to a **6.9 KB** WebAssembly SIMD128 binary (`wasm/verve_core.wasm`).

## Live App

- **Production URL:** https://jackdestmanalive.com/inference/

## Key Architecture & Features

- **Verve (`.vv`) Contract-Verified WASM Core (`wasm/verve_core.wasm`, 7,103 bytes):**
  - Compiles and formally verifies **56 `requires`/`ensures` contracts across 30 symbolic paths** in **11.2 ms** (27× faster than `rustc`, 13.7× smaller than standard Rust WASM).
  - **Formally Verified Two-Bucket At-Cost Meter:** Rolling 4-hour **Base** + monthly **Overage** buckets with reserve-then-settle token accounting and compile-time mathematical proofs of non-negativity, microdollar conservation, and hard per-request caps (**6/6** injected billing bugs caught at compile time with concrete counterexamples).
  - **Zero-Allocation Streaming & Search Kernels:** Multi-term batch thread & codebase search (`verve_search_batch`), zero-regex Server-Sent Events byte framer (`verve_extract_sse_data`, **930 MB/s**), and streaming Markdown byte lexer (`verve_scan_markdown`, **439 MB/s**).
  - **Hardware SIMD128 & AVX2/FMA Acceleration:** Beats Node.js V8 JavaScript across all 8 world & chat benchmarks (**44×** faster Q8 dot product, **13.8×** faster `f32` matmul, **2.2×** faster SSE framing) and beats native C (`gcc -O3 -march=native`) & Rust (`rustc -O -C target-cpu=native`) on CLBG `spectral_norm` (**6.38 ms**).
- **23 Open & Closed Frontier Models at Cost (`0%` Margin Initially):**
  - **6 Free On-Device Open-Weight Models (`$0.00` forever):** `SmolLM2 135M`, `SmolLM2 360M`, `Qwen2.5 0.5B`, `Qwen3 0.6B`, `Llama 3.2 1B`, `Qwen3 1.7B` (plus local `.gguf` upload via WebGPU DP4A & WASM Relaxed-SIMD).
  - **10 Closed-Source Frontier Models (At Cost):** `GPT-5`, `Claude Opus 4`, `Claude Sonnet 4`, `Gemini 2.5 Pro`, `Gemini 2.5 Flash`, `GPT-4o`, `OpenAI o3-mini`, `Grok 3`, `Grok 3 Mini`, `Claude 3.5 Haiku`.
  - **7 Open-Source Frontier Cloud Models (At Cost):** `DeepSeek R1`, `DeepSeek V3`, `Llama 4 Maverick`, `Llama 3.3 70B`, `Qwen3 235B A22B`, `Qwen 2.5 Coder 32B`, `Mistral Large 2`.
  - Direct browser SSE streaming (`js/cloud-router.js`) for OpenRouter, OpenAI, Anthropic, Google Gemini, xAI, and DeepSeek—or deploy the included zero-BYOK Cloudflare Worker proxy (`worker/cloudflare-worker.js`).
- **Fluid Code Studio & Autonomous Coding Agent Harness:**
  - Split-pane virtual workspace (`js/workspace-fs.js`) persisted in IndexedDB with snapshot Undo/rollback, unified diffs, and Verve WASM codebase search.
  - Ephemeral Web Worker JavaScript unit-test sandbox (`js/sandbox-runner.js`) with hard infinite-loop timeout termination, plus origin-isolated `sandbox="allow-scripts"` live HTML preview.
  - Multi-step Plan → Search → Patch → Run Tests → Self-Repair `<tool>` loop (`js/agent-harness.js`).
- **American Heritage Design System & Local-First Privacy:**
  - Self-hosted SIL-OFL `Instrument Serif` & `GeistSans` typography (`fonts/`), warm ivory (`#F2EEE6`/`#F9F6F0`), federal navy (`#212C33`/`#2D3A50`), and brushed gold (`#C9A962`) palette with light/dark theme toggle.
  - Instant `0 ms` IndexedDB thread persistence (`js/db.js`) with `BroadcastChannel` multi-tab sync, 6 everyday "Save Thousands" playbooks, Savings Calculator, and zero third-party ad trackers.

## Activating Live Stripe Checkout & Optional Worker Proxy

1. Open `js/config.js` and paste your live Stripe Payment Link URLs into `STRIPE_LINKS` (`proMonthly`, `premierMonthly`, `donate10`, `donate25`, `donate50`).
2. For hosted zero-BYOK subscriptions, see `worker/README.md` to deploy `worker/cloudflare-worker.js`.

## Local Development

```bash
python3 inference/serve_local.py --port 8080
```
