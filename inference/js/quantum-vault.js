/**
 * Freedom AI v4 — Quantum-Resilient Local Encrypted Vault (`js/quantum-vault.js`).
 *
 * Pure ES module built exclusively on the standard Web Crypto API (`globalThis.crypto.subtle`),
 * compatible with modern browsers (Secure Context) and Node.js 22+ ESM.
 *
 * Honest cryptographic architecture (zero snake oil, zero invented primitives):
 *   - At-rest encryption: AES-256-GCM (256-bit key => 128-bit post-quantum security margin
 *     against Grover's algorithm; NIST CNSA 2.0 compliant symmetric cipher).
 *   - Passphrase KDF: PBKDF2-HMAC-SHA-512 (600,000 default iterations, 256-bit CSPRNG salt).
 *   - Subkey hierarchy: HKDF-SHA-512 deriving non-extractable domain-separated AES-256-GCM
 *     keys for `api-keys`, `connectors`, `memories`, and `backup-wrap` (plus an internal
 *     reserved `verifier` domain used solely to authenticate the vault header).
 *   - Integrity & anti-replay: Fresh 96-bit CSPRNG IV per record + Authenticated Associated
 *     Data (AAD) cryptographically binding ciphertext to `{ format, version, domain, recordId }`.
 *   - Transport PQC: Network connections rely on browser/OS TLS 1.3 (including ML-KEM-768
 *     hybrid key exchange where supported by browser and destination server).
 */

const VAULT_FORMAT = 'freedom-quantum-vault';
const RECORD_FORMAT = 'freedom-vault-record';
const VAULT_VERSION = 1;
const DEFAULT_KDF_ITERATIONS = 600000;
const MIN_KDF_ITERATIONS = 100000;
const MAX_KDF_ITERATIONS = 5000000;
const SALT_BYTES = 32; // 256-bit random salt
const IV_BYTES = 12; // 96-bit GCM nonce
const AUTH_TAG_BITS = 128;
const AUTH_TAG_BYTES = 16;
const MASTER_BITS = 512; // Full SHA-512 output width for PBKDF2 -> HKDF IKM

const VERIFIER_DOMAIN = 'verifier';
const VERIFIER_AAD = 'freedom-vault:v1:verifier';
const VERIFIER_SENTINEL = 'freedom-quantum-vault-verified-v1';
const HKDF_DOMAIN_SALT = 'freedom-quantum-vault:v1:hkdf-salt';
const DOMAIN_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

// WeakMap cache of HKDF-derived non-extractable domain CryptoKeys tied to masterKey lifetime.
// When masterKey is released (vault locked), all derived subkey references become GC-eligible.
const _domainKeyCache = new WeakMap();

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

export const VAULT_DOMAINS = deepFreeze([
  'api-keys',
  'connectors',
  'memories',
  'backup-wrap',
]);

export const VAULT_CRYPTO_SPEC = deepFreeze({
  format: VAULT_FORMAT,
  recordFormat: RECORD_FORMAT,
  version: VAULT_VERSION,
  symmetricCipher: 'AES-256-GCM',
  keyBits: 256,
  postQuantumSymmetricMarginBits: 128,
  cnsa2CompliantSymmetric: true,
  kdf: 'PBKDF2-HMAC-SHA-512',
  kdfIterations: DEFAULT_KDF_ITERATIONS,
  kdfMinIterations: MIN_KDF_ITERATIONS,
  kdfSaltBits: SALT_BYTES * 8,
  subkeyDerivation: 'HKDF-SHA-512',
  domains: VAULT_DOMAINS,
  nonceBits: IV_BYTES * 8,
  authTagBits: AUTH_TAG_BITS,
  aadBinding: true,
  aadSchema: 'freedom-vault:v1:<domain>:<recordId>',
  nonExtractableKeys: true,
  pqcHonestyNote:
    'Local vault storage uses NIST CNSA 2.0 256-bit Grover-resistant AES-256-GCM (128-bit post-quantum symmetric margin) with PBKDF2-HMAC-SHA-512 (600,000 iterations, 256-bit salt) and HKDF-SHA-512 domain-separated non-extractable keys. Network transport security relies on standard browser/OS TLS 1.3 (including ML-KEM-768 hybrid key exchange where supported by your browser and the remote server). No custom or unverified post-quantum ciphers are invented in JavaScript.',
});

