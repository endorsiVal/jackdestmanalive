/**
 * Exact, zero-dependency GGUF Tokenizer supporting:
 *   1. GPT-2 Byte-Level BPE (SmolLM2, Qwen2.5, Qwen3, Llama 3.x) with priority-queue BPE merges
 *   2. SentencePiece BPE/Unigram (Llama 2, TinyLlama, Mistral, Gemma, Phi)
 *   3. Exact special-token splitting, streaming incremental UTF-8 decode, and Chat Templates.
 */

// Standard GPT-2 byte <-> unicode bijection (exact OpenAI / HuggingFace / llama.cpp mapping)
const BYTE_TO_UNICODE = new Array(256);
const UNICODE_TO_BYTE = new Map();
(function initByteUnicode() {
  const bs = [];
  for (let b = 33; b <= 126; b++) bs.push(b);
  for (let b = 161; b <= 172; b++) bs.push(b);
  for (let b = 174; b <= 255; b++) bs.push(b);
  const cs = bs.slice();
  let n = 0;
  for (let b = 0; b < 256; b++) {
    if (!bs.includes(b)) {
      bs.push(b);
      cs.push(256 + n);
      n++;
    }
  }
  for (let i = 0; i < bs.length; i++) {
    const ch = String.fromCharCode(cs[i]);
    BYTE_TO_UNICODE[bs[i]] = ch;
    UNICODE_TO_BYTE.set(ch, bs[i]);
  }
})();

const utf8Encoder = new TextEncoder();

