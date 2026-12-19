# MediVault — AI-Powered Digital Health Passport

> **Your health records. One intelligent passport.**

MediVault lets people (especially from rural and underserved communities) consolidate scattered prescriptions, lab reports and discharge summaries into one structured, searchable, multilingual health passport — and share selected records with doctors through time-limited, revocable access.

**Status:** planning / architecture. No application code yet. All data used in the hackathon is **synthetic**.

**Safety positioning:** MediVault organises and explains *recorded* information. It does not diagnose, validate prescriptions, recommend treatment, or guarantee clinical correctness. Extracted data is labelled *AI-extracted* until the patient confirms it.

---

## 1. Problem-statement coverage

| Problem-statement requirement | How MediVault meets it | Where |
|---|---|---|
| Extract info from sample prescriptions, reports, discharge summaries | Gemini multimodal extraction → Zod-validated structured JSON, with per-field confidence | §6.1 |
| Personalised chronological timeline | Derived from structured `medicalRecords` by date | §6.3 |
| Flag **missing** records for human review | Deterministic gap detector over document dates | §6.3 |
| Flag **conflicting** records for human review | Deterministic conflict detector (drug dose, lab value, allergy) | §6.3 |
| Simplify medical terminology, preserve originals, indicate uncertainty | Plain-language explanations in EN/HI/MR shown *beside* the original term, source link and uncertainty badge | §6.5 |
| Time-limited, revocable selective sharing | Hashed tokens, QR/link, doctor binding, expiry, revocation, access log | §6.6 |
| Retrieve relevant info with references to documents | RAG over approved records with validated document + page citations | §6.4 |
| Language barriers | English, Hindi, Marathi UI and AI output | §6.5 |
| *(Optional)* Tamper-evident integrity | SHA-256 anchoring + consent ledger on a testnet | §6.7 |

---

## 2. Technology stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, Tailwind CSS, shadcn/ui, React Router, Recharts, i18next (EN/HI/MR) |
| Backend | Node.js (ES modules), Express, Mongoose, Zod, JWT, bcrypt, Multer, Helmet, express-rate-limit |
| Structured data | MongoDB Atlas |
| Vector search | Qdrant |
| Cloud AI | Gemini API — multimodal document understanding, complex extraction, Marathi/Hindi output when needed |
| Local AI | Ollama — routine RAG answers, simple explanations, embeddings |
| AI orchestration | LangChain.js (RAG), LangGraph.js (Health Intelligence Agent) |
| File storage | Private bucket (Supabase Storage or Cloudinary authenticated), streamed through the backend |
| QR | `qrcode` npm package |
| Integrity (optional) | Solidity, Hardhat, ethers.js, testnet or local Hardhat node |
| Deployment | Vercel (frontend), Render (backend), MongoDB Atlas, Qdrant Cloud, Ollama on the demo machine |

---

## 3. System architecture

```mermaid
flowchart LR
  subgraph Client
    P[Patient Web App\nReact]
    D[Doctor Portal\nReact]
  end

  subgraph Backend["Express Backend (all authorisation lives here)"]
    AUTH[Auth + RBAC middleware]
    DOC[Document service]
    HEALTH[Health data service\ntimeline, detectors]
    SHARE[Sharing service]
    CHAT[Chat / RAG service]
    AGENT[Health Intelligence Agent\nLangGraph.js]
    ROUTER[aiRouter.service.js]
    CHAIN[Integrity service\noptional]
  end

  P --> AUTH
  D --> AUTH
  AUTH --> DOC & HEALTH & SHARE & CHAT & AGENT
  CHAT --> ROUTER
  AGENT --> ROUTER
  DOC --> ROUTER
  DOC --> CHAIN
  SHARE --> CHAIN

  ROUTER -->|complex / multimodal| GEM[(Gemini API)]
  ROUTER -->|routine text + embeddings| OLL[(Ollama\nlocal, authenticated proxy)]

  DOC --> FS[(Private file storage)]
  DOC & HEALTH & SHARE --> MONGO[(MongoDB)]
  CHAT & AGENT --> QD[(Qdrant)]
  CHAT & AGENT --> MONGO
  CHAIN --> BC[(Testnet / local chain)]
```

**Principles**

