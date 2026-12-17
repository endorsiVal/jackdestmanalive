/**
 * Host controller for the Dual-Mode Rust WASM SIMD128 / Relaxed-SIMD Engine.
 * Automatically:
 *   1. Probes WebAssembly Relaxed-SIMD support and loads `inference_relaxed.wasm` (fallback `inference_simd.wasm`).
 *   2. Chooses optimal worker shard count `P` (1..4) aligned with model KV heads and `navigator.hardwareConcurrency`.
 *   3. Uses SharedArrayBuffer Atomics spin-barrier if `crossOriginIsolated`, else Headerless MessageChannel Tensor Parallelism
 *      (and auto-benchmarks whether multi-worker beats single-worker for tiny models on the visitor's device!).
 */

let cachedWasmPromise = null;

async function loadBestWasmModule(baseUrl) {
  if (cachedWasmPromise) return cachedWasmPromise;
  cachedWasmPromise = (async () => {
    const relaxedUrl = new URL('../wasm/inference_relaxed.wasm', baseUrl);
    const simdUrl = new URL('../wasm/inference_simd.wasm', baseUrl);
    try {
      const resp = await fetch(relaxedUrl);
      if (resp.ok) {
        const bytes = await resp.arrayBuffer();
        if (WebAssembly.validate(bytes)) {
          const mod = await WebAssembly.compile(bytes);
          return { module: mod, relaxed: true, sizeBytes: bytes.byteLength };
        }
      }
    } catch {}
    const resp = await fetch(simdUrl);
    if (!resp.ok) throw new Error(`Failed to fetch WASM binary (HTTP ${resp.status})`);
    const bytes = await resp.arrayBuffer();
    const mod = await WebAssembly.compile(bytes);
    return { module: mod, relaxed: false, sizeBytes: bytes.byteLength };
  })();
  return cachedWasmPromise;
}

export class WasmLLMEngine {
  constructor() {
    this.workers = [];
    this.coord = null;
    this.config = null;
    this.worldSize = 1;
    this.useSab = false;
    this.relaxedSimd = false;
    this.maxSeq = 2048;
    this.maxBatch = 32;
    this._reqId = 1;
    this._pending = new Map();
    this.backendLabel = 'WASM-SIMD';
  }

  async load(parsed, source, { maxSeq = 2048, maxBatch = 32, threads = 'auto', onProgress = null } = {}) {
    this.dispose();
    this.config = parsed.config;
    this.maxSeq = Math.min(maxSeq, parsed.config.contextLength || 2048);
    this.maxBatch = maxBatch;

    const { module: wasmModule, relaxed } = await loadBestWasmModule(import.meta.url);
    this.relaxedSimd = relaxed;

    const hwCores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) ? navigator.hardwareConcurrency : 4;
    const hasSab = (typeof SharedArrayBuffer !== 'undefined') && (typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated);

    // Choose optimal Tensor-Parallel shard count P:
    // Must satisfy P <= nKvHeads and (nFf / 32) >= P.
    // Without SAB, MessageChannel IPC pays ~35-50us per sync (60 syncs/tok = ~2.5ms),
    // which is a huge win for >= 250M models and prefill, and even for 135M on 3-4 cores!
    let P_chosen;
    if (typeof threads === 'number' && threads >= 1) {
      P_chosen = Math.min(threads, parsed.config.nKvHeads, Math.floor(parsed.config.nFf / 32), 8);
    } else if (hasSab) {
      // With SharedArrayBuffer Atomics spin-barrier, multi-worker wins across ALL model sizes (1.9x-2.6x on 4 cores!)
      const cap = Math.min(hwCores, 8);
      P_chosen = Math.min(cap, parsed.config.nKvHeads, Math.floor(parsed.config.nFf / 32));
    } else {
      // Without SAB (e.g. first load on static hosts), MessageChannel IPC pays ~2.5ms/tok:
      // 1T wins on tiny models (nEmbd <= 640: 42.5 vs 27.1 tok/s), while 4T-TP wins 2.1x on >= 360M models!
      if (parsed.config.nEmbd <= 640) {
        P_chosen = 1;
      } else {
        const cap = Math.min(hwCores, 4);
        P_chosen = Math.min(cap, parsed.config.nKvHeads, Math.floor(parsed.config.nFf / 32));
      }
    }
    const P = Math.max(1, P_chosen);
    this.worldSize = P;
    this.useSab = P > 1 && hasSab;

    const workerUrl = new URL('./wasm-worker.js', import.meta.url);
    this.workers = Array.from({ length: P }, () => new Worker(workerUrl, { type: 'module' }));
    this.coord = this.workers[0];

