/**
 * Freedom AI — File Attachments, Safe `#share=` URL Codec, Markdown Export,
 * and Browser Voice Dictation / Read-Aloud Controller.
 *
 * Pure zero-dependency ES module. Browser APIs are cleanly guarded so Node
 * scripts can import and test pure helpers directly.
 */

import {
  MAX_SAVED_ANSWERS,
  MAX_SAVED_PROMPTS,
  normalizeSavedAnswer,
  normalizeSavedPrompt,
} from './prompt-library.js';

export const ALLOWED_TEXT_EXTS = Object.freeze([
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.js',
  '.ts',
  '.py',
  '.html',
  '.css',
  '.xml',
]);

export const ALLOWED_IMAGE_EXTS = Object.freeze(['.png', '.jpg', '.jpeg', '.webp']);

export const MAX_TEXT_FILE_BYTES = 200 * 1024;
export const MAX_IMAGE_INPUT_BYTES = 12 * 1024 * 1024;
export const MAX_IMAGE_DIM = 1024;
export const MAX_SHARE_BYTES = 24 * 1024;
export const MAX_SHARE_HASH_CHARS = 40000;

const ALLOWED_ROLES = new Set(['user', 'assistant']);
const BASE64URL_RE = /^[A-Za-z0-9\-_]+$/;

let _attachSeq = 0;
function makeAttachmentId() {
  _attachSeq += 1;
  return `att_${Date.now()}_${_attachSeq}`;
}

function getFileExt(name) {
  const clean = String(name || '').toLowerCase();
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot) : '';
}

function sanitizeFilename(name) {
  const raw = String(name || 'attachment').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  const parts = raw.split(/[/\\]/);
  return parts[parts.length - 1] || 'attachment';
}

function stripNulls(str) {
  return String(str ?? '').replace(/\u0000/g, '');
}

const utf8Encoder = new TextEncoder();
const utf8DecoderStrict = new TextDecoder('utf-8', { fatal: true });

function utf8ByteLength(str) {
  return utf8Encoder.encode(str).byteLength;
}

function truncateToUtf8Bytes(str, maxBytes, suffix = '… [truncated]') {
  const clean = stripNulls(str);
  if (maxBytes <= 0) return '';
  if (utf8ByteLength(clean) <= maxBytes) return clean;
  const suffixBytes = utf8ByteLength(suffix);
  const target = Math.max(0, maxBytes - suffixBytes);
  if (target === 0) return '';

  // Binary search by UTF-16 code unit boundary without splitting surrogate pairs.
  let lo = 0;
  let hi = clean.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (utf8ByteLength(clean.slice(0, mid)) <= target) lo = mid;
    else hi = mid - 1;
  }
  let end = lo;
  if (end > 0) {
    const code = clean.charCodeAt(end - 1);
    if (code >= 0xd800 && code <= 0xdbff) end -= 1;
  }
  return clean.slice(0, end) + suffix;
}

function bytesToBase64Url(bytes) {
  let b64;
  if (typeof btoa === 'function') {
    const chunkSize = 0x8000;
    const chunks = [];
    for (let i = 0; i < bytes.length; i += chunkSize) {
      chunks.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
    }
    b64 = btoa(chunks.join(''));
  } else if (typeof Buffer !== 'undefined') {
    b64 = Buffer.from(bytes).toString('base64');
  } else {
    throw new Error('Base64 encoding unavailable in this environment.');
  }
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url) {
  if (typeof b64url !== 'string' || !b64url.length || !BASE64URL_RE.test(b64url)) {
    throw new Error('Invalid base64url characters.');
  }
  if (b64url.length % 4 === 1) {
    throw new Error('Invalid base64url length.');
  }
  const padLen = (4 - (b64url.length % 4)) % 4;
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);

  if (typeof atob === 'function') {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  throw new Error('Base64 decoding unavailable in this environment.');
}

