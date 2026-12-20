# MedPass hackathon team briefing

MedPass is the name used in the app. MediVault is the name used in the repository and some deployment URLs. They refer to the same project.

## The 30-second pitch

> Imagine going to a new doctor with one report in WhatsApp, an old prescription on paper, and no easy way to find your last test result. MedPass turns those files into a health passport you can search and understand. Upload a report, review what AI reads from it, and ask questions that link back to your records. At an appointment, scan the doctor's QR code, pick the reports you want to share, and approve temporary access. The doctor can also send a signed prescription back to your account.

## What people do in the app

### Patient

1. **Create an account.** Enter a phone number and password. Email is optional. One phone number can belong to one account across patient and doctor roles. Existing email-only users can link a phone number using their original login details. The **Stay logged in** option controls browser persistence.
2. **Upload medical files.** Add a PDF or image, such as a lab report, prescription or discharge summary. The original file stays available for review.
3. **Review the extracted details.** Gemini reads useful fields such as dates, test names, values, units, and medicine details. The app shows extracted values alongside the source so the patient can confirm, correct, or reject them. A patient confirmation records a review of the entry. It does not establish clinical accuracy.
4. **See your health history.** The Health Passport organizes recorded information such as allergies, medications and lab results. The Timeline puts dated records in order. Signed prescriptions from a doctor also appear in the patient's account.
5. **Use the AI Assistant.** **Ask** answers questions such as “What was my latest haemoglobin result?” **Explain a report** helps the patient understand an uploaded report in simpler language. The app supports English, Hindi and Marathi.
6. **Choose what to share.** The patient can select documents, approve access, review sharing activity, and revoke a share.

### Doctor

1. Sign in with a phone number and password. Doctor registration also asks for a registration number.
2. Open a patient-approved share to see the selected records in a read-only, watermarked viewer.
3. Create consultations, prescriptions, lab requests, or follow-ups through the clinical workspace. The doctor reviews and signs prescriptions. AI can assist the doctor with suggestions during that workflow.
4. Use a patient's MedPass ID to link a new consultation or prescription to the right account. The ID alone grants no access to uploaded reports.

## How sharing works

1. The doctor clicks **Generate QR Code**. The server creates a random, single-use request that expires in three minutes. The QR payload carries the request token and contains no medical data.
2. The patient opens **Share records → Scan Doctor QR Code**. The phone camera reads the QR on the device. The patient sees the name on the doctor's authenticated MedPass account.
3. The patient selects specific records and confirms. The server checks who is signed in, who owns the selected documents, and whether the request is still valid.
4. While waiting, the doctor's browser checks for approval every two seconds. After approval the server opens one viewing session for that doctor. This is how the doctor gets the records automatically.
5. Viewing lasts **up to 15 minutes**, ending sooner if the share expires or the patient revokes it. The server stores the original deadline. Reloading the page or opening a report leaves the deadline unchanged. The doctor can close the session early.

If the camera is unavailable, the patient can generate a **manual share code** and the doctor can enter it. Both paths use the same server-side viewing session checks.

**Remember the two clocks.** Three minutes is the time to use the doctor QR request. Up to 15 minutes is the time to view records after access opens.

## What we used and why

| Part | Technology | What it does |
|---|---|---|
| Website | React, Vite and Tailwind CSS | Builds the patient and doctor screens, bundles the site and styles it. |
| Backend | Node.js and Express | Receives requests, checks permissions and connects the frontend to storage and AI services. |
| Main database | MongoDB Atlas and Mongoose | Stores users, extracted fields, profiles, prescriptions, sharing permissions, sessions and audit records. |
| Original files | Private Supabase Storage | Holds the uploaded PDFs and images. The backend streams them after checking access. |
| Search by meaning | Supabase PostgreSQL with pgvector | Finds relevant passages even when the user's wording differs from the report. |
| AI | Google Gemini | Reads PDFs and images, creates embeddings and generates answers or explanations. The app calls existing model APIs. |
| QR | qrcode.react and jsQR | Displays the doctor's QR and decodes it on the patient's phone. |
| Login | bcrypt, signed access tokens and rotating refresh cookies | Stores password hashes and manages sign-in sessions. |
| Hosting and tests | Vercel, Render, Vitest and Supertest | The project is configured with Vercel for the site and Render for the API. Automated tests exercise backend flows. |

## How the AI finds the right answer

**Think of it as an open-book question.** The app first finds the pages worth reading and then asks the model to answer using those pages. This method is called **retrieval-augmented generation**, or **RAG**.

