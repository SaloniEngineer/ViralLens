# ViralLens Docs — Chat With Your Documents

A full-stack, TypeScript-first **Retrieval-Augmented Generation (RAG)** SaaS application built from scratch where users sign up, upload PDF documents (including long, table-heavy reports), manage document versions safely, and ask plain-language questions backed by page-level citations.

---

## 1. Quick Start (One Command)

### Prerequisites
- **Node.js** 20+ (verified on Node v24.14.1)
- **MongoDB** (MongoDB Atlas with Vector Search *or* local MongoDB Server)
- **Google Gemini API Key** (`GEMINI_API_KEY`) for `gemini-embedding-001` and `gemini-2.5-flash`

### Environment Configuration

1. Copy the example environment files (never commit `.env` files):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

2. Configure `backend/.env`:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `4000` | Express API port |
| `CORS_ORIGIN` | No | `http://localhost:3000` | Allowed frontend origin |
| `MONGODB_URI` | **Yes** | `mongodb://127.0.0.1:27017/virallens` | MongoDB Atlas or local connection string |
| `VECTOR_SEARCH_MODE` | No | `auto` | `auto` tries Atlas `$vectorSearch` and falls back to user-scoped cosine similarity on non-Atlas MongoDB; or force `atlas` / `local` |
| `VECTOR_INDEX_NAME` | No | `chunk_vector_index` | Atlas Vector Search index name on the `chunks` collection |
| `JWT_SECRET` | **Yes (prod)** | dev fallback | Secret key (`>=16` chars) for signing JWT tokens |
| `GEMINI_API_KEY` | **Yes** | `""` | Google Gemini API key from Google AI Studio |
| `GEMINI_CHAT_MODEL` | No | `gemini-2.5-flash` | Gemini model used for grounded Q&A |
| `GEMINI_EMBEDDING_MODEL` | No | `gemini-embedding-001` | Gemini embedding model |
| `EMBEDDING_DIMENSIONS` | No | `768` | Vector dimensions (`768` Matryoshka slice) |
| `UPLOAD_DIR` | No | `./storage/uploads` | Local persistent PDF directory |
| `MAX_FILE_SIZE_MB` | No | `25` | Maximum upload size per PDF |
| `MAX_PDF_PAGES` | No | `250` | Page cap per uploaded PDF |

3. *(If using MongoDB Atlas Vector Search)* Create a Vector Search index named `chunk_vector_index` on the `chunks` collection using [`scripts/atlas-vector-index.json`](./scripts/atlas-vector-index.json).

### Install & Start Everything With One Command

```bash
npm run install:all
npm run dev
```

This starts both services concurrently:
- **Frontend (Next.js + Tailwind CSS)**: `http://localhost:3000`
- **Backend (Express.js + TypeScript)**: `http://localhost:4000`

For production builds:

```bash
npm run build
npm run start
```

Run automated unit + end-to-end integration tests:

```bash
npm test
```

---

## 2. How It Works

### Ingestion Pipeline (Upload & Versioning)
1. **Validation**: `multer` enforces a 25 MB limit and `.pdf` extension; `assertPdfMagicBytes` verifies the `%PDF-` file signature before any storage or parsing occurs.
2. **Persistent Storage**: Raw PDF bytes are saved under a UUID storage key scoped by `userId` via `StorageProvider` (`backend/src/services/storageService.ts`).
3. **Page-by-Page & Table-Aware Extraction**: `pdfjs-dist` (`backend/src/services/pdfService.ts`) reads each page sequentially, cleans up page resources to bound memory on long PDFs, groups `TextItem`s by Y-coordinate into visual rows, detects column gaps by X-coordinate, and reconstructs multi-column tabular regions into aligned **Markdown pipe tables** (`| col1 | col2 |`).
4. **Header-Preserving Chunking**: `backend/src/services/chunkingService.ts` chunks strictly within page boundaries so every chunk retains an exact `pageNumber`. Large tables split across chunks automatically repeat their Markdown header + separator rows on every split chunk.
5. **Batched Embeddings & Atomic Version Promotion**: Chunks are embedded in batches of 32 using `@google/genai` (`gemini-embedding-001`, `RETRIEVAL_DOCUMENT`, 768 dimensions) and inserted initially with `isActiveVersion: false`. Only after all chunks succeed does `documentService.ts` atomically deactivate prior versions and promote the new version to active. If a new version upload fails, partial chunks are purged and the previous active version stays intact.

