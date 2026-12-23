# Prescription scanning (hybrid OCR)

## How a scan works
1. The patient consents, and the file is checked by content (JPG, PNG, WEBP, PDF), encrypted
   (AES-256-GCM) and stored. A job row is written to MongoDB.
2. A worker renders pages in memory, applies EXIF and the patient's rotation, and runs the photo
   quality heuristics. The original is never modified. No temporary files are written.
3. Gemini reads the original page images. Google Vision reads a gently enhanced copy. They run
   concurrently and neither sees the other's text. A digital PDF's own text replaces Vision.
4. Fields are compared one by one: `agree`, `single`, `conflict`, `ambiguous`, `unreadable`, `absent`.
5. Lines with an uncertain name, strength, dosage or frequency are cropped and read again (capped).
6. Everything is stored in one encrypted field. Nothing enters the medical record or the assistant's
   index until the patient reviews it. Unresolved values stay empty.

Reports and other documents detected during a scan go through the ordinary extraction pipeline.
Ordinary uploads are unchanged; a prescription uploaded that way can be re-read with the scanner.

## API (patient token; every call is limited to the owner's documents)
| Method and path | Purpose |
|---|---|
| `POST /api/v1/documents/prescriptions/quality` | Photo tips, nothing stored |
| `POST /api/v1/documents/prescriptions` (`file`, `consent=true`, `rotation`) | Store and queue |
| `POST /api/v1/documents/:id/ocr` (`consent`, `rotation?`, `documentClass?`) | Scan or re-scan |
| `GET /api/v1/documents/:id/ocr` | Job stage and result |
| `DELETE /api/v1/documents/:id/ocr` | Cancel |
| `POST /api/v1/documents/:id/ocr/regions` (`medicineId`) | Look at one line again |
| `PUT /api/v1/documents/:id/ocr/review` | Save the patient's check |
| `GET /api/v1/documents/:id/pages/:n` | Upright page image |

## Database changes (backward compatible; no migration needed)
`medicaldocuments` gains `pipeline`, `documentClass`, `classOverride`, `rotation` and the encrypted
`ocrData`. New collection `ocrjobs` (no medical content).

## Google Cloud Vision setup
1. Create a Google Cloud project, enable billing and the **Cloud Vision API**.
2. Create a service account for this API and download a JSON key. Never commit it.
3. Local: set `GOOGLE_VISION_ENABLED=true` and `GOOGLE_APPLICATION_CREDENTIALS=<path to key>`.
4. Render: set `GOOGLE_VISION_ENABLED=true`, `GOOGLE_CLOUD_PROJECT`, and paste the key (raw or
   base64) into the secret `GOOGLE_VISION_CREDENTIALS_JSON`.

## Deployment notes (Render)
- `ENCRYPTION_MASTER_KEY` is required in production.
- `npm ci` installs prebuilt binaries for `sharp` and `@napi-rs/canvas`.
- The free plan sleeps and has 512 MB of memory. Jobs resume after a restart, but only when the
  service is awake. Consider `OCR_MAX_CONCURRENT_JOBS=1` there.

## Privacy
Scanning sends the document to Google (Gemini, and Vision when enabled). Encryption at rest does
not protect it while a provider processes it. Before real patient data: confirm the providers'
data-use and retention terms for your tier (free AI tiers may use inputs to improve services), sign
any required data-processing agreement, choose a region that meets applicable law (including India's
DPDP Act), and have the consent wording reviewed. Until then use synthetic documents only.

## Medicine dictionary
No formulary is bundled. To enable name suggestions, supply a dataset you are licensed to use:
`{"source":"...","version":"...","medicines":[{"generic":"...","brands":["..."],"strengths":["500 mg"],"forms":["tablet"]}]}`
Suggestions never replace the transcription and never supply a dose.

## Evaluation
`node --env-file=.env scripts/evaluate-ocr.mjs <dir>` (add `--synthetic` to generate a small set).
It reports CER, WER, per-field exact matches, wrong values among those shown, blank-when-absent,
time and model calls per document, for the old pipeline, Vision, the new reading and region re-reads.
Use independently verified transcriptions of real, authorised, de-identified prescriptions for any
claim about accuracy. Font-rendered pages only show that the pipeline runs.

## Limitations
- No real handwriting has been measured. Hindi and Marathi handwriting is untested.
- Google Vision has been tested only against a stand-in, not the live service.
- No clinician verification workflow: review is the patient's own.
- Photo checks are heuristics; unreadable regions are not detected separately.
- TrOCR and OpenCV are not integrated (the provider interface is in `modules/ocr/vision.js`).
- The page endpoint re-renders from the original on each request.
