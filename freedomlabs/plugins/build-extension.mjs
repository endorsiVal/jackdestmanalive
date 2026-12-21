#!/usr/bin/env node
/**
 * FreedomLabs Chrome Extension v2 — Deterministic Zero-Dependency Packager
 * ============================================================================
 * Validates manifest.json & static security invariants, packs chrome-extension/
 * deterministically into freedomlabs-chrome-extension.zip (pure Node.js 22+,
 * fixed DOS mtime, lexicographic sort), computes SHA-256 + byte lengths, and
 * writes freedomlabs/plugins/extension-manifest.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EXT_DIR = path.join(__dirname, 'chrome-extension');
const ZIP_OUT = path.join(__dirname, 'freedomlabs-chrome-extension.zip');
const MANIFEST_OUT = path.join(__dirname, 'extension-manifest.json');

const IGNORED_RE = /(\.DS_Store$|\.map$|\.bak$|\.tmp$|Thumbs\.db$)/i;

const FORBIDDEN_PATTERNS = [
  { name: 'innerHTML assignment', rx: /\.innerHTML\s*[+]?=/ },
  { name: 'outerHTML assignment', rx: /\.outerHTML\s*[+]?=/ },
  { name: 'insertAdjacentHTML call', rx: /\.insertAdjacentHTML\s*\(/ },
  { name: 'document.write call', rx: /document\.write(?:ln)?\s*\(/ },
  { name: 'eval call', rx: /(^|[^\w.$])eval\s*\(/ },
  { name: 'new Function constructor', rx: /\bnew\s+Function\s*\(/ },
  { name: 'hardcoded OpenAI/OpenRouter secret', rx: /\bsk-(?:proj-|or-v1-)[A-Za-z0-9_-]{20,}/ },
  { name: 'hardcoded Google API key', rx: /\bAIzaSy[A-Za-z0-9_-]{30,}/ }
];

/* ── Deterministic Pure-Node ZIP Builder (CRC32 + DeflateRaw, Fixed Mtime) ─ */

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

// Fixed deterministic DOS date/time: 2026-12-21 00:00:00
const FIXED_DOS_TIME = 0x0000;
const FIXED_DOS_DATE = ((2026 - 1980) << 9) | (12 << 5) | 21;

function createDeterministicZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.zipPath, 'utf8');
    const rawBuf = entry.buffer;
    const rawCrc = crc32(rawBuf);
    const deflated = zlib.deflateRawSync(rawBuf, { level: 9 });
    const useDeflate = deflated.length < rawBuf.length;
    const dataBuf = useDeflate ? deflated : rawBuf;
    const method = useDeflate ? 8 : 0;

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4);         // version needed (2.0)
    localHeader.writeUInt16LE(0x0800, 6);     // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);     // compression method
    localHeader.writeUInt16LE(FIXED_DOS_TIME, 10);
    localHeader.writeUInt16LE(FIXED_DOS_DATE, 12);
    localHeader.writeUInt32LE(rawCrc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);         // extra len

    localParts.push(localHeader, nameBuf, dataBuf);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);       // version made by
    centralHeader.writeUInt16LE(20, 6);       // version needed
    centralHeader.writeUInt16LE(0x0800, 8);   // UTF-8 flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(FIXED_DOS_TIME, 12);
    centralHeader.writeUInt16LE(FIXED_DOS_DATE, 14);
    centralHeader.writeUInt32LE(rawCrc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);       // extra len
    centralHeader.writeUInt16LE(0, 32);       // comment len
    centralHeader.writeUInt16LE(0, 34);       // disk start
    centralHeader.writeUInt16LE(0, 36);       // internal attrs
    centralHeader.writeUInt32LE(0, 38);       // external attrs
    centralHeader.writeUInt32LE(offset, 42);  // relative offset

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

/* ── Validation & File Collection ─────────────────────────────────────────── */

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function humanSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function collectFilesRecursive(dir, baseDir) {
  const results = [];
  for (const dirent of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, dirent.name);
    const rel = path.relative(baseDir, abs).split(path.sep).join('/');
    if (IGNORED_RE.test(rel)) continue;
    if (dirent.isDirectory()) {
      results.push(...collectFilesRecursive(abs, baseDir));
    } else if (dirent.isFile()) {
      results.push({ abs, rel });
    }
  }
  return results.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
}