1. During indexing, the backend splits document text into small pieces called **chunks**. For example, one piece might contain a few lines around the haemoglobin result. Another piece can summarize the extracted fields.
2. Gemini converts each chunk to an **embedding**, a list of 768 numbers that represents its meaning for search. The backend stores the chunk and its embedding with the patient ID and document ID in pgvector.
3. When a question needs semantic search, the backend embeds the question and finds closely matching chunks **for the signed-in patient**. All patients can use the same table because each row is tagged with its owner and the search requires a patient filter.
4. The backend also pulls structured facts from MongoDB, such as exact lab values and dates. It gives the model relevant evidence and tells it to cite the source. Personal answers can point back to an uploaded document.
5. The backend checks the answer and its source references. The assistant is instructed to say when the records lack the requested information. Users can verify important details against the cited report.

**Example.** “What was my last blood sugar reading?” could retrieve a passage labelled “Fasting glucose” even though the words differ. The answer should show the recorded value, unit and date with the source report.

## Questions judges may ask

**Why would someone use this instead of a folder of PDFs?**  
A folder helps you keep the files. MedPass pulls useful facts into a timeline, lets you search the records in everyday language, and gives the patient control over what a doctor can see.

**What did your team build if Gemini already exists?**  
We built the upload and review workflow, structured health passport, per-patient search, source-backed answers, selective sharing, session controls and doctor workflows. Gemini supplies document reading and language capabilities.

**Why use MongoDB and pgvector?**  
MongoDB holds the actual account and structured records. pgvector helps find the passages that match a question by meaning. Supabase Storage holds the source files. Each store serves a different job.

**Can a patient see another patient's AI results?**  
The API takes the patient ID from the authenticated account and passes it to the database search. Document rows, chunks and embeddings are tied to their owners. Doctor requests go through separate authorization checks against the approved share and its document list.

**Does data go to an external AI provider?**  
Yes. Gemini receives the document during extraction and relevant evidence during AI requests. The app encrypts original files, selected medical fields and chunk text at rest. The vector numbers remain searchable in private Postgres. Authorized backend processing can decrypt data when needed.

**What if the AI gets a value wrong?**  
The patient can compare the extracted field with the original and correct or reject it. For record questions, the Assistant shows source references where available. AI explanations can still be wrong. Clinical decisions and prescriptions belong to a qualified clinician.

**Can somebody reuse the QR or reset the timer by refreshing?**  
The QR request expires and can be consumed once. The server binds the resulting session to the doctor and the approved share. The deadline is stored in MongoDB, so a browser refresh or backend restart leaves it in place.

**Is the doctor's identity verified?**  
The name shown during QR sharing comes from the signed-in MedPass account. Registration collects a medical registration number. Independent license verification and SMS phone ownership verification are outside the current prototype.

**What happens if the patient removes an uploaded file?**  
It is marked deleted and excluded from active records and assistant evidence. A background update removes its search chunks. This is a soft-delete workflow.

**Is this ready for hospitals?**  
It is a hackathon prototype. Before real clinical use, we would validate extraction and answers on representative documents, verify clinician credentials, and review privacy and operational requirements. We use synthetic records for the demo.

**How did you test it?**  
The latest backend run reported **234 passing tests**. Those checks covered areas including login, unique phone numbers, sharing permissions, QR reuse, the session deadline and encryption. The frontend production build passed after the latest UI changes. Automated checks and physical phone testing are different. Verify the demo devices and deployment before presenting.

**How would you show whether MedPass helps?**  
Measure time to find a specific value, accuracy of extracted fields against the source, how often an answer cites the right report, and whether users successfully share only the documents they intended. Present these as evaluation measures unless the team has collected results.

## Suggested 4-minute live demo

| Time | Screen | What to show |
|---|---|---|
| 0:00–0:25 | Patient dashboard | Deliver the pitch. Say why the patient needs the previous report at today's appointment. |
| 0:25–1:10 | Documents and review | Open a synthetic report and show the original beside the extracted value. Confirm or correct a field. Keep a processed sample ready so upload latency does not consume the demo. |
| 1:10–1:55 | AI Assistant | Ask a question with a known answer in the sample. Point to the value, unit, date and source. Open the cited report if the interface offers it. |
| 1:55–3:05 | Doctor dashboard and patient phone | Generate a QR, scan it, read the doctor name aloud, and share one of two available reports. Show the doctor opening the authorized view automatically and point to the timer. Use the manual code if the camera fails. |
| 3:05–4:00 | Doctor workspace and patient account | Show a prepared signed prescription appearing on the patient side. Close the viewed records or revoke the share and show that the viewing session ends. |

Use two separate browser profiles or a laptop and a phone so that both roles stay signed in. Run the demo over HTTPS for camera access. Check the exact build you will present, since the deployed version can differ from the workspace. If three teammates present, one can tell the patient story, one can run the doctor flow, and one can answer technical questions about AI, data and access.

## Code pointers for technical questions

- [Project setup and stack](../README.md)
- [QR sharing and session details](QR-SHARING.md)
- [Encryption and data handling](SECURITY.md)
- [Assistant retrieval and answer flow](../backend/src/modules/assistant/assistant.service.js)
- [Patient filter in the pgvector query](../backend/sql/vector_setup.sql)
