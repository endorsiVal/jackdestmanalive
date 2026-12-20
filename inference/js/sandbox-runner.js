/**
 * Isolated Web Worker Code & Unit Test Sandbox Runner.
 *
 * Security properties:
 *   - Runs generated JavaScript inside an ephemeral Blob Web Worker with NO DOM,
 *     NO access to parent window/localStorage/IndexedDB/BYOK API keys.
 *   - Enforces a strict execution timeout (default 2500 ms) that calls `worker.terminate()`
 *     to guarantee infinite loops can never freeze the main UI thread.
 *   - Provides a clean mini-CommonJS `require(path)` resolver across WorkspaceFS files
 *     and built-in `test()`, `assert()`, `assertEqual()`, `assertDeepEqual()` helpers.
 */

const WORKER_HARNESS_SRC = `
self.onmessage = function(ev) {
  const { files, entryFile, customCode } = ev.data;
  const logs = [];
  const tests = [];
  const moduleCache = {};

  const safeStr = (v) => {
    if (typeof v === 'string') return v;
    try { return JSON.stringify(v); } catch { return String(v); }
  };

  const consoleMock = {
    log: (...a) => logs.push({ level: 'log', text: a.map(safeStr).join(' ') }),
    warn: (...a) => logs.push({ level: 'warn', text: a.map(safeStr).join(' ') }),
    error: (...a) => logs.push({ level: 'error', text: a.map(safeStr).join(' ') }),
  };

  const assert = (cond, msg = 'Assertion failed') => {
    if (!cond) throw new Error(msg);
  };
  const assertEqual = (actual, expected, msg) => {
    if (actual !== expected) {
      throw new Error((msg ? msg + ': ' : '') + 'Expected ' + safeStr(expected) + ', got ' + safeStr(actual));
    }
  };
  const assertDeepEqual = (actual, expected, msg) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error((msg ? msg + ': ' : '') + 'Expected ' + safeStr(expected) + ', got ' + safeStr(actual));
    }
  };
  const test = (name, fn) => {
    const t0 = performance.now();
    try {
      fn();
      tests.push({ name, passed: true, ms: +(performance.now() - t0).toFixed(2) });
    } catch (err) {
      tests.push({ name, passed: false, error: err && err.message ? err.message : String(err), ms: +(performance.now() - t0).toFixed(2) });
    }
  };

  const requireFn = (reqPath) => {
    const clean = String(reqPath || '').replace(/^\\.\\//, '').replace(/^\\/+/, '');
    if (moduleCache[clean]) return moduleCache[clean].exports;
    const src = files[clean] ?? files[clean + '.js'];
    if (src === undefined) throw new Error('Module not found in workspace: ' + clean);
    const mod = { exports: {} };
    moduleCache[clean] = mod;
    const fn = new Function('require', 'module', 'exports', 'console', 'test', 'assert', 'assertEqual', 'assertDeepEqual', src);
    fn(requireFn, mod, mod.exports, consoleMock, test, assert, assertEqual, assertDeepEqual);
    return mod.exports;
  };

  const tStart = performance.now();
  try {
    if (customCode) {
      const fn = new Function('require', 'console', 'test', 'assert', 'assertEqual', 'assertDeepEqual', customCode);
      fn(requireFn, consoleMock, test, assert, assertEqual, assertDeepEqual);
    } else if (entryFile && files[entryFile] !== undefined) {
      requireFn(entryFile);
    } else {
      throw new Error('No runnable entry file found');
    }
    const passed = tests.filter((t) => t.passed).length;
    self.postMessage({
      ok: tests.every((t) => t.passed),
      elapsedMs: +(performance.now() - tStart).toFixed(2),
      logs,
      tests,
      passed,
      total: tests.length,
    });
  } catch (err) {
    self.postMessage({
      ok: false,
      elapsedMs: +(performance.now() - tStart).toFixed(2),
      logs,
      tests,
      passed: tests.filter((t) => t.passed).length,
      total: tests.length,
      error: err && err.message ? err.message : String(err),
    });
  }
};
`;

export function runInIsolatedSandbox({ files, entryFile = 'tests.js', customCode = null, timeoutMs = 2500 }) {
  return new Promise((resolve) => {
    const blob = new Blob([WORKER_HARNESS_SRC], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);

    let finished = false;
    const cleanup = () => {
      if (!finished) {
        finished = true;
        worker.terminate();
        URL.revokeObjectURL(url);
      }
    };

    const timer = setTimeout(() => {
      cleanup();
      resolve({
        ok: false,
        timedOut: true,
        elapsedMs: timeoutMs,
        logs: [],
        tests: [],
        passed: 0,
        total: 0,
        error: `Execution terminated safely after ${timeoutMs} ms timeout (infinite loop protection).`,
      });
    }, timeoutMs);

    worker.onmessage = (ev) => {
      clearTimeout(timer);
      cleanup();
      resolve(ev.data);
    };

    worker.onerror = (err) => {
      clearTimeout(timer);
      cleanup();
      resolve({
        ok: false,
        elapsedMs: 0,
        logs: [],
        tests: [],
        passed: 0,
        total: 0,
        error: err.message || 'Worker syntax/runtime error',
      });
    };

    worker.postMessage({ files, entryFile, customCode });
  });
}
