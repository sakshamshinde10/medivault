# Medii Pass QA audit

## Remediation follow-up

The original findings below describe the baseline. The workspace now broadcasts a credential-free logout signal between same-origin tabs in the same browser profile. Receiving tabs clear authentication, the API cache, upload and sharing drafts, chat state and doctor viewing state. A refresh response started before sign-out can no longer restore the old browser login. Server logout still revokes the refresh chain. Immediate server revocation of every already-issued access token is a separate change.

| Baseline finding | Follow-up |
|---|---|
| QA-006 · Logout across tabs | Fixed in the workspace. Focused Playwright checks passed for the patient and for a doctor with records open in another tab. |
| QA-003 · Assistant scope | Corrected English, Hindi and Marathi copy to distinguish general questions from record-based answers that link to evidence. |
| QA-004 · AI processing notice | Added point-of-use notices before patient upload and assistant use. Auditable processing consent, enforcement rules and a production data-handling policy remain open. |
| QA-005 · Soft 404 | Restricted Vercel rewrites to known app routes and included a static 404 in the build. HTTP behavior on Vercel still requires preview or deployment verification. [Vercel custom 404 guidance](https://domains.vercel.com/docs/routing/custom-404-pages) |
| QA-001 · Independent doctor verification | Remains open. Professional status requires a trusted registry or credential-review workflow. |
| QA-002 · Password recovery | Remains open. Phone-only accounts need a verified recovery channel and an approved delivery provider. |

The backend regression suite passed **234 of 234 tests** again. The final Playwright run passed **30 of 30 cases** across the eight suites. Changed frontend files passed ESLint and the production build passed. The build still emits a bundle-size warning. No production records or deployment were changed.

| Additional local coverage | Result |
|---|---|
| Network interruption on the document list | PASS. The error offered a retry and the empty list loaded after connectivity was restored. |
| Camera permission refused | PASS with a simulated browser denial. The scanner showed a useful message and manual sharing stayed available. |
| Login by keyboard | PASS. Tab order reached the phone number, password and visibility toggle, and Enter changed password visibility. |
| Profile update and document changes during a share | PASS. The opted-in profile update reached the doctor, a newly uploaded document stayed out of the share, and a deleted document disappeared. |
| Vercel route rules and build artifact | PASS locally on representative valid and invalid URLs. The built custom 404 exists. The deployed response code is NOT TESTED. |

**Work requiring another environment.** Production authenticated workflows, production storage and database integrity, actual camera scanning on iOS and Android, real Gemini OCR on the multilingual reference corpus, full screen-reader coverage, and 10/25/50/100-user load runs still require dedicated devices, a staging deployment, or provider fixtures. Local simulated failure tests do not stand in for those checks.

## Executive summary

Target reviewed [Medii Pass production site](https://medii-passs.vercel.app/). Production browser traffic was limited to ordinary public navigation and signed-out route checks. Authenticated workflows used a local Express server, a temporary MongoDB instance, synthetic accounts and files, and an injected document extractor. Production accounts, records, storage contents and database credentials were outside the verified scope. No application code was changed during the audit.

The local API baseline passed **234 of 234 tests across 18 files**. The initial eight Playwright suites passed **24 of 24 cases**. A focused follow-up passed the existing single-tab check and failed the new cross-tab logout check. The suite retains that failing regression. The frontend production build passed. These controlled-environment results cover several workflows and do not establish real-world extraction quality or production security.

**Readiness assessment.** The results support a synthetic-data demo. Real patient use requires closure of the findings, authenticated acceptance tests in a production-like environment, external AI data-handling review and demonstrated clinician verification. No P0 was confirmed in the checks performed. Exploit development and offensive automation were excluded. Permission checks covered normal expected authorization behavior using test identities.

## Feature inventory

| Area | Features verified in routes or source | Gaps and scope |
|---|---|---|
| Public website | Home, Features, How it works, Security, About, Login, Register and fallback page | Public production navigation sampled. |
| Account access | Patient and doctor sign-in, phone enrollment for legacy accounts, optional unique email, globally unique normalized phone, password visibility control, refresh and logout | Forgot password, password reset and SMS verification are **NOT IMPLEMENTED**. |
| Patient profile and settings | Onboarding, demographics, health history, allergies, emergency contact, language, accessibility and sharing settings | Profile photo workflow **NOT IMPLEMENTED**. |
| Patient records | Upload, list, original-file retrieval, extracted field review, confirm, retry and soft-delete | Local and API coverage. Real-provider extraction quality and production file persistence **NOT TESTED**. |
| Passport and timeline | Health Passport, lab and medication views, timeline, conflict/gap handling, patient prescriptions and clinician notifications | Local API coverage. Production counts and rendered workflows **NOT TESTED**. |
| Assistant | Ask about records, report explanation, patient-filtered semantic retrieval, linked source references and supported interface languages | The workspace has no Visit Summary tab. Gemini output on a multilingual document corpus **NOT TESTED**. |
| Patient sharing | Manual codes and links, doctor QR scan, scoped approval, expiry, revoke and access log | Backend and selected browser coverage. Physical Android and iOS camera behavior **NOT TESTED**. |
| Doctor identity | Registration number collection, profile, demo verification badge | Independent medical registration verification **NOT IMPLEMENTED**. |
| Doctor records | Dashboard, patient discovery, protected share viewer with timer and watermark, consultations, prescriptions, lab orders, follow-ups, clinical documents and audit history | Existing API tests cover a subset of action transitions. Full browser coverage **NOT TESTED**. |
| Integrations | Gemini extraction/chat/embeddings, optional Groq chat, MongoDB, Supabase Storage and pgvector, optional medicine catalogue lookups | Test runtime uses ephemeral MongoDB, local encrypted storage and fixture extraction. Production configuration and external provider responses **NOT TESTED**. |

## Test results by workflow

| ID | Scope / check | Result | Evidence or limits |
|---|---|---|---|
| PROD-01 | Public Features, How it works, Security, About, Login and Register | PASS | Chrome got HTTP 200 with expected page headings. |
| PROD-02 | Signed-out visits to patient Documents and doctor Dashboard | PASS | Both redirected to Login after the application loaded. This does not exercise production API permissions. |
| PROD-04 | Unknown URL renders the fallback page | PASS | Browser displayed “Page not found.” Status mismatch is tracked in QA-005. |
| PROD-03 | Authenticated production patient/doctor flows and production data checks | NOT TESTED | No production QA records created. |
| AUTH-01 | Local registration, validation, duplicate identifiers, incorrect password, refresh rotation, expiry and logout | PASS | The 22-case backend auth suite passed. |
| AUTH-02 | Guest redirect, valid sign-in, refresh and sign-out in one tab | PASS | Local Playwright baseline. |
| AUTH-03 | Password reset and expired reset links | NOT IMPLEMENTED | No password reset UI or server route found. |
| AUTH-04 | Professional registry verification | NOT IMPLEMENTED | Badge and status refer to demo verification. |
| AUTH-05 | Signing out clears an already-open tab sharing a remembered login | FAIL | Local browser, same account and browser context. Logout returned 200 while the second tab stayed on Documents. See QA-006. |
| PAT-01 | New patient onboarding redirect and empty Documents view | PASS | Local Playwright. |
| PAT-02 | Profile validation, edits and MongoDB persistence | PASS | Local profile and health backend suites. |
| PAT-03 | Dashboard counts against populated production data | NOT TESTED | No access to production account and database fixtures. |
| DOC-01 | Browser upload through Express, extraction status and report review | PASS | Synthetic PDF with fixture extraction. |
| DOC-02 | Upload validation, ownership, retrieval, duplicates and soft-delete | PASS | Local documents backend suite. |
| DOC-03 | Real JPG/PNG phone uploads, interrupted uploads and corrupted handwritten or rotated files against deployed AI | NOT TESTED | Controlled extractor results cannot measure production OCR. |
| AI-01 | Retrieval and evidence checks, general vs patient record questions and failure handling | PASS | Local assistant and normalisation suites. This does not measure model accuracy. |
| AI-02 | Multilingual OCR, exact-value agreement, hallucinations and unsafe advice rate | NOT TESTED | Requires a versioned synthetic reference corpus and a configured provider in staging. |
| SHARE-01 | Patient creates a manual share, doctor opens it, patient revokes, doctor is redirected | PASS | Browser plus real local API and temporary database. |
| SHARE-02 | QR creation shows doctor name and waiting state | PASS | Local doctor browser check. |
| SHARE-03 | QR verification, patient consent, session issue and access log | PASS | Local integration spec and API responses. |
| SHARE-04 | Repeated approval/poll, short lifetime, expired/revoked session, no renewal from status or activity | PASS | Local session and sharing suites. |
| SHARE-05 | Real devices, camera denied, multiple physical devices and cold reconnect | NOT TESTED | Physical-device acceptance checks remain. |
| DOCROLE-01 | Doctor profile, consultations, prescriptions, lab orders and patient synchronization | PASS | Covered scenarios in local doctor backend suites. Browser exercise of each control is **NOT TESTED**. |
| DOCROLE-02 | Doctor list filters, sorting, pagination, interrupted submission and all follow-up workflows | NOT TESTED | Source inventory alone does not validate these interactions. |
| XROLE-01 | Separate synthetic identities and permission decisions | PASS | Local suites cover guest/role refusal, document and share scoping, doctor binding and revocation. |
| XROLE-02 | New report after creating share, profile changes during active share and cross-device refresh matrix | NOT TESTED | Complete scenario matrix was not run. |
| DB-01 | MongoDB persistence and per-user ownership on covered operations | PASS | Local integration assertions against temporary database. |
| DB-02 | Database outage, replica failover, production Supabase bucket policies and legacy migrations | NOT TESTED | No production access or fault injection. |
| SEC-01 | Private endpoint authentication and no-store headers on sampled routes | PASS | GET requests to documents, shares, doctor dashboard and account endpoints rejected signed-out requests. |
| SEC-02 | Password hashes, session/cookie behavior and designated encrypted fields/file wrappers | PASS | Local backend tests. Production key handling and existing stored bytes were not inspected. |
| SEC-03 | Production exploit probes, injection payloads, unsafe upload execution and automated offensive tests | NOT TESTED | Outside this audit's execution boundary. |
| UX-02 | Horizontal overflow on sampled patient and doctor pages | PASS | Local Playwright at 320, 375, 390, 430, 768, 1024, 1366 and 1920 CSS pixels. Five patient and four doctor routes at each width. |
| UX-03 | Production public layout sample | PASS | Login at all eight widths. Home and Register at 390 and 1366. Phone number and Stay logged in controls were present on Login. |
| UX-01 | Keyboard journey, contrast measurements and screen reader testing | NOT TESTED | Responsive overflow checks do not establish accessibility conformance. |
| PERF-01 | Concurrent 10/25/50/100-user tests, provider latency, memory and leak profiling | BLOCKED | Requires a designated production-like staging environment and load budget. No load was sent to production. |
| PERF-02 | Database/API outages, throttled connections and repeatable cold timing benchmark | NOT TESTED | No controlled benchmark or outage simulation. |

## Performance observations

In a single Chrome session, the 12 successful production navigation samples took 364–887 ms to display a main heading. These observations mix warm navigations and viewport widths. The first homepage navigation in a separate run exceeded the 12-second navigation timeout and passed in two subsequent samples. The cause is unknown. The production frontend build passed locally and reported a chunk-size warning for bundles above 500 kB after minification.

## Findings and regressions

The severity reflects the observed impact in the tested scope. Production impact requires reproduction on the exact deployed version.

### QA-001 · P1 production-readiness gap · Clinician verification

- **Status and role.** NOT IMPLEMENTED. Affects doctors and patients considering sharing.
- **Steps.** Inspect the registration form, doctor profile response mapping and verification badge. The registration number is a text field. The backend derives demo status from its presence.
- **Expected for production.** Clinical privileges rely on independent identity and credential verification with an auditable state.
- **Actual.** The application labels the badge as a demo. It does not check a registry or provide verified professional identity in the QR flow.
- **Evidence and root cause.** The status derives from the stored registration number and the badge intentionally uses demo copy. See [doctor service](../backend/src/modules/doctor/doctor.service.js) and [badge](../frontend/src/features/doctor/components/VerificationBadge.jsx). This is a feature gap. No production unauthorized-access claim was made.
- **Suggested fix and regression.** Add a credential review state and enforce it server-side for clinical privileges. Test pending, approved, expired and revoked credentials.

### QA-002 · P2 feature gap · Password recovery

- **Status and role.** NOT IMPLEMENTED. Affects both roles.
- **Steps.** Open Login and inspect the auth route inventory.
- **Expected.** Users who lose their password can recover access through a verified channel.
- **Actual.** Login offers sign-in, registration and legacy phone enrollment. There is no recovery workflow. Expired reset token testing is inapplicable.
- **Evidence and root cause.** No recovery UI or backend routes exist. See [Login page](../frontend/src/pages/public/LoginPage.jsx) and [auth routes](../backend/src/modules/auth/auth.routes.js).
- **Suggested fix and regression.** Add a verified recovery channel suitable for phone-only accounts. Exercise valid, expired and consumed challenges and session invalidation on password change.

### QA-003 · P2 confirmed source inconsistency · Assistant scope disclosure

- **Status and role.** FAIL on source consistency. Affects patients.
- **Steps.** Open the assistant and read its disclaimer. Compare it with the general-education branch and its test coverage.
- **Expected.** Users can tell when an answer comes from their records and when it is general information.
- **Actual.** The disclaimer says the assistant answers only from uploaded records and always identifies sources. The implementation supports general answers with no patient citations and also uses profile information.
- **Evidence and root cause.** UI copy predates current retrieval and routing behavior. See [assistant locale](../frontend/src/locales/en/assistant.json) and [assistant service](../backend/src/modules/assistant/assistant.service.js). No failed API request or console error applies.
- **Suggested fix and regression.** Update copy in all three languages and assert the right source label on record-based, mixed and general responses.

### QA-004 · P1 production-readiness gap · External AI processing notice

- **Status and role.** FAIL on the reviewed source design. Affects patients uploading reports or using AI.
- **Steps.** Read the register acknowledgment and review document and chat processing paths.
- **Expected for real patient use.** The workflow presents a clear notice of third-party processing, applicable data-handling choices and an auditable acknowledgment where required.
- **Actual.** The register form collects a synthetic-data acknowledgment enforced by the client. That acknowledgment is omitted from the API payload. The backend processes documents and appropriate prompt context through external AI services. An auditable external-processing decision was not identified in the reviewed upload or assistant flows.
- **Evidence and root cause.** See [registration form](../frontend/src/pages/public/RegisterPage.jsx), [auth schema](../backend/src/modules/auth/auth.schema.js) and [AI privacy boundary](SECURITY.md). This is a readiness finding, with no claim that real production patient data was processed.
- **Suggested fix and regression.** Define the real-data policy, present it at point of use, persist the applicable decision, and test that requests follow that policy.

### QA-005 · P3 confirmed in production · Unknown route returns HTTP 200

- **Status and role.** FAIL for the HTTP status. Affects anyone following an obsolete link and monitors that rely on status codes.
- **Steps.** Open an arbitrary nonexistent public route on the deployed site and inspect the document response.
- **Expected.** The user sees the fallback and the document response indicates HTTP 404.
- **Actual.** The browser displays “Page not found” with a “Back to home” link, while the document response is HTTP 200. No JavaScript error was recorded in the initial route sample.
- **Evidence and likely root cause.** The Vercel SPA rewrite serves the entry HTML for unmatched routes, and the frontend catch-all renders the fallback after load. See [Vercel configuration](../frontend/vercel.json) and [router](../frontend/src/app/router/index.jsx).
- **Suggested fix and regression.** If server-side route status is required, return 404 for unknown public paths while preserving direct navigation to valid client routes. Test one valid deep link and one unknown URL at the HTTP and UI levels.

### QA-006 · P2 confirmed locally · Logout leaves an already-open tab on a protected view

- **Status and role.** FAIL. Reproduced for a patient using a remembered login in two tabs within one browser context. Doctor behavior and production were not tested for this case.
- **Steps.** Sign in with **Stay logged in** checked. Open Documents in a second tab. Return to the original tab, open Settings and sign out.
- **Expected.** Both tabs leave protected views and clear the session's cached data.
- **Actual.** The logout request returned HTTP 200 and the initiating tab exited. The second tab stayed on `/app/documents` through the three-second assertion. This verifies a stale protected UI, without establishing access after token expiry or exposure of another account's data.
- **Evidence.** [Playwright regression](../qa/specs/authentication.spec.ts). The run recorded an accessibility snapshot of the second tab and screenshots in `qa/test-results`.
- **Likely root cause.** Logout dispatches into the current tab's Redux store and clears storage. Existing tabs hold their own store state and have no logout synchronization listener. See [session hook](../frontend/src/features/auth/useSession.js) and [auth state](../frontend/src/features/auth/authSlice.js).
- **Suggested fix and regression.** Broadcast logout to sibling tabs and clear their authentication, viewing and query state. If logout must immediately invalidate issued access credentials on the server, implement and test revocation separately. Re-run the two-tab case and exercise both patient and doctor views.

## Reproduce the baseline

From the repository root in PowerShell:

```powershell
npm.cmd --prefix backend test
npm.cmd install --prefix qa
npm.cmd test --prefix qa
```

The browser suite uses installed Chrome. Its local server creates its own database, uses a generated test-only encryption configuration and a fixture extractor, and targets a fixed loopback port. Artifacts produced by Playwright are written to `qa/test-results`. The test case status matrix should be updated whenever infrastructure or provider coverage changes.

## Follow-up priorities

1. Resolve clinical identity and third-party data governance before any real-patient rollout.
2. Address confirmed browser regressions and stabilize recovery and session behavior.
3. Run authenticated staging acceptance with per-tenant test identities, signed prescription and lab flows, both sharing methods and real mobile camera devices.
4. Measure extraction accuracy on synthetic English, Hindi and Marathi fixtures. Include multiple layouts, rotations, missing ranges, handwriting and unreadable pages.
5. Establish browser accessibility and controlled performance baselines on a dedicated staging environment.