function isPlainObject(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function canvasHasTransparency(ctx, w, h) {
  try {
    const data = ctx.getImageData(0, 0, w, h).data;
    // Sample evenly so large images stay fast while still catching transparent regions.
    const step = Math.max(4, Math.floor(data.length / 4 / 4096) * 4);
    for (let i = 3; i < data.length; i += step) {
      if (data[i] < 250) return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function readImageFileResized(file, name) {
  if (typeof document === 'undefined') {
    throw new Error('Image resizing requires a browser canvas environment.');
  }
  const ext = getFileExt(name);
  const canKeepPng = ext === '.png' || ext === '.webp' || file.type === 'image/png' || file.type === 'image/webp';

  const drawFromSource = (source, srcW, srcH) => {
    if (!srcW || !srcH) throw new Error('Image has invalid dimensions.');
    const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(source, 0, 0, width, height);

    const hasAlpha = canKeepPng && canvasHasTransparency(ctx, width, height);
    let mimeType = 'image/jpeg';
    let dataUrl = '';

    if (hasAlpha) {
      mimeType = 'image/png';
      dataUrl = canvas.toDataURL('image/png');
    } else if (canKeepPng && file.size <= 160 * 1024 && scale === 1) {
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= 260 * 1024) {
        mimeType = 'image/png';
        dataUrl = pngUrl;
      }
    }

    if (!dataUrl) {
      mimeType = 'image/jpeg';
      dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    }

    if (!/^data:image\/(jpeg|png);base64,/.test(dataUrl)) {
      throw new Error('Generated image data URL failed validation.');
    }

    return {
      id: makeAttachmentId(),
      kind: 'image',
      name,
      size: file.size,
      width,
      height,
      mimeType,
      dataUrl,
    };
  };

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    try {
      return drawFromSource(bitmap, bitmap.width, bitmap.height);
    } finally {
      if (typeof bitmap.close === 'function') bitmap.close();
    }
  }

  // Fallback for browsers without createImageBitmap(Blob).
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });
    return drawFromSource(img, img.naturalWidth || img.width, img.naturalHeight || img.height);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Reads user-attached text/code files (<= 200 KB) and resizes images (<= 1024 px).
 * Never crashes the batch on oversized or unsupported files; reports structured `skipped` warnings.
 *
 * @param {FileList | File[]} fileList
 * @returns {Promise<{ files: Array<object>, skipped: Array<{ name: string, size: number, reason: string }> }>}
 */
export async function readAttachedFiles(fileList) {
  const files = [];
  const skipped = [];
  if (!fileList) return { files, skipped };

  const list = Array.from(fileList);
  for (const file of list) {
    if (!file) continue;
    const name = sanitizeFilename(file.name);
    const size = Number(file.size) || 0;
    const ext = getFileExt(name);

    if (ALLOWED_TEXT_EXTS.includes(ext)) {
      if (size > MAX_TEXT_FILE_BYTES) {
        skipped.push({
          name,
          size,
          reason: `Exceeds the ${Math.round(MAX_TEXT_FILE_BYTES / 1024)} KB text file limit.`,
        });
        continue;
      }
      try {
        const rawText =
          typeof file.text === 'function'
            ? await file.text()
            : await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result ?? ''));
                reader.onerror = () => reject(reader.error || new Error('Failed to read file.'));
                reader.readAsText(file, 'utf-8');
              });
        const text = stripNulls(rawText);
        if (utf8ByteLength(text) > MAX_TEXT_FILE_BYTES) {
          skipped.push({
            name,
            size,
            reason: `Exceeds the ${Math.round(MAX_TEXT_FILE_BYTES / 1024)} KB UTF-8 limit.`,
          });
          continue;
        }
        files.push({
          id: makeAttachmentId(),
          kind: 'text',
          name,
          size,
          text,
        });
      } catch (err) {
        skipped.push({
          name,
          size,
          reason: err?.message ? String(err.message) : 'Unable to read text file.',
        });
      }
      continue;
    }

    if (ALLOWED_IMAGE_EXTS.includes(ext)) {
      if (size > MAX_IMAGE_INPUT_BYTES) {
        skipped.push({
          name,
          size,
          reason: `Image exceeds the ${Math.round(MAX_IMAGE_INPUT_BYTES / (1024 * 1024))} MB input limit.`,
        });
        continue;
      }
      try {
        const imageObj = await readImageFileResized(file, name);
        files.push(imageObj);
      } catch (err) {
        skipped.push({
          name,
          size,
          reason: err?.message ? String(err.message) : 'Unable to process image file.',
        });
      }
      continue;
    }

    skipped.push({
      name,
      size,
      reason: 'Unsupported file type. Allowed: .txt, .md, .csv, .json, .js, .ts, .py, .html, .css, .xml, .png, .jpg, .jpeg, .webp.',
    });
  }

  return { files, skipped };
}

/**
 * Encodes a sanitized chat thread into a URL-safe base64url string (strict 24 KB UTF-8 cap).
 *
 * @param {object} thread
 * @returns {string}
 */
export function encodeSharePayload(thread) {
  const safeTitleRaw = typeof thread?.title === 'string' ? stripNulls(thread.title).trim() : '';
  let title = truncateToUtf8Bytes(safeTitleRaw || 'Shared Freedom AI Thread', 240, '…');

  const rawMsgs = Array.isArray(thread?.messages) ? thread.messages : [];
  const messages = [];
  for (const m of rawMsgs) {
    if (!isPlainObject(m)) continue;
    if (!ALLOWED_ROLES.has(m.role)) continue;
    messages.push({
      role: m.role,
      content: typeof m.content === 'string' ? stripNulls(m.content) : '',
      metaText: typeof m.metaText === 'string' ? stripNulls(m.metaText) : '',
    });
  }

  const measure = (obj) => utf8Encoder.encode(JSON.stringify(obj));

  let truncated = false;
  let candidate = { title, messages };
  let bytes = measure(candidate);

  if (bytes.byteLength > MAX_SHARE_BYTES) {
    truncated = true;
    candidate = { title, messages: [...messages], truncated: true };

    // Drop oldest messages first while trying to keep the latest message pair intact.
    while (candidate.messages.length > 1 && measure(candidate).byteLength > MAX_SHARE_BYTES) {
      candidate.messages.shift();
    }

    // If still oversized (e.g. a single huge message), shrink metaText then content safely.
    if (measure(candidate).byteLength > MAX_SHARE_BYTES && candidate.messages.length === 1) {
      const only = { ...candidate.messages[0] };
      if (utf8ByteLength(only.metaText) > 200) {
        only.metaText = truncateToUtf8Bytes(only.metaText, 200, '…');
      }
      candidate.messages = [only];
      bytes = measure(candidate);

      if (bytes.byteLength > MAX_SHARE_BYTES) {
        const overhead = measure({ ...candidate, messages: [{ ...only, content: '' }] }).byteLength;
        // Reserve modest slack for JSON escaping of quotes/backslashes/newlines.
        const maxRaw = Math.max(64, Math.floor((MAX_SHARE_BYTES - overhead) * 0.8));
        only.content = truncateToUtf8Bytes(only.content, maxRaw);
        candidate.messages = [only];

        while (only.content.length > 0 && measure(candidate).byteLength > MAX_SHARE_BYTES) {
          const nextMax = Math.max(0, Math.floor(utf8ByteLength(only.content) * 0.8));
          only.content = truncateToUtf8Bytes(only.content, nextMax);
          candidate.messages = [only];
        }
      }
    }

    // Final safety guard if title itself somehow pushed over limit.
    if (measure(candidate).byteLength > MAX_SHARE_BYTES) {
      candidate.title = truncateToUtf8Bytes(candidate.title, 80, '…');
    }
    bytes = measure(candidate);
  }

  if (bytes.byteLength > MAX_SHARE_BYTES) {
    candidate = { title: 'Shared Freedom AI Thread', messages: [], truncated: true };
    bytes = measure(candidate);
  }

  return bytesToBase64Url(bytes);
}

