import { createHash } from 'node:crypto'

/**
 * KeyManagementService (KMS abstraction).
 *
 * Production: supply a 32-byte base64/hex KEK via ENCRYPTION_MASTER_KEY (sourced from AWS KMS,
 * GCP KMS, Azure Key Vault, or Vault/Render Secrets) and version id via ENCRYPTION_KEY_ID.
 * Rotation: move older KEKs into ENCRYPTION_PREVIOUS_KEYS (JSON map: { "v1": "<base64Key>" }).
 * Test mode ONLY: derives an ephemeral deterministic key if no env key is set so unit tests run
 * without secrets. Outside NODE_ENV=test, a missing key throws loudly — never falls back to plaintext.
 */

const parseKey = (raw, label) => {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  let buf
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    buf = Buffer.from(trimmed, 'hex')
  } else {
    buf = Buffer.from(trimmed, 'base64')
  }
  if (buf.length !== 32) {
    throw new Error(`${label} must decode to exactly 32 bytes (256 bits) for AES-256-GCM.`)
  }
  return buf
}

export class EncryptionConfigError extends Error {
  constructor(message, code = 'ENCRYPTION_KEY_MISSING') {
    super(message)
    this.name = 'EncryptionConfigError'
    this.code = code
  }
}

export function createKeyManager({
  env = process.env.NODE_ENV || 'development',
  activeKeyId = process.env.ENCRYPTION_KEY_ID || 'v1',
  masterKey = process.env.ENCRYPTION_MASTER_KEY,
  previousKeysJson = process.env.ENCRYPTION_PREVIOUS_KEYS,
} = {}) {
  const keys = new Map()

  const primary = parseKey(masterKey, 'ENCRYPTION_MASTER_KEY')
  if (primary) {
    keys.set(activeKeyId, primary)
  } else if (env === 'test') {
    keys.set(activeKeyId, createHash('sha256').update('medpass-test-only-kek-do-not-use').digest())
  }

  if (previousKeysJson) {
    let parsed
    try {
      parsed = JSON.parse(previousKeysJson)
    } catch {
      throw new EncryptionConfigError('ENCRYPTION_PREVIOUS_KEYS must be valid JSON.', 'INVALID_KEYRING')
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new EncryptionConfigError('ENCRYPTION_PREVIOUS_KEYS must be a JSON object.', 'INVALID_KEYRING')
    }
    for (const [kid, raw] of Object.entries(parsed)) {
      const k = parseKey(raw, `ENCRYPTION_PREVIOUS_KEYS.${kid}`)
      if (k && !keys.has(kid)) keys.set(kid, k)
    }
  }

  return {
    activeKeyId,
    isConfigured: () => keys.has(activeKeyId),
    listKeyIds: () => [...keys.keys()],
    getActiveKey() {
      const key = keys.get(activeKeyId)
      if (!key) {
        throw new EncryptionConfigError(
          `Encryption key "${activeKeyId}" is not configured. Set ENCRYPTION_MASTER_KEY (32-byte base64 or hex).`,
        )
      }
      return { keyId: activeKeyId, key }
    },
    getKey(keyId) {
      const key = keys.get(keyId)
      if (!key) {
        throw new EncryptionConfigError(
          `Encryption key "${keyId}" is not available in the active keyring.`,
          'ENCRYPTION_KEY_NOT_FOUND',
        )
      }
      return key
    },
  }
}

let defaultKeyManager = null
export function getKeyManager() {
  if (!defaultKeyManager) defaultKeyManager = createKeyManager()
  return defaultKeyManager
}
export function setKeyManager(km) {
  defaultKeyManager = km
}
export function resetKeyManager() {
  defaultKeyManager = null
}
