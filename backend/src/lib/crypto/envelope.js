import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { getKeyManager } from './kms.js'

/**
 * Authenticated AES-256-GCM envelope encryption.
 * Every encryption operation generates:
 *   - a unique 32-byte Data Encryption Key (DEK)
 *   - a unique 12-byte IV to wrap the DEK with the active Key Encryption Key (KEK)
 *   - a unique 12-byte IV to encrypt the payload with the DEK
 *
 * Never falls back to plaintext on encryption or decryption failure.
 */

export const ENC_VERSION = 1
export const ENC_ALG = 'aes-256-gcm'
export const ENC_PREFIX = '__enc1:'
export const FILE_MAGIC = Buffer.from('MPENC1\n', 'ascii')

export class CryptoError extends Error {
  constructor(message, code = 'DECRYPTION_FAILED') {
    super(message)
    this.name = 'CryptoError'
    this.code = code
  }
}

export const isEncryptedString = (value) =>
  typeof value === 'string' && value.startsWith(ENC_PREFIX)

export const isEncryptedBuffer = (buf) =>
  Buffer.isBuffer(buf) &&
  buf.length > FILE_MAGIC.length + 4 &&
  buf.subarray(0, FILE_MAGIC.length).equals(FILE_MAGIC)

function gcmEncrypt(key, plaintext) {
  const iv = randomBytes(12)
  const cipher = createCipheriv(ENC_ALG, key, iv)
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()])
  const tag = cipher.getAuthTag()
  return { iv, tag, ct }
}

function gcmDecrypt(key, iv, tag, ct) {
  const decipher = createDecipheriv(ENC_ALG, key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ct), decipher.final()])
}

/** Creates an envelope header + ciphertext bytes for any Buffer payload. */
function buildEnvelope(plaintextBuf, keyManager = getKeyManager()) {
  const { keyId, key: kek } = keyManager.getActiveKey()
  const dek = randomBytes(32)
  const wrapped = gcmEncrypt(kek, dek)
  const payload = gcmEncrypt(dek, plaintextBuf)
  return {
    header: {
      v: ENC_VERSION,
      alg: ENC_ALG,
      kid: keyId,
      dek: wrapped.ct.toString('base64'),
      dkIv: wrapped.iv.toString('base64'),
      dkTag: wrapped.tag.toString('base64'),
      iv: payload.iv.toString('base64'),
      tag: payload.tag.toString('base64'),
    },
    ct: payload.ct,
  }
}

function openEnvelope(header, ctBuf, keyManager = getKeyManager()) {
  if (!header || header.v !== ENC_VERSION) {
    throw new CryptoError(`Unsupported encryption version: ${header?.v}`, 'UNSUPPORTED_ENC_VERSION')
  }
  if (header.alg !== ENC_ALG) {
    throw new CryptoError(`Unsupported encryption algorithm: ${header.alg}`, 'UNSUPPORTED_ENC_ALG')
  }
  const kek = keyManager.getKey(header.kid)
  let dek
  try {
    dek = gcmDecrypt(
      kek,
      Buffer.from(header.dkIv, 'base64'),
      Buffer.from(header.dkTag, 'base64'),
      Buffer.from(header.dek, 'base64'),
    )
  } catch {
    throw new CryptoError('Failed to unwrap data encryption key.', 'DEK_UNWRAP_FAILED')
  }
  try {
    return gcmDecrypt(
      dek,
      Buffer.from(header.iv, 'base64'),
      Buffer.from(header.tag, 'base64'),
      ctBuf,
    )
  } catch {
    throw new CryptoError('Ciphertext authentication failed (tampered or wrong key).', 'DECRYPTION_FAILED')
  }
}

/** Encrypts a UTF-8 string into an opaque `__enc1:<base64>` envelope. Idempotent. */
export function encryptString(value, keyManager = getKeyManager()) {
  if (value === null || value === undefined || value === '') return value
  const str = String(value)
  if (isEncryptedString(str)) return str
  const { header, ct } = buildEnvelope(Buffer.from(str, 'utf8'), keyManager)
  const envelope = JSON.stringify({ ...header, ct: ct.toString('base64') })
  return `${ENC_PREFIX}${Buffer.from(envelope, 'utf8').toString('base64')}`
}

/** Decrypts an `__enc1:<base64>` string envelope back to UTF-8. Never returns raw ciphertext. */
export function decryptString(value, keyManager = getKeyManager()) {
  if (value === null || value === undefined || value === '') return value
  if (!isEncryptedString(value)) return value
  let parsed
  try {
    const raw = Buffer.from(value.slice(ENC_PREFIX.length), 'base64').toString('utf8')
    parsed = JSON.parse(raw)
  } catch {
    throw new CryptoError('Malformed encryption envelope.', 'MALFORMED_ENVELOPE')
  }
  const { ct, ...header } = parsed
  if (typeof ct !== 'string') {
    throw new CryptoError('Missing ciphertext in envelope.', 'MALFORMED_ENVELOPE')
  }
  return openEnvelope(header, Buffer.from(ct, 'base64'), keyManager).toString('utf8')
}

/** Encrypts a raw Buffer (PDF, image, etc.) into `MPENC1\n<uint32be><json><ciphertext>`. */
export function encryptBuffer(buf, keyManager = getKeyManager()) {
  if (!Buffer.isBuffer(buf)) buf = Buffer.from(buf)
  if (isEncryptedBuffer(buf)) return buf
  const { header, ct } = buildEnvelope(buf, keyManager)
  const headerBytes = Buffer.from(JSON.stringify(header), 'utf8')
  const len = Buffer.allocUnsafe(4)
  len.writeUInt32BE(headerBytes.length, 0)
  return Buffer.concat([FILE_MAGIC, len, headerBytes, ct])
}

/** Decrypts a binary `MPENC1\n` buffer back to its original bytes. Rejects plaintext/tampering. */
export function decryptBuffer(buf, keyManager = getKeyManager()) {
  if (!Buffer.isBuffer(buf)) buf = Buffer.from(buf)
  if (!isEncryptedBuffer(buf)) {
    throw new CryptoError('Stored file is not in encrypted MPENC1 format.', 'UNENCRYPTED_FILE')
  }
  const headerLen = buf.readUInt32BE(FILE_MAGIC.length)
  const headerStart = FILE_MAGIC.length + 4
  const headerEnd = headerStart + headerLen
  if (headerEnd > buf.length) {
    throw new CryptoError('Corrupted encrypted file header.', 'MALFORMED_ENVELOPE')
  }
  let header
  try {
    header = JSON.parse(buf.subarray(headerStart, headerEnd).toString('utf8'))
  } catch {
    throw new CryptoError('Malformed encrypted file header.', 'MALFORMED_ENVELOPE')
  }
  return openEnvelope(header, buf.subarray(headerEnd), keyManager)
}

/** Strict decrypt helper that fails loudly if the input string is not encrypted. */
export function requireDecryptedString(value, keyManager = getKeyManager()) {
  if (value === null || value === undefined || value === '') return value
  if (!isEncryptedString(value)) {
    throw new CryptoError('Expected encrypted field value.', 'UNENCRYPTED_FIELD')
  }
  return decryptString(value, keyManager)
}