/**
 * Safely decodes `#share=<base64url>` with strict length, UTF-8, JSON, and schema validation.
 * Zero HTML execution; returns plain validated strings only.
 *
 * @param {string} hashStr
 * @returns {{ ok: boolean, payload: { title: string, messages: Array<{ role: string, content: string, metaText: string }>, truncated: boolean } | null, error: string | null }}
 */
export function decodeShareHash(hashStr) {
  if (typeof hashStr !== 'string') {
    return { ok: false, payload: null, error: 'Share hash must be a string.' };
  }
  if (hashStr.length > MAX_SHARE_HASH_CHARS) {
    return { ok: false, payload: null, error: 'Share link exceeds the maximum allowed length.' };
  }

  const trimmed = hashStr.trim();
  const match = trimmed.match(/^(?:#?share=)([A-Za-z0-9\-_]+)$/);
  if (!match) {
    return { ok: false, payload: null, error: 'Invalid or missing #share= payload.' };
  }

  let bytes;
  try {
    bytes = base64UrlToBytes(match[1]);
  } catch (err) {
    return { ok: false, payload: null, error: `Invalid base64url encoding: ${err.message}` };
  }

  if (bytes.byteLength > MAX_SHARE_BYTES) {
    return { ok: false, payload: null, error: 'Decoded share payload exceeds the 24 KB limit.' };
  }

  let jsonText;
  try {
    jsonText = utf8DecoderStrict.decode(bytes);
  } catch {
    return { ok: false, payload: null, error: 'Share payload contains invalid UTF-8 bytes.' };
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, payload: null, error: 'Share payload is not valid JSON.' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, payload: null, error: 'Share payload must be a JSON object.' };
  }

  if (!Array.isArray(parsed.messages)) {
    return { ok: false, payload: null, error: 'Share payload messages must be an array.' };
  }

  const title =
    typeof parsed.title === 'string'
      ? truncateToUtf8Bytes(stripNulls(parsed.title).trim(), 240, '…') || 'Shared Freedom AI Thread'
      : 'Shared Freedom AI Thread';

  const messages = [];
  for (const item of parsed.messages) {
    if (!isPlainObject(item)) {
      return { ok: false, payload: null, error: 'Each shared message must be an object.' };
    }
    if (!ALLOWED_ROLES.has(item.role)) {
      return { ok: false, payload: null, error: 'Shared message role must be "user" or "assistant".' };
    }
    messages.push({
      role: item.role,
      content: typeof item.content === 'string' ? stripNulls(item.content) : '',
      metaText: typeof item.metaText === 'string' ? stripNulls(item.metaText) : '',
    });
  }

  return {
    ok: true,
    payload: {
      title,
      messages,
      truncated: parsed.truncated === true,
    },
    error: null,
  };
}

/**
 * Exports a conversation thread to a clean, portable Markdown transcript.
 *
 * @param {object} thread
 * @returns {string}
 */
export function exportThreadMarkdown(thread) {
  const title =
    typeof thread?.title === 'string' && thread.title.trim()
      ? stripNulls(thread.title).trim()
      : 'Freedom AI Conversation';

  const tsVal = Number(thread?.updatedAt || thread?.createdAt);
  const stamp = Number.isFinite(tsVal) && tsVal > 0 ? new Date(tsVal).toISOString() : new Date().toISOString();
  const messages = Array.isArray(thread?.messages) ? thread.messages : [];

  const lines = [
    `# ${title}`,
    '',
    `- **Exported:** ${stamp}`,
    `- **Messages:** ${messages.length}`,
  ];

  if (typeof thread?.modelId === 'string' && thread.modelId.trim()) {
    lines.push(`- **Model:** ${stripNulls(thread.modelId).trim()}`);
  }

  lines.push('', '---', '');

  if (!messages.length) {
    lines.push('_No messages recorded in this thread._', '');
  } else {
    messages.forEach((msg, idx) => {
      if (!isPlainObject(msg)) return;
      const roleLabel = msg.role === 'user' ? 'You' : msg.role === 'assistant' ? 'Assistant' : 'Note';
      lines.push(`### ${roleLabel}`);
      if (typeof msg.metaText === 'string' && msg.metaText.trim()) {
        lines.push(`_${stripNulls(msg.metaText).trim()}_`);
      }
      if (Array.isArray(msg.attachments) && msg.attachments.length > 0) {
        const names = msg.attachments
          .filter((a) => a && typeof a.name === 'string')
          .map((a) => `\`${sanitizeFilename(a.name)}\``);
        if (names.length) {
          lines.push(`Attachments: ${names.join(', ')}`);
        }
      }
      lines.push('');
      lines.push(typeof msg.content === 'string' ? stripNulls(msg.content) : '');
      if (idx < messages.length - 1) {
        lines.push('', '---', '');
      } else {
        lines.push('');
      }
    });
  }

  lines.push('---', '_Exported locally from Freedom AI._', '');
  return lines.join('\n');
}

function stripMarkdownForSpeech(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>|]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Browser-safe Dictation (SpeechRecognition) & Read-Aloud TTS (speechSynthesis) wrapper.
 */
export class VoiceController {
  constructor() {
    this._RecognitionCtor =
      typeof window !== 'undefined'
        ? window.SpeechRecognition || window.webkitSpeechRecognition || null
        : null;
    this.isDictationSupported = Boolean(this._RecognitionCtor);
    this.isSpeechSupported =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof window.SpeechSynthesisUtterance === 'function';

    this._recognition = null;
    this._isListening = false;
  }

  startDictation({ onInterim, onFinal, onError, onEnd, lang = 'en-US' } = {}) {
    if (!this.isDictationSupported) {
      if (typeof onError === 'function') {
        onError(new Error('Voice dictation is not supported in this browser.'));
      }
      if (typeof onEnd === 'function') onEnd();
      return false;
    }

    this.stopDictation();

    try {
      const rec = new this._RecognitionCtor();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = lang;

      rec.onresult = (event) => {
        let interim = '';
        let finalText = '';
        const results = event?.results || [];
        for (let i = event.resultIndex || 0; i < results.length; i++) {
          const item = results[i];
          const transcript = item?.[0]?.transcript || '';
          if (item?.isFinal) finalText += transcript;
          else interim += transcript;
        }
        if (interim && typeof onInterim === 'function') onInterim(interim.trim());
        if (finalText && typeof onFinal === 'function') onFinal(finalText.trim());
      };

      rec.onerror = (event) => {
        this._isListening = false;
        if (typeof onError === 'function') {
          onError(new Error(event?.error ? `Dictation error: ${event.error}` : 'Dictation error.'));
        }
      };

      rec.onend = () => {
        this._isListening = false;
        this._recognition = null;
        if (typeof onEnd === 'function') onEnd();
      };

      this._recognition = rec;
      this._isListening = true;
      rec.start();
      return true;
    } catch (err) {
      this._isListening = false;
      this._recognition = null;
      if (typeof onError === 'function') onError(err);
      if (typeof onEnd === 'function') onEnd();
      return false;
    }
  }

  stopDictation() {
    if (this._recognition) {
      try {
        this._recognition.stop();
      } catch {
        // Ignore stop errors if recognition already ended.
      }
      this._recognition = null;
    }
    this._isListening = false;
  }

  isListening() {
    return this._isListening;
  }

  speak(text, { onStart, onEnd, onError, rate = 1, pitch = 1, lang = 'en-US' } = {}) {
    if (!this.isSpeechSupported) {
      if (typeof onEnd === 'function') onEnd();
      return false;
    }

    const spoken = stripMarkdownForSpeech(text);
    if (!spoken) {
      if (typeof onEnd === 'function') onEnd();
      return false;
    }

    this.stopSpeaking();

    try {
      const utter = new window.SpeechSynthesisUtterance(spoken);
      utter.lang = lang;
      utter.rate = Math.max(0.5, Math.min(2, Number(rate) || 1));
      utter.pitch = Math.max(0.5, Math.min(2, Number(pitch) || 1));
      if (typeof onStart === 'function') utter.onstart = () => onStart();
      if (typeof onEnd === 'function') utter.onend = () => onEnd();
      if (typeof onError === 'function') utter.onerror = (e) => onError(e);
      window.speechSynthesis.speak(utter);
      return true;
    } catch (err) {
      if (typeof onError === 'function') onError(err);
      if (typeof onEnd === 'function') onEnd();
      return false;
    }
  }

  stopSpeaking() {
    if (!this.isSpeechSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speechSynthesis cancellation errors.
    }
  }

  isSpeaking() {
    if (!this.isSpeechSupported) return false;
    try {
      return Boolean(window.speechSynthesis.speaking);
    } catch {
      return false;
    }
  }
}

// ============================================================================
// Local-First Sovereignty Backup & Restore (Versioned JSON Envelope)
// ============================================================================

export const BACKUP_FORMAT = 'freedom-ai-backup';
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024; // 10 MB strict cap

const MAX_BACKUP_THREADS = 5000;
const MAX_BACKUP_WORKSPACE_FILES = 500;
const MAX_BACKUP_MEMORIES = 50;
const MAX_BACKUP_MEMORY_TEXT_CHARS = 240;
const MAX_BACKUP_FOLDER_CHARS = 32;
const MAX_BACKUP_JSON_DEPTH = 32;
const FORBIDDEN_BACKUP_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ALLOWED_BACKUP_TEXT_SIZES = new Set(['normal', 'large', 'xlarge']);
const SAFE_BACKUP_PATH_SEGMENT_RE = /^[A-Za-z0-9._-]+$/;

function validateSafeBackupPath(rawPath) {
  if (typeof rawPath !== 'string') return null;
  if (!rawPath || rawPath.length > 200) return null;
  if (rawPath !== rawPath.trim()) return null;
  if (/[\u0000-\u001f\u007f]/.test(rawPath)) return null;
  if (rawPath.includes('\\')) return null;
  if (rawPath.startsWith('/') || rawPath.startsWith('~') || rawPath.endsWith('/')) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawPath)) return null;
  if (rawPath.includes('..')) return null;

  const segments = rawPath.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') return null;
    if (FORBIDDEN_BACKUP_KEYS.has(seg)) return null;
    if (!SAFE_BACKUP_PATH_SEGMENT_RE.test(seg)) return null;
  }
  return segments.join('/');
}

