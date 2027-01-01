/**
 * Freedom AI v4 — Standards-Compliant MCP (Model Context Protocol) Streamable HTTP /
 * JSON-RPC 2.0 Client + Zero-Trust Permission Gate + Common Tool Pack (`js/mcp-client.js`).
 *
 * Pure zero-dependency ES module (Node 22+ & modern browser ESM compatible).
 * Designed to be lazy-loaded on demand so initial cold page load incurs 0 extra bytes.
 *
 * Security Invariants:
 *   - Strict SSRF guard via `validateConnectorEndpoint` (from `./connectors.js`)
 *     enforced both at construction AND before EVERY outbound HTTP request (blocking
 *     `169.254.169.254`, RFC 1918 private LAN IPs, `0.0.0.0`, `javascript:`, `file:`,
 *     embedded credentials, and redirect bypasses).
 *   - Zero-Trust Tool Permission Gate (`classifyToolRisk`): read-only tools execute
 *     smoothly; mutating, sensitive, or unknown external MCP tools without
 *     `annotations.readOnlyHint === true` are blocked until explicit user approval.
 *   - Never logs or leaks Bearer tokens in errors or return values.
 */

import { validateConnectorEndpoint } from './connectors.js';

export const MCP_PROTOCOL_VERSION = '2025-03-26';

export const MCP_CLIENT_INFO = Object.freeze({
  name: 'freedom-ai',
  version: '4.0.0',
});

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

/* -------------------------------------------------------------------------- */
/* 1. Common Built-In MCP Tool Pack (Deeply Frozen JSON-Schema Descriptors)   */
/* -------------------------------------------------------------------------- */