function validateManifestAndFiles() {
  const manifestPath = path.join(EXT_DIR, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing manifest.json at ${manifestPath}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  if (manifest.manifest_version !== 3) {
    throw new Error(`Expected manifest_version === 3, got ${manifest.manifest_version}`);
  }
  if (!/^\d+\.\d+\.\d+/.test(String(manifest.version || ''))) {
    throw new Error(`Invalid semver version in manifest.json: ${manifest.version}`);
  }

  const requiredRefs = new Set();
  if (manifest.background?.service_worker) requiredRefs.add(manifest.background.service_worker);
  if (manifest.action?.default_popup) requiredRefs.add(manifest.action.default_popup);
  if (manifest.options_page) requiredRefs.add(manifest.options_page);
  if (manifest.side_panel?.default_path) requiredRefs.add(manifest.side_panel.default_path);
  for (const iconPath of Object.values(manifest.icons || {})) requiredRefs.add(iconPath);
  for (const iconPath of Object.values(manifest.action?.default_icon || {})) requiredRefs.add(iconPath);
  for (const cs of manifest.content_scripts || []) {
    for (const f of cs.js || []) requiredRefs.add(f);
    for (const f of cs.css || []) requiredRefs.add(f);
  }
  for (const war of manifest.web_accessible_resources || []) {
    for (const f of war.resources || []) requiredRefs.add(f);
  }

  const missing = [];
  for (const rel of requiredRefs) {
    const abs = path.join(EXT_DIR, rel);
    if (!fs.existsSync(abs) || fs.statSync(abs).size === 0) {
      missing.push(rel);
    }
  }
  if (missing.length > 0) {
    throw new Error(`Missing or empty manifest-referenced files: ${missing.join(', ')}`);
  }

  const allFiles = collectFilesRecursive(EXT_DIR, EXT_DIR);

  // Static security audit across .js and .html files
  const violations = [];
  for (const f of allFiles) {
    if (!/\.(js|mjs|html)$/i.test(f.rel)) continue;
    const text = fs.readFileSync(f.abs, 'utf8');
    for (const pat of FORBIDDEN_PATTERNS) {
      if (pat.rx.test(text)) {
        violations.push(`${f.rel}: forbidden ${pat.name}`);
      }
    }
  }
  if (violations.length > 0) {
    throw new Error(`Static security check failed:\n  - ${violations.join('\n  - ')}`);
  }

  return { manifest, allFiles };
}

function main() {
  const { manifest, allFiles } = validateManifestAndFiles();

  const entries = allFiles.map((f) => {
    const buffer = fs.readFileSync(f.abs);
    return {
      zipPath: f.rel,
      buffer,
      bytes: buffer.length,
      sha256: sha256(buffer)
    };
  });

  const zipBuf = createDeterministicZip(entries);
  fs.writeFileSync(ZIP_OUT, zipBuf);

  const zipSha = sha256(zipBuf);
  const meta = {
    schemaVersion: '2.0',
    name: 'FreedomLabs Chrome Extension',
    version: manifest.version,
    releaseDate: '2026-12-21',
    minimumChromeVersion: manifest.minimum_chrome_version || '116',
    zipFilename: path.basename(ZIP_OUT),
    zipRelativePath: `./plugins/${path.basename(ZIP_OUT)}`,
    zipBytes: zipBuf.length,
    zipHumanSize: humanSize(zipBuf.length),
    zipSha256: zipSha,
    fileCount: entries.length,
    engines: {
      leanVersion: '4.37.1',
      theoremCount: 35,
      sorryCount: 0,
      propagandaTechniques: 28,
      tier1VaultRecords: 45,
      aiLocalModel: 'fl-forensic-v2.0',
      pangramApiModel: 'pangram-4.1'
    },
    files: entries.map((e) => ({
      path: e.zipPath,
      bytes: e.bytes,
      sha256: e.sha256
    }))
  };

  fs.writeFileSync(MANIFEST_OUT, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');

  console.log(`[build-extension] Packed ${entries.length} files -> ${ZIP_OUT}`);
  console.log(`[build-extension] Size: ${meta.zipHumanSize} (${meta.zipBytes} bytes)`);
  console.log(`[build-extension] SHA-256: ${meta.zipSha256}`);
  console.log(`[build-extension] Manifest written -> ${MANIFEST_OUT}`);
}

main();