function inspectParsedTreeSafety(root) {
  const stack = [{ node: root, depth: 0 }];
  while (stack.length > 0) {
    const { node, depth } = stack.pop();
    if (depth > MAX_BACKUP_JSON_DEPTH) {
      return { ok: false, error: 'Backup JSON exceeds maximum nesting depth.' };
    }
    if (node === null || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        if (node[i] !== null && typeof node[i] === 'object') {
          stack.push({ node: node[i], depth: depth + 1 });
        }
      }
      continue;
    }
    const keys = Object.getOwnPropertyNames(node);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (FORBIDDEN_BACKUP_KEYS.has(k)) {
        return { ok: false, error: `Backup contains forbidden key "${k}".` };
      }
      const val = node[k];
      if (val !== null && typeof val === 'object') {
        stack.push({ node: val, depth: depth + 1 });
      }
    }
  }
  return { ok: true, error: null };
}

function sanitizeJsonClone(val, depth = 0) {
  if (depth > MAX_BACKUP_JSON_DEPTH) return null;
  if (val === null) return null;
  const t = typeof val;
  if (t === 'string') return stripNulls(val);
  if (t === 'boolean') return val;
  if (t === 'number') return Number.isFinite(val) ? val : null;
  if (Array.isArray(val)) {
    const out = [];
    for (let i = 0; i < val.length; i++) {
      const v = val[i];
      if (v === undefined || typeof v === 'function' || typeof v === 'symbol') continue;
      out.push(sanitizeJsonClone(v, depth + 1));
    }
    return out;
  }
  if (isPlainObject(val)) {
    const out = {};
    for (const k of Object.keys(val)) {
      if (FORBIDDEN_BACKUP_KEYS.has(k)) continue;
      const v = val[k];
      if (v === undefined || typeof v === 'function' || typeof v === 'symbol') continue;
      out[k] = sanitizeJsonClone(v, depth + 1);
    }
    return out;
  }
  return null;
}

