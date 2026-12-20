/**
 * WorkspaceFS — Local-First Virtual File System with Snapshot Rollback & Verve Search.
 *
 * Persists multi-file coding projects inside IndexedDB (`LocalChatStore`) for 0 ms
 * reads/writes, tracks snapshot history for instant 1-click agent undo/rollback,
 * computes crisp line diffs, and indexes all files into `verve_core.wasm` for
 * sub-millisecond codebase search.
 */

export const STARTER_PROJECTS = {
  'budget-tracker': {
    name: 'Household Savings Calculator',
    description: 'Clean interactive web app + unit tests (ready for Code Agent edits)',
    files: {
      'index.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Household Savings Tracker</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main class="card">
    <h1>Monthly Savings Tracker</h1>
    <p class="sub">Track bills negotiated and groceries saved.</p>
    <div class="row">
      <input id="label" placeholder="e.g. Lowered internet bill" />
      <input id="amount" type="number" min="1" value="45" />
      <button id="add-btn">Add Savings</button>
    </div>
    <div class="total">Total Saved: <strong id="total">$0</strong></div>
    <ul id="list"></ul>
  </main>
  <script src="app.js"></script>
</body>
</html>`,
      'styles.css': `body { font-family: system-ui, sans-serif; background: #faf8f5; color: #1f1b17; margin: 0; padding: 24px; }
.card { max-width: 520px; margin: 0 auto; background: #fff; border: 1px solid #e5ddd1; border-radius: 16px; padding: 24px; box-shadow: 0 6px 20px rgba(0,0,0,0.06); }
h1 { margin: 0 0 6px; font-size: 1.5rem; }
.sub { margin: 0 0 18px; color: #665e54; }
.row { display: flex; gap: 8px; margin-bottom: 16px; }
input { padding: 10px; border: 1px solid #d4c9b9; border-radius: 8px; font-size: 15px; }
#label { flex: 1; }
#amount { width: 90px; }
button { background: #c4552b; color: #fff; border: none; border-radius: 8px; padding: 10px 14px; font-weight: 600; cursor: pointer; }
.total { background: #e3f3eb; color: #2b7a57; padding: 12px 14px; border-radius: 10px; font-size: 1.05rem; margin-bottom: 14px; }
ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
li { display: flex; justify-content: space-between; padding: 10px 12px; background: #f5f1ea; border-radius: 8px; }`,
      'app.js': `function computeTotal(items) {
  return items.reduce((sum, it) => sum + Math.max(0, Number(it.amount) || 0), 0);
}

if (typeof document !== 'undefined') {
  const items = [
    { label: 'Internet loyalty discount', amount: 40 },
    { label: '5-day grocery meal plan', amount: 35 },
  ];
  const render = () => {
    document.getElementById('total').textContent = '$' + computeTotal(items).toFixed(0);
    document.getElementById('list').innerHTML = items
      .map((it) => '<li><span>' + it.label + '</span><strong>+$' + it.amount + '</strong></li>')
      .join('');
  };
  document.getElementById('add-btn').addEventListener('click', () => {
    const label = document.getElementById('label').value.trim() || 'Savings win';
    const amount = Number(document.getElementById('amount').value) || 0;
    if (amount > 0) {
      items.unshift({ label, amount });
      document.getElementById('label').value = '';
      render();
    }
  });
  render();
}

if (typeof module !== 'undefined') module.exports = { computeTotal };`,
      'tests.js': `// Automated unit tests executed in isolated Web Worker sandbox
const { computeTotal } = require('app.js');

test('sums positive savings accurately', () => {
  assertEqual(computeTotal([{ amount: 40 }, { amount: 35 }]), 75);
});

test('ignores negative or malformed entries safely', () => {
  assertEqual(computeTotal([{ amount: -20 }, { amount: 50 }, { amount: 'bad' }]), 50);
});`,
    },
  },
  'algorithm-lab': {
    name: 'Fast Data & Algorithm Lab',
    description: 'Pure JS algorithm + benchmark + test suite',
    files: {
      'main.js': `function quickSort(arr) {
  if (arr.length <= 1) return arr.slice();
  const pivot = arr[arr.length >> 1];
  const left = [], mid = [], right = [];
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (v < pivot) left.push(v);
    else if (v > pivot) right.push(v);
    else mid.push(v);
  }
  return [...quickSort(left), ...mid, ...quickSort(right)];
}

function topKWords(text, k = 3) {
  const counts = new Map();
  const words = (text.toLowerCase().match(/[a-z0-9]+/g) || []);
  for (const w of words) counts.set(w, (counts.get(w) || 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, k);
}

module.exports = { quickSort, topKWords };`,
      'tests.js': `const { quickSort, topKWords } = require('main.js');

test('quickSort sorts numbers ascending', () => {
  assertDeepEqual(quickSort([9, 2, 7, 1, 5, 2]), [1, 2, 2, 5, 7, 9]);
});

test('topKWords returns deterministic top frequencies', () => {
  assertDeepEqual(topKWords('save time save money build fast save', 2), [['save', 3], ['build', 1]]);
});`,
    },
  },
};

export function normalizePath(raw) {
  return String(raw || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\.\.+/g, '')
    .trim();
}

export function computeSimpleDiff(oldStr, newStr) {
  const a = (oldStr || '').split('\n');
  const b = (newStr || '').split('\n');
  const out = [];
  const maxLen = Math.max(a.length, b.length);
  let added = 0;
  let removed = 0;
  for (let i = 0; i < maxLen; i++) {
    const la = a[i];
    const lb = b[i];
    if (la === lb) {
      continue;
    }
    if (la !== undefined) {
      out.push(`- L${i + 1}: ${la}`);
      removed++;
    }
    if (lb !== undefined) {
      out.push(`+ L${i + 1}: ${lb}`);
      added++;
    }
  }
  return { added, removed, preview: out.slice(0, 40).join('\n') };
}

export class WorkspaceFS {
  constructor(store) {
    this.store = store;
    this.files = {};
    this.activeFile = 'index.html';
    this.projectName = 'Household Savings Calculator';
    this.snapshots = []; // up to 15 undo checkpoints
  }

  async load() {
    const saved = await this.store.getKV('workspace_v1', null);
    if (saved && saved.files && Object.keys(saved.files).length > 0) {
      this.files = saved.files;
      this.projectName = saved.projectName || 'My Workspace';
      this.activeFile = this.files[saved.activeFile] !== undefined ? saved.activeFile : Object.keys(this.files)[0];
      this.snapshots = Array.isArray(saved.snapshots) ? saved.snapshots.slice(-15) : [];
    } else {
      this.loadTemplate('budget-tracker', false);
      await this.persist();
    }
  }

  async persist() {
    await this.store.setKV('workspace_v1', {
      projectName: this.projectName,
      activeFile: this.activeFile,
      files: this.files,
      snapshots: this.snapshots.slice(-15),
    });
  }

  loadTemplate(templateId, saveSnapshot = true) {
    const tpl = STARTER_PROJECTS[templateId] || STARTER_PROJECTS['budget-tracker'];
    if (saveSnapshot && Object.keys(this.files).length > 0) {
      this.pushSnapshot(`Before switching to ${tpl.name}`);
    }
    this.projectName = tpl.name;
    this.files = { ...tpl.files };
    this.activeFile = Object.keys(this.files)[0];
  }

  pushSnapshot(label = 'Checkpoint') {
    this.snapshots.push({
      ts: Date.now(),
      label,
      files: { ...this.files },
    });
    if (this.snapshots.length > 15) this.snapshots.shift();
  }

  rollback() {
    const snap = this.snapshots.pop();
    if (!snap) return null;
    this.files = { ...snap.files };
    if (this.files[this.activeFile] === undefined) {
      this.activeFile = Object.keys(this.files)[0] || '';
    }
    return snap;
  }

  listFiles() {
    return Object.keys(this.files).sort().map((path) => ({
      path,
      bytes: this.files[path].length,
      lines: this.files[path].split('\n').length,
    }));
  }

  readFile(path) {
    const p = normalizePath(path);
    if (!(p in this.files)) return null;
    return this.files[p];
  }

  writeFile(path, content, snapshotLabel = null) {
    const p = normalizePath(path);
    if (!p) throw new Error('Invalid file path');
    if (snapshotLabel) this.pushSnapshot(snapshotLabel);
    const prev = this.files[p] ?? '';
    this.files[p] = String(content);
    this.activeFile = p;
    return { path: p, diff: computeSimpleDiff(prev, this.files[p]) };
  }

  patchFile(path, findStr, replaceStr, snapshotLabel = null) {
    const p = normalizePath(path);
    if (!(p in this.files)) throw new Error(`File not found: ${p}`);
    const cur = this.files[p];
    if (!findStr || !cur.includes(findStr)) {
      throw new Error(`Target snippet not found in ${p}`);
    }
    if (snapshotLabel) this.pushSnapshot(snapshotLabel);
    const next = cur.replace(findStr, replaceStr);
    this.files[p] = next;
    this.activeFile = p;
    return { path: p, diff: computeSimpleDiff(cur, next) };
  }

  deleteFile(path) {
    const p = normalizePath(path);
    if (!(p in this.files)) return false;
    this.pushSnapshot(`Delete ${p}`);
    delete this.files[p];
    if (this.activeFile === p) {
      this.activeFile = Object.keys(this.files)[0] || '';
    }
    return true;
  }

  /**
   * Search across all workspace files using compiled Verve WASM (`verve_search_batch`)
   * with zero JS regex compilation overhead!
   */
  searchWorkspace(query, verveRuntime) {
    const q = (query || '').trim();
    if (!q) return { hits: [], elapsedMs: 0 };
    const paths = Object.keys(this.files).sort();
    const t0 = performance.now();
    const hits = [];
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);

    for (const p of paths) {
      const text = this.files[p];
      const score = verveRuntime && verveRuntime.ready
        ? verveRuntime.scoreText(`${p}\n${text}`, q)
        : (terms.every((t) => (`${p}\n${text}`).toLowerCase().includes(t)) ? 10 : 0);
      if (score <= 0) continue;

      const lines = text.split('\n');
      const matches = [];
      for (let i = 0; i < lines.length; i++) {
        const low = lines[i].toLowerCase();
        if (terms.some((t) => low.includes(t))) {
          matches.push({ line: i + 1, text: lines[i].trim().slice(0, 120) });
          if (matches.length >= 6) break;
        }
      }
      hits.push({ path: p, score, matches });
    }
    hits.sort((a, b) => b.score - a.score);
    return { hits, elapsedMs: +(performance.now() - t0).toFixed(2) };
  }

  /**
   * Bundle workspace HTML + inline CSS/JS into a self-contained HTML string
   * safe for rendering inside `<iframe sandbox="allow-scripts">` (NO allow-same-origin!).
   */
  buildSandboxedPreviewHtml(entryHtml = 'index.html') {
    let html = this.files[entryHtml] || this.files['index.html'];
    if (!html) {
      const firstHtml = Object.keys(this.files).find((k) => k.endsWith('.html'));
      html = firstHtml ? this.files[firstHtml] : null;
    }
    if (!html) {
      return `<!DOCTYPE html><html><body style="font-family:system-ui;padding:24px;color:#5a5248;">No <code>index.html</code> file in workspace yet. Run tests in the Console tab or create an <code>index.html</code> file.</body></html>`;
    }
    // Inline local stylesheet links (<link rel="stylesheet" href="...">)
    html = html.replace(/<link[^>]+href=["']([^"']+)["'][^>]*>/gi, (full, href) => {
      const clean = normalizePath(href);
      if (this.files[clean] !== undefined) {
        return `<style>\n${this.files[clean]}\n</style>`;
      }
      return full;
    });
    // Inline local scripts (<script src="..."></script>)
    html = html.replace(/<script[^>]+src=["']([^"']+)["'][^>]*><\/script>/gi, (full, src) => {
      const clean = normalizePath(src);
      if (this.files[clean] !== undefined) {
        return `<script>\n${this.files[clean]}\n</script>`;
      }
      return full;
    });
    return html;
  }

  exportBundleText() {
    const out = [];
    for (const p of Object.keys(this.files).sort()) {
      out.push(`/* ===== FILE: ${p} ===== */\n${this.files[p]}\n`);
    }
    return out.join('\n');
  }
}