function getCryptoApi() {
  const c = globalThis.crypto;
  if (!c || !c.subtle || typeof c.getRandomValues !== 'function') {
    throw new Error(
      'Web Crypto API (crypto.subtle) is unavailable. Open Freedom AI over HTTPS or localhost.'
    );
  }
  return c;
}

function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < arr.length; i += chunkSize) {
    const slice = arr.subarray(i, Math.min(i + chunkSize, arr.length));
    let chunk = '';
    for (let j = 0; j < slice.length; j += 1) {
      chunk += String.fromCharCode(slice[j]);
    }
    binary += chunk;
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  if (typeof b64 !== 'string' || b64.length === 0) {
    throw new Error('Invalid base64 input.');
  }
  const normalized = b64.trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized) || normalized.length % 4 !== 0) {
    throw new Error('Malformed base64 encoding.');
  }
  const binary = atob(normalized);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function clampIterations(rawIterations) {
  const n = Number(rawIterations);
  if (!Number.isFinite(n)) return DEFAULT_KDF_ITERATIONS;
  return Math.max(MIN_KDF_ITERATIONS, Math.min(MAX_KDF_ITERATIONS, Math.floor(n)));
}

function validateDomain(domain, { allowVerifier = false } = {}) {
  if (typeof domain !== 'string' || !DOMAIN_RE.test(domain)) {
    throw new Error(
      'Invalid vault domain. Expected a lowercase identifier (a-z, 0-9, ., _, -) without colons.'
    );
  }
  if (!allowVerifier && domain === VERIFIER_DOMAIN) {
    throw new Error('Vault domain "verifier" is reserved for vault header authentication.');
  }
  return domain;
}

function validateRecordId(recordId) {
  if (
    typeof recordId !== 'string' ||
    recordId.length === 0 ||
    recordId.length > 256 ||
    /[\u0000-\u001F\u007F]/.test(recordId)
  ) {
    throw new Error('Invalid vault recordId. Expected a non-empty printable string (<= 256 chars).');
  }
  return recordId;
}

function assertMasterKey(masterKey) {
  if (!masterKey || typeof masterKey !== 'object' || !masterKey.algorithm) {
    throw new Error('Invalid vault masterKey. Unlock or create the vault first.');
  }
  if (masterKey.algorithm.name !== 'HKDF') {
    throw new Error('Invalid vault masterKey algorithm; expected an HKDF CryptoKey.');
  }
}

async function deriveMasterKeyFromPassphrase(passphrase, saltBytes, iterations) {
  const { subtle } = getCryptoApi();
  const passphraseBytes = textEncoder.encode(passphrase);
  let masterBitsBuf = null;
  try {
    const pbkdf2BaseKey = await subtle.importKey(
      'raw',
      passphraseBytes,
      'PBKDF2',
      false,
      ['deriveBits']
    );
    masterBitsBuf = await subtle.deriveBits(
      {
        name: 'PBKDF2',
        hash: 'SHA-512',
        salt: saltBytes,
        iterations,
      },
      pbkdf2BaseKey,
      MASTER_BITS
    );
    return await subtle.importKey('raw', masterBitsBuf, 'HKDF', false, ['deriveKey']);
  } finally {
    passphraseBytes.fill(0);
    if (masterBitsBuf) {
      new Uint8Array(masterBitsBuf).fill(0);
    }
  }
}

async function deriveDomainKey(masterKey, domain) {
  assertMasterKey(masterKey);
  let keyMap = _domainKeyCache.get(masterKey);
  if (keyMap && keyMap.has(domain)) {
    return keyMap.get(domain);
  }

  const { subtle } = getCryptoApi();
  const hkdfSalt = textEncoder.encode(HKDF_DOMAIN_SALT);
  const info = textEncoder.encode(`freedom-vault:v1:${domain}`);
  const domainKey = await subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-512',
      salt: hkdfSalt,
      info,
    },
    masterKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  if (!keyMap) {
    keyMap = new Map();
    _domainKeyCache.set(masterKey, keyMap);
  }
  keyMap.set(domain, domainKey);
  return domainKey;
}

function buildRecordAad(domain, recordId) {
  return textEncoder.encode(`freedom-vault:v1:${domain}:${recordId}`);
}

/**
 * Type guard checking whether an object matches a serialized Freedom Quantum Vault header.
 */