function sliceSafeUtf16(str, maxChars) {
  if (str.length <= maxChars) return str;
  let end = maxChars;
  if (end > 0) {
    const code = str.charCodeAt(end - 1);
    if (code >= 0xd800 && code <= 0xdbff) end -= 1;
  }
  return str.slice(0, end);
}

function sanitizeBackupMemoryText(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return sliceSafeUtf16(cleaned, MAX_BACKUP_MEMORY_TEXT_CHARS).trim();
}

function sanitizeBackupFolder(rawFolder) {
  if (typeof rawFolder !== 'string') return '';
  const cleaned = stripNulls(rawFolder).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!cleaned) return '';
  if (/[<>]/.test(cleaned)) return 'general';
  const slug = cleaned
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]+/g, '')
    .slice(0, MAX_BACKUP_FOLDER_CHARS);
  if (!slug || FORBIDDEN_BACKUP_KEYS.has(slug)) return 'general';
  return slug;
}

function sanitizeBackupMemories(rawMemories) {
  if (!Array.isArray(rawMemories)) return [];
  const out = [];
  const now = Date.now();
  for (let i = 0; i < rawMemories.length && out.length < MAX_BACKUP_MEMORIES; i++) {
    const item = rawMemories[i];
    if (!isPlainObject(item)) continue;
    const ownKeys = Object.getOwnPropertyNames(item);
    if (ownKeys.some((k) => FORBIDDEN_BACKUP_KEYS.has(k))) continue;

    const text = sanitizeBackupMemoryText(item.text);
    if (!text) continue;

    const rawId =
      typeof item.id === 'string'
        ? stripNulls(item.id).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80)
        : '';
    const id =
      rawId && !FORBIDDEN_BACKUP_KEYS.has(rawId)
        ? rawId
        : `mem_backup_${now}_${out.length + 1}`;

    const tsNum = Number(item.createdAt);
    const createdAt = Number.isFinite(tsNum) && tsNum > 0 ? Math.floor(tsNum) : now;

    out.push({ id, text, createdAt });
  }
  return out;
}

export function sanitizeBackupSavedAnswers(rawSavedAnswers) {
  if (!Array.isArray(rawSavedAnswers)) return [];
  const out = [];
  for (let i = 0; i < rawSavedAnswers.length && out.length < MAX_SAVED_ANSWERS; i++) {
    const item = rawSavedAnswers[i];
    if (!isPlainObject(item)) continue;
    const ownKeys = Object.getOwnPropertyNames(item);
    if (ownKeys.some((k) => FORBIDDEN_BACKUP_KEYS.has(k))) continue;

    const clean = normalizeSavedAnswer(item);
    if (!clean) continue;
    out.push(clean);
  }
  return out;
}

export function sanitizeBackupSavedPrompts(rawSavedPrompts) {
  if (!Array.isArray(rawSavedPrompts)) return [];
  const out = [];
  for (let i = 0; i < rawSavedPrompts.length && out.length < MAX_SAVED_PROMPTS; i++) {
    const item = rawSavedPrompts[i];
    if (!isPlainObject(item)) continue;
    const ownKeys = Object.getOwnPropertyNames(item);
    if (ownKeys.some((k) => FORBIDDEN_BACKUP_KEYS.has(k))) continue;

    const clean = normalizeSavedPrompt(item);
    if (!clean) continue;
    out.push(clean);
  }
  return out;
}

function sanitizeBackupSettings(rawSettings, { includeKeys = false } = {}) {
  const cloned = isPlainObject(rawSettings) ? sanitizeJsonClone(rawSettings) : {};
  const keepKeys = includeKeys === true;

  if (isPlainObject(cloned.apiKeys)) {
    const nextKeys = {};
    for (const k of Object.keys(cloned.apiKeys)) {
      if (FORBIDDEN_BACKUP_KEYS.has(k)) continue;
      const v = cloned.apiKeys[k];
      nextKeys[k] = keepKeys && typeof v === 'string' ? stripNulls(v) : '';
    }
    cloned.apiKeys = nextKeys;
  }

  if (isPlainObject(cloned.customProvider)) {
    const cp = cloned.customProvider;
    cloned.customProvider = {
      ...cp,
      baseUrl: typeof cp.baseUrl === 'string' ? stripNulls(cp.baseUrl) : '',
      modelId: typeof cp.modelId === 'string' ? stripNulls(cp.modelId) : '',
      apiKey: keepKeys && typeof cp.apiKey === 'string' ? stripNulls(cp.apiKey) : '',
    };
  }

  if (cloned.textSize !== undefined) {
    cloned.textSize =
      typeof cloned.textSize === 'string' && ALLOWED_BACKUP_TEXT_SIZES.has(cloned.textSize)
        ? cloned.textSize
        : 'normal';
  }

  if (cloned.memoryEnabled !== undefined) {
    cloned.memoryEnabled = Boolean(cloned.memoryEnabled);
  }

  if (
    isPlainObject(rawSettings) &&
    Object.prototype.hasOwnProperty.call(rawSettings, 'memories') &&
    rawSettings.memories !== undefined
  ) {
    cloned.memories = sanitizeBackupMemories(rawSettings.memories);
  }

  if (
    isPlainObject(rawSettings) &&
    Object.prototype.hasOwnProperty.call(rawSettings, 'savedAnswers') &&
    rawSettings.savedAnswers !== undefined
  ) {
    cloned.savedAnswers = sanitizeBackupSavedAnswers(rawSettings.savedAnswers);
  }

  if (
    isPlainObject(rawSettings) &&
    Object.prototype.hasOwnProperty.call(rawSettings, 'savedPrompts') &&
    rawSettings.savedPrompts !== undefined
  ) {
    cloned.savedPrompts = sanitizeBackupSavedPrompts(rawSettings.savedPrompts);
  }

  return cloned;
}

function sanitizeSafeSourceUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = stripNulls(url).trim();
  if (!/^https?:\/\//i.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? trimmed : '';
  } catch {
    return '';
  }
}

function sanitizeBackupAttachment(att) {
  if (!isPlainObject(att)) return null;
  const kind = att.kind === 'image' ? 'image' : att.kind === 'text' ? 'text' : null;
  if (!kind) return null;
  const name = sanitizeFilename(att.name);
  const size = Math.max(0, Math.floor(Number(att.size) || 0));
  const id = typeof att.id === 'string' && att.id.trim() ? stripNulls(att.id).slice(0, 80) : makeAttachmentId();
  if (kind === 'text') {
    return {
      id,
      kind: 'text',
      name,
      size,
      text: typeof att.text === 'string' ? stripNulls(att.text) : '',
    };
  }
  const dataUrl = typeof att.dataUrl === 'string' ? att.dataUrl.trim() : '';
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
    return null;
  }
  return {
    id,
    kind: 'image',
    name,
    size,
    width: Math.max(1, Math.min(4096, Math.floor(Number(att.width) || 1))),
    height: Math.max(1, Math.min(4096, Math.floor(Number(att.height) || 1))),
    mimeType: att.mimeType === 'image/png' ? 'image/png' : att.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg',
    dataUrl,
  };
}

function sanitizeBackupMessage(rawMsg, strict) {
  if (!isPlainObject(rawMsg)) {
    return strict ? { ok: false, error: 'Each thread message must be an object.' } : { ok: true, value: null };
  }
  if (!ALLOWED_ROLES.has(rawMsg.role)) {
    return strict
      ? { ok: false, error: 'Message role must be "user" or "assistant".' }
      : { ok: true, value: null };
  }
  if (strict && rawMsg.content !== undefined && typeof rawMsg.content !== 'string') {
    return { ok: false, error: 'Message content must be a string.' };
  }
  if (strict && rawMsg.metaText !== undefined && typeof rawMsg.metaText !== 'string') {
    return { ok: false, error: 'Message metaText must be a string.' };
  }

  const msg = {
    role: rawMsg.role,
    content: typeof rawMsg.content === 'string' ? stripNulls(rawMsg.content) : '',
    metaText: typeof rawMsg.metaText === 'string' ? stripNulls(rawMsg.metaText) : '',
  };

  const tsNum = Number(rawMsg.ts);
  if (Number.isFinite(tsNum) && tsNum > 0) {
    msg.ts = Math.floor(tsNum);
  }

  if (Array.isArray(rawMsg.sources) && rawMsg.sources.length > 0) {
    const safeSources = [];
    for (const src of rawMsg.sources.slice(0, 20)) {
      if (!isPlainObject(src)) continue;
      const safeUrl = sanitizeSafeSourceUrl(src.url);
      if (!safeUrl) continue;
      safeSources.push({
        title: typeof src.title === 'string' ? stripNulls(src.title).slice(0, 240) : safeUrl,
        url: safeUrl,
        snippet: typeof src.snippet === 'string' ? stripNulls(src.snippet).slice(0, 600) : '',
      });
    }
    if (safeSources.length > 0) msg.sources = safeSources;
  }

  if (Array.isArray(rawMsg.attachments) && rawMsg.attachments.length > 0) {
    const safeAtts = [];
    for (const att of rawMsg.attachments.slice(0, 20)) {
      const cleanAtt = sanitizeBackupAttachment(att);
      if (cleanAtt) safeAtts.push(cleanAtt);
    }
    if (safeAtts.length > 0) msg.attachments = safeAtts;
  }

  if (Array.isArray(rawMsg.skillsUsed) && rawMsg.skillsUsed.length > 0) {
    const safeSkills = [];
    for (let i = 0; i < rawMsg.skillsUsed.length && safeSkills.length < 8; i++) {
      const item = rawMsg.skillsUsed[i];
      if (typeof item !== 'string') continue;
      const cleanSkill = sliceSafeUtf16(
        stripNulls(item).replace(/[\u0000-\u001f\u007f]/g, '').trim(),
        64
      ).trim();
      if (!cleanSkill || FORBIDDEN_BACKUP_KEYS.has(cleanSkill)) continue;
      safeSkills.push(cleanSkill);
    }
    if (safeSkills.length > 0) msg.skillsUsed = safeSkills;
  }

  if (isPlainObject(rawMsg.appArtifact)) {
    const art = rawMsg.appArtifact;
    const ownKeys = Object.getOwnPropertyNames(art);
    const hasForbidden = ownKeys.some((k) => FORBIDDEN_BACKUP_KEYS.has(k));
    if (!hasForbidden && typeof art.html === 'string') {
      const html = sliceSafeUtf16(stripNulls(art.html), 65536);
      if (html.trim()) {
        const rawArtId =
          typeof art.id === 'string'
            ? sliceSafeUtf16(stripNulls(art.id).replace(/[\u0000-\u001f\u007f]/g, '').trim(), 120).trim()
            : '';
        const id = rawArtId && !FORBIDDEN_BACKUP_KEYS.has(rawArtId) ? rawArtId : `app_${Date.now()}`;

        const rawArtTitle =
          typeof art.title === 'string'
            ? sliceSafeUtf16(stripNulls(art.title).replace(/[\u0000-\u001f\u007f]/g, '').trim(), 120).trim()
            : '';
        const title = rawArtTitle || 'Interactive App';

        const rawSkillId =
          typeof art.skillId === 'string'
            ? sliceSafeUtf16(stripNulls(art.skillId).replace(/[\u0000-\u001f\u007f]/g, '').trim(), 64).trim()
            : '';
        const skillId = rawSkillId && !FORBIDDEN_BACKUP_KEYS.has(rawSkillId) ? rawSkillId : '';

        const rawTemplateId =
          typeof art.templateId === 'string'
            ? sliceSafeUtf16(stripNulls(art.templateId).replace(/[\u0000-\u001f\u007f]/g, '').trim(), 64).trim()
            : '';
        const templateId =
          rawTemplateId && !FORBIDDEN_BACKUP_KEYS.has(rawTemplateId) ? rawTemplateId : '';

        const passedNum = Number(art.passedTests);
        const passedTests = Number.isFinite(passedNum) && passedNum > 0 ? Math.floor(passedNum) : 0;

        const totalNum = Number(art.totalTests);
        const totalTests = Number.isFinite(totalNum) && totalNum > 0 ? Math.floor(totalNum) : 0;

        const rawHeight = art.height;
        const heightNum =
          rawHeight === null || rawHeight === undefined || rawHeight === ''
            ? NaN
            : Number(rawHeight);
        const height = Number.isFinite(heightNum)
          ? Math.max(260, Math.min(720, Math.round(heightNum)))
          : 460;

        msg.appArtifact = {
          id,
          title,
          skillId,
          templateId,
          html,
          passedTests,
          totalTests,
          height,
        };
      }
    }
  }

  return { ok: true, value: msg };
}