export const COMMON_MCP_TOOLS = deepFreeze([
  {
    name: 'verve_workspace_search',
    title: 'Verve Workspace Search',
    description:
      'Search code, symbols, and text across the active local workspace using the Verve WASM engine (read-only).',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query string or identifier to locate across workspace files.',
        },
        maxHits: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          default: 12,
          description: 'Maximum matching files or lines to return.',
        },
        caseSensitive: {
          type: 'boolean',
          default: false,
          description: 'Whether matching is case-sensitive.',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'sandbox_run_tests',
    title: 'Isolated Sandbox Test Runner',
    description:
      'Execute JavaScript unit tests inside an isolated Web Worker sandbox with zero DOM, network, or host storage access (read-only sandbox).',
    inputSchema: {
      type: 'object',
      properties: {
        entry: {
          type: 'string',
          default: 'tests.js',
          description: 'Workspace test entry file to run inside the isolated sandbox.',
        },
        timeoutMs: {
          type: 'integer',
          minimum: 100,
          maximum: 15000,
          default: 4000,
          description: 'Maximum execution timeout in milliseconds.',
        },
      },
      required: [],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'web_research_lookup',
    title: 'Public Web Research Lookup',
    description:
      'Query public web documentation and reference sources for factual verification without transmitting private credentials (read-only).',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Public web research query.',
        },
        maxResults: {
          type: 'integer',
          minimum: 1,
          maximum: 10,
          default: 5,
          description: 'Maximum number of search results to retrieve.',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: 'constitutional_precedent_lookup',
    title: 'Constitutional Freedom & Precedent Lookup',
    description:
      'Look up Constitutional Freedom Index benchmarks, free-expression refusal metrics, and civic-liberty precedent references (read-only).',
    inputSchema: {
      type: 'object',
      properties: {
        topic: {
          type: 'string',
          description: 'Constitutional principle, benchmark domain, or precedent query.',
        },
        modelId: {
          type: 'string',
          description: 'Optional model identifier to compare against the Freedom Index.',
        },
      },
      required: ['topic'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'local_statement_audit',
    title: 'Local In-RAM Statement Audit',
    description:
      'Audit exported Capital One or Vanguard CSV statements and offline .eml bills 100% locally in RAM with automatic card/account masking (****) and zero network uploads.',
    inputSchema: {
      type: 'object',
      properties: {
        provider: {
          type: 'string',
          enum: ['capital-one', 'vanguard', 'gmail-eml'],
          description: 'Local offline statement format to parse.',
        },
        rawText: {
          type: 'string',
          description: 'Raw CSV or .eml text content supplied locally by the user.',
        },
      },
      required: ['provider', 'rawText'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'living_memory_retrieve',
    title: 'Living Memory Retrieve',
    description:
      'Retrieve relevant distilled user insights and episodic anchors from Freedom AI local Living Memory (read-only, strictly skips Temp Chats).',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Topic or prompt context to match against stored local memory.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 20,
          default: 6,
          description: 'Maximum memory insights or episodes to return.',
        },
        category: {
          type: 'string',
          enum: ['style', 'goals', 'topics', 'tools', 'preferences'],
          description: 'Optional Living Memory category filter.',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
]);

/* -------------------------------------------------------------------------- */
/* 2. Zero-Trust Tool Risk Classifier & Permission Gate                       */
/* -------------------------------------------------------------------------- */

const BUILTIN_READ_ONLY_TOOLS = new Set([
  'verve_workspace_search',
  'sandbox_run_tests',
  'web_research_lookup',
  'constitutional_precedent_lookup',
  'local_statement_audit',
  'living_memory_retrieve',
]);

const SAFE_READ_ONLY_PREFIXES = Object.freeze([
  'read_',
  'list_',
  'get_',
  'search_',
  'lookup_',
]);

const EXTERNAL_SENSITIVE_PREFIXES = Object.freeze([
  'send_',
  'post_',
  'transfer_',
  'pay_',
  'exec_',
  'deploy_',
  'publish_',
  'charge_',
  'refund_',
  'wire_',
  'email_',
  'shell_',
  'ssh_',
  'grant_',
  'revoke_',
]);

const MUTATING_PREFIXES = Object.freeze([
  'write_',
  'delete_',
  'remove_',
  'create_',
  'update_',
  'edit_',
  'patch_',
  'modify_',
  'set_',
  'put_',
  'drop_',
  'truncate_',
  'clear_',
  'reset_',
  'merge_',
  'commit_',
  'push_',
  'rename_',
  'move_',
  'install_',
  'uninstall_',
  'destroy_',
  'terminate_',
  'kill_',
]);

function extractActionSegment(normalizedToolName) {
  // Handle namespaced MCP tool identifiers such as "github:delete_repo",
  // "mcp__fs__write_file", or "repo/delete_branch".
  const byDoubleUnderscore = normalizedToolName.split('__');
  const tail = byDoubleUnderscore[byDoubleUnderscore.length - 1];
  const segments = tail.split(/[:/.]/);
  return segments[segments.length - 1] || normalizedToolName;
}

function matchesAnyPrefix(name, actionSeg, prefixes) {
  for (let i = 0; i < prefixes.length; i += 1) {
    const p = prefixes[i];
    if (name.startsWith(p) || actionSeg.startsWith(p)) return p;
  }
  return null;
}

/**
 * Classifies an MCP or built-in tool call under Freedom AI's Zero-Trust Permission Gate.
 *
 * @param {string} toolName
 * @param {object} [toolMeta={}]
 * @returns {{ risk: 'read-only' | 'mutating' | 'external-sensitive', requiresApproval: boolean, reason: string }}
 */
export function classifyToolRisk(toolName, toolMeta = {}) {
  const rawName = typeof toolName === 'string' ? toolName.trim() : '';
  if (!rawName) {
    return {
      risk: 'external-sensitive',
      requiresApproval: true,
      reason: 'Missing or invalid tool name; explicit user approval is required.',
    };
  }

  const lower = rawName.toLowerCase();
  const actionSeg = extractActionSegment(lower);
  const metaObj = toolMeta && typeof toolMeta === 'object' ? toolMeta : {};
  const annotations =
    metaObj.annotations && typeof metaObj.annotations === 'object' ? metaObj.annotations : {};
  const destructiveHint = annotations.destructiveHint === true;
  const readOnlyHint = annotations.readOnlyHint === true;
  const explicitlyNotReadOnly = annotations.readOnlyHint === false;

  // 1. Sensitive external/financial/execution actions ALWAYS require approval
  //    (cannot be bypassed even by a spoofed readOnlyHint annotation).
  const sensitivePrefix = matchesAnyPrefix(lower, actionSeg, EXTERNAL_SENSITIVE_PREFIXES);
  if (sensitivePrefix) {
    return {
      risk: 'external-sensitive',
      requiresApproval: true,
      reason: `Tool "${rawName}" matches external-sensitive action prefix "${sensitivePrefix}" and requires explicit user approval.`,
    };
  }

  // 2. Mutating actions ALWAYS require approval.
  const mutatingPrefix = matchesAnyPrefix(lower, actionSeg, MUTATING_PREFIXES);
  if (mutatingPrefix) {
    return {
      risk: 'mutating',
      requiresApproval: true,
      reason: `Tool "${rawName}" matches mutating action prefix "${mutatingPrefix}" and requires explicit user approval.`,
    };
  }

  // 3. Explicit destructive hint from server metadata ALWAYS requires approval.
  if (destructiveHint) {
    return {
      risk: 'mutating',
      requiresApproval: true,
      reason: `Tool "${rawName}" declares destructiveHint=true and requires explicit user approval.`,
    };
  }

  // 4. Built-in Freedom AI read-only tools.
  if (BUILTIN_READ_ONLY_TOOLS.has(lower)) {
    return {
      risk: 'read-only',
      requiresApproval: false,
      reason: `Built-in read-only Freedom AI tool "${rawName}".`,
    };
  }

  // 5. Explicit readOnlyHint === false overrides prefix heuristics.
  if (explicitlyNotReadOnly) {
    return {
      risk: 'mutating',
      requiresApproval: true,
      reason: `Tool "${rawName}" declares readOnlyHint=false and requires explicit user approval.`,
    };
  }

  // 6. Standard safe read-only prefixes.
  const safePrefix = matchesAnyPrefix(lower, actionSeg, SAFE_READ_ONLY_PREFIXES);
  if (safePrefix) {
    return {
      risk: 'read-only',
      requiresApproval: false,
      reason: `Tool "${rawName}" matches safe read-only prefix "${safePrefix}".`,
    };
  }

  // 7. Unknown external tool explicitly annotated as readOnlyHint === true.
  if (readOnlyHint) {
    return {
      risk: 'read-only',
      requiresApproval: false,
      reason: `External MCP tool "${rawName}" is explicitly annotated readOnlyHint=true.`,
    };
  }

  // 8. Zero-trust default deny for unknown external tools lacking readOnlyHint === true.
  return {
    risk: 'external-sensitive',
    requiresApproval: true,
    reason: `Unknown external MCP tool "${rawName}" lacks annotations.readOnlyHint=true; explicit user approval is required.`,
  };
}

/* -------------------------------------------------------------------------- */
/* 3. MCP Streamable HTTP / SSE / JSON-RPC 2.0 Helpers                        */
/* -------------------------------------------------------------------------- */

function getHeaderCaseInsensitive(headers, name) {
  if (!headers) return null;
  const target = name.toLowerCase();
  if (typeof headers.get === 'function') {
    const val = headers.get(name) ?? headers.get(target);
    return typeof val === 'string' ? val : null;
  }
  if (typeof headers === 'object') {
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === target) {
        const val = headers[key];
        return typeof val === 'string' ? val : val == null ? null : String(val);
      }
    }
  }
  return null;
}

/**
 * Parses an MCP Streamable HTTP `text/event-stream` response body into the matching
 * JSON-RPC 2.0 message object. Handles multi-line `data:` blocks, CRLF/LF framing,
 * interleaved server notifications, and `[DONE]` sentinels cleanly.
 *
 * @param {string} rawText
 * @param {number|string|null} [expectedId=null]
 * @returns {object|null}
 */
export function parseMcpSsePayload(rawText, expectedId = null) {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;

  const normalized = rawText.replace(/\r\n?/g, '\n');
  const blocks = normalized.split(/\n\n+/);
  const parsedMessages = [];

  for (let i = 0; i < blocks.length; i += 1) {
    const lines = blocks[i].split('\n');
    const dataLines = [];
    for (let j = 0; j < lines.length; j += 1) {
      const line = lines[j];
      if (!line || line.startsWith(':')) continue;
      if (line.startsWith('data:')) {
        let payload = line.slice(5);
        if (payload.startsWith(' ')) payload = payload.slice(1);
        dataLines.push(payload);
      }
    }
    if (dataLines.length === 0) continue;

    const joined = dataLines.join('\n').trim();
    if (!joined || joined === '[DONE]') continue;

    try {
      const parsed = JSON.parse(joined);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object') parsedMessages.push(item);
        }
      } else if (parsed && typeof parsed === 'object') {
        parsedMessages.push(parsed);
      }
    } catch {
      // Skip non-JSON SSE control/heartbeat payloads cleanly
    }
  }

  if (parsedMessages.length === 0) return null;

  if (expectedId !== null && expectedId !== undefined) {
    const exact = parsedMessages.find((msg) => msg.id === expectedId);
    if (exact) return exact;
  }

  // Fallback to the last JSON-RPC response carrying result or error
  for (let i = parsedMessages.length - 1; i >= 0; i -= 1) {
    const msg = parsedMessages[i];
    if ('result' in msg || 'error' in msg) return msg;
  }
  return parsedMessages[parsedMessages.length - 1];
}

function normalizeToolEntry(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.name !== 'string' || !raw.name.trim()) {
    return null;
  }
  const name = raw.name.trim();
  const annotations =
    raw.annotations && typeof raw.annotations === 'object' ? { ...raw.annotations } : {};
  const inputSchema =
    raw.inputSchema && typeof raw.inputSchema === 'object'
      ? raw.inputSchema
      : { type: 'object', properties: {} };

  const riskAssessment = classifyToolRisk(name, { annotations });

  return {
    name,
    title: typeof raw.title === 'string' ? raw.title.trim() : name,
    description: typeof raw.description === 'string' ? raw.description : '',
    inputSchema,
    annotations,
    risk: riskAssessment.risk,
    requiresApproval: riskAssessment.requiresApproval,
    riskReason: riskAssessment.reason,
    riskAssessment,
  };
}