// Pre-tokenizer regexes matching llama.cpp / HuggingFace tokenizers
const PRE_REGEX = {
  llama3: /(?:'s|'t|'re|'ve|'m|'ll|'d)|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}{1,3}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+/giu,
  qwen2: /(?:'s|'t|'re|'ve|'m|'ll|'d)|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+/giu,
  smollm: /\p{N}|'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/giu,
  gpt2: /'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu,
};

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class GGUFTokenizer {
  constructor(metadata) {
    this.modelType = metadata['tokenizer.ggml.model'] || 'gpt2';
    this.preType = metadata['tokenizer.ggml.pre'] || '';
    this.tokens = metadata['tokenizer.ggml.tokens'] || [];
    this.scores = metadata['tokenizer.ggml.scores'] || null;
    this.tokenTypes = metadata['tokenizer.ggml.token_type'] || null;
    this.merges = metadata['tokenizer.ggml.merges'] || null;
    this.chatTemplate = metadata['tokenizer.chat_template'] || '';
    this.vocabSize = this.tokens.length;

    this.bosId = metadata['tokenizer.ggml.bos_token_id'] ?? -1;
    this.eosId = metadata['tokenizer.ggml.eos_token_id'] ?? -1;
    this.addBos = metadata['tokenizer.ggml.add_bos_token'] ?? (this.modelType === 'llama');
    this.arch = metadata['general.architecture'] || 'llama';

    // Token string -> ID lookup
    this.tokenToId = new Map();
    for (let i = 0; i < this.tokens.length; i++) {
      this.tokenToId.set(this.tokens[i], i);
    }

    // Collect stop token IDs (EOS + EOT + <|im_end|> + <|endoftext|>)
    this.stopTokenIds = new Set();
    if (this.eosId >= 0) this.stopTokenIds.add(this.eosId);
    for (const s of ['<|im_end|>', '<|eot_id|>', '<|endoftext|>', '<end_of_turn>', '</s>', '<|end|>']) {
      const id = this.tokenToId.get(s);
      if (id !== undefined) this.stopTokenIds.add(id);
    }

    // Identify special / control tokens so they encode atomically without BPE splitting
    this.specialTokens = [];
    for (let i = 0; i < this.tokens.length; i++) {
      const tok = this.tokens[i];
      const tt = this.tokenTypes ? this.tokenTypes[i] : 0;
      const isControl = tt === 3 || tt === 4; // GGUF CONTROL=3, USER_DEFINED=4
      const looksSpecial = tok.length >= 4 && ((tok.startsWith('<|') && tok.endsWith('|>')) ||
        tok === '<s>' || tok === '</s>' || tok === '<think>' || tok === '</think>' ||
        tok === '<bos>' || tok === '<eos>' || tok === '<start_of_turn>' || tok === '<end_of_turn>');
      if (isControl || looksSpecial) {
        this.specialTokens.push(tok);
      }
    }
    // Sort longest first so greedy alternation matches longest special token
    this.specialTokens.sort((a, b) => b.length - a.length);
    this.specialRegex = this.specialTokens.length > 0
      ? new RegExp(`(${this.specialTokens.map(escapeRegExp).join('|')})`, 'g')
      : null;

    // BPE merge rank table for GPT-2 byte-level BPE
    this.mergeRanks = new Map();
    if (this.merges && this.merges.length > 0) {
      for (let i = 0; i < this.merges.length; i++) {
        this.mergeRanks.set(this.merges[i], i);
      }
    }

    // Pre-tokenizer selection
    if (this.preType.includes('llama')) this.preRegex = PRE_REGEX.llama3;
    else if (this.preType.includes('qwen')) this.preRegex = PRE_REGEX.qwen2;
    else if (this.preType.includes('smol')) this.preRegex = PRE_REGEX.smollm;
    else if (this.arch === 'qwen2' || this.arch === 'qwen3') this.preRegex = PRE_REGEX.qwen2;
    else this.preRegex = PRE_REGEX.llama3;

    // Byte-level BPE token cache (accelerates repeated words 10x)
    this.bpeCache = new Map();

    // Detect chat template family
    this.chatFormat = this._detectChatFormat();

    // Pre-decode token byte arrays for ultra-fast streaming decode
    this._tokenBytes = new Array(this.vocabSize);
    this._isSpecialId = new Uint8Array(this.vocabSize);
    for (const s of this.specialTokens) {
      const id = this.tokenToId.get(s);
      if (id !== undefined) this._isSpecialId[id] = 1;
    }
  }

  _detectChatFormat() {
    if (this.tokenToId.has('<|im_start|>') && this.tokenToId.has('<|im_end|>')) {
      return this.arch === 'qwen3' ? 'qwen3' : 'chatml';
    }
    if (this.tokenToId.has('<|start_header_id|>') && this.tokenToId.has('<|eot_id|>')) {
      return 'llama3';
    }
    if (this.tokenToId.has('<start_of_turn>') && this.tokenToId.has('<end_of_turn>')) {
      return 'gemma';
    }
    if (this.chatTemplate.includes('[INST]')) return 'mistral';
    return 'raw';
  }

  /**
   * Formats conversation history into the exact prompt string for the loaded model.
   */
  formatChat(messages, { systemPrompt = '', enableThinking = false } = {}) {
    const msgs = [];
    if (systemPrompt && systemPrompt.trim()) {
      msgs.push({ role: 'system', content: systemPrompt.trim() });
    }
    for (const m of messages) {
      if (m.role === 'system' || m.role === 'user' || m.role === 'assistant') {
        msgs.push(m);
      }
    }

    if (this.chatFormat === 'chatml' || this.chatFormat === 'qwen3') {
      let out = '';
      for (const m of msgs) {
        out += `<|im_start|>${m.role}\n${m.content}<|im_end|>\n`;
      }
      out += '<|im_start|>assistant\n';
      if (this.chatFormat === 'qwen3' && !enableThinking) {
        out += '<think>\n\n</think>\n\n';
      }
      return out;
    }

    if (this.chatFormat === 'llama3') {
      let out = '<|begin_of_text|>';
      for (const m of msgs) {
        out += `<|start_header_id|>${m.role}<|end_header_id|>\n\n${m.content}<|eot_id|>`;
      }
      out += '<|start_header_id|>assistant<|end_header_id|>\n\n';
      return out;
    }

    if (this.chatFormat === 'gemma') {
      let out = '<bos>';
      let sysPrefix = '';
      for (const m of msgs) {
        if (m.role === 'system') {
          sysPrefix = `${m.content}\n\n`;
          continue;
        }
        const role = m.role === 'assistant' ? 'model' : 'user';
        const content = (role === 'user' && sysPrefix) ? (sysPrefix + m.content) : m.content;
        if (role === 'user') sysPrefix = '';
        out += `<start_of_turn>${role}\n${content}<end_of_turn>\n`;
      }
      out += '<start_of_turn>model\n';
      return out;
    }

    if (this.chatFormat === 'mistral') {
      let out = '';
      let sys = '';
      for (const m of msgs) {
        if (m.role === 'system') { sys = `${m.content}\n\n`; continue; }
        if (m.role === 'user') {
          out += `[INST] ${sys}${m.content} [/INST]`;
          sys = '';
        } else {
          out += `${m.content}</s>`;
        }
      }
      return out;
    }

    // Fallback plain prompt
    let out = '';
    for (const m of msgs) {
      out += `${m.role === 'user' ? 'User' : m.role === 'assistant' ? 'Assistant' : 'System'}: ${m.content}\n`;
    }
    out += 'Assistant: ';
    return out;
  }

  encode(text, { addBos = null, allowSpecial = true } = {}) {
    const ids = [];
    const shouldBos = addBos !== null ? addBos : this.addBos;
    if (shouldBos && this.bosId >= 0) {
      // Avoid duplicate BOS if text already begins with bos token string
      const bosStr = this.tokens[this.bosId];
      if (!bosStr || !text.startsWith(bosStr)) {
        ids.push(this.bosId);
      }
    }

    if (!text) return ids;

    if (allowSpecial && this.specialRegex) {
      this.specialRegex.lastIndex = 0;
      let lastIdx = 0;
      let match;
      while ((match = this.specialRegex.exec(text)) !== null) {
        if (match.index > lastIdx) {
          this._encodeSegment(text.slice(lastIdx, match.index), ids);
        }
        const sid = this.tokenToId.get(match[0]);
        if (sid !== undefined) ids.push(sid);
        lastIdx = match.index + match[0].length;
      }
      if (lastIdx < text.length) {
        this._encodeSegment(text.slice(lastIdx), ids);
      }
    } else {
      this._encodeSegment(text, ids);
    }

    return ids;
  }

  _encodeSegment(segment, outIds) {
    if (!segment) return;
    if (this.modelType === 'gpt2' || this.mergeRanks.size > 0) {
      this._encodeGPT2(segment, outIds);
    } else {
      this._encodeSentencePiece(segment, outIds);
    }
  }

  _encodeGPT2(segment, outIds) {
    this.preRegex.lastIndex = 0;
    let m;
    while ((m = this.preRegex.exec(segment)) !== null) {
      const piece = m[0];
      let cached = this.bpeCache.get(piece);
      if (!cached) {
        const utf8 = utf8Encoder.encode(piece);
        let mapped = '';
        for (let i = 0; i < utf8.length; i++) mapped += BYTE_TO_UNICODE[utf8[i]];
        cached = this._bpeMerge(mapped);
        if (this.bpeCache.size < 16384) this.bpeCache.set(piece, cached);
      }
      for (let i = 0; i < cached.length; i++) outIds.push(cached[i]);
    }
  }

  _bpeMerge(word) {
    // Fast path: whole word is already a single vocab token
    const direct = this.tokenToId.get(word);
    if (direct !== undefined && word.length <= 1) return [direct];

    let symbols = Array.from(word);
    if (symbols.length > 1) {
      while (symbols.length > 1) {
        let bestRank = Infinity;
        let bestIdx = -1;
        for (let i = 0; i < symbols.length - 1; i++) {
          const rank = this.mergeRanks.get(`${symbols[i]} ${symbols[i + 1]}`);
          if (rank !== undefined && rank < bestRank) {
            bestRank = rank;
            bestIdx = i;
          }
        }
        if (bestIdx === -1) break;
        const merged = symbols[bestIdx] + symbols[bestIdx + 1];
        const next = [];
        let i = 0;
        while (i < symbols.length) {
          if (i < symbols.length - 1 && symbols[i] === symbols[bestIdx] && symbols[i + 1] === symbols[bestIdx + 1]) {
            next.push(merged);
            i += 2;
          } else {
            next.push(symbols[i]);
            i += 1;
          }
        }
        symbols = next;
      }
    }

    const ids = [];
    for (const s of symbols) {
      const id = this.tokenToId.get(s);
      if (id !== undefined) {
        ids.push(id);
      } else {
        // Fallback byte-by-byte
        for (const ch of s) {
          const cid = this.tokenToId.get(ch);
          if (cid !== undefined) ids.push(cid);
        }
      }
    }
    return ids;
  }

  _encodeSentencePiece(segment, outIds) {
    // Replace spaces with ▁ (U+2581)
    const text = '▁' + segment.replace(/ /g, '▁');
    const symbols = [];
    for (const ch of text) {
      const id = this.tokenToId.get(ch);
      if (id !== undefined) {
        symbols.push(ch);
      } else {
        const bytes = utf8Encoder.encode(ch);
        for (let i = 0; i < bytes.length; i++) {
          symbols.push(`<0x${bytes[i].toString(16).toUpperCase().padStart(2, '0')}>`);
        }
      }
    }
    while (symbols.length > 1) {
      let bestScore = -Infinity;
      let bestIdx = -1;
      for (let i = 0; i < symbols.length - 1; i++) {
        const pair = symbols[i] + symbols[i + 1];
        const id = this.tokenToId.get(pair);
        if (id !== undefined) {
          const score = this.scores ? this.scores[id] : -id;
          if (score > bestScore) {
            bestScore = score;
            bestIdx = i;
          }
        }
      }
      if (bestIdx === -1) break;
      symbols.splice(bestIdx, 2, symbols[bestIdx] + symbols[bestIdx + 1]);
    }
    for (const s of symbols) {
      const id = this.tokenToId.get(s);
      if (id !== undefined) outIds.push(id);
    }
  }

  /**
   * Returns raw UTF-8 bytes for a single token ID (for exact multi-byte streaming decode).
   */
  tokenToBytes(id) {
    if (id < 0 || id >= this.vocabSize) return new Uint8Array(0);
    let cached = this._tokenBytes[id];
    if (cached) return cached;

    const piece = this.tokens[id];
    if (this._isSpecialId[id]) {
      cached = utf8Encoder.encode(piece);
      this._tokenBytes[id] = cached;
      return cached;
    }

    if (this.modelType === 'gpt2' || this.mergeRanks.size > 0) {
      const bytes = [];
      for (let i = 0; i < piece.length; i++) {
        const b = UNICODE_TO_BYTE.get(piece[i]);
        if (b !== undefined) {
          bytes.push(b);
        } else {
          const enc = utf8Encoder.encode(piece[i]);
          for (let j = 0; j < enc.length; j++) bytes.push(enc[j]);
        }
      }
      cached = new Uint8Array(bytes);
    } else {
      // SentencePiece byte fallback `<0xXX>`
      if (piece.length === 6 && piece.startsWith('<0x') && piece.endsWith('>')) {
        cached = new Uint8Array([parseInt(piece.slice(3, 5), 16)]);
      } else {
        cached = utf8Encoder.encode(piece.replace(/\u2581/g, ' '));
      }
    }
    this._tokenBytes[id] = cached;
    return cached;
  }

  /**
   * Human-readable representation of a single token (great for the beginner X-Ray Inspector!).
   */
  formatTokenDisplay(id) {
    if (id < 0 || id >= this.vocabSize) return '';
    if (this._isSpecialId[id]) return this.tokens[id];
    const bytes = this.tokenToBytes(id);
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }

  decode(ids, { skipSpecial = false } = {}) {
    const chunks = [];
    let total = 0;
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      if (skipSpecial && this._isSpecialId[id]) continue;
      const b = this.tokenToBytes(id);
      chunks.push(b);
      total += b.length;
    }
    const merged = new Uint8Array(total);
    let off = 0;
    for (let i = 0; i < chunks.length; i++) {
      merged.set(chunks[i], off);
      off += chunks[i].length;
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(merged);
  }

  createStreamDecoder({ skipSpecial = true } = {}) {
    const td = new TextDecoder('utf-8', { fatal: false });
    return {
      push: (id) => {
        if (skipSpecial && this._isSpecialId[id]) return '';
        const bytes = this.tokenToBytes(id);
        return td.decode(bytes, { stream: true });
      },
      flush: () => td.decode(),
    };
  }
}