function sanitizeBackupThread(rawThread, index, strict) {
  if (!isPlainObject(rawThread)) {
    return strict ? { ok: false, error: 'Each thread entry must be an object.' } : { ok: true, value: null };
  }

  const rawId = typeof rawThread.id === 'string'
    ? stripNulls(rawThread.id).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120)
    : '';
  if (strict && !rawId) {
    return { ok: false, error: `Thread at index ${index} is missing a valid string id.` };
  }
  const id = rawId || `t_backup_${Date.now()}_${index + 1}`;

  if (strict && rawThread.title !== undefined && typeof rawThread.title !== 'string') {
    return { ok: false, error: `Thread "${id}" title must be a string.` };
  }
  const rawTitle = typeof rawThread.title === 'string'
    ? stripNulls(rawThread.title).replace(/[\u0000-\u001f\u007f]/g, '').trim()
    : '';
  const title = truncateToUtf8Bytes(rawTitle || 'Untitled Conversation', 240, '…');

  if (strict && !Array.isArray(rawThread.messages)) {
    return { ok: false, error: `Thread "${id}" must contain a messages array.` };
  }
  const rawMsgs = Array.isArray(rawThread.messages) ? rawThread.messages : [];
  const messages = [];
  for (const m of rawMsgs) {
    const res = sanitizeBackupMessage(m, strict);
    if (!res.ok) return res;
    if (res.value) messages.push(res.value);
  }

  const now = Date.now();
  const createdNum = Number(rawThread.createdAt);
  const updatedNum = Number(rawThread.updatedAt);
  const createdAt = Number.isFinite(createdNum) && createdNum > 0 ? Math.floor(createdNum) : now;
  const updatedAt = Number.isFinite(updatedNum) && updatedNum > 0 ? Math.floor(updatedNum) : createdAt;

  if (strict && rawThread.folder !== undefined && rawThread.folder !== null && typeof rawThread.folder !== 'string') {
    return { ok: false, error: `Thread "${id}" folder must be a string.` };
  }

  const cleanThread = {
    id,
    title,
    pinned: Boolean(rawThread.pinned),
    createdAt,
    updatedAt,
    messages,
  };
  if (typeof rawThread.modelId === 'string' && rawThread.modelId.trim()) {
    cleanThread.modelId = stripNulls(rawThread.modelId).trim().slice(0, 120);
  }
  if (typeof rawThread.folder === 'string') {
    const safeFolder = sanitizeBackupFolder(rawThread.folder);
    if (safeFolder) {
      cleanThread.folder = safeFolder;
    }
  }

  return { ok: true, value: cleanThread };
}

/**
 * Builds a versioned local-first JSON backup envelope for Freedom AI.
 *
 * SECURITY DEFAULT: Unless `includeKeys === true`, every secret inside
 * `settings.apiKeys` and `settings.customProvider.apiKey` is stripped/blanked
 * without mutating the caller's objects.
 *
 * @param {object} [opts]
 * @param {Array<object>} [opts.threads]
 * @param {object} [opts.settings]
 * @param {Record<string, string> | null} [opts.workspaceFiles]
 * @param {object | null} [opts.arenaStats]
 * @param {boolean} [opts.includeKeys]
 * @returns {object}
 */
export function buildLocalBackupPayload({
  threads = [],
  settings = {},
  workspaceFiles = null,
  arenaStats = null,
  includeKeys = false,
} = {}) {
  const keysIncluded = includeKeys === true;

  const safeThreads = [];
  if (Array.isArray(threads)) {
    for (let i = 0; i < threads.length && i < MAX_BACKUP_THREADS; i++) {
      const res = sanitizeBackupThread(threads[i], i, false);
      if (res.ok && res.value) safeThreads.push(res.value);
    }
  }

  const sanitizedSettings = sanitizeBackupSettings(settings, { includeKeys: keysIncluded });

  let sanitizedWorkspaceFiles = null;
  if (isPlainObject(workspaceFiles)) {
    const cleanFiles = {};
    let count = 0;
    for (const [rawPath, content] of Object.entries(workspaceFiles)) {
      if (count >= MAX_BACKUP_WORKSPACE_FILES) break;
      const safePath = validateSafeBackupPath(rawPath);
      if (!safePath || typeof content !== 'string') continue;
      cleanFiles[safePath] = stripNulls(content);
      count += 1;
    }
    sanitizedWorkspaceFiles = cleanFiles;
  }

  const sanitizedArenaStats = isPlainObject(arenaStats) ? sanitizeJsonClone(arenaStats) : null;

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    keysIncluded,
    threads: safeThreads,
    settings: sanitizedSettings,
    workspaceFiles: sanitizedWorkspaceFiles,
    arenaStats: sanitizedArenaStats,
  };
}