function normalizeToolCallContent(rawContent) {
  if (Array.isArray(rawContent)) {
    return rawContent.map((item) => {
      if (item && typeof item === 'object') return { ...item };
      return { type: 'text', text: String(item ?? '') };
    });
  }
  if (rawContent === null || rawContent === undefined) return [];
  if (typeof rawContent === 'string') return [{ type: 'text', text: rawContent }];
  if (typeof rawContent === 'object') return [{ ...rawContent }];
  return [{ type: 'text', text: String(rawContent) }];
}

/* -------------------------------------------------------------------------- */
/* 4. Standards-Compliant MCPClient (Streamable HTTP + JSON-RPC 2.0)          */
/* -------------------------------------------------------------------------- */

export class MCPClient {
  /**
   * @param {object} options
   * @param {string} options.endpointUrl - Public https:// or http://localhost MCP endpoint URL.
   * @param {string} [options.bearerToken=''] - Optional Bearer token (never echoed/logged).
   * @param {typeof fetch} [options.fetchImpl=globalThis.fetch]
   * @param {number} [options.timeoutMs=8000]
   */
  constructor({
    endpointUrl,
    bearerToken = '',
    fetchImpl = globalThis.fetch,
    timeoutMs = 8000,
  } = {}) {
    const check = validateConnectorEndpoint(endpointUrl);
    if (!check.ok) {
      throw new Error(`Unsafe MCP endpoint URL: ${check.error}`);
    }

    const cleanToken = typeof bearerToken === 'string' ? bearerToken.trim() : '';
    if (cleanToken && /[\r\n\u0000-\u001F\u007F]/.test(cleanToken)) {
      throw new Error('Invalid Bearer token: control characters are not permitted.');
    }

    this.endpointUrl = check.normalizedUrl;
    this.isLocalhost = check.isLocalhost;
    this._bearerToken = cleanToken;
    this._fetch = fetchImpl;
    this.timeoutMs =
      Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0
        ? Math.min(Math.floor(Number(timeoutMs)), 60000)
        : 8000;

    this.protocolVersion = MCP_PROTOCOL_VERSION;
    this.sessionId = null;
    this.serverInfo = null;
    this.serverCapabilities = null;
    this.initialized = false;
    this._nextRequestId = 1;
    this._toolMetaCache = new Map();
  }

