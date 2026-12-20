# MedPass / MediVault — Security & Encryption Architecture

This document describes the application-level encryption, key management, file protection, vector-search privacy, migration procedure, and residual risks implemented in the backend.

## 1. Encryption Standard & Envelope Format

- **Algorithm:** Authenticated **AES-256-GCM** using Node.js built-in `node:crypto` (`backend/src/lib/crypto/envelope.js`).
- **Envelope Encryption:** Every encrypted string or binary file gets:
  - A unique **32-byte Data Encryption Key (DEK)**.
  - A unique **12-byte IV** wrapping the DEK under the active **Key Encryption Key (KEK)**.
  - A unique **12-byte IV** encrypting the payload under the DEK.
  - **16-byte GCM authentication tags** for both DEK wrap and payload.
- **No Plaintext Fallback:** Missing keys, wrong keys, unsupported versions, or tampered ciphertext/tags always throw explicit `CryptoError` / `EncryptionConfigError` exceptions.
- **String Format:** `__enc1:<base64(JSON({ v, alg, kid, dek, dkIv, dkTag, iv, tag, ct }))>`
- **Binary File Format:** `MPENC1\n` + 4-byte uint32 header length + JSON envelope header + raw ciphertext bytes.

## 2. Key Management (`backend/src/lib/crypto/kms.js`)

| Environment Variable | Purpose |
|---|---|
| `ENCRYPTION_MASTER_KEY` | Active 32-byte KEK (base64 or 64-char hex). Required in production (`loadConfig()` fails startup if missing). |
| `ENCRYPTION_KEY_ID` | Key version label (default `v1`). Stored as non-secret metadata in each envelope. |
| `ENCRYPTION_PREVIOUS_KEYS` | Optional JSON map `{ "v1": "<base64Key>" }` of retired KEKs kept for decryption during key rotation. |

- **Production KMS:** Source `ENCRYPTION_MASTER_KEY` from AWS KMS, GCP KMS, Azure Key Vault, HashiCorp Vault, or your host's encrypted secret manager (Render Environment Secrets). **Never** store KEKs in MongoDB, Git, or frontend bundles.
- **Key Rotation:**
  1. Generate a new 32-byte KEK.
  2. Move the old key into `ENCRYPTION_PREVIOUS_KEYS` under its existing `keyId` (e.g. `{"v1":"<old>"}`).
  3. Set `ENCRYPTION_KEY_ID=v2` and `ENCRYPTION_MASTER_KEY=<new>`.
  4. Restart API — new writes use `v2`, old records remain decryptable via `v1`.
  5. Re-encrypt old records as needed and retire `v1` once zero envelopes reference `v1`.

## 3. Data Classification (`backend/src/lib/crypto/classifier.js`)

| Collection / Store | Encrypted Fields (Opaque in Raw DB) | Approved Readable Metadata |
|---|---|---|
| `medicaldocuments` | `facility`, `sourceText[]`, `fields[].value`, `fields[].original`, `fields[].unit`, `fields[].reference`, plus binary file bytes in storage | `_id`, `patientId`, `status`, `date`, `mimeType`, `size`, `sha256`, timestamps, `deletedAt` |
| `consultations` | `complaint`, `symptoms`, `symptomDuration`, `medicalHistory`, `knownAllergies`, `currentMedications`, `observations`, `examinationNotes`, `diagnosis`, `assessment`, `plan`, `additionalNotes`, `amendments[].text`, `amendments[].reason` | `_id`, `doctorId`, `doctorName`, `patientId`, `patientName`, `patientCode`, `status`, `visitDate`, `followUpDate`, timestamps |
| `prescriptions` | `diagnosis`, `advice`, `medicines[]` (all text fields), `laboratoryTests[]` (all text fields) | `_id`, `number`, `version`, `doctorId`, `doctorName`, `patientId`, `patientName`, `patientCode`, `status`, `signedAt`, timestamps |
| `patientprofiles` | `conditions[]`, `allergies[]`, `medications[]`, `surgeries[]`, `hospitalisations[]` | `_id`, `patientId`, `fullName`, `dateOfBirth`, `gender`, `bloodGroup`, `city`, `state`, `preferredLanguage`, `accessibility[]`, `completedAt` |
| Supabase `document_chunks` | `content` (encrypted before REST `POST` to Supabase) | `id`, `patient_id`, `document_id`, `doc_hash`, `created_at` |

## 4. Secure File Storage (`backend/src/lib/encryptedStorage.js`)

Every file written through `storage.put()` is encrypted into `MPENC1\n` bytes **before** hitting Supabase Storage (`public: false`) or local disk. Files are only decrypted inside authenticated backend endpoints (`GET /api/v1/documents/:id/file`, doctor share session endpoints) with `Cache-Control: no-store`.

## 5. RAG, `pgvector` & External AI Privacy Boundary

- `document_chunks.content` is encrypted with AES-256-GCM before persisting to Supabase PostgreSQL.
- Row Level Security (RLS) blocks all non-service-role access; `match_chunks` requires `match_patient = req.auth.id`.
- On soft-delete, `deleteMissing()` immediately removes associated chunks and embeddings.
- **Residual Risks (be explicit):**
  1. `embedding vector(768)` values must remain searchable float arrays inside private RLS-protected Postgres so cosine similarity search works.
  2. When Gemini or Groq is invoked for extraction, chat, or smart prescription review, only the minimum required decrypted context is sent over HTTPS inside the trusted backend; external AI providers necessarily process that decrypted input under their API terms.
  3. Browsers cannot physically prevent OS-level screenshots or external cameras; MedPass uses watermarking, `no-store` headers, and session revocation as deterrence and audit controls.

## 6. Migrating Existing Plaintext Data

Always take a verified MongoDB + Storage backup first, then run:

```bash
cd backend
# 1. Inspect without modifying data
node --env-file=.env scripts/migrate-encrypt.mjs --dry-run

# 2. Encrypt & verify round-trip decryption
node --env-file=.env scripts/migrate-encrypt.mjs
```

The script is idempotent and prints only counts (`inspected`, `encrypted`, `alreadyEncrypted`, `failed`) — never medical text or keys.

## 7. Deployment Checklist

- [ ] Generate and store a 32-byte `ENCRYPTION_MASTER_KEY` in Render secrets (separate keys for dev/staging/prod).
- [ ] Verify Supabase bucket `documents` has `public: false`.
- [ ] Confirm `backend/sql/vector_setup.sql` has been applied (RLS enabled on `document_chunks`).
- [ ] Run `migrate-encrypt.mjs --dry-run`, then `migrate-encrypt.mjs`, against existing Atlas data.
- [ ] Enable encrypted automated backups for MongoDB Atlas and Supabase.
- [ ] Confirm no `ENCRYPTION_*` or `GEMINI_*` variables use `VITE_` prefixes.