### Retrieval & Grounded Q&A Pipeline
1. **Query Embedding**: The user's question is embedded with `RETRIEVAL_QUERY`.
2. **Isolated Vector Search**: `vectorSearchService.ts` executes `$vectorSearch` (or exact cosine similarity when running on local MongoDB) pre-filtered by `userId` and `isActiveVersion: true` (plus optional `documentIds`), then double-checks `Document.activeVersionId` ownership.
3. **Relevance Gate & Prompt Injection Isolation**: Chunks below `MIN_SIMILARITY_THRESHOLD` (`0.25`) are dropped. Remaining chunks are scanned for prompt-injection phrases (`detectPromptInjection`), sanitized against delimiter breakout tags, and wrapped inside `<untrusted_document_chunk>` XML blocks separate from `systemInstruction`.
4. **Grounded Generation & Citation Verification**: `gemini-2.5-flash` returns structured JSON (`{ answer, insufficientEvidence, citedChunkIds }`). The backend verifies every `citedChunkIds` entry against the retrieved chunks map—stripping any non-existent IDs—and forces abstention if no verified evidence exists.

---

## 3. Architecture

```text
ViralLens/
├── frontend/                   # Next.js 15 App Router + TypeScript + Tailwind CSS
│   └── src/
│       ├── app/
│       │   ├── page.tsx                 # Landing page
│       │   ├── login/page.tsx           # User login
│       │   ├── signup/page.tsx          # User registration
│       │   └── dashboard/
│       │       ├── page.tsx             # Workspace overview & quick stats
│       │       ├── documents/page.tsx   # Upload, version history, new version, delete
│       │       └── chat/page.tsx        # Chat history, document scope, source citations
│       ├── components/                  # AppShell, UploadDropzone
│       ├── context/AuthContext.tsx      # JWT session hydration
│       └── lib/                         # Typed API client with XHR progress + types
├── backend/                    # Express.js + TypeScript
│   └── src/
│       ├── config/                      # Zod-validated env + Mongoose connection
│       ├── middleware/                  # JWT requireAuth, Zod validate, Multer, rate limit, errors
│       ├── models/                      # User, Document, DocumentVersion, Chunk, ChatSession, ChatMessage
│       ├── services/                    # auth, storage, pdf, chunking, ai, vectorSearch, rag, document
│       ├── controllers/                 # Route handlers
│       ├── routes/                      # /api/health, /api/auth, /api/documents, /api/chat
│       └── __tests__/                   # Vitest PDF/table unit tests + Supertest E2E suite
├── scripts/atlas-vector-index.json      # MongoDB Atlas Vector Search index definition
├── CLAUDE.md                            # Engineering invariants & AI rules
└── AI_SETUP.md                          # AI setup + real AI bug caught during development
```

---

## 4. Technology Choices, Decisions & Trade-Offs

| Decision | Choice Made | Trade-Off & Rationale |
| --- | --- | --- |
| **GenAI SDK** | `@google/genai` (`gemini-2.5-flash` + `gemini-embedding-001`) | Replaces deprecated `@google/generative-ai`; supports `systemInstruction`, `responseMimeType: 'application/json'`, and Matryoshka `outputDimensionality: 768`. |
| **Vector Search Mode** | `auto` (Atlas `$vectorSearch` + local cosine fallback) | Evaluators with Atlas get native `$vectorSearch` pre-filtered by `userId` and `isActiveVersion`; evaluators running a single local MongoDB instance still get genuine vector retrieval without Atlas CLI setup. Trade-off: local fallback scans user-owned chunks in memory, so Atlas `$vectorSearch` is required at high scale. |
| **PDF Table Extraction** | Coordinate clustering with `pdfjs-dist` | Zero native binaries or external OCR APIs; turns aligned columns into Markdown tables and repeats headers across splits. **Limitation**: cannot read scanned image-only PDFs (returns actionable `422 NO_EXTRACTABLE_TEXT`), and multi-line wrapped cells without vertical spacing cues are heuristically aligned by X-center. |
| **Document Storage** | Local disk behind `StorageProvider` interface | Works out of the box with one command and zero AWS/Cloudinary account setup while preventing path traversal and supporting atomic file deletion. Production deployment can swap in an S3/R2 implementation of `StorageProvider`. |
| **Synchronous Processing on Upload** | Await extraction + embedding during upload request | Gives users immediate, deterministic `201` ready or `422` failure feedback without needing Redis/BullMQ. Trade-off: very large PDFs hold the HTTP upload connection open (bounded by `MAX_PDF_PAGES=250`). |
| **Hard Delete & Chat Citations** | Delete chunks/files/versions + scrub citation snippets | Guarantees zero extracted document content or vectors survive deletion anywhere in DB or disk, while preserving conversation continuity (`[Source removed — document deleted]`). |

---

## 5. Features Intentionally Not Built (and Why)

1. **OCR for Scanned PDFs**: Adding Tesseract or Vision OCR adds heavy native dependencies and high latency/cost per page. Instead, v1 detects textless PDFs explicitly and returns a clear `422` error.
2. **Background Worker Queue (Redis + BullMQ)**: Omitted to keep local setup strictly one-command (`npm run dev`) without extra infrastructure services.
3. **Token Streaming (SSE)**: Kept structured JSON responses (`responseMimeType: 'application/json'`) so the backend can validate every `citedChunkIds` entry *before* showing an answer to the user, eliminating unverified partial answers.
4. **Multi-User Organizations / Shared Folders**: The assignment emphasizes strict private isolation; adding sharing/RBAC prematurely increases authorization surface area.
5. **Non-PDF Formats (DOCX, CSV, HTML)**: Focused deeply on table-heavy, multi-page PDFs as requested in the brief.