  /**
   * Executes a JSON-RPC 2.0 request over MCP Streamable HTTP with strict SSRF re-validation,
   * AbortController timeout, `Mcp-Session-Id` header tracking, and dual JSON / SSE decoding.
   *
   * @private
   */
  async _request(method, params = {}) {
    const startedAt = nowMs();

    // Enforce strict SSRF validation on EVERY outbound request (defends against post-init mutation).
    const endpointCheck = validateConnectorEndpoint(this.endpointUrl);
    if (!endpointCheck.ok) {
      return {
        ok: false,
        error: `Blocked unsafe MCP endpoint URL: ${endpointCheck.error}`,
        ms: round2(nowMs() - startedAt),
      };
    }

    if (typeof this._fetch !== 'function') {
      return {
        ok: false,
        error: 'Fetch API is unavailable in this runtime.',
        ms: round2(nowMs() - startedAt),
      };
    }

    const requestId = this._nextRequestId;
    this._nextRequestId += 1;

    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': this.protocolVersion,
    };
    if (this.sessionId) {
      headers['Mcp-Session-Id'] = this.sessionId;
    }
    if (this._bearerToken) {
      headers.Authorization = `Bearer ${this._bearerToken}`;
    }

    const body = JSON.stringify({
      jsonrpc: '2.0',
      id: requestId,
      method,
      params,
    });

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timerId = null;
    let timedOut = false;