1. The **backend is the only trust boundary**. The LLM never decides who may see what.
2. **MongoDB is the source of truth** for facts and numbers. Qdrant is only a search index over approved text.
3. **Original files and page text are immutable.** Patient edits change only structured records.
4. **Gemini is called once per document** and the result is cached in MongoDB.
5. **Provider selection is configuration**, separate from business logic.

---

## 4. AI model router

`backend/src/services/ai/aiRouter.service.js` maps a *task* to a *provider*. Business code calls `ai.run("ragAnswer", input)` and never imports a provider SDK.

```js
// config/aiPolicy.js  (changeable without touching business logic)
export const taskProvider = {
  documentExtraction:     "gemini",
  prescriptionAnalysis:   "gemini",
  complexMedicalSummary:  "gemini",
  doctorVisitSummary:     "gemini",
  documentSummary:        "ollama",
  ragAnswer:              "ollama",
  simpleExplanation:      "ollama",
  marathiHindiExplanation:"gemini",   // small local models are weak here; evaluate before moving to ollama
  embedding:              "ollama",
};
export const fallback = { ollama: "gemini" };   // used if Ollama is unreachable
```

| Concern | Rule |
|---|---|
| Quota | Cache extraction by `sha256`; never re-extract an unchanged file |
| Embeddings | One model per Qdrant collection (collection name includes model + version). Same model for documents and queries |
| Ollama exposure | Bound to localhost, reached only through an authenticated proxy or tunnel. Never publicly open |
| Failure | Router retries once, then falls back; response records which provider answered |
| Output | Every LLM response that feeds the system is validated with Zod; invalid output is retried once, then rejected |
| Prompt injection | Document text is passed as delimited *data*; prompts state it contains no instructions |

---

## 5. Database design

### 5.1 MongoDB collections

#### `users`
| Field | Type | Notes |
|---|---|---|
| `_id` | ObjectId | |
| `name`, `email` (unique) | String | |
| `passwordHash` | String | bcrypt |
| `role` | `"patient" \| "doctor"` | |
| `preferredLanguage` | `"en" \| "hi" \| "mr"` | |
| `doctorInfo` | `{ registrationNo, hospital, verified }` | doctors only; `verified` is mocked for the demo |
| `createdAt`, `lastLoginAt` | Date | |

#### `patientProfiles`
`userId` (unique ref), `dateOfBirth`, `sex`, `bloodGroup`, `emergencyContact {name, phone, relation}`, `selfReportedAllergies[]`, `selfReportedConditions[]`, `updatedAt`.
*Self-reported values are labelled "patient-reported" and kept separate from extracted records.*

#### `medicalDocuments`  (one per uploaded file)
| Field | Notes |
|---|---|
| `userId` | owner; every query filters on it |
| `fileStorageKey`, `originalFileName`, `mimeType`, `sizeBytes`, `pageCount` | file is private |
| `sha256` | integrity + extraction cache key |
| `documentType` | `prescription \| lab_report \| blood_report \| discharge_summary \| medical_certificate \| other` |
| `documentDate`, `hospitalName`, `doctorName` | nullable |
| `processingStatus` | `uploaded → processing → needs_review → approved` or `failed` |
| `extraction` | `{ provider, model, promptVersion, extractedAt, durationMs }` |
| `chain` | `{ txHash, network, anchoredAt }` (optional) |
| `createdAt` | |

Indexes: `{userId, createdAt:-1}`, `{userId, sha256}` (unique, blocks duplicates), `{userId, documentDate}`.

#### `documentPages`  (immutable source text — the basis of page citations)
`documentId`, `userId`, `pageNumber`, `text`, `textSource` (`"pdf_text" | "gemini_ocr"`).
Index: `{documentId, pageNumber}` unique.

