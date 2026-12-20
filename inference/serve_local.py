#!/usr/bin/env python3
"""
Zero-dependency local HTTP server for /inference with Cross-Origin Isolation headers
(COOP: same-origin + COEP: credentialless) to unlock SharedArrayBuffer multi-worker
WASM Tensor Parallelism while serving local chunked GGUF models (e.g. RoastCraft 0.5B).

Usage:
  python3 inference/serve_local.py [--port 8080] [--host 127.0.0.1]
"""

import argparse
import http.server
import os
from pathlib import Path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8080)
    args = ap.parse_args()

    inf_dir = Path(__file__).resolve().parent

    class COIHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=str(inf_dir), **kw)

        def end_headers(self):
            self.send_header("Cross-Origin-Opener-Policy", "same-origin")
            self.send_header("Cross-Origin-Embedder-Policy", "credentialless")
            self.send_header("Cache-Control", "no-cache")
            super().end_headers()

    srv = http.server.ThreadingHTTPServer((args.host, args.port), COIHandler)
    print(f"Serving /inference locally at http://{args.host}:{args.port}/ (COOP+COEP enabled)")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


if __name__ == "__main__":
    main()
