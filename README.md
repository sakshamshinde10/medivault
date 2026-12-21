# MediVault — AI-Powered Digital Health Passport

> **Your health records. One intelligent passport.**

MediVault is a full-stack MERN digital healthcare platform that helps patients consolidate scattered prescriptions, lab reports, and discharge summaries into one structured, searchable, multilingual **Health Passport** — and share selected records securely with doctors using time-limited, revocable access.

- **Frontend:** [https://medi-vaultt.vercel.app](https://medi-vaultt.vercel.app) (Vercel)
- **Backend API:** [https://medivault-api-vzo3.onrender.com/api/v1](https://medivault-api-vzo3.onrender.com/api/v1) (Render)
- **Status:** Deployed & working MVP (zero mock data; persisted on MongoDB Atlas + Supabase Storage + Supabase `pgvector`).

> **Safety positioning:** MediVault organises, retrieves, and explains *recorded* medical information. It does not diagnose, prescribe medicines, alter doses, or replace a qualified doctor. AI-extracted data is clearly labelled **AI-extracted · Unconfirmed** until verified by the patient, and doctor-issued records are clearly labelled **Doctor-recorded**.

---

## 1. Key MVP & Implemented Features

### Patient Portal (`/app/*`)
- **Digital Health Passport:** Preserved dark-navy hero banner + original **MediVault Digital Patient Identity Card** (name, copyable `MV-PAT-XXXXXXXX` ID, ID-only QR code, DOB/age, gender, blood group, contact, address, profile verification status), followed by Allergies, Medicines, Latest Lab Results, Diagnoses/Conditions, Surgeries, Hospitalisations, Emergency Contact, and Other Medical History.
- **Document Management & Safe Removal:** Upload PDFs/images into private Supabase Storage, automatic Gemini multimodal extraction, side-by-side field review & confirmation, and **safe soft-deletion** (`deletedAt`) with `DocumentAudit` tracking and immediate removal from active Documents, Health Timeline, and `pgvector` search.
- **Dedicated Prescriptions Tab (`/app/prescriptions`):** Searchable, filterable view of **doctor-issued prescriptions** (distinct from AI-extracted uploaded documents) with Medicine + Laboratory Test breakdowns, linked consultation summaries, Print, and PDF download.
- **Health Timeline & Deterministic Detectors:** Chronological cards combining uploaded records and signed doctor prescriptions, plus deterministic **gap detection** (missing months) and **conflict detection** (differing medicine doses across reports).
- **Dynamic Single-Pass Gemini AI Assistant:** Context-aware RAG over the authenticated patient's MongoDB records + Supabase `pgvector` chunks. Zero hardcoded or predefined patient-specific answers; responds in English, Hindi, or Marathi with citations and contextual follow-ups. Optimised to ~1s end-to-end (`gemini-3.5-flash-lite`).
- **Selective Sharing & Access Logs:** Generate time-limited, revocable share codes/QR payloads scoped to selected documents. View full append-only access logs of doctor views and denied attempts.
- **Medical Information Visual Highlighting:** Reusable components (`PatientIdentityHeader`, `MedicalDateBadge`, `DiagnosisCard`, `PrimaryDiagnosisBadge`, `MedicalCauseSection`, `AllergyIndicator`, `MedicineSummary`, `SourceInformationBadge`) using a consistent Navy / Teal / Amber / Red / Grey clinical colour language.
- **Functional Accessibility Preferences (Persisted):** Language (EN/HI/MR), Larger Text, High Contrast (WCAG AA+), Screen Reader Support, Hearing Support (visual alert labels & extended toast duration), and Mobility Support (larger touch targets, bold focus rings, reduced motion) — stored in MongoDB and strictly scoped to `/app/*`.
- **Global `ChronoSelect` Date Picker:** One reusable, timezone-safe (`YYYY-MM-DD`) date picker with month/year dropdowns, leap-year handling, keyboard navigation, and EN/HI/MR formatting used across both portals.

### Doctor Panel (`/doctor/*`)
- **Minimal 5-Section Navigation:** Dashboard, Patients, Consultations, Prescriptions, Profile (Laboratory Tests are integrated directly inside the consultation/prescription workflow).
- **Permanent Patient ID Lookup (`MV-PAT-XXXXXXXX`):** Verify a patient's identity and start a **new consultation or prescription without requiring an active sharing code**. Knowing a Patient ID never grants access to private uploaded documents.
- **Secure Record-Viewing Sessions** let a doctor display a QR code for patient approval or enter the patient's manual share code. Access is limited to selected records for up to 15 minutes.
- **Consultations & Smart Prescription Creator:** Structured consultation notes (draft → finalised + immutable amendments), dynamic multi-medicine & integrated laboratory test entries (supports meds-only, labs-only, or both), printable/PDF prescription sheet, and **Smart Prescription AI** (`medicine-review` + `lab-test-suggestions` backed by built-in sample catalogue + optional US `RxNorm`/`openFDA` + Gemini).
- **Patient-Side Synchronisation:** Finalised consultations, signed prescriptions, and requested lab tests automatically appear in the patient's Dashboard notifications, Prescriptions tab, and Health Timeline.

### Global Branding
- Constant browser tab title (**`MediVault — Your Health Passport`**) and favicon across every patient, doctor, and public route.

---

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 8, Tailwind CSS v4, Radix UI, Redux Toolkit + RTK Query, React Hook Form + Zod, React Router, Recharts, `qrcode.react`, i18next (EN/HI/MR), GSAP |
| Backend | Node.js (ES modules), Express, Mongoose (`sanitizeFilter: true`), Zod, JWT (access + refresh cookie), bcrypt, Multer, Helmet, `express-rate-limit`, Pino |
| Primary Database | **MongoDB Atlas** (structured clinical records, users, sessions, audits, preferences) |
| Vector Database | **Supabase PostgreSQL + `pgvector`** (`document_chunks` table + `match_chunks` RPC, RLS enabled) |
| File Storage | **Supabase Storage** (private `documents` bucket, streamed through authenticated backend; local disk fallback in dev) |
| AI Models | **Google Gemini** (`gemini-3.5-flash-lite` chat/extraction, `gemini-embedding-001` embeddings) with optional **Groq** text provider (`AI_CHAT_PROVIDER=groq`) |
| Drug Reference (optional) | Built-in catalogue + optional keyless `RxNorm` / `openFDA` (`MEDICINE_EXTERNAL_LOOKUP=true`) |
| Testing & QA | Vitest + Supertest + `mongodb-memory-server` (17 test files, 221 tests), ESLint, Prettier |
| Deployment | Vercel (frontend), Render (backend API), MongoDB Atlas, Supabase |

---

## 3. System Design & Architecture

```mermaid
flowchart LR
  subgraph Client["React + Vite Frontend (Vercel)"]
    PUB[Public Pages & Auth]
    PAT["Patient Portal (/app/*)\nAccessibilitySync + i18next"]
    DOCUI["Doctor Panel (/doctor/*)\nSecure Viewing Session"]
  end

  subgraph API["Node.js + Express Backend (Render /api/v1)"]
    MW["Auth + RBAC + Rate Limit\nHelmet + CORS + Zod"]
    DOCSVC[Document Service]
    HLTHSVC[Health / Timeline / Conflict Service]
    AISVC["Assistant RAG Service\nSingle-Pass Pipeline"]
    SHSVC["Sharing & Session Service"]
    DRSVC["Doctor Clinical & Smart Rx Service"]
    PDF[Prescription PDF Generator]
  end

  subgraph Data["Persistence & Storage"]
    MDB[("MongoDB Atlas\nSource of Truth")]
    SBSTORE[("Supabase Storage\nPrivate Bucket")]
    SBVEC[("Supabase pgvector\ndocument_chunks + match_chunks")]
  end

  subgraph AI["AI Providers"]
    GEM["Gemini API\nExtraction · Chat · Embeddings"]
    GROQ["Groq API (optional)\nText-only"]
    RX["RxNorm / openFDA (optional)"]
  end

  PUB & PAT & DOCUI --> MW
  MW --> DOCSVC & HLTHSVC & AISVC & SHSVC & DRSVC
  DRSVC --> PDF

  DOCSVC --> SBSTORE
  DOCSVC --> GEM
  DOCSVC --> SBVEC
  DOCSVC & HLTHSVC & SHSVC & DRSVC --> MDB
  AISVC --> MDB
  AISVC --> SBVEC
  AISVC --> GEM
  AISVC -.->|AI_CHAT_PROVIDER=groq| GROQ
  DRSVC --> GEM
  DRSVC -.->|MEDICINE_EXTERNAL_LOOKUP=true| RX
```

### Core Architectural Principles
1. **Backend as the sole trust boundary:** Authentication, RBAC (`patient` / `doctor`), patient ownership, share expiry/revocation, and viewing-session validation happen strictly on the server.
2. **MongoDB is the source of truth:** Exact dates, lab numbers, allergies, medications, prescriptions, consultations, and preferences live in MongoDB. `pgvector` is strictly a patient-scoped semantic retrieval index.
3. **Zero Qdrant, zero mock data:** All vector retrieval runs on Supabase PostgreSQL + `pgvector`. Frontend uses live `/api/v1` endpoints only.
4. **Private file storage only:** Uploaded medical files are stored in a private Supabase bucket (`public: false`) and streamed only after authenticated permission checks.
5. **Safe Mongoose querying:** `sanitizeFilter: true` is enabled globally; MongoDB operators in backend queries are wrapped with `mongoose.trusted(...)`.
6. **Per-task AI configuration:** Separate optional keys/models for extraction, chat, and embeddings (each falling back to `GEMINI_API_KEY` / `GEMINI_MODEL`).

---

## 4. Database Architecture (MongoDB Atlas)

### Entity Relationship Diagram

```mermaid
erDiagram
  users ||--o| patientprofiles : has
  users ||--o{ refreshsessions : maintains
  users ||--o{ medicaldocuments : owns
  users ||--o{ conflicts : reviews
  users ||--o{ documentaudits : logs
  users ||--o{ sharepermissions : "creates (patient)"
  users ||--o{ viewingsessions : "opens (doctor)"
  users ||--o{ consultations : "patient / doctor"
  users ||--o{ prescriptions : "patient / doctor"
  consultations ||--o{ prescriptions : links
  sharepermissions ||--o{ viewingsessions : authorizes
  sharepermissions ||--o{ doctoraudits : tracks
  medicaldocuments ||--o{ document_chunks : "indexed in Supabase pgvector"
```

### Collections Overview

| Collection | Key Fields & Purpose |
|---|---|
| `users` | `_id` (`usr_*`), `name`, `phoneNumber` (unique across both roles), `email` (optional and unique when supplied), `passwordHash`, `role` (`patient \| doctor`), `patientCode` (`MV-PAT-XXXXXXXX`, unique sparse), `registrationNumber` (doctors), `preferences { preferredLanguage, accessibility[] }` |
| `refreshsessions` | Hashed refresh tokens in httpOnly cookies for secure token rotation |
| `patientprofiles` | `patientId` (unique), `fullName`, `dateOfBirth`, `gender`, `contactPhone`, `bloodGroup`, `heightCm`, `weightKg`, `address`, `city`, `state`, `pinCode`, `conditions[]`, `allergies[]`, `medications[]`, `surgeries[]`, `hospitalisations[]`, `emergencyName/Relationship/Phone`, `preferredLanguage`, `accessibility[]`, `completedAt` |
| `medicaldocuments` | `patientId`, `title`, `type`, `date`, `facility`, `storageKey`, `fileName`, `mimeType`, `sizeBytes`, `sha256` (dedup key, suffixed on soft-delete so re-upload works), `originalSha256`, `status` (`processing \| needsReview \| confirmed \| conflict \| failed`), `fields[]`, `sourceText[]`, `warnings[]`, `deletedAt`, `deletedBy` |
| `documentaudits` | Append-only audit events (`uploaded`, `deleted`) linked to `patientId` and `documentId` |
| `conflicts` | Deterministic dose disagreements (`kind`, `subject`, `sides[]`, `signature`, `status`, `choice`, `note`) |
| `sharepermissions` | `patientId`, `codeHash` (SHA-256), `allowedDocumentIds[]`, `includeProfile`, `includeTimeline`, `expiresAt`, `revokedAt`, `redeemedBy` |
| `viewsessions` | `patientId`, `doctorId`, `shareId`, `tokenHash`, `createdAt`, `expiresAt`, `endedAt`, `status` |
| `consultations` | `patientId`, `doctorId`, optional `shareId`, `visitDate`, `followUpDate`, `complaint`, `symptoms`, `symptomDuration`, `medicalHistory`, `knownAllergies`, `currentMedications`, `observations`, `examinationNotes`, `diagnosis`, `assessment`, `plan`, `status` (`draft \| finalised`), `amendments[]` |
| `prescriptions` | `number`, `patientId`, `doctorId`, optional `shareId`, optional `consultationId`, `diagnosis`, `medicines[]`, `laboratoryTests[]`, `advice`, `followUpDate`, `status` (`draft \| finalised \| signed \| cancelled \| superseded`), `signedAt`, `signedBy`, `version` |
| `laborders` / `followups` / `clinicaldocs` / `doctoraudits` / `doctorprofiles` | Supporting clinical records and append-only doctor audit history |

---

## 5. Supabase Vector Database (`pgvector`) Implementation

Semantic search is implemented on **Supabase PostgreSQL** using the `pgvector` extension via REST/RPC (`backend/src/ai/retrieval/vectorStore.js`). No external vector SaaS like Qdrant is required.

### 5.1 One-Time SQL Setup (`backend/sql/vector_setup.sql`)

```sql
create extension if not exists vector;

create table if not exists document_chunks (
  id          text primary key,
  patient_id  text not null,
  document_id text not null,
  doc_hash    text not null,
  content     text not null,
  embedding   vector(768) not null,
  created_at  timestamptz not null default now()
);

create index if not exists document_chunks_patient_idx
  on document_chunks (patient_id, document_id);

-- Service-role only. No RLS policies = anon/public keys have zero access.
alter table document_chunks enable row level security;

-- Patient-scoped cosine similarity search RPC.
create or replace function match_chunks(
  query_embedding vector(768),
  match_patient   text,
  match_count     int default 6
)
returns table (id text, document_id text, content text, similarity float)
language sql stable as $$
  select c.id, c.document_id, c.content,
         1 - (c.embedding <=> query_embedding) as similarity
  from document_chunks c
  where c.patient_id = match_patient
  order by c.embedding <=> query_embedding
  limit match_count;
$$;
```

### 5.2 How It Works in Code
- **Chunking & Hash Caching (`chunker.js`):** Each readable document is split into concise, metadata-tagged chunks (type, title, date, verification status, line/page range). Each document stores a `doc_hash`; unchanged documents are **never re-embedded**.
- **Embedding Model:** `gemini-embedding-001` generates 768-dimensional vectors using `GEMINI_EMBEDDING_API_KEY` (falls back to `GEMINI_API_KEY`).
- **Patient Isolation:** Both REST writes (`DELETE` / `POST /rest/v1/document_chunks`) and similarity queries (`POST /rest/v1/rpc/match_chunks`) **always** pass `match_patient = req.auth.id` from the verified JWT. RLS blocks all unauthenticated/anon access.
- **Soft-Delete Synchronization:** When a patient deletes a document, `deleteMissing(patientId, keepDocumentIds)` immediately purges its chunks from `document_chunks` so the AI assistant can never retrieve deleted records.
- **In-Memory Test Fallback:** `createMemoryVectorStore()` implements the identical interface for Vitest suites and local runs without Supabase credentials.
- **Readiness Check:** `GET /api/v1/ready` verifies live connectivity to both MongoDB Atlas and Supabase `document_chunks` (`{"status":"ready","checks":{"database":true,"vectors":true}}`).

---

## 6. Core System Workflows

### 6.1 Document Upload → Extraction → Review → Vector Index
```mermaid
sequenceDiagram
  actor Pt as Patient
  participant FE as React Frontend
  participant API as Express API
  participant SB as Supabase Storage
  participant G as Gemini Multimodal
  participant DB as MongoDB Atlas
  participant VEC as Supabase pgvector

  Pt->>FE: Upload PDF / Image
  FE->>API: POST /api/v1/documents (JWT)
  API->>API: Validate MIME, size, magic bytes & sha256 dedup
  API->>SB: Upload to private bucket (documents)
  API->>DB: Save MedicalDocument (status: processing) + DocumentAudit
  API-->>FE: 202 Accepted {documentId}
  API->>G: Multimodal extraction → Zod validation + normalisation
  API->>DB: Save fields, sourceText, status: needsReview
  Pt->>FE: Review & edit/confirm fields side-by-side
  FE->>API: PATCH fields / POST confirm
  API->>DB: Mark confirmed & sync conflict flags
  API->>VEC: Replace chunks if doc_hash changed (768-dim)
```

### 6.2 Fast Single-Pass AI Assistant (RAG Pipeline)
```mermaid
flowchart TD
  Q[Patient Question] --> AUTH[JWT Auth & Patient Scope]
  AUTH --> PAR["Parallel Retrieval (Promise.all)"]
  PAR --> MDB[("MongoDB: Docs, Profile, Conflicts")]
  PAR --> VEC[("Supabase pgvector: match_chunks\n(skipped for profile-only queries)")]
  MDB & VEC --> EV["Combine Evidence + Citations\n(top 4 relevant chunks)"]
  EV --> LLM["Single-Pass Gemini Generation\n(gemini-3.5-flash-lite, max 750 tokens, 20s timeout)"]
  LLM --> VAL["Validate Grounded Citations & Language (EN/HI/MR)"]
  VAL --> OUT["Return Answer + Clickable Sources + Follow-ups + Timing"]
```
- **Measured Optimization:** Removed sequential `understand()` LLM call, ran MongoDB + conditional vector search in parallel, lowered `TOP_K` to `4`, resulting in **~2.9× faster responses** (`3035 ms → 1050 ms` measured live).
- **Failure Handling:** Never returns hardcoded fallback answers. If Gemini fails or times out, returns `503 AI_UNAVAILABLE` with a clear retry message.

### 6.3 Patient Sharing, QR Access & Secure Viewing Session
1. The doctor generates a single-use QR code valid for three minutes. The patient scans it over HTTPS, reviews the doctor's name, selects documents and sharing options, then approves or declines. The doctor polls every two seconds while waiting. The patient can also create a manual code for the doctor to enter.
2. Both paths create a MongoDB viewing session with a fixed deadline at the earlier of 15 minutes or the share expiry. The API checks the doctor, credential, session and share on each protected request.
3. On **Close Session** (or expiry/revocation), backend immediately invalidates the session token and frontend clears all cached API state (`resetApiState()`). Re-access requires scanning or entering a valid code again.

### 6.4 Share-Free Consultation & Prescription Sync
- Doctor looks up a patient by permanent `MV-PAT-XXXXXXXX` ID (identity check only; no private history leaked).
- Doctor creates a **Consultation** and/or **Prescription** (medicines, integrated lab tests, or both), optionally running **Smart Prescription AI** (`medicine-review`, `lab-test-suggestions`).
- Once **signed**, the prescription is frozen as an immutable clinical record and immediately appears in the patient's **Prescriptions tab**, **Dashboard notifications**, **Health Timeline**, and downloadable **PDF**.

### 6.5 Safe Patient Document Deletion
- Patient confirms removal in `DeleteDocumentDialog`.
- Backend sets `deletedAt` + `deletedBy`, suffixes `sha256` (keeping `originalSha256`) so the same file can be re-uploaded later, records a `DocumentAudit` entry, recomputes conflicts, removes the private file from storage, and purges its embeddings from `document_chunks`.
- Doctor-issued signed prescriptions cannot be silently deleted by patients.

---

## 7. Project Structure

```text
medivault/
├─ README.md
├─ render.yaml                          # Render deployment blueprint
├─ frontend/                            # React 19 + Vite 8 (Vercel)
│  ├─ index.html                        # Constant title & favicon
│  ├─ vercel.json                       # SPA routing rewrites
│  └─ src/
│     ├─ app/
│     │  ├─ providers/                  # AppProviders, i18n, LanguageSync, AccessibilitySync
│     │  ├─ router/                     # Route config & lazy page imports
│     │  └─ store/                      # Redux store, baseApi, baseQuery, uiSlice
│     ├─ components/
│     │  ├─ clinic/                     # Doctor header, query boundary, API errors
│     │  ├─ feedback/                   # Toaster (hearing-support aware), ErrorBoundary, states
│     │  ├─ layout/                     # AppShell, DoctorShell, RootLayout, RouteAnnouncer
│     │  ├─ medical/                    # MedicalHighlights.jsx (9 reusable components) & medicalGlossary.js
│     │  ├─ shared/                     # Logo, LanguageSwitcher, StatusBadge, surfaces
│     │  └─ ui/                         # Button, Card, Dialog, Input, chrono-select.jsx
│     ├─ features/
│     │  ├─ audit/  auth/  chat/  clinicalDocs/  consultations/  dashboard/
│     │  ├─ doctor/  doctorProfile/  documents/  followUps/  health/
│     │  ├─ labOrders/  patient/  prescriptions/  profile/  public/
│     │  └─ settings/  sharing/  viewing/
│     ├─ lib/                           # Constants, date formatters, Zod schemas, utils
│     ├─ locales/                       # en/, hi/, mr/ i18next JSON bundles
│     ├─ pages/
│     │  ├─ public/                     # Home, About, Features, HowItWorks, Security, Login, Register
│     │  ├─ patient/                    # Dashboard, Documents, DocumentReview, Prescriptions,
│     │  │                              # Timeline, Passport, Assistant, Share, Profile, Settings
│     │  └─ doctor/                     # Dashboard, Patients, DoctorShare, Consultations,
│     │                                 # ConsultationEditor, Prescriptions, PrescriptionEditor, Profile
│     └─ styles/                        # tokens, typography, animations, globals, accessibility.css
└─ backend/                             # Node.js + Express API (Render)
   ├─ sql/
   │  └─ vector_setup.sql               # Supabase pgvector table, RLS & match_chunks RPC
   ├─ src/
   │  ├─ server.js                      # Process startup, DB connect & graceful shutdown
   │  ├─ app.js                         # Express app factory & route mounting
   │  ├─ config/env.js                  # Validated environment config
   │  ├─ db/connect.js                  # MongoDB Atlas connection (sanitizeFilter + DNS helper)
   │  ├─ middleware/                    # auth, validate, rateLimit, errorHandler
   │  ├─ lib/                           # storage, supabaseStorage, fileSniff, tokens, prescriptionPdf, jobQueue
   │  ├─ ai/
   │  │  ├─ explain/                    # Plain-language explanations & style validation
   │  │  ├─ extraction/                 # Gemini multimodal schema, prompt, normalisation
   │  │  ├─ providers/                  # gemini.js, groq.js
   │  │  └─ retrieval/                  # chunker.js, vectorStore.js (Supabase pgvector + memory)
   │  └─ modules/
   │     ├─ auth/                       # User model (patientCode + preferences), refresh sessions
   │     ├─ profile/                    # PatientProfile & GET/PATCH /patient/preferences
   │     ├─ documents/                  # Upload, extraction, review, soft-delete + DocumentAudit
   │     ├─ health/                     # Dashboard, Timeline, Labs, Passport, Conflict detector
   │     ├─ assistant/                  # Single-pass Gemini RAG (evidence, prompt, service, routes)
   │     ├─ sharing/                    # SharePermissions + ViewingSessions
   │     ├─ doctor/                     # Consultations, Prescriptions, LabOrders, ClinicalAi
   │     ├─ medicines/                  # Built-in catalogue, optional RxNorm/openFDA, safety review
   │     └─ system/                     # /health, /ready, /ping
   └─ tests/                            # 17 Vitest + Supertest suites (221 tests)
```

---

## 8. API Reference (`/api/v1`)

| Area | Key Endpoints | Auth / Role |
|---|---|---|
| **System** | `GET /system/ping`, `GET /ready` | Public |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/enroll-phone`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` | Public / JWT |
| **Profile & Preferences** | `GET/PUT /patient/profile`, `GET/PATCH /patient/preferences` | Patient |
| **Documents** | `POST /documents`, `GET /documents`, `GET /documents/:id`, `GET /documents/:id/file`, `PATCH /documents/:id/fields/:fieldId`, `POST /documents/:id/confirm`, `POST /documents/:id/retry`, `DELETE /documents/:id` | Patient |
| **Health** | `GET /health/dashboard`, `GET /health/timeline`, `GET /health/labs`, `GET /health/passport`, `PATCH /health/conflicts/:id`, `POST /health/explain` | Patient |
| **AI Assistant** | `POST /chat/ask` | Patient |
| **Sharing (Patient)** | `POST /shares`, `GET /shares`, `DELETE /shares/:id`, `GET /shares/logs` | Patient |
| **Patient Sync** | `GET /patient/prescriptions`, `GET /patient/prescriptions/:id/pdf`, `GET /patient/consultations`, `GET /patient/laboratory-tests`, `GET /patient/notifications` | Patient |
| **Patient ID Lookup** | `GET /patients/:patientId`, `GET /patients/search` | Doctor (identity only) |
| **QR approval** | `POST /doctor/qr`, `POST /doctor/qr/:id/poll`, `DELETE /doctor/qr/:id`, `POST /qr/verify`, `POST /qr/approve`, `POST /qr/decline` | Doctor generates and polls, patient verifies and decides |
| **Viewing Sessions** | `POST /doctor/sessions`, `GET /doctor/sessions/:id`, `POST /doctor/sessions/:id/close`, `GET /doctor/shares/:shareId/overview` | Doctor + valid share |
| **Consultations** | `POST /doctor/consultations`, `GET /doctor/consultations`, `GET /doctor/consultations/:id`, `PATCH /doctor/consultations/:id`, `POST /doctor/consultations/:id/finalise`, `POST /doctor/consultations/:id/amend` | Doctor |
| **Prescriptions** | `POST /doctor/prescriptions`, `GET /doctor/prescriptions`, `GET /doctor/prescriptions/:id`, `PATCH /doctor/prescriptions/:id`, `POST /doctor/prescriptions/:id/finalise`, `POST /doctor/prescriptions/:id/sign`, `POST /doctor/prescriptions/:id/cancel` | Doctor |
| **Smart Prescription AI** | `POST /doctor/ai/medicine-review`, `POST /doctor/ai/lab-test-suggestions` | Doctor |

---

## 9. Environment Variables

### Backend (`backend/.env.example`)
```env
NODE_ENV=development
PORT=4000
LOG_LEVEL=info
CORS_ORIGINS=http://localhost:5173

MONGODB_URI=
JWT_ACCESS_SECRET=
ACCESS_TOKEN_MINUTES=15
REFRESH_TOKEN_DAYS=14

# Gemini AI (GEMINI_API_KEY is fallback for any unset task-specific key)
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_EXTRACTION_API_KEY=
GEMINI_CHAT_API_KEY=
GEMINI_EMBEDDING_API_KEY=
GEMINI_EXTRACTION_MODEL=
GEMINI_CHAT_MODEL=
GEMINI_EMBEDDING_MODEL=gemini-embedding-001

# File storage + Supabase pgvector
UPLOAD_DIR=uploads
MAX_UPLOAD_MB=15
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=

# Optional public medicine lookup (RxNorm + openFDA)
MEDICINE_EXTERNAL_LOOKUP=false

# Optional fast text provider (gemini | groq)
AI_CHAT_PROVIDER=gemini
GROQ_API_KEY=
GROQ_MODEL=
```

### Frontend (`frontend/.env.example`)
```env
VITE_API_URL=http://localhost:4000/api/v1
```
*(In production on Vercel, set `VITE_API_URL=https://medivault-api-vzo3.onrender.com/api/v1`. In production on Render, set `CORS_ORIGINS=https://medi-vaultt.vercel.app` with **no trailing slash**.)*

#### Password recovery

Verify a sender domain in Resend and create a sending API key. Set the following variables on the backend host. Keep the API key out of the frontend environment.

```dotenv
RESEND_API_KEY=your_sending_api_key
PASSWORD_RESET_FROM=MedPass <reset@your-verified-domain.example>
PASSWORD_RESET_FRONTEND_URL=https://your-frontend.example
```

Add the exact frontend origin to `CORS_ORIGINS`. Deploy the backend and Vercel frontend together so the frontend routes and password confirmation field are available. MongoDB creates the reset token, rate limit, and query indexes on startup. The reset token index has no TTL because it is on the user collection. Expiration is checked in the reset query. The rate-limit collection has its own TTL.

Request a link for a synthetic account with a mailbox you control. Verify that the message arrives, the link can be used once, and a previous browser session is signed out on its next authenticated request. Accounts without a registered email cannot recover by email. Reset delivery happens in the API process, so a backend restart can interrupt a pending send. The account can request another link after cooldown.

To reproduce local performance measurements, run a production build with `VITE_API_URL=/api/v1`, then run `node qa/performance.mjs`. The probe uses Chrome and an isolated MongoDB instance with synthetic accounts.

---

## 10. Local Development & Testing

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env      # fill in MONGODB_URI, JWT_ACCESS_SECRET, GEMINI_API_KEY, Supabase keys
npm run dev               # runs on http://localhost:4000

# 2. Frontend (separate terminal)
cd frontend
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:4000/api/v1
npm run dev               # runs on http://localhost:5173
```

### Verification Commands
```bash
# Backend tests (221 tests across 17 suites) & lint
cd backend && npx vitest run --maxWorkers=2 && npm run lint

# Frontend lint & production build
cd frontend && npm run lint && npm run build
```

---

## 11. Security & Privacy Model

- **Authentication & RBAC:** bcrypt password hashing, short-lived JWT access tokens + rotating httpOnly refresh cookies, strict `patient` / `doctor` role guards.
- **Data & Vector Isolation:** Every MongoDB query filters on authenticated `patientId`; Supabase `document_chunks` enables Row Level Security (service-role key only) and filters strictly by `match_patient`.
- **Share and session security** includes time-limited, revocable shares, hashed QR tokens, and a fixed 15-minute session limit. Closing a session invalidates its credential.
- **Private Storage:** Medical files live in a private Supabase bucket (`public: false`), validated by MIME type, size, and magic bytes, and never exposed via public URLs.
- **Browser Deterrence:** Watermarking, restricted download/print controls, and audit logging in the secure doctor viewing screen (while honestly noting browsers cannot physically prevent OS screenshots or external cameras).
- **Hardening:** Helmet, strict CORS allowlist, Zod validation, `sanitizeFilter: true` with `mongoose.trusted(...)`, rate limiting, and zero secrets in frontend bundles.

---

## 12. Known Limitations

- AI document extraction and plain-language explanations can make mistakes; patients should review flagged fields and consult a qualified clinician.
- Conflict and gap detectors highlight differences *within uploaded records only* and never infer diagnoses or care quality.
- Smart Prescription AI uses a built-in sample catalogue plus optional US `RxNorm`/`openFDA` data (not a paid Indian clinical interaction database) and serves strictly as decision support.
- Production clinical deployment would require verified doctor credential checks, regulatory compliance (e.g. India DPDP Act), formal clinical validation, and dedicated medical SLA infrastructure.
