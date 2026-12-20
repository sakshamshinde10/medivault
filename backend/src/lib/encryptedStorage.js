import { Readable } from 'node:stream'
import { decryptBuffer, encryptBuffer } from './crypto/envelope.js'

/**
 * SecureFileStorageService wrapper.
 * Encrypts every uploaded medical file (PDF, JPEG, PNG) with AES-256-GCM envelope encryption
 * BEFORE storing it in the underlying backend (Supabase private bucket or local disk).
 * Decrypts strictly inside authenticated backend reads/streams. Never stores plaintext bytes.
 */
export function createEncryptedStorage(inner) {
  return {
    async ensureBucket(maxBytes) {
      return inner.ensureBucket?.(maxBytes)
    },
    async put(key, buffer, _contentType) {
      const encrypted = encryptBuffer(buffer)
      return inner.put(key, encrypted, 'application/octet-stream')
    },
    async read(key) {
      const encrypted = await inner.read(key)
      return decryptBuffer(encrypted)
    },
    async stream(key) {
      const plain = await this.read(key)
      return Readable.from(plain)
    },
    remove: (key) => inner.remove(key),
  }
}
