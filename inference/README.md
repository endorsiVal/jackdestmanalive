# Pip & Verve — Everyday AI Companion (`jackdestmanalive.com/inference`)

An ultra-low-latency, local-first AI chat application built for everyday adults (30+) to save thousands of dollars and hours of time each year—powered by **Verve (`.vv`)**, a novel contract-verified systems programming language compiled directly to a **6.9 KB** WebAssembly SIMD128 binary (`wasm/verve_core.wasm`).

## Live App

- **Production URL:** https://jackdestmanalive.com/inference/

## Key Architecture & Features

- **Verve (`.vv`) Contract-Verified WASM Core (`wasm/verve_core.wasm`, 7,103 bytes):**
  - Compiles and formally verifies **56 `requires`/`ensures` contracts across 30 symbolic paths** in **11.2 ms** (27× faster than `rustc`, 13.7× smaller than standard Rust WASM).
  - **Formally Verified T3-Style Two-Bucket Cost Meter:** Rolling 4-hour **Base** + monthly **Overage** buckets with reserve-then-settle token accounting and compile-time mathematical proofs of non-negativity, microdollar conservation, and hard per-request caps (**6/6** injected billing bugs caught at compile time with concrete counterexamples).
  - **Zero-Allocation Streaming & Search Kernels:** Multi-term batch thread search (`verve_search_batch`), zero-regex Server-Sent Events byte framer (`verve_extract_sse_data`, **930 MB/s**), and streaming Markdown byte lexer (`verve_scan_markdown`, **439 MB/s**).
  - **Hardware SIMD128 & AVX2/FMA Acceleration:** Beats Node.js V8 JavaScript across all 8 world & chat benchmarks (**44×** faster Q8 dot product, **13.8×** faster `f32` matmul, **2.2×** faster SSE framing) and beats native C (`gcc -O3 -march=native`) & Rust (`rustc -O -C target-cpu=native`) on CLBG `spectral_norm` (**6.38 ms**).
- **Local-First 0 ms Persistence (`js/db.js`):** Instant IndexedDB thread switching & offline history with `BroadcastChannel` multi-tab sync.
- **Unified Multi-Model Engine:**
  - **Free Forever On-Device AI (`$0`):** Runs private GGUF models directly in the browser via WebGPU DP4A & multi-threaded WASM Relaxed-SIMD (`SmolLM2 135M/360M`, `Qwen2.5 0.5B`, `Qwen3 0.6B/1.7B`, `Llama 3.2 1B`, plus local `.gguf` upload).
  - **Frontier Cloud Streaming (`$0` Markup BYOK):** Direct browser SSE streaming for OpenRouter, OpenAI, Anthropic, Google Gemini, and DeepSeek (`js/cloud-router.js`).
- **Friendly 30+ UX & Nonprofit Mission ("Kids Will Not Starve"):**
  - Cheerful animated SVG companion **Pip** (`js/mascot.js`) with reduced-motion accessibility.
  - 6 one-click **"Save Thousands" Life Playbooks**, verified **Savings & Time-Freed Calculator**, and **T3-style Pro ($8/mo) / Premier ($50/mo) / Nonprofit Donation** configuration in `js/config.js`.

## Activating Live Stripe Checkout & Donations

Open `js/config.js` and paste your live Stripe Payment Link URLs into `STRIPE_LINKS` (`proMonthly`, `premierMonthly`, `donate10`, `donate25`, `donate50`).

## Local Development

```bash
python3 inference/serve_local.py --port 8080
```
