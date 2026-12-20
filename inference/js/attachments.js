/**
 * Freedom AI — File Attachments, Safe `#share=` URL Codec, Markdown Export,
 * and Browser Voice Dictation / Read-Aloud Controller.
 *
 * Pure zero-dependency ES module. Browser APIs are cleanly guarded so Node
 * scripts can import and test pure helpers directly.
 */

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