export function isVaultHeader(value) {
  return Boolean(
    value &&
      typeof value === 'object' &&
      value.format === VAULT_FORMAT &&
      value.version === VAULT_VERSION &&
      value.cipher === 'AES-256-GCM' &&
      value.kdf === 'PBKDF2-HMAC-SHA-512' &&
      typeof value.saltB64 === 'string' &&
      value.saltB64.length > 0 &&
      value.verifierEnvelope &&
      typeof value.verifierEnvelope === 'object' &&
      typeof value.verifierEnvelope.ivB64 === 'string' &&
      typeof value.verifierEnvelope.ctB64 === 'string'
  );
}

/**
 * Type guard checking whether an object matches an encrypted Freedom Vault record envelope.
 */
export function isVaultRecordEnvelope(value) {
  return Boolean(
    value &&
      typeof value === 'object' &&
      value.format === RECORD_FORMAT &&
      value.version === VAULT_VERSION &&
      value.alg === 'AES-256-GCM' &&
      typeof value.domain === 'string' &&
      typeof value.recordId === 'string' &&
      typeof value.ivB64 === 'string' &&
      typeof value.ctB64 === 'string'
  );
}

/**
 * Creates a brand-new local vault header and non-extractable HKDF masterKey from a passphrase.
 * The passphrase and raw key material are NEVER stored in the returned header; instead an
 * AES-256-GCM encrypted verification sentinel proves passphrase validity on future unlocks.
 *
 * @param {string} passphrase
 * @param {{ iterations?: number }} [options]
 * @returns {Promise<{ header: object, masterKey: CryptoKey }>}
 */
export async function createVaultHeader(passphrase, { iterations = DEFAULT_KDF_ITERATIONS } = {}) {
  if (typeof passphrase !== 'string' || passphrase.length === 0) {
    throw new Error('Vault passphrase must be a non-empty string.');
  }

  const cryptoApi = getCryptoApi();
  const safeIterations = clampIterations(iterations);
  const saltBytes = new Uint8Array(SALT_BYTES);
  cryptoApi.getRandomValues(saltBytes);
  const saltB64 = bytesToBase64(saltBytes);

  const masterKey = await deriveMasterKeyFromPassphrase(passphrase, saltBytes, safeIterations);
  const verifierKey = await deriveDomainKey(masterKey, VERIFIER_DOMAIN);

  const iv = new Uint8Array(IV_BYTES);
  cryptoApi.getRandomValues(iv);
  const aad = textEncoder.encode(VERIFIER_AAD);

  const createdAt = Date.now();
  const sentinelPayload = {
    sentinel: VERIFIER_SENTINEL,
    format: VAULT_FORMAT,
    version: VAULT_VERSION,
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-HMAC-SHA-512',
    iterations: safeIterations,
    saltB64,
    createdAt,
  };

  const plaintextBytes = textEncoder.encode(JSON.stringify(sentinelPayload));
  let ciphertextBuf;
  try {
    ciphertextBuf = await cryptoApi.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: aad,
        tagLength: AUTH_TAG_BITS,
      },
      verifierKey,
      plaintextBytes
    );
  } finally {
    plaintextBytes.fill(0);
  }

  const header = {
    format: VAULT_FORMAT,
    version: VAULT_VERSION,
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-HMAC-SHA-512',
    subkeyDerivation: 'HKDF-SHA-512',
    iterations: safeIterations,
    saltB64,
    createdAt,
    verifierEnvelope: {
      alg: 'AES-256-GCM',
      aadTag: VERIFIER_AAD,
      ivB64: bytesToBase64(iv),
      ctB64: bytesToBase64(new Uint8Array(ciphertextBuf)),
    },
  };

  return { header, masterKey };
}

/**
 * Unlocks an existing vault by re-deriving the non-extractable HKDF masterKey using
 * `header.saltB64` and `header.iterations` (clamped >= 100,000) and authenticating
 * `header.verifierEnvelope` with AAD `'freedom-vault:v1:verifier'`.
 *
 * @param {string} passphrase
 * @param {object} header
 * @returns {Promise<{ ok: true, masterKey: CryptoKey } | { ok: false, error: string }>}
 */