#### `medicalRecords`  (structured extraction, one per document, patient-editable)
```jsonc
{
  "userId": "...", "documentId": "...",
  "recordDate": "2026-03-10",
  "documentType": "blood_report",
  "hospitalName": "Example Diagnostic Centre",
  "doctorName": null,
  "diagnoses": [
    { "id": "d1", "name": "Anaemia", "sourcePage": 1, "evidenceQuote": "...", "confidence": "high",
      "verification": "extracted" }          // extracted | patient_confirmed | patient_edited | rejected
  ],
  "medicines": [
    { "id": "m1", "name": "Metformin", "nameNormalized": "metformin",
      "dosage": "500 mg", "doseValue": 500, "doseUnit": "mg",
      "frequency": "twice daily", "duration": null, "sourcePage": 1,
      "confidence": "review_required", "verification": "extracted" }
  ],
  "testResults": [
    { "id": "t1", "testName": "Hemoglobin", "testNameNormalized": "hemoglobin",
      "value": 10.2, "unit": "g/dL", "referenceRange": "12-16", "flag": "low",
      "sourcePage": 2, "confidence": "review_required", "verification": "extracted" }
  ],
  "allergies": [],
  "procedures": [],
  "hospitalization": { "admitted": null, "discharged": null },
  "uncertainFields": [ { "path": "testResults[0].value", "reason": "Blurry digit" } ],
  "reviewStatus": "pending",                 // pending | approved
  "reviewedAt": null,
  "schemaVersion": 1
}
```
Rules: absent values are `null`, never guessed. `evidenceQuote` is checked server-side against `documentPages.text`; a quote that does not appear lowers confidence to `review_required`. Indexes: `{userId, recordDate}`, `{userId, "testResults.testNameNormalized"}`, `{userId, "medicines.nameNormalized"}`, `{documentId}` unique.

#### `flags`  (missing / conflicting / low-confidence items for human review)
`userId`, `type` (`conflict | missing_period | low_confidence`), `subtype` (`dose_mismatch | lab_value_mismatch | allergy_mismatch | gap`), `description` (neutral wording), `relatedRecordIds[]`, `relatedDocumentIds[]`, `details` (structured evidence, e.g. both doses), `status` (`open | dismissed | resolved`), `detectedBy` (`rule:<name>`), `createdAt`, `resolvedAt`, `resolutionNote`.
Index: `{userId, status, type}`. Flags are regenerated when records are approved/edited (idempotent via a deterministic `fingerprint` field, unique per user).

#### `chatSessions`
`userId`, `title`, `language`, `messages[]` of `{ role, content, citations[{documentId, pageNumber, chunkId, label}], notFound, provider, model, createdAt }`.

#### `sharePermissions`
| Field | Notes |
|---|---|
| `patientId` | owner |
| `doctorId` | `null` until redeemed; then bound to the redeeming doctor |
| `tokenHash` | SHA-256 of a 32-byte random token; the raw token is shown once |
| `recipientLabel`, `purpose` | e.g. "Dr. Rao — follow-up" |
| `allowedDocumentIds[]` | exact scope |
| `includeTimeline` | timeline is filtered to allowed documents |
| `expiresAt`, `revokedAt`, `redeemedAt` | |
| `createdAt` | |

Indexes: `{tokenHash}` unique, `{patientId, createdAt:-1}`, `{doctorId}`.
A permission is **valid** only if `revokedAt == null && expiresAt > now`.

#### `accessLogs`
`permissionId`, `patientId`, `doctorId`, `documentId` (nullable), `action` (`redeem | view_summary | view_timeline | view_document | download | denied_expired | denied_revoked | denied_scope | denied_unbound`), `ip`, `userAgent`, `accessedAt`.
Append-only: no update/delete routes. Index: `{patientId, accessedAt:-1}`, `{permissionId}`.

#### `consentLedger`  *(optional, §6.7)*
`patientId`, `event` (`share_created | share_revoked`), `permissionId`, `payloadHash`, `txHash`, `network`, `createdAt`.

### 5.2 Qdrant

Collection name: `medical_chunks__<embeddingModel>__v1` (e.g. `medical_chunks__bge_m3__v1`). Vector size and distance (Cosine) follow the chosen model. **Switching embedding model = new collection + re-index.**

Payload per point:
```json
{
  "chunkId": "doc456:p2:c3",
  "patientId": "…", "documentId": "…", "documentName": "CBC March 2026",
  "documentType": "blood_report", "documentDate": "2026-03-10",
  "pageNumber": 2, "chunkText": "Hemoglobin: 10.2 g/dL (12-16)",
  "recordApproved": true
}
```
Payload indexes: `patientId` (keyword), `documentId` (keyword), `documentType` (keyword), `recordApproved` (bool).
Every query **must** include `patientId == <token user>` and `recordApproved == true`, set by the backend. Chunks are written only after the patient approves the record, and deleted with the document.

### 5.3 Entity relationships