---

## 6. Biggest Product Risks

1. **Scanned / Image-Only PDFs**: Users uploading scanned contracts receive a `422` rejection until OCR/multimodal PDF ingestion is added.
2. **Complex Multi-Line Table Layouts**: Nested headers, merged cells, or rotated tables can lose exact cell association when extracted purely via text coordinates.
3. **Retrieval Recall Mismatch**: If a user asks a high-level question ("summarize all obligations across the contract") rather than a targeted factual lookup, top-8 chunk similarity may miss clauses spread across 50 pages.
4. **Novel Prompt Injection Variants**: Regex detection + XML delimiter separation strongly reduces injection risk, but LLM instruction-following can never be guaranteed 100% immune against sophisticated adversarial phrasing.
5. **Embedding Cost & Latency on Huge PDFs**: Synchronous embedding of 250-page documents depends on Gemini API throughput and rate limits.

---

## 7. Demo Video Checklist

1. **Sign up & Login**: Create an account (`Alex`), show empty dashboard state.
2. **Upload Table PDF (v1)**: Upload a multi-page PDF containing a pricing/SLA table; show upload progress bar, processing completion, page & chunk counts.
3. **Grounded Q&A + Citations**: Ask a question about a specific table cell; expand the **Sources** card showing exact document title, `v1`, page number, score, and snippet.
4. **Abstention ("Not Found")**: Ask an unrelated question not present in the PDF; show the **Insufficient evidence** abstention without hallucination.
5. **Version Update & Error Handling**: Upload `v2` with updated values and verify answers now cite `v2` (not `v1`). Then upload a corrupted file as `v3` and show `v3` fails with `422` while `v2` remains active. Also demonstrate Prompt Injection neutralization & hard document deletion.
6. **Engineering Decision to Defend Hardest**: **Atomic active-version promotion + server-side citation verification & user isolation** — why chunks are written inactive until embedding finishes, why every vector query filters by `userId` + `isActiveVersion`, and why LLM-cited chunk IDs are verified against retrieved context before returning to the user.

---

## 8. Requirement Audit (vs. ViralLens PDF)

| Original Requirement | Implementation | Verification | Status |
| --- | --- | --- | --- |
| Next.js + Tailwind CSS + Express + TypeScript throughout | `frontend/` (Next.js 15 + Tailwind) & `backend/` (Express 4 + TS) | `tsc --noEmit` on both + `next build` | Verified |
| Sign up & Login | `authService.ts`, `authController.ts`, `/login`, `/signup` | `apiE2E.test.ts` (signup, 409 dup, login, 401 bad pass) | Verified |
| Real RAG from scratch (extract, chunk, embed, retrieve, answer) | `pdfService.ts`, `chunkingService.ts`, `aiService.ts`, `vectorSearchService.ts`, `ragService.ts` | `pdfAndChunking.test.ts` + `apiE2E.test.ts` | Verified (Gemini calls verified via `AiProvider` test harness; live Gemini requires `GEMINI_API_KEY`) |
| Wrong answer worse than no answer + source citations | `MIN_SIMILARITY_THRESHOLD`, JSON schema, server-side `citedChunkIds` verification | `apiE2E.test.ts` (grounded citations + abstention case) | Verified |
| Strict user document privacy | `requireAuth` + `userId` scoping on all Mongoose & vector queries | `apiE2E.test.ts` (User B blocked from User A docs, downloads, deletes, chats) | Verified |
| Newer document versions supersede old ones safely | `DocumentVersion.isActive`, `Chunk.isActiveVersion`, atomic promotion | `apiE2E.test.ts` (v2 replaces v1; failed v3 preserves v2) | Verified |
| Long PDFs full of tables | Page-by-page `pdfjs-dist` + X/Y column clustering + header-repeating table chunking | `pdfAndChunking.test.ts` (22-page PDF + multi-col table + 60-row split) | Verified (scanned image PDFs unsupported without OCR) |
| Untrusted third-party PDFs (prompt injection) | `detectPromptInjection`, tag sanitization, `<untrusted_document_chunk>`, `systemInstruction` | `pdfAndChunking.test.ts` + `apiE2E.test.ts` (`injectionDetected: true`) | Verified |
| Complete document deletion | `deleteUserDocumentCompletely` deletes chunks, files, versions, doc, and scrubs chat snippets | `apiE2E.test.ts` (verified disk files, chunks, versions gone + snippets redacted) | Verified |
| Invalid / corrupted PDF & API failure handling | `%PDF-` magic-byte check, `pdfjs` error mapping, `503` Gemini error handling | `pdfAndChunking.test.ts` + `apiE2E.test.ts` (`400`, `422`, `503`) | Verified |
