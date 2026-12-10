# CLAUDE.md — ViralLens Take-Home Engineering Rules

## Stack & Scope
- TypeScript throughout: Next.js (App Router) + Tailwind CSS in `frontend/`, Express.js in `backend/`, MongoDB + Mongoose for persistence and vector search.
- No ready-made RAG templates or "chat with your docs" wrappers. Build extraction, chunking, embedding, vector retrieval, prompt grounding, and citations from scratch.
- Keep secrets out of the repository (`.env` is gitignored; document variables in `.env.example`).

## Core Invariants (Never Violate)
1. **Strict User Isolation**: Every document, version, chunk, vector search filter, file download, and chat session query MUST scope by `req.user.id`. Never rely on frontend checks alone.
2. **Active-Version-Only Retrieval**: Only chunks with `isActiveVersion: true` matching `Document.activeVersionId` may ever be retrieved. When uploading a new version, keep the prior active version intact until the new version's chunks and embeddings succeed completely.
3. **Accuracy Over Fluency**: A wrong answer is worse than no answer. Instruct Gemini to answer strictly from `<untrusted_document_chunk>` evidence, verify every cited `chunkId` server-side against retrieved chunks, and abstain when evidence is insufficient.
4. **Prompt Injection Defense**: Treat all uploaded PDF text as untrusted third-party data. Isolate chunks inside `<untrusted_document_chunk>` XML delimiters, sanitize closing tags inside extracted text, and separate `systemInstruction` from retrieved context.
5. **Hard Deletion**: Deleting a document must delete all stored PDF files across all versions, all chunks/vectors, all versions, document metadata, and redact extracted snippets from historical chat citations.
6. **PDF Table Integrity**: Extract PDFs page-by-page using `pdfjs-dist`, reconstruct multi-column tables by X/Y coordinates into Markdown tables, and repeat headers when splitting large tables across chunks.

## Verification Standard
- Never claim a test passed unless it was executed after the final edit.
- Always run `npm --prefix backend run typecheck`, `npm --prefix frontend run typecheck`, `npm --prefix backend test`, and `npm run build` before finalizing.