```mermaid
erDiagram
  users ||--o| patientProfiles : has
  users ||--o{ medicalDocuments : owns
  medicalDocuments ||--|{ documentPages : "has pages"
  medicalDocuments ||--|| medicalRecords : "yields"
  users ||--o{ flags : "reviews"
  users ||--o{ chatSessions : has
  users ||--o{ sharePermissions : "grants (patient)"
  users ||--o{ sharePermissions : "redeems (doctor)"
  sharePermissions }o--o{ medicalDocuments : "allows"
  sharePermissions ||--o{ accessLogs : "records"
  medicalDocuments ||--o{ qdrant_chunks : "indexed as"
```

---

## 6. Workflow architecture

### 6.1 Upload → extraction → review

```mermaid
sequenceDiagram
  actor Pt as Patient
  participant FE as React
  participant API as Express
  participant FS as File storage
  participant R as aiRouter
  participant G as Gemini
  participant DB as MongoDB
  Pt->>FE: choose file(s)
  FE->>API: POST /api/documents/upload (JWT)
  API->>API: validate type, size, magic bytes
  API->>API: sha256 — duplicate? return existing
  API->>FS: store privately
  API->>DB: medicalDocuments {status: uploaded}
  API-->>FE: 202 {documentId}
  par background job
    API->>DB: status = processing
    API->>R: documentExtraction(file)
    R->>G: multimodal prompt + JSON schema
    G-->>R: structured JSON + per-page text
    R-->>API: result
    API->>API: Zod validate (retry once on failure)
    API->>API: verify evidenceQuotes, normalise names/doses
    API->>DB: documentPages, medicalRecords(pending), status = needs_review
  end
  FE->>API: poll GET /api/documents/:id
  Pt->>FE: review fields (uncertain ones highlighted)
  FE->>API: PATCH record / POST approve
  API->>DB: verification = patient_confirmed|patient_edited, reviewStatus = approved
  API->>API: trigger indexing (§6.2) and detectors (§6.3)
```

Extraction rules: unknown → `null`; every item has `sourcePage`, `confidence` and `evidenceQuote`; contradictions between documents are **never silently resolved**.

### 6.2 Indexing for retrieval (only approved records)

```mermaid
flowchart LR
  A[Record approved] --> B[Load documentPages]
  B --> C[Chunk by page + section\n+ one chunk per test/medicine line]
  C --> D[aiRouter.embedding → Ollama]
  D --> E[Upsert to Qdrant with metadata]
  E --> F[Mark document indexed]
```
Re-approval after an edit deletes that document's old points and re-indexes.

### 6.3 Timeline, missing-record and conflict detection

**Timeline** is derived at read time from `medicalRecords` (no duplicate collection): group by month, event types = document uploaded, diagnosis, medicine, lab result, hospitalisation, each linking to its document and page.

**Detectors** (deterministic code; the LLM may only *reword* the explanation):

| Detector | Rule | Output wording |
|---|---|---|
| Missing period | Between earliest and latest `recordDate`, list months with no document | "No documents on file for Feb 2026." Never implies missed care |
| Dose conflict | Same `nameNormalized`, different `doseValue/unit`, within a configurable window | "Two records list different doses for Metformin (250 mg vs 500 mg). Please review." |
| Lab conflict | Same test + same date + different value | "Two reports list different values for … on …" |
| Allergy conflict | Allergy present in one record, absent/contradicted in another | "Records differ on allergies." |
| Low confidence | Any item with `confidence = review_required` or an unverified quote | "Needs your confirmation." |

Flags go to `flags`, are shown on the timeline and dashboard, and the patient can dismiss or resolve with a note. The system never picks the "correct" value.

### 6.4 RAG assistant with verified citations

```mermaid
sequenceDiagram
  actor Pt as Patient
  participant API as Express
  participant R as aiRouter
  participant O as Ollama
  participant Q as Qdrant
  participant DB as MongoDB
  Pt->>API: POST /api/ai/chat {question, language}
  API->>API: authenticate → patientId from JWT
  API->>R: embedding(question)
  R->>O: embed (same model as index)
  API->>Q: search top-k WHERE patientId AND recordApproved
  API->>DB: numeric/date questions → structured query (latest, previous, difference)
  API->>R: ragAnswer(question, labelled sources)
  R->>O: generate JSON {answer, citedSourceIds, notFound}
  API->>API: citedSourceIds ⊆ retrieved? else drop; none left → "not found"
  API->>DB: save message + citations
  API-->>Pt: answer + [Doc, page] links
```

