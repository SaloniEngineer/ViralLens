import { ChunkContentType } from '../models/Chunk.js';
import { ExtractedPage } from './pdfService.js';

export interface GeneratedChunk {
  pageNumber: number;
  chunkIndex: number;
  content: string;
  contentType: ChunkContentType;
  tokenEstimate: number;
}

export interface ChunkingOptions {
  maxChunkChars?: number;
  overlapChars?: number;
}

const DEFAULT_MAX_CHUNK_CHARS = 1500;
const DEFAULT_OVERLAP_CHARS = 220;

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function splitLargeTablePreservingHeaders(
  tableMarkdown: string,
  maxChars: number
): string[] {
  const lines = tableMarkdown.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length <= 3 || tableMarkdown.length <= maxChars) {
    return [tableMarkdown];
  }

  const headerLine = lines[0];
  const separatorLine = lines[1].includes('---') ? lines[1] : null;
  const headerPrefix = separatorLine ? `${headerLine}\n${separatorLine}` : headerLine;
  const dataRows = separatorLine ? lines.slice(2) : lines.slice(1);

  const parts: string[] = [];
  let current = headerPrefix;

  for (const row of dataRows) {
    const candidate = `${current}\n${row}`;
    if (candidate.length > maxChars && current !== headerPrefix) {
      parts.push(current);
      current = `${headerPrefix}\n${row}`;
    } else {
      current = candidate;
    }
  }

  if (current.trim().length > 0) {
    parts.push(current);
  }

  return parts;
}

function splitParagraphsWithOverlap(
  text: string,
  maxChars: number,
  overlapChars: number
): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const paragraphs = cleaned.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  const pushWithHardSplit = (block: string) => {
    if (block.length <= maxChars) {
      chunks.push(block);
      return;
    }
    // Split overly long paragraph by sentences or hard window
    const sentences = block.split(/(?<=[.!?])\s+/);
    let buf = '';
    for (const sentence of sentences) {
      if (sentence.length > maxChars) {
        if (buf) {
          chunks.push(buf.trim());
          buf = '';
        }
        for (let start = 0; start < sentence.length; start += maxChars - overlapChars) {
          const slice = sentence.slice(start, start + maxChars).trim();
          if (slice) chunks.push(slice);
          if (start + maxChars >= sentence.length) break;
        }
        continue;
      }

      const candidate = buf ? `${buf} ${sentence}` : sentence;
      if (candidate.length > maxChars && buf) {
        chunks.push(buf.trim());
        const tail = buf.slice(Math.max(0, buf.length - overlapChars)).trim();
        buf = tail ? `${tail} ${sentence}` : sentence;
      } else {
        buf = candidate;
      }
    }
    if (buf.trim()) {
      chunks.push(buf.trim());
    }
  };

  for (const para of paragraphs) {
    if (!current) {
      if (para.length > maxChars) {
        pushWithHardSplit(para);
      } else {
        current = para;
      }
      continue;
    }

    const candidate = `${current}\n\n${para}`;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      chunks.push(current.trim());
      const overlap = current.slice(Math.max(0, current.length - overlapChars)).trim();
      if (para.length > maxChars) {
        pushWithHardSplit(para);
        current = '';
      } else {
        const withOverlap = overlap ? `${overlap}\n\n${para}` : para;
        current = withOverlap.length <= maxChars ? withOverlap : para;
      }
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}

export function chunkExtractedPages(
  pages: ExtractedPage[],
  options: ChunkingOptions = {}
): GeneratedChunk[] {
  const maxChars = options.maxChunkChars ?? DEFAULT_MAX_CHUNK_CHARS;
  const overlapChars = options.overlapChars ?? DEFAULT_OVERLAP_CHARS;
  const result: GeneratedChunk[] = [];
  let globalIndex = 0;

  for (const page of pages) {
    if (!page.rawText || page.blocks.length === 0) continue;

    // Combine adjacent small blocks on the same page where natural, while keeping large tables isolated
    let pendingText = '';

    const flushPendingText = () => {
      if (!pendingText.trim()) {
        pendingText = '';
        return;
      }
      const parts = splitParagraphsWithOverlap(pendingText, maxChars, overlapChars);
      for (const part of parts) {
        result.push({
          pageNumber: page.pageNumber,
          chunkIndex: globalIndex++,
          content: part,
          contentType: 'text',
          tokenEstimate: estimateTokens(part),
        });
      }
      pendingText = '';
    };

    for (const block of page.blocks) {
      if (block.type === 'table') {
        // Keep short contextual heading immediately preceding the table if it fits together
        if (pendingText && pendingText.length <= 260 && pendingText.length + block.content.length + 2 <= maxChars) {
          const combined = `${pendingText.trim()}\n\n${block.content}`;
          pendingText = '';
          result.push({
            pageNumber: page.pageNumber,
            chunkIndex: globalIndex++,
            content: combined,
            contentType: 'mixed',
            tokenEstimate: estimateTokens(combined),
          });
          continue;
        }

        flushPendingText();
        const tableParts = splitLargeTablePreservingHeaders(block.content, maxChars);
        for (const tablePart of tableParts) {
          result.push({
            pageNumber: page.pageNumber,
            chunkIndex: globalIndex++,
            content: tablePart,
            contentType: 'table',
            tokenEstimate: estimateTokens(tablePart),
          });
        }
      } else {
        pendingText = pendingText ? `${pendingText}\n\n${block.content}` : block.content;
      }
    }

    flushPendingText();
  }

  return result;
}