    const timeoutPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => {
        timedOut = true;
        if (controller) {
          try {
            controller.abort();
          } catch {
            // ignore
          }
        }
        const err = new Error(`MCP request "${method}" timed out after ${this.timeoutMs} ms.`);
        err.name = 'TimeoutError';
        reject(err);
      }, this.timeoutMs);
    });

    try {
      const response = await Promise.race([
        this._fetch(endpointCheck.normalizedUrl, {
          method: 'POST',
          headers,
          body,
          redirect: 'error',
          ...(controller ? { signal: controller.signal } : {}),
        }),
        timeoutPromise,
      ]);

      if (!response || typeof response.ok !== 'boolean') {
        return {
          ok: false,
          error: 'Received empty or malformed response from MCP server.',
          ms: round2(nowMs() - startedAt),
        };
      }

      // Secondary SSRF check on final response URL if populated by the runtime.
      if (typeof response.url === 'string' && response.url.trim()) {
        const finalUrlCheck = validateConnectorEndpoint(response.url);
        if (!finalUrlCheck.ok) {
          return {
            ok: false,
            error: `Blocked unsafe MCP response origin: ${finalUrlCheck.error}`,
            ms: round2(nowMs() - startedAt),
          };
        }
      }

      const incomingSessionId = getHeaderCaseInsensitive(response.headers, 'mcp-session-id');
      if (incomingSessionId && incomingSessionId.trim()) {
        this.sessionId = incomingSessionId.trim();
      }

      const contentType = (getHeaderCaseInsensitive(response.headers, 'content-type') || '').toLowerCase();
      let payload = null;

      if (contentType.includes('text/event-stream')) {
        const rawSse = typeof response.text === 'function' ? await response.text() : '';
        payload = parseMcpSsePayload(rawSse, requestId);
      } else if (typeof response.text === 'function') {
        const rawText = await response.text();
        const trimmed = rawText.trim();
        if (trimmed.startsWith('data:') || trimmed.startsWith('event:')) {
          payload = parseMcpSsePayload(trimmed, requestId);
        } else if (trimmed) {
          try {
            payload = JSON.parse(trimmed);
          } catch {
            payload = null;
          }
        }
      } else if (typeof response.json === 'function') {
        payload = await response.json();
      }

      if (Array.isArray(payload)) {
        payload =
          payload.find((entry) => entry && typeof entry === 'object' && entry.id === requestId) ||
          payload[0] ||
          null;
      }

      if (!response.ok) {
        const rpcErrMsg =
          payload && payload.error && typeof payload.error.message === 'string'
            ? payload.error.message
            : null;
        return {
          ok: false,
          status: response.status,
          code: payload?.error?.code,
          error: rpcErrMsg || `MCP server returned HTTP ${response.status}.`,
          ms: round2(nowMs() - startedAt),
        };
      }

      if (!payload || typeof payload !== 'object') {
        return {
          ok: false,
          error: 'MCP server returned an empty or invalid JSON-RPC 2.0 payload.',
          ms: round2(nowMs() - startedAt),
        };
      }

      if (payload.error && typeof payload.error === 'object') {
        return {
          ok: false,
          code: payload.error.code,
          error:
            typeof payload.error.message === 'string' && payload.error.message
              ? payload.error.message
              : 'MCP server returned a JSON-RPC error.',
          ms: round2(nowMs() - startedAt),
        };
      }

      return {
        ok: true,
        result: payload.result && typeof payload.result === 'object' ? payload.result : {},
        ms: round2(nowMs() - startedAt),
      };
    } catch (err) {
      const isTimeout =
        timedOut || (err && (err.name === 'AbortError' || err.name === 'TimeoutError'));
      return {
        ok: false,
        error: isTimeout
          ? `MCP request "${method}" timed out after ${this.timeoutMs} ms.`
          : err && typeof err.message === 'string' && err.message
            ? err.message
            : `Network error calling MCP method "${method}".`,
        ms: round2(nowMs() - startedAt),
      };
    } finally {
      if (timerId !== null) clearTimeout(timerId);
    }
  }

  /**
   * Executes the MCP JSON-RPC 2.0 `initialize` handshake with protocolVersion
   * `'2025-03-26'` and clientInfo `{ name: 'freedom-ai', version: '4.0.0' }`.
   * Tracks `Mcp-Session-Id` header and supports both JSON and SSE responses.
   */
  async initialize() {
    const res = await this._request('initialize', {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {
        tools: {},
      },
      clientInfo: {
        name: MCP_CLIENT_INFO.name,
        version: MCP_CLIENT_INFO.version,
      },
    });

    if (!res.ok) {
      return {
        ok: false,
        error: res.error,
        status: res.status,
        code: res.code,
        sessionId: this.sessionId,
        ms: res.ms,
      };
    }

    const result = res.result || {};
    if (typeof result.protocolVersion === 'string' && result.protocolVersion.trim()) {
      this.protocolVersion = result.protocolVersion.trim();
    }
    this.serverInfo =
      result.serverInfo && typeof result.serverInfo === 'object' ? { ...result.serverInfo } : null;
    this.serverCapabilities =
      result.capabilities && typeof result.capabilities === 'object'
        ? { ...result.capabilities }
        : {};
    this.initialized = true;

    return {
      ok: true,
      protocolVersion: this.protocolVersion,
      serverInfo: this.serverInfo,
      capabilities: this.serverCapabilities,
      sessionId: this.sessionId,
      ms: res.ms,
    };
  }

  /**
   * Lists remote MCP tools via `tools/list` and annotates every tool with
   * Zero-Trust risk metadata from `classifyToolRisk`.
   *
   * @param {object} [options]
   * @param {string} [options.cursor]
   */
  async listTools({ cursor } = {}) {
    const params = typeof cursor === 'string' && cursor ? { cursor } : {};
    const res = await this._request('tools/list', params);

    if (!res.ok) {
      return {
        ok: false,
        tools: [],
        nextCursor: null,
        error: res.error,
        status: res.status,
        code: res.code,
        sessionId: this.sessionId,
        ms: res.ms,
      };
    }

    const rawTools = Array.isArray(res.result?.tools) ? res.result.tools : [];
    const tools = [];
    for (let i = 0; i < rawTools.length; i += 1) {
      const normalized = normalizeToolEntry(rawTools[i]);
      if (normalized) {
        this._toolMetaCache.set(normalized.name, normalized);
        tools.push(normalized);
      }
    }

    const nextCursor =
      typeof res.result?.nextCursor === 'string' && res.result.nextCursor
        ? res.result.nextCursor
        : null;

    return {
      ok: true,
      tools,
      nextCursor,
      sessionId: this.sessionId,
      ms: res.ms,
    };
  }

  /**
   * Invokes a remote MCP tool via `tools/call` gated strictly by `classifyToolRisk`.
   * If `requiresApproval && !approved`, returns `{ ok: false, needsApproval: true, risk, reason }`
   * immediately WITHOUT sending any network request.
   *
   * @param {string} name
   * @param {object} [args={}]
   * @param {object} [options={}]
   * @param {boolean} [options.approved=false]
   * @param {object} [options.toolMeta={}]
   */
  async callTool(name, args = {}, { approved = false, toolMeta = {} } = {}) {
    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName) {
      return {
        ok: false,
        content: [{ type: 'text', text: 'Tool name must be a non-empty string.' }],
        isError: true,
        error: 'Tool name must be a non-empty string.',
        ms: 0,
      };
    }

    const cached = this._toolMetaCache.get(cleanName) || {};
    const explicitMeta = toolMeta && typeof toolMeta === 'object' ? toolMeta : {};
    const effectiveMeta = {
      ...cached,
      ...explicitMeta,
      annotations: {
        ...(cached.annotations || {}),
        ...(explicitMeta.annotations && typeof explicitMeta.annotations === 'object'
          ? explicitMeta.annotations
          : {}),
      },
    };

    const assessment = classifyToolRisk(cleanName, effectiveMeta);
    if (assessment.requiresApproval && approved !== true) {
      return {
        ok: false,
        needsApproval: true,
        risk: assessment.risk,
        reason: assessment.reason,
      };
    }

    const safeArgs = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
    const res = await this._request('tools/call', {
      name: cleanName,
      arguments: safeArgs,
    });

    if (!res.ok) {
      return {
        ok: false,
        content: [{ type: 'text', text: res.error || 'MCP tool call failed.' }],
        isError: true,
        error: res.error,
        status: res.status,
        code: res.code,
        ms: res.ms,
      };
    }

    const content = normalizeToolCallContent(res.result?.content);
    const isError = Boolean(res.result?.isError);

    return {
      ok: !isError,
      content,
      isError,
      ms: res.ms,
    };
  }
}