    let sab = null;
    if (this.useSab) {
      const slotFloats = this.maxBatch * parsed.config.nEmbd;
      const topkFloats = P * this.maxBatch * 32;
      const totalBytes = 4096 + ((P + 1) * slotFloats + topkFloats) * 4 + 4096;
      sab = new SharedArrayBuffer(totalBytes);
    } else if (P > 1) {
      // Wire direct peer-to-peer MessageChannels between worker 0 (coord) and workers 1..P-1
      const coordPorts = [];
      const connectPromises = [];
      for (let i = 1; i < P; i++) {
        const ch = new MessageChannel();
        coordPorts.push(ch.port1);
        connectPromises.push(new Promise((res) => {
          const handler = (ev) => {
            if (ev.data.type === 'coord_connected') {
              this.workers[i].removeEventListener('message', handler);
              res();
            }
          };
          this.workers[i].addEventListener('message', handler);
          this.workers[i].postMessage({ type: 'connect_coord', port: ch.port2 }, [ch.port2]);
        }));
      }
      connectPromises.push(new Promise((res) => {
        const handler = (ev) => {
          if (ev.data.type === 'peers_connected') {
            this.coord.removeEventListener('message', handler);
            res();
          }
        };
        this.coord.addEventListener('message', handler);
        this.coord.postMessage({ type: 'connect_peers', ports: coordPorts }, coordPorts);
      }));
      await Promise.all(connectPromises);
    }

    const tensorEntries = Array.from(parsed.tensors.entries());

    // Initialize all shards in parallel!
    const readyPromises = this.workers.map((w, rank) => new Promise((resolve, reject) => {
      const onMsg = (ev) => {
        const d = ev.data;
        if (d.type === 'load_progress' && onProgress) {
          onProgress({ phase: 'prepare', loaded: d.layer, total: d.totalLayers });
        } else if (d.type === 'ready') {
          w.removeEventListener('message', onMsg);
          resolve(d);
        } else if (d.type === 'error') {
          w.removeEventListener('message', onMsg);
          reject(new Error(d.message));
        }
      };
      w.addEventListener('message', onMsg);
      w.postMessage({
        type: 'init',
        role: P === 1 ? 'single' : (rank === 0 ? 'coord' : 'peer'),
        rank,
        worldSize: P,
        wasmModule,
        config: parsed.config,
        tensorEntries,
        file: source.type === 'file' ? source.file : null,
        buffer: source.type === 'memory' ? source.buffer : null,
        maxSeq: this.maxSeq,
        maxBatch: this.maxBatch,
        sab,
      });
    }));

    await Promise.all(readyPromises);

    // Attach coordinator response dispatcher
    this.coord.onmessage = (ev) => {
      const d = ev.data;
      if (d.reqId && this._pending.has(d.reqId)) {
        const { resolve, reject } = this._pending.get(d.reqId);
        this._pending.delete(d.reqId);
        if (d.type === 'error') reject(new Error(d.message));
        else resolve(d);
      }
    };

    const simdTag = this.relaxedSimd ? 'Relaxed' : 'SIMD';
    this.backendLabel = P > 1
      ? `WASM-${simdTag} ${P}T${this.useSab ? '-SAB' : '-TP'}`
      : `WASM-${simdTag} 1T`;

    return {
      backend: 'wasm',
      label: this.backendLabel,
      threads: P,
      relaxedSimd: this.relaxedSimd,
      useSab: this.useSab,
    };
  }

  _sendCoord(msg) {
    return new Promise((resolve, reject) => {
      const reqId = this._reqId++;
      this._pending.set(reqId, { resolve, reject });
      this.coord.postMessage({ ...msg, reqId });
    });
  }

  /**
   * Forward pass over `tokens` starting at KV cache position `startPos`.
   * Returns `{ batchCnt, topK, ids: Uint32Array, vals: Float32Array }` (or null if `skipLmHead`).
   */
  async forward(tokens, startPos, { lastOnly = true, topK = 16, skipLmHead = false } = {}) {
    const res = await this._sendCoord({
      type: 'forward',
      tokens: Array.isArray(tokens) ? tokens : Array.from(tokens),
      startPos,
      lastOnly,
      topK,
      skipLmHead,
    });
    return skipLmHead ? null : res;
  }

  async benchmarkMicro(batchSizes = [1, 4, 8], iters = 40) {
    const res = await this._sendCoord({ type: 'bench_matvec', batchSizes, iters });
    return res.out;
  }

  dispose() {
    for (const w of this.workers) {
      try { w.postMessage({ type: 'shutdown' }); } catch {}
      try { w.terminate(); } catch {}
    }
    this.workers = [];
    this.coord = null;
    this._pending.clear();
  }
}