- Source labels (`[S1]…[Sn]`) are given to the model; the server maps them back to `documentId + page`. Unknown IDs are discarded.
- Numeric comparisons (previous vs latest hemoglobin, difference, dates, units) come from **MongoDB**, not vector similarity.
- If nothing relevant is retrieved: *"I couldn't find that in your uploaded records."*
- System prompt forbids diagnosis, treatment or dosage advice; a disclaimer is shown in the UI.

### 6.5 Accessible information (terminology + language)

- **Explain this report / term** → `simpleExplanation` returns `{ original, plainExplanation, language, sourceRef, uncertainty }`.
- The UI always shows: **original term and original document first**, plain language second, a "AI-generated explanation, not medical advice" label, and an uncertainty badge where extraction was uncertain.
- Language options EN / HI / MR for both UI (i18next) and AI output. Quality gate: if a local model's Marathi/Hindi output fails evaluation, the router sends those tasks to Gemini.

### 6.6 Sharing, redemption, revocation

```mermaid
sequenceDiagram
  actor Pt as Patient
  actor Dr as Doctor
  participant API as Express
  participant DB as MongoDB
  Pt->>API: POST /api/sharing/create {docIds, expiry, purpose, includeTimeline}
  API->>API: verify every docId belongs to patient
  API->>API: token = randomBytes(32)
  API->>DB: sharePermissions {tokenHash = sha256(token)}
  API-->>Pt: link + QR (token shown once)
  Dr->>API: login (role = doctor)
  Dr->>API: POST /api/sharing/redeem {token}
  API->>DB: find by hash; valid? (not revoked, not expired)
  API->>DB: bind doctorId, log "redeem"
  API-->>Dr: permission summary
  loop each request
    Dr->>API: GET /api/doctor/shared/:permissionId/documents/:docId
    API->>DB: re-check hash binding, expiry, revokedAt, doc ∈ allowedDocumentIds
    API->>DB: log view_document / denied_*
    API-->>Dr: file streamed (never a public URL)
  end
  Pt->>API: DELETE /api/sharing/:id
  API->>DB: revokedAt = now
  Note over Dr,API: next request → 403 denied_revoked (logged)
```

Doctor sees: allowed documents, a timeline filtered to those documents, and nothing else (no profile, no other documents, no chat history). Patient sees the full access history per permission.

### 6.7 Optional integrity layer (build only after the core demo works)

- On upload, anchor `sha256` on-chain; store `txHash` on the document. Verify button recomputes the hash → "matches the registered version / does not match".
- On share created/revoked, anchor a hash of the permission event to the `consentLedger`.
- Only hashes on-chain; a backend relayer wallet pays gas (testnet, with a local Hardhat node as a demo fallback).
- Claim: *unchanged since registration* — not *genuine* or *clinically correct*.

### 6.8 Health Intelligence Agent (LangGraph.js)

```mermaid
flowchart TD
  U[User request] --> I[Intent node]
  I -->|analyse history| P1[plan: timeline → search → compare → detect → summarise]
  I -->|doctor visit| P2[plan: meds + allergies → reports → compare → summary + questions]
  I -->|simple question| RAG[direct RAG]
  P1 & P2 --> T{{Tools}}
  T --> T1[searchMedicalRecords]
  T --> T2[getHealthTimeline]
  T --> T3[compareLabReports]
  T --> T4[detectMissingRecords]
  T --> T5[detectConflicts]
  T --> T6[generateHealthSummary]
  T1 & T2 & T3 & T4 & T5 & T6 --> S[Synthesis with citations]
  S --> V[Citation validation]
  V --> OUT[Draft for patient review]
```

Tools are plain, unit-testable functions that already enforce `patientId`; LangGraph only orchestrates them. The doctor-visit summary is a **draft the patient must review** before it can be attached to a share.

---

## 7. API reference (initial)

All routes except register/login require a JWT; patient routes verify ownership; doctor routes verify role and permission.