/**
 * Strictly parses and validates a Freedom AI local backup JSON string.
 * Enforces a 10 MB UTF-8 size cap, rejects prototype-pollution keys
 * (`__proto__`, `constructor`, `prototype`), validates thread/message schemas,
 * and validates all `workspaceFiles` paths as safe relative POSIX paths.
 *
 * @param {string} rawJsonText
 * @returns {{ ok: boolean, backup: object | null, summary: { threadCount: number, memoryCount: number, savedAnswerCount: number, savedPromptCount: number, hasWorkspace: boolean, hasArena: boolean } | null, error: string | null }}
 */
export function parseAndValidateBackup(rawJsonText) {
  if (typeof rawJsonText !== 'string') {
    return { ok: false, backup: null, summary: null, error: 'Backup payload must be a JSON string.' };
  }
  if (!rawJsonText.trim()) {
    return { ok: false, backup: null, summary: null, error: 'Backup file is empty.' };
  }
  if (rawJsonText.length > MAX_BACKUP_BYTES || utf8ByteLength(rawJsonText) > MAX_BACKUP_BYTES) {
    return { ok: false, backup: null, summary: null, error: 'Backup exceeds the 10 MB size limit.' };
  }

  let parsed;
  let forbiddenKeyFound = null;
  try {
    parsed = JSON.parse(rawJsonText, (key, value) => {
      if (FORBIDDEN_BACKUP_KEYS.has(key)) {
        forbiddenKeyFound = key;
        throw new Error(`Forbidden key "${key}"`);
      }
      return value;
    });
  } catch {
    if (forbiddenKeyFound) {
      return {
        ok: false,
        backup: null,
        summary: null,
        error: `Backup rejected: forbidden property "${forbiddenKeyFound}" detected.`,
      };
    }
    return { ok: false, backup: null, summary: null, error: 'Backup file is not valid JSON.' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, backup: null, summary: null, error: 'Backup root must be a JSON object.' };
  }

  const treeCheck = inspectParsedTreeSafety(parsed);
  if (!treeCheck.ok) {
    return { ok: false, backup: null, summary: null, error: treeCheck.error };
  }

  if (parsed.format !== BACKUP_FORMAT) {
    return {
      ok: false,
      backup: null,
      summary: null,
      error: `Unsupported backup format (expected "${BACKUP_FORMAT}").`,
    };
  }

  if (parsed.version !== BACKUP_VERSION) {
    return {
      ok: false,
      backup: null,
      summary: null,
      error: `Unsupported backup version (expected ${BACKUP_VERSION}).`,
    };
  }

  if (!Array.isArray(parsed.threads)) {
    return { ok: false, backup: null, summary: null, error: 'Backup threads must be an array.' };
  }
  if (parsed.threads.length > MAX_BACKUP_THREADS) {
    return {
      ok: false,
      backup: null,
      summary: null,
      error: `Backup exceeds the maximum of ${MAX_BACKUP_THREADS} threads.`,
    };
  }

  const threads = [];
  for (let i = 0; i < parsed.threads.length; i++) {
    const res = sanitizeBackupThread(parsed.threads[i], i, true);
    if (!res.ok) {
      return { ok: false, backup: null, summary: null, error: res.error };
    }
    threads.push(res.value);
  }

  if (parsed.settings !== undefined && parsed.settings !== null && !isPlainObject(parsed.settings)) {
    return { ok: false, backup: null, summary: null, error: 'Backup settings must be an object.' };
  }
  const keysIncluded = parsed.keysIncluded === true;
  const settings = sanitizeBackupSettings(parsed.settings || {}, { includeKeys: keysIncluded });

  let workspaceFiles = null;
  if (parsed.workspaceFiles !== undefined && parsed.workspaceFiles !== null) {
    if (!isPlainObject(parsed.workspaceFiles)) {
      return { ok: false, backup: null, summary: null, error: 'Backup workspaceFiles must be an object or null.' };
    }
    const entries = Object.entries(parsed.workspaceFiles);
    if (entries.length > MAX_BACKUP_WORKSPACE_FILES) {
      return {
        ok: false,
        backup: null,
        summary: null,
        error: `Backup exceeds the maximum of ${MAX_BACKUP_WORKSPACE_FILES} workspace files.`,
      };
    }
    const cleanFiles = {};
    for (const [rawPath, content] of entries) {
      const safePath = validateSafeBackupPath(rawPath);
      if (!safePath) {
        return {
          ok: false,
          backup: null,
          summary: null,
          error: `Backup contains an unsafe workspace file path: "${String(rawPath).slice(0, 80)}".`,
        };
      }
      if (typeof content !== 'string') {
        return {
          ok: false,
          backup: null,
          summary: null,
          error: `Workspace file "${safePath}" content must be a string.`,
        };
      }
      cleanFiles[safePath] = stripNulls(content);
    }
    workspaceFiles = cleanFiles;
  }

  let arenaStats = null;
  if (parsed.arenaStats !== undefined && parsed.arenaStats !== null) {
    if (!isPlainObject(parsed.arenaStats)) {
      return { ok: false, backup: null, summary: null, error: 'Backup arenaStats must be an object or null.' };
    }
    arenaStats = sanitizeJsonClone(parsed.arenaStats);
  }

  const exportedAt =
    typeof parsed.exportedAt === 'string' && parsed.exportedAt.trim()
      ? stripNulls(parsed.exportedAt).trim().slice(0, 64)
      : new Date().toISOString();

  const backup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt,
    keysIncluded,
    threads,
    settings,
    workspaceFiles,
    arenaStats,
  };

  return {
    ok: true,
    backup,
    summary: {
      threadCount: threads.length,
      memoryCount: Array.isArray(settings.memories) ? settings.memories.length : 0,
      savedAnswerCount: Array.isArray(settings.savedAnswers) ? settings.savedAnswers.length : 0,
      savedPromptCount: Array.isArray(settings.savedPrompts) ? settings.savedPrompts.length : 0,
      hasWorkspace: Boolean(workspaceFiles && Object.keys(workspaceFiles).length > 0),
      hasArena: Boolean(arenaStats && Object.keys(arenaStats).length > 0),
    },
    error: null,
  };
}

