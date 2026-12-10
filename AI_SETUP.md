# AI Setup & Development Log

## 1. Project Instructions & Prompts Used

During development of ViralLens Docs, the primary architectural constraints were maintained in [`CLAUDE.md`](./CLAUDE.md) and enforced across the codebase:

- **Primary System Prompt (Production RAG)**: Implemented in `backend/src/services/ragService.ts` (`SYSTEM_INSTRUCTION`), separating system rules from `<untrusted_document_chunk>` XML data containers and requiring strict JSON output (`{ answer, insufficientEvidence, citedChunkIds }`).
- **Engineering Constraints Prompt**: Focused on end-to-end TypeScript, from-scratch RAG with `@google/genai` (`gemini-embedding-001` + `gemini-2.5-flash`), `pdfjs-dist` coordinate-based table reconstruction, per-user MongoDB isolation, atomic version promotion, hard deletion, and full Vitest + Supertest verification.

---

## 2. One Real Place the AI Was Wrong & How It Was Caught

### The Mistake
When implementing page-by-page table extraction in `backend/src/services/pdfService.ts`, the initial implementation filtered `pdfjs-dist` `page.getTextContent().items` using:

```ts
if (!item.str || item.str.length === 0) continue;
```

The AI assumed `pdfjs-dist` only emits visible glyph strings or narrow single-space characters, so keeping `' '` items would help preserve spacing inside text runs.

### How It Was Caught
When we wrote and ran `backend/src/__tests__/pdfAndChunking.test.ts` using a real multi-column PDF generated with `pdf-lib` (`Tier | MonthlyPrice | UptimeSLA | SupportWindow`), the table reconstruction test failed:

```
FAIL src/__tests__/pdfAndChunking.test.ts > reconstructs multi-column PDF tables into Markdown tables and keeps headers intact
AssertionError: expected undefined to be defined
```

Inspecting the raw output of `page.getTextContent().items` via Node revealed what `pdfjs-dist` actually emits between horizontally separated table cells:

```json
{
  "str": " ",
  "width": 131.058,
  "height": 0,
  "transform": [11, 0, 0, 11, 68.942, 695]
}
```

`pdfjs-dist` synthesizes a whitespace item whose `width` spans the **entire horizontal gap** (`131.058pt`) between column 1 (`Tier`) and column 2 (`Price`)! Because our row-builder updated `currentCell.xEnd` using that synthetic whitespace item, `currentCell.xEnd` jumped from `68.942` to `200`, making the gap to the next column equal `0` and silently collapsing every table row into a single merged text cell.

### The Fix
We changed the filter in `backend/src/services/pdfService.ts` to skip whitespace-only items:

```ts
if (!item.str || item.str.trim().length === 0) continue;
```

Because `buildVisualRows` already computes horizontal gaps directly from item X-coordinates (`item.x - currentCell.xEnd`), skipping synthetic whitespace spacers immediately restored accurate column boundaries, and all 5 tests in `pdfAndChunking.test.ts` passed.