export async function unlockVaultWithPassphrase(passphrase, header) {
  const genericFailure = {
    ok: false,
    error: 'Incorrect vault passphrase or tampered header.',
  };

  if (typeof passphrase !== 'string' || passphrase.length === 0) {
    return genericFailure;
  }
  if (!isVaultHeader(header)) {
    return genericFailure;
  }

  const rawIterations = Number(header.iterations);
  if (!Number.isInteger(rawIterations) || rawIterations < MIN_KDF_ITERATIONS) {
    return genericFailure;
  }
  const safeIterations = clampIterations(rawIterations);

  let saltBytes;
  let ivBytes;
  let ctBytes;
  try {
    saltBytes = base64ToBytes(header.saltB64);
    ivBytes = base64ToBytes(header.verifierEnvelope.ivB64);
    ctBytes = base64ToBytes(header.verifierEnvelope.ctB64);
  } catch {
    return genericFailure;
  }

  if (saltBytes.length !== SALT_BYTES || ivBytes.length !== IV_BYTES || ctBytes.length < AUTH_TAG_BYTES) {
    return genericFailure;
  }

  try {
    const cryptoApi = getCryptoApi();
    const masterKey = await deriveMasterKeyFromPassphrase(passphrase, saltBytes, safeIterations);
    const verifierKey = await deriveDomainKey(masterKey, VERIFIER_DOMAIN);
    const aad = textEncoder.encode(VERIFIER_AAD);

    const decryptedBuf = await cryptoApi.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: ivBytes,
        additionalData: aad,
        tagLength: AUTH_TAG_BITS,
      },
      verifierKey,
      ctBytes
    );

    const decoded = JSON.parse(textDecoder.decode(new Uint8Array(decryptedBuf)));
    if (
      !decoded ||
      decoded.sentinel !== VERIFIER_SENTINEL ||
      decoded.format !== VAULT_FORMAT ||
      decoded.version !== VAULT_VERSION ||
      decoded.cipher !== 'AES-256-GCM' ||
      decoded.kdf !== 'PBKDF2-HMAC-SHA-512' ||
      decoded.iterations !== safeIterations ||
      decoded.saltB64 !== header.saltB64
    ) {
      return genericFailure;
    }

    return { ok: true, masterKey };
  } catch {
    return genericFailure;
  }
}

/**
 * Encrypts a JSON-serializable payload under a domain-separated HKDF-SHA-512 AES-256-GCM key
 * with a fresh 96-bit CSPRNG IV and canonical AAD binding `(domain, recordId)`.
 *
 * @param {CryptoKey} masterKey
 * @param {unknown} plaintextObj
 * @param {{ domain?: string, recordId?: string }} [options]
 * @returns {Promise<{
 *   format: 'freedom-vault-record',
 *   version: 1,
 *   alg: 'AES-256-GCM',
 *   domain: string,
 *   recordId: string,
 *   ivB64: string,
 *   ctB64: string,
 *   ts: number
 * }>}
 */
export async function encryptVaultRecord(
  masterKey,
  plaintextObj,
  { domain = 'connectors', recordId = 'default' } = {}
) {
  assertMasterKey(masterKey);
  const safeDomain = validateDomain(domain);
  const safeRecordId = validateRecordId(recordId);

  const json = JSON.stringify(plaintextObj);
  if (typeof json !== 'string') {
    throw new Error('Vault record plaintext must be JSON-serializable (not undefined).');
  }

  const cryptoApi = getCryptoApi();
  const domainKey = await deriveDomainKey(masterKey, safeDomain);
  const iv = new Uint8Array(IV_BYTES);
  cryptoApi.getRandomValues(iv);
  const aad = buildRecordAad(safeDomain, safeRecordId);
  const plaintextBytes = textEncoder.encode(json);

  let ciphertextBuf;
  try {
    ciphertextBuf = await cryptoApi.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: aad,
        tagLength: AUTH_TAG_BITS,
      },
      domainKey,
      plaintextBytes
    );
  } finally {
    plaintextBytes.fill(0);
  }

  return {
    format: RECORD_FORMAT,
    version: VAULT_VERSION,
    alg: 'AES-256-GCM',
    domain: safeDomain,
    recordId: safeRecordId,
    ivB64: bytesToBase64(iv),
    ctB64: bytesToBase64(new Uint8Array(ciphertextBuf)),
    ts: Date.now(),
  };
}

