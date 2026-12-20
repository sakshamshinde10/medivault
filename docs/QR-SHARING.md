# MedPass QR sharing and viewing sessions

## Sharing

A signed-in doctor generates a QR code valid for three minutes. Its payload is a MedPass prefix and a random 32-byte token. MongoDB stores the token hash and a separate polling ID associated with the doctor. The QR contains no account credentials, medical records or encryption keys.

The patient opens the camera on the sharing page. The scanner prefers the rear camera, decodes frames locally with jsQR and stops the camera before verification. The API returns the name on the doctor's account. This identifies the signed-in account and does not independently verify professional credentials.

The QR form starts with no documents, profile or timeline selected. Confirmation checks document ownership and readability. The server reserves the request atomically and creates a doctor-bound share. This share cannot be redeemed as a manual code. Declining creates no share. The patient can revoke approval from the share list.

The doctor polls every two seconds while waiting, backing off to four seconds on network errors. Only the initiating doctor can claim the approval. An atomic state change lets only one poll issue a viewing session. Refreshing or closing the dialog stops polling and requests cancellation. The existing manual code and link flow uses the same viewing-session service.

## Countdown and cleanup

Previously the header showed the earlier of a sliding 15-minute idle timeout and a 60-minute maximum. Requests and activity pings updated the idle deadline. The backend now persists immutable creation and expiry timestamps. The deadline is the earlier of creation plus 15 minutes or the share expiry. Even sessions created before this change are capped at 15 minutes. The old idle and maximum environment variables no longer control this limit.

The frontend calculates remaining time from the server deadline and clock offset. Reloads restore only the ID and credential from session storage and validate them before mounting any record view. Status polling checks revocation every ten seconds. The API checks the session and share on each protected request. Expiration or closure unmounts the viewer, releases file previews, drops the credential and resets the API cache. The close request runs independently of that cache reset.

The viewer retains the navigation timer, clinical actions, allergy and medication details, read-only markers and watermark. The expiry badge and yellow flags panel were removed. Timeline conflict values are limited to the authorized documents.

## Verification

- Backend Vitest suite passed 230 tests in 18 files, including encryption, authentication, manual sharing, concurrent approvals and polls, revocation, elapsed time, clinical writes and a new app instance against the same test database.
- The production frontend build passed with a chunk-size warning. ESLint passed on changed JavaScript and JSX files.
- Frontend server-rendering checks covered the entry forms, timer formatting, clock skew and rejection of a changed deadline. Twenty randomly generated QR payloads round-tripped from rendered QR pixels through jsQR.
- A frontend API integration check against Express and temporary MongoDB passed generation, verification, approval, polling, session status and closure. After local cache cleanup, the old session returned HTTP 410.

## Manual checks on HTTPS

1. Use separate doctor and patient logins and a test patient with two readable documents. Open the doctor dashboard on a desktop or tablet and select **Generate QR Code**. Check the name and waiting message.
2. On iOS Safari and Android Chrome, open **Share records**. Confirm that the camera permission prompt appears only after **Scan Doctor QR Code**. Deny access once and check that manual sharing remains available. Then allow access and scan the doctor's display.
3. Check that the camera stops and the doctor name matches. Confirm the doctor is still waiting. Select only one document and approve. Verify that the doctor opens the record automatically and only the selected document is available.
4. Check the top timer, patient header, allergy and medication information when shared, watermark, language selector, tabs and safety disclaimer. Verify the expiry badge and yellow flags panel are absent.
5. Refresh, switch tabs, open and close a report, start a consultation, create a draft prescription, and check lab order and follow-up actions. Restart the backend using the same database. Confirm the original deadline still applies.
6. Leave a preview open until expiry. Check for the expiry notice and return to the dashboard. Try Back and the saved viewer URL. Repeat with **Close patient records** and with patient revocation.
7. Test decline, refresh, closing the modal, invalid QR, a used QR, a QR older than three minutes, and disconnecting and reconnecting the network. Confirm no access without approval.
8. Generate a manual code as the patient. Enter it as the doctor. Verify validation, expiry, revocation and an earlier share deadline by opening a code with less than 15 minutes left.

## Limits

Physical camera behavior, mobile layouts and a real-time 15-minute browser run need device verification. Browser timers can pause in the background. The server enforces expiry independently and the UI checks the deadline on visibility changes. Offline closure clears the local viewer immediately, but server revocation requires connectivity. If the session response is lost after the server consumes an approval, generate a new QR and request fresh consent. No deployment or production data migration was performed.

## Files changed

- `README.md`
- `backend/.env.example`
- `backend/src/app.js`
- `backend/src/config/env.js`
- `backend/src/modules/sharing/session.model.js`
- `backend/src/modules/sharing/session.service.js`
- `backend/src/modules/sharing/share.model.js`
- `backend/src/modules/sharing/share.routes.js`
- `backend/src/modules/sharing/share.service.js`
- `backend/tests/sessions.test.js`
- `frontend/package-lock.json`
- `frontend/package.json`
- `frontend/src/app/store/baseQuery.js`
- `frontend/src/components/layout/DoctorShell.jsx`
- `frontend/src/features/doctor/components/RedeemForm.jsx`
- `frontend/src/features/sharing/components/CreateShareForm.jsx`
- `frontend/src/features/sharing/components/ShareList.jsx`
- `frontend/src/features/sharing/components/ShareResult.jsx`
- `frontend/src/features/sharing/sharingApi.js`
- `frontend/src/features/viewing/components/CloseSessionDialog.jsx` (removed)
- `frontend/src/features/viewing/components/ProtectedFile.jsx`
- `frontend/src/features/viewing/components/QrScannerDialog.jsx`
- `frontend/src/features/viewing/components/SessionControls.jsx`
- `frontend/src/features/viewing/useOpenRecord.js`
- `frontend/src/features/viewing/useViewingSession.js`
- `frontend/src/features/viewing/viewingApi.js`
- `frontend/src/features/viewing/viewingSlice.js`
- `frontend/src/locales/en/clinic.json`
- `frontend/src/locales/en/sharing.json`
- `frontend/src/locales/hi/clinic.json`
- `frontend/src/locales/hi/sharing.json`
- `frontend/src/locales/mr/clinic.json`
- `frontend/src/locales/mr/sharing.json`
- `frontend/src/pages/doctor/DoctorSharePage.jsx`
- `frontend/src/pages/patient/SharePage.jsx`
- `frontend/vercel.json`
- `backend/src/modules/sharing/qr.routes.js` (new)
- `frontend/src/features/viewing/components/DoctorQrDialog.jsx` (new)
- `docs/QR-SHARING.md` (this report)
