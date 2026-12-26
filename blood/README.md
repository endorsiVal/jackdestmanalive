# jackdestmanalive.com — Blood Architecture

This portfolio is authored, verified, compiled, and powered end-to-end in the **Blood** programming language (`v0.0.23`, [`anomalyco/blood`](https://github.com/anomalyco/blood)).

## Workspace Layout

```text
blood/
├── workspace.blood            # Pins Blood 0.0.23 toolchain and 3 workspace members
├── core/                      # Pure, zero-capability Blood library (caps: [])
│   ├── content.blood          # Typed portfolio catalog (chapters, work, projects, blog, wishlist, contact, redirects)
│   ├── theme.blood            # Sampled portrait pigments & 3 Liquid Glass atmospheres (Golden, Aegean, Nocturne)
│   ├── shaders.blood          # WebGL2 GLSL ES 3.00 depth-occluded sunbeam & chromatic caustic shaders
│   ├── engine.blood           # Zero-allocation 60fps interactive engine (camera, spring lens, ripples, tilt, routing)
│   └── core_tests.blood       # Unit tests + shrinking property-based tests (std.Tape)
├── runtime/                   # WebAssembly target (wasm32-unknown-unknown --emit cdylib)
│   ├── wasm_api.blood         # 59 @export("ab_*") C-ABI entrypoints -> assets/living/atelier-blood.wasm
│   └── runtime_tests.blood    # ABI layout and string-export verification tests
└── generator/                 # Native Blood static-site & CSS compiler (caps: [.Fs, .Stdio, .Env])
    ├── html.blood             # Escaping HTML buffer helpers
    ├── css.blood              # Compiles core.theme tokens + Liquid Glass rules -> assets/living/atelier-blood.css
    ├── pages.blood            # Compiles index.html, post1.html, and 404.html from core.content
    ├── host_js.blood          # Emits thin WASM-to-DOM/WebGL2 FFI adapter -> assets/living/atelier-blood-host.js
    ├── main.blood             # Native Blood CLI (`blood run atelier.generator.main -- --out ..`)
    └── generator_tests.blood  # Full in-memory filesystem (std.sys.MemFs) build verification tests
```

## Build, Test & Verify

From `blood/`:

```sh
# 1. Type-check, lint (0 findings), and run all unit + property + MemFs tests
blood check
blood lint
blood test

# 2. Compile interactive runtime to WebAssembly (universal wasm32-unknown-unknown)
BLOOD_CPU=-mno-simd128 blood build atelier.runtime.root \
  --target wasm32-unknown-unknown --emit cdylib \
  -o ../assets/living/atelier-blood.wasm

# 3. Compile HTML pages, Liquid Glass CSS, and thin WASM host adapter
blood run atelier.generator.main -- --out ..
```
