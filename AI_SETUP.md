# AI Setup & Development Log

## Overview
ViralLens Docs was built with AI coding assistance under strict architectural guardrails defined in `CLAUDE.md`. Rather than accepting generated code blindly, AI outputs were validated against explicit invariants, test suites, and raw runtime/parser output.

## 1. Instructions & Workflow
- **Architecture & Invariants (`CLAUDE.md`)**: Enforced TypeScript across frontend and backend, per-user MongoDB isolation (`req.user.id`), active-version-only retrieval, `<untrusted_document_chunk>` prompt-injection isolation, grounded citations with abstention, hard deletion, and coordinate-aware PDF table extraction.
- **Grounded RAG & Model Setup**: Separated system rules (`SYSTEM_INSTRUCTION`) from untrusted document context in `backend/src/services/ragService.ts`, requiring structured `{ answer, insufficientEvidence, citedChunkIds }` responses using `@google/genai` (`gemini-embedding-001` and `gemini-2.5-flash`).

## 2. Caught AI Mistake: Synthetic Whitespace Collapsing Table Columns
- **Initial Assumption & Bug**: While building page-by-page PDF table reconstruction in `backend/src/services/pdfService.ts`, filtering `pdfjs-dist` text items with `if (!item.str || item.str.length === 0) continue` kept whitespace-only items.
- **How It Was Caught**: Running `backend/src/__tests__/pdfAndChunking.test.ts` on a multi-column PDF (`Tier | MonthlyPrice | UptimeSLA | SupportWindow`) failed table reconstruction. Inspecting raw `page.getTextContent().items` showed `pdfjs-dist` emitting a synthetic `" "` item with `width: 131.058` spanning across columns, which pushed `currentCell.xEnd` forward and merged separate columns into a single cell.
- **Fix & Verification**: Changed the filter in `backend/src/services/pdfService.ts` to skip whitespace-only items (`if (!item.str || item.str.trim().length === 0) continue`), letting X-coordinate gaps drive column separation cleanly, and re-ran `pdfAndChunking.test.ts` along with typechecks/tests to verify.

## 3. Takeaway
AI can speed up scaffolding and helpers, but layout parsers, security boundaries, and data lifecycles need real test fixtures, raw data inspection, and verification before trusting the result.