| Area | Endpoint | Notes |
|---|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | role chosen at registration (doctor flagged unverified for demo) |
| Profile | `GET/PUT /api/profile` | |
| Documents | `POST /api/documents/upload` | multipart, 202 + background job |
| | `GET /api/documents`, `GET /api/documents/:id` | status polling |
| | `GET /api/documents/:id/file` | authenticated stream |
| | `DELETE /api/documents/:id` | also removes pages, record, vectors |
| | `POST /api/ai/extract/:id` | manual re-extraction (rate-limited, bypasses cache explicitly) |
| Records | `GET /api/records/:documentId` | |
| | `PATCH /api/records/:documentId` | patient edits |
| | `POST /api/records/:documentId/approve` | triggers indexing + detectors |
| Health | `GET /api/health/timeline`, `GET /api/health/summary` | passport view |
| | `GET /api/health/flags`, `PATCH /api/health/flags/:id` | review / dismiss / resolve |
| | `GET /api/health/labs/:testName` | trend for charts |
| AI | `POST /api/ai/chat`, `POST /api/ai/explain` | |
| | `POST /api/ai/analyse-history`, `POST /api/ai/prepare-doctor-summary` | agent |
| Sharing | `POST /api/sharing/create`, `GET /api/sharing`, `DELETE /api/sharing/:id`, `GET /api/sharing/logs` | patient side |
| | `POST /api/sharing/redeem` | doctor side |
| Doctor | `GET /api/doctor/shared`, `GET /api/doctor/shared/:permissionId`, `.../documents/:docId`, `.../timeline` | permission re-checked each call |
| Integrity | `POST /api/integrity/verify/:documentId` | optional |

---

## 8. Project structure

```
medivault/
├─ README.md
├─ docs/                      # diagrams, demo script, API contract
├─ demo-data/                 # synthetic PDFs/images + expected JSON
├─ frontend/
│  └─ src/
│     ├─ app/                 # router, providers, auth context, i18n
│     ├─ components/ui/       # shadcn/ui
│     ├─ components/          # DocumentCard, ReviewPanel, TimelineItem, FlagBanner,
│     │                       # CitationChip, LanguageSwitcher, QRDialog, UncertaintyBadge
│     ├─ pages/
│     │  ├─ public/           # Home, HowItWorks, Features, Security, About, Login, Register
│     │  ├─ patient/          # Dashboard, Passport, Documents, DocumentDetail, Timeline,
│     │  │                    # Assistant, Share, Settings
│     │  └─ doctor/           # DoctorLogin, Redeem, SharedRecords, SharedDocument
│     ├─ lib/                 # api client, formatters
│     └─ locales/             # en.json hi.json mr.json
├─ backend/
│  ├─ src/
│  │  ├─ server.js  app.js
│  │  ├─ config/              # env.js, aiPolicy.js, db.js
│  │  ├─ models/              # User, PatientProfile, MedicalDocument, DocumentPage,
│  │  │                       # MedicalRecord, Flag, ChatSession, SharePermission, AccessLog
│  │  ├─ routes/              # auth, profile, documents, records, health, ai, sharing, doctor
│  │  ├─ controllers/
│  │  ├─ middleware/          # authenticate, requireRole, requireOwnership,
│  │  │                       # requireValidPermission, rateLimit, upload, errorHandler, validate
│  │  ├─ schemas/             # Zod: extraction, record, chat, sharing
│  │  ├─ services/
│  │  │  ├─ ai/               # aiRouter.service.js, providers/{gemini,ollama}.js, prompts/
│  │  │  ├─ extraction.service.js
│  │  │  ├─ normalize.service.js        # drug/test names, dose parsing
│  │  │  ├─ rag/              # chunker, indexer, retriever, citation validator
│  │  │  ├─ health/           # timeline, detectors (gap, conflict), labs trends
│  │  │  ├─ agent/            # graph.js, tools/*.js
│  │  │  ├─ sharing.service.js
│  │  │  ├─ storage.service.js
│  │  │  ├─ qdrant.service.js
│  │  │  └─ integrity.service.js        # optional
│  │  ├─ jobs/                # processDocument.job.js (in-process queue)
│  │  └─ utils/
│  ├─ test/                   # detectors, normalize, citation validation, share expiry/revoke
│  └─ .env.example
├─ contracts/                 # optional: MedicalIntegrity.sol, hardhat config, tests
└─ ollama-proxy/              # Caddy/nginx config with bearer auth (optional)
```

---

## 9. Security model