/**
 * Authenticates and decrypts a Freedom Vault record envelope. Enforces `expectedDomain` and
 * `expectedRecordId` (when provided) plus cryptographic AAD verification so any tampered
 * ciphertext, modified IV, record swap, or cross-domain replay fails cleanly.
 *
 * @param {CryptoKey} masterKey
 * @param {object} envelope
 * @param {{ expectedDomain?: string | null, expectedRecordId?: string | null }} [options]
 * @returns {Promise<{ ok: true, data: any, meta: { domain: string, recordId: string, ts: number | null } } | { ok: false, error: string }>}
 */
export async function decryptVaultRecord(
  masterKey,
  envelope,
  { expectedDomain = null, expectedRecordId = null } = {}
) {
  try {
    assertMasterKey(masterKey);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid vault masterKey.' };
  }

  if (!isVaultRecordEnvelope(envelope)) {
    return { ok: false, error: 'Malformed vault record envelope.' };
  }

  let domain;
  let recordId;
  try {
    domain = validateDomain(envelope.domain);
    recordId = validateRecordId(envelope.recordId);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid vault record metadata.' };
  }

  if (expectedDomain !== null && expectedDomain !== undefined && domain !== expectedDomain) {
    return {
      ok: false,
      error: `Vault record domain mismatch: expected "${expectedDomain}", got "${domain}".`,
    };
  }
  if (expectedRecordId !== null && expectedRecordId !== undefined && recordId !== expectedRecordId) {
    return {
      ok: false,
      error: `Vault record ID mismatch: expected "${expectedRecordId}", got "${recordId}".`,
    };
  }

  let ivBytes;
  let ctBytes;
  try {
    ivBytes = base64ToBytes(envelope.ivB64);
    ctBytes = base64ToBytes(envelope.ctB64);
  } catch {
    return { ok: false, error: 'Vault record contains invalid base64 IV or ciphertext.' };
  }

  if (ivBytes.length !== IV_BYTES || ctBytes.length < AUTH_TAG_BYTES) {
    return { ok: false, error: 'Vault record IV or ciphertext length is invalid.' };
  }

  try {
    const cryptoApi = getCryptoApi();
    const domainKey = await deriveDomainKey(masterKey, domain);
    const aad = buildRecordAad(domain, recordId);

    const plaintextBuf = await cryptoApi.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: ivBytes,
        additionalData: aad,
        tagLength: AUTH_TAG_BITS,
      },
      domainKey,
      ctBytes
    );

    const plainBytes = new Uint8Array(plaintextBuf);
    let data;
    try {
      data = JSON.parse(textDecoder.decode(plainBytes));
    } finally {
      plainBytes.fill(0);
    }

    return {
      ok: true,
      data,
      meta: {
        domain,
        recordId,
        ts: Number.isFinite(Number(envelope.ts)) ? Number(envelope.ts) : null,
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Vault decryption failed: invalid key, tampered ciphertext/IV, or AAD mismatch.',
    };
  }
}

/**
 * Inspects runtime security capabilities cleanly across browsers, Web Workers, and Node.js 22.
 */
export function detectSecurityCapabilities() {
  const hasCrypto = Boolean(globalThis.crypto);
  const hasSubtleCrypto = Boolean(hasCrypto && globalThis.crypto.subtle);
  const hasGetRandomValues = Boolean(hasCrypto && typeof globalThis.crypto.getRandomValues === 'function');
  const isBrowserLike = typeof globalThis.window !== 'undefined';
  const isSecureContext =
    typeof globalThis.isSecureContext === 'boolean' ? globalThis.isSecureContext : false;
  const hasWebAuthn = typeof globalThis.PublicKeyCredential === 'function';
  const crossOriginIsolated = Boolean(globalThis.crossOriginIsolated);
  const vaultReady = Boolean(hasSubtleCrypto && hasGetRandomValues && (!isBrowserLike || isSecureContext));

  return {
    cryptoSubtle: hasSubtleCrypto,
    hasSubtleCrypto,
    hasGetRandomValues,
    isSecureContext,
    publicKeyCredential: hasWebAuthn,
    webAuthnPasskeyReady: hasWebAuthn,
    crossOriginIsolated,
    vaultReady,
    runtime: isBrowserLike ? 'browser' : 'node-or-worker',
    cipher: VAULT_CRYPTO_SPEC.symmetricCipher,
    kdf: VAULT_CRYPTO_SPEC.kdf,
    subkeyDerivation: VAULT_CRYPTO_SPEC.subkeyDerivation,
  };
}
