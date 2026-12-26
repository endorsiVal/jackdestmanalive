# jackdestmanalive.com — Blood Architecture

This portfolio is authored, verified, compiled, and powered end-to-end in the **Blood** programming language (`v0.0.23`, [`anomalyco/blood`](https://github.com/anomalyco/blood)).

## Workspace Layout

```text
blood/
├── workspace.blood            # Pins Blood 0.0.23 toolchain and 3 workspace members
├── core/                      # Pure, zero-capability Blood library (caps: [])
│   ├── content.blood          # Typed portfolio catalog (chapters, work, projects, blog, wishlist, contact, redirects)
│   ├── theme.blood            # Sampled portrait pigments & 3 Liquid Glass atmospheres (Golden, Aegean, Nocturne)
│   ├── fresco_codec.blood     # Pure Blood lossless BFSC v1 codec (RCT + LOCO-I MED + 64-ctx bias + Golomb-Rice + FNV-1a 64-bit)
│   ├── fresco_scene.blood     # Typed multimodal scene graph (desktop/mobile landmarks, eyeglass ellipses, chapter foci, analytic underpaint)
│   ├── fresco_optics.blood    # Zero-alloc half-res Sobel impasto normal map, depth relief & semantic material G-buffer builder
│   ├── shaders.blood          # Unified WebGL2 GLSL ES 3.00 Living Blood Fresco shader (1:1 parity + 2.5D optics + M-key reveal lens)
│   ├── engine.blood           # Zero-allocation (@budget(max_heap_allocs: 0)) 120Hz engine (pan, lenses, pigment harmony, reveal modes)
│   └── core_tests.blood       # Unit tests, BFSC round-trip proof, zero-alloc budget proof & shrinking property tests (std.Tape)
├── runtime/                   # WebAssembly target (wasm32-unknown-unknown --emit cdylib)
│   ├── wasm_api.blood         # 78 @export("ab_*") C-ABI entrypoints -> assets/living/atelier-blood.wasm
│   └── runtime_tests.blood    # ABI layout (FrameOut/BfscHeader) and string-export verification tests
└── generator/                 # Native Blood static-site, CSS & BFSC compiler (caps: [.Fs, .Stdio, .Env])
    ├── html.blood             # Escaping HTML buffer helpers
    ├── css.blood              # Compiles core.theme tokens + fresco-coupled Living Fresnel Liquid Glass CSS -> atelier-blood.css
    ├── pages.blood            # Compiles index.html (#fresco-canvas + <noscript> fallback), post1.html, and 404.html
    ├── host_js.blood          # Emits zero-reflow WASM + Blob-Worker BFSC decoder & WebGL2 adapter -> atelier-blood-host.js
    ├── fresco_compiler.blood  # Native Blood BFSC encoder with deterministic 1:1 round-trip & FNV-1a verification
    ├── main.blood             # Native Blood CLI (`--out ..` and `--compile-fresco ...`)
    └── generator_tests.blood  # Full in-memory filesystem (std.sys.MemFs) build verification tests
```

## Build, Test & Verify

From `blood/`:

```sh
# 1. Type-check, lint (0 findings), and run all unit + property + MemFs tests
blood check
blood lint
blood test

# 2. Compile interactive runtime & BFSC decoder to WebAssembly (universal wasm32-unknown-unknown)
BLOOD_CPU=-mno-simd128 blood build atelier.runtime.root \
  --target wasm32-unknown-unknown --emit cdylib --opt 3 \
  -o ../assets/living/atelier-blood.wasm

# 3. Compile HTML pages, Liquid Glass CSS, and thin WASM host adapter
blood run atelier.generator.main -- --out ..

# 4. (Optional) Recompile & deterministically verify lossless .bfsc fresco containers
blood run atelier.generator.main -- --compile-fresco <raw.rgb> <w> <h> <is_portrait> <raw.depth> <dw> <dh> <out.bfsc>
```