| Area | Control |
|---|---|
| Authentication | bcrypt; short-lived JWT in httpOnly cookie; login rate limit |
| Authorisation | RBAC (`patient`/`doctor`); `userId` always from the token; ownership check on every document/record query |
| Vector isolation | Server-set `patientId` + `recordApproved` filters on every Qdrant query |
| Files | Private storage; authenticated stream only; validate type/size/magic bytes |
| Share tokens | 32 random bytes, only SHA-256 stored; doctor-bound; expiry + revocation + scope re-checked per request |
| Auditability | Append-only `accessLogs`, including denied attempts |
| LLM safety | Document text treated as data; Zod-validated outputs; citations validated server-side; no medical advice |
| Ollama | localhost only; authenticated proxy/tunnel; endpoint allowlist |
| Platform | Helmet, strict CORS allowlist, HTTPS, input validation, no stack traces, secrets in env only |
| Privacy | Synthetic data only; no record text or prompts in logs |

---

## 10. Build plan (36–48 h, 4 people)

| Hours | Milestone (each ends with something runnable) |
|---|---|
| 0–3 | Repo, API contract (§5, §7), env keys, synthetic documents drafted |
| 3–10 | Auth, profile, uploads, private storage, dashboard shell, public site skeleton |
| 10–18 | Gemini extraction, Zod schema, review UI, normalisation |
| 18–26 | Timeline, detectors, Ollama embeddings, Qdrant indexing, RAG with citations, lab comparison |
| 26–34 | Doctor accounts, share/redeem/revoke, QR, access logs, doctor portal |
| 34–40 | LangGraph agent, multilingual pass, integration testing, security checks |
| 40–44 | Deploy (Vercel, Render, Atlas, Qdrant Cloud); Ollama local or tunnelled |
| 44–48 | Bug fixes, optional integrity layer, slides, demo rehearsal, backup dataset |

| Member | Owns |
|---|---|
| 1 Frontend | Public site, patient app, doctor portal, i18n |
| 2 Backend | Express, auth, models, uploads, sharing, logs |
| 3 AI | aiRouter, extraction, embeddings, Qdrant, RAG, agent |
| 4 Integration/QA | Demo data, contracts, E2E tests, deployment, presentation |

**Priority if time runs out:** upload+extraction+review → timeline+flags → cited RAG → sharing+revoke+logs → multilingual → agent → integrity layer.

---

## 11. Demo (≈3–4 min) and synthetic data

Prepare 3–4 synthetic documents, **pre-processed** so the demo never depends on live quota:

1. Blood report, Jan 2026 (hemoglobin 11.0 g/dL).
2. Blood report, Mar 2026 (hemoglobin 10.2 g/dL) — used for "previous vs latest".
3. Prescription, Mar 2026 — Metformin **500 mg**.
4. Discharge summary, Jun 2026 — lists Metformin **250 mg** (→ conflict flag) and a recorded allergy. Feb/Apr/May show as "no documents on file".

Flow: login → upload (one live, rest pre-loaded) → review uncertain field → timeline with flags → ask "What was my previous hemoglobin value?" with citation → Marathi explanation → create QR share → doctor redeems and views only allowed documents → revoke → doctor refresh denied → access log.

---

## 12. Environment variables (`backend/.env.example`)

```
PORT=5000
MONGODB_URI=
JWT_SECRET=
JWT_EXPIRES_IN=15m
CLIENT_ORIGIN=http://localhost:5173
GEMINI_API_KEY=
GEMINI_MODEL=
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_AUTH_TOKEN=
OLLAMA_CHAT_MODEL=
OLLAMA_EMBED_MODEL=
AI_FALLBACK_PROVIDER=gemini
QDRANT_URL=
QDRANT_API_KEY=
QDRANT_COLLECTION=medical_chunks__<model>__v1
STORAGE_PROVIDER=supabase
SUPABASE_URL=
SUPABASE_SERVICE_KEY=
SUPABASE_BUCKET=documents
SHARE_DEFAULT_TTL_HOURS=24
# optional integrity layer
CHAIN_RPC_URL=
CHAIN_PRIVATE_KEY=
CHAIN_CONTRACT_ADDRESS=
```

---

## 13. Known limitations (state them in the pitch)

- Extraction can be wrong; that is why every field is reviewable and labelled until confirmed.
- Conflict/gap detection flags *differences in uploaded documents only*; it does not infer care quality or correctness.
- Local small models may be weaker for Hindi/Marathi; the router can route those to Gemini.
- A blockchain hash proves a file is unchanged since registration, not that it is genuine.
- Production use would need real doctor verification, regulatory review (e.g. DPDP Act), a self-hosted or contractually covered model, and clinical validation.
