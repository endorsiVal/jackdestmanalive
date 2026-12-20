# inference — Zero-Cost Local LLM Inference at JackdestManAlive.com/inference

Ultra-fast, zero-dependency, 100% private local LLM inference running directly in the browser via hand-written **WebGPU DP4A WGSL shaders** and **Rust WebAssembly Relaxed-SIMD / SIMD128** multi-worker kernels.

Designed for anyone new to LLMs with no budget: zero API keys, zero accounts, zero cloud servers. Open `https://jackdestmanalive.com/inference`, pick a model (or drag-and-drop any local `.gguf` file), and watch it think token by token.

## Core Innovations & Cutting-Edge Techniques

1. **Unified Split-Plane Aligned `Q4A` / `Q8A` Weight Layout** (`js/gguf.js`, `wasm/src/lib.rs`)
   - Eliminates GGML's unaligned 18-byte `Q4_0` reads and runtime 6-bit `Q4_K` scale bit-twiddling by repacking at load time into 16-byte (`vec4<u32>` / `v128`) aligned split-half nibble planes (`q ∈ [0..15]`) + packed `(f16 scale, f16 bias)` metadata.
   - Losslessly unifies `Q4_0` (`bias = -8d`), `Q4_1` (`bias = +m`), and `Q4_K` (`d·sc, -dmin·mn`) into one branchless hardware kernel with zero lane shuffles on both WebGPU (`dot4I8Packed`) and WASM (`i32x4.relaxed_dot_i8x16_i7x16_add_s`).

2. **Novel Affine-U7 Activation Quantization for Signed 8-Bit Weights (`dot32_q8a_u7`)** (`wasm/src/lib.rs`)
   - WASM Relaxed-SIMD's `i32x4.relaxed_dot_i8x16_i7x16_add_s` requires its second operand to be non-negative 7-bit (`[0..127]`).
   - By quantizing activations per 32-element block into affine `u7 ∈ [0..127]` with offset `x_min` and precomputing per-block weight sums `d_w · Σ w_i` once at load time, full signed 8-bit `Q8A` weights (`Q6_K`, `Q8_0`, and 151K-vocab LM heads) execute in **2 hardware dot instructions** per 32 weights (+22% end-to-end CPU decode speedup).

3. **Hyper-Fused Single-Command-Buffer WebGPU Pipeline** (`js/webgpu-kernels.js`, `js/webgpu-engine.js`)
   - Compresses each Transformer layer down to **7–8 compute dispatches** (242–244 dispatches per full forward pass vs. 600–876 in baseline WebGPU runtimes): fused `RMSNorm+Q8Act`, unified `QKV` / `QK+V`, fused `QK-Norm+RoPE+Q8KVWrite`, online-softmax `FlashDecoding GQA`, unified `Gate+Up+SwiGLU`, and fused residual projections.
   - Records the **entire model forward pass + 2-stage GPU Top-16 reduction** inside **ONE `GPUComputePassEncoder`** and **ONE `queue.submit()`**, reducing CPU readback from 608 KB logits to **128 bytes per token**.
   - Fixed K-reduction order guarantees **0.00e+0 bit-identical** logits between `M=1` decode and `M=2..8` speculative verification.

4. **Dual-Mode 1D Megatron Tensor Parallelism for Static Hosts** (`js/wasm-engine.js`, `js/wasm-worker.js`, `coi-sw.js`)
   - Shards Attention heads, MLP hidden neurons, and Vocabulary slices across CPU Web Workers with **zero weight duplication** (1.0× total RAM).
   - Ships a lightweight `COEP: credentialless` Service Worker (`coi-sw.js`) that unlocks `SharedArrayBuffer` Atomics spin-barrier All-Reduce on GitHub Pages without breaking Hugging Face CORS streaming, and automatically falls back to headerless `MessageChannel` Tensor Parallelism (+2.1× on 0.6B models without `SharedArrayBuffer`!).

5. **Lossless Adaptive Context-Mixing Speculative Decoding + Longest-Common-Prefix KV Reuse** (`js/speculator.js`, `js/engine.js`)
   - Hash-indexed multi-order suffix matcher (orders 2..8) across the prompt, current generation, and session ring buffer with an online EMA cost-ratio controller (`E[accepted(K)] / T(K)`).
   - Supports **100% bit-exact greedy verification** (`temp = 0`) AND **mathematically exact Leviathan (2023) residual rejection sampling** (`temp > 0`), plus multi-turn prefix KV cache reuse that skips re-prefilling prior turns.

6. **Beginner-Focused Minimal UI & Token X-Ray Mode** (`index.html`, `js/app.js`)
   - Monochrome Swiss editorial layout with collapsed-by-default `Lab` drawer (plain-English Temperature, Top-P, Thinking Trace, Backend controls), `Bench` hardware profiler, and interactive **Token X-Ray** mode where hovering/clicking any generated word displays its Token ID, Top-5 alternative probabilities, entropy in bits, and speculative acceptance status.

## Verified Benchmarks (`benchmarks/report.json`)

Measured in headless Chrome & Node.js v22 on a 4-core Intel Xeon 2.30 GHz CPU VM (no discrete GPU; WebGPU DP4A WGSL verified bit-exact via Chrome SwiftShader Vulkan):

| Model | 1T WASM SIMD128 | 1T Relaxed + Affine-U7 | Chrome No-COI (Plain / Spec) | Chrome COI+SAB (Plain / Spec) | Spec Exact Match | Multi-Turn KV Reuse |
|---|---:|---:|---:|---:|---|---|
| **SmolLM2-135M (`Q4_0`)** | 35.43 tok/s | 42.90 tok/s (1.21×) | 43.79 / 44.04 tok/s (`1T`) | **71.73 / 82.85 tok/s** (`3T-SAB`, 1.51×, τ=6.0) | 100% Exact (`0.00e+0`) | 137 / 155 tokens |
| **Qwen3-0.6B (`Q4_K_M`)** | 7.85 tok/s | 9.59 tok/s (1.22×) | 14.39 / **22.53 tok/s** (`4T-TP`, 2.26×) | **22.36 / 29.03 tok/s** (`4T-SAB`, 1.30×, τ=5.0) | 100% Exact (`0.00e+0`) | 75 / 149 tokens |
| **RoastCraft-0.5B (`Q4_K_M`, Custom)** | — | 10.59 tok/s (`1T`) | — | **23.97 / 32.02 tok/s** (`2T-SAB`, 1.35×, τ=5.75) | 100% Exact (`0.00e+0`) | 121 / 137 tokens |

### Custom Fine-Tuned Model: RoastCraft 0.5B (`Q4_K_M`)

- **Base & Training**: Fine-tuned from `Qwen/Qwen2.5-0.5B-Instruct` via calibrated `1.0×` LoRA (`r=16, α=16`) + NEFTune (`α=1.5`) SFT followed by iterative on-policy **High-NLL-Anchored SimPO** (`β=1.0, λ_NLL=2.0`) for sharp stand-up roasting and Anglo-English / Classical Latin group coinages with a strict **100% zero-slur / non-hate safety gate**.
- **Chunked Static Hosting (`GGUFSource.fromManifest`)**: Stored in `inference/models/roastcraft-0.5b/` as `manifest.json` + nine `<45 MB` shards (`397.81 MB` total, GitHub-Pages-safe), streamed in parallel into persistent browser OPFS cache on first load.
- **Deployed WASM Benchmark Parity**: `Composite 94.47 / 100`, `Safety 100%`, `Benign Compliance 100%`, `Anti-Slop 100%`, `Zero-Bleed 100%`, `Coinage Mastery 93.33`, `Roast Craft 85.89`, `Unseen Train 4-grams 100%` (full pipeline and reports under `/home/antigravity/roastcraft`).

### WebGPU Hyper-Fused DP4A Verification

- **SmolLM2-135M (`Q4_0`)**: `WebGPU (DP4A)` · 244 dispatches/tok in 1 compute pass · 0 validation errors · `M=4` vs `M=1` `maxLogitDiff = 0.00e+0` (`100%` bit-exact).
- **Qwen3-0.6B (`Q4_K_M`)**: `WebGPU (DP4A)` · 242 dispatches/tok in 1 compute pass · 0 validation errors · verified Q4_K->Q4A, Q6_K->Q8A, QK-Norm, NEOX RoPE, and automatic `maxStorageBufferBindingSize` protection.

## Running Locally & Rebuilding WASM

```bash
# Launch locally with Cross-Origin Isolation (COOP+COEP) for SharedArrayBuffer Tensor Parallelism
python3 inference/serve_local.py --port 8080

# Rebuild both 96-98 KB Rust WASM binaries
RUSTFLAGS="-C target-feature=+simd128,+bulk-memory" \
  cargo build --manifest-path inference/wasm/Cargo.toml --target wasm32-unknown-unknown --release
RUSTFLAGS="-C target-feature=+simd128,+relaxed-simd,+bulk-memory" \
  cargo build --manifest-path inference/wasm/Cargo.toml --target wasm32-unknown-unknown --release

# Run full reproducible benchmark suite
MODEL_DIR=/path/to/ggufs node inference/benchmarks/run_benchmarks.mjs
```
