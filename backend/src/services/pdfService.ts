import { env } from '../config/env.js';
import { UnprocessableEntityError } from '../utils/errors.js';

export interface PageBlock {
  type: 'text' | 'table';
  content: string;
}

export interface ExtractedPage {
  pageNumber: number;
  rawText: string;
  blocks: PageBlock[];
}

export interface PdfExtractionResult {
  pageCount: number;
  pages: ExtractedPage[];
  warnings: string[];
  totalCharacters: number;
}

interface PositionedItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CellSpan {
  xStart: number;
  xEnd: number;
  text: string;
}

interface VisualRow {
  y: number;
  height: number;
  cells: CellSpan[];
  fullText: string;
}

function median(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function buildVisualRows(items: PositionedItem[]): VisualRow[] {
  if (items.length === 0) return [];

  const heights = items.map((i) => i.height).filter((h) => h > 0 && h < 100);
  const medianHeight = median(heights, 11);
  const yTolerance = Math.max(2.5, medianHeight * 0.42);

  // Sort top-to-bottom (PDF Y decreases downward), then left-to-right
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(a.y - b.y) <= yTolerance) {
      return a.x - b.x;
    }
    return b.y - a.y;
  });

  // Cluster into visual rows
  const rowGroups: PositionedItem[][] = [];
  for (const item of sorted) {
    const currentRow = rowGroups[rowGroups.length - 1];
    if (!currentRow) {
      rowGroups.push([item]);
      continue;
    }
    const rowAvgY = currentRow.reduce((sum, i) => sum + i.y, 0) / currentRow.length;
    if (Math.abs(item.y - rowAvgY) <= yTolerance) {
      currentRow.push(item);
    } else {
      rowGroups.push([item]);
    }
  }

  const charWidths = items
    .filter((i) => i.str.trim().length > 0 && i.width > 0)
    .map((i) => i.width / Math.max(1, i.str.length));
  const medianCharWidth = median(charWidths, medianHeight * 0.5);
  const spaceGap = Math.max(1.5, medianCharWidth * 0.35);
  const columnGap = Math.max(16, medianHeight * 1.45);

  return rowGroups
    .map((group) => {
      group.sort((a, b) => a.x - b.x);
      const rowY = group.reduce((sum, i) => sum + i.y, 0) / group.length;
      const rowHeight = Math.max(...group.map((i) => i.height || medianHeight));

      const cells: CellSpan[] = [];
      let currentCell: CellSpan | null = null;

      for (const item of group) {
        const text = item.str;
        if (!text) continue;

        if (!currentCell) {
          currentCell = {
            xStart: item.x,
            xEnd: item.x + Math.max(item.width, text.length * medianCharWidth),
            text: text.trimStart(),
          };
          continue;
        }

        const gap = item.x - currentCell.xEnd;
        const itemEnd = item.x + Math.max(item.width, text.length * medianCharWidth);

        if (gap >= columnGap) {
          currentCell.text = currentCell.text.trim();
          if (currentCell.text.length > 0) {
            cells.push(currentCell);
          }
          currentCell = {
            xStart: item.x,
            xEnd: itemEnd,
            text: text.trimStart(),
          };
        } else if (gap >= spaceGap || currentCell.text.endsWith(' ') || text.startsWith(' ')) {
          const needsSpace =
            !currentCell.text.endsWith(' ') && !text.startsWith(' ') && gap >= spaceGap;
          currentCell.text += (needsSpace ? ' ' : '') + text;
          currentCell.xEnd = Math.max(currentCell.xEnd, itemEnd);
        } else {
          currentCell.text += text;
          currentCell.xEnd = Math.max(currentCell.xEnd, itemEnd);
        }
      }

      if (currentCell) {
        currentCell.text = currentCell.text.trim();
        if (currentCell.text.length > 0) {
          cells.push(currentCell);
        }
      }

      const fullText = cells.map((c) => c.text).join('  ').trim();
      return { y: rowY, height: rowHeight, cells, fullText };
    })
    .filter((row) => row.fullText.length > 0);
}

function formatTableBlock(rows: VisualRow[]): string {
  // Cluster X positions of all cells into global column slots so sparse cells stay aligned
  const allXStarts = rows.flatMap((r) => r.cells.map((c) => c.xStart)).sort((a, b) => a - b);
  const columnCenters: number[] = [];
  const colTolerance = 22;

  for (const x of allXStarts) {
    const existingIdx = columnCenters.findIndex((cx) => Math.abs(cx - x) <= colTolerance);
    if (existingIdx === -1) {
      columnCenters.push(x);
    } else {
      columnCenters[existingIdx] = (columnCenters[existingIdx] + x) / 2;
    }
  }
  columnCenters.sort((a, b) => a - b);

  const numCols = Math.max(2, columnCenters.length);
  const grid: string[][] = rows.map((row) => {
    const line = new Array<string>(numCols).fill('');
    for (const cell of row.cells) {
      let bestCol = 0;
      let bestDist = Infinity;
      for (let i = 0; i < columnCenters.length; i++) {
        const dist = Math.abs(cell.xStart - columnCenters[i]);
        if (dist < bestDist) {
          bestDist = dist;
          bestCol = i;
        }
      }
      const sanitized = cell.text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
      line[bestCol] = line[bestCol] ? `${line[bestCol]} ${sanitized}` : sanitized;
    }
    return line;
  });

  if (grid.length === 0) return '';

  const header = `| ${grid[0].join(' | ')} |`;
  const separator = `| ${new Array(numCols).fill('---').join(' | ')} |`;
  const body = grid.slice(1).map((row) => `| ${row.join(' | ')} |`);
  return [header, separator, ...body].join('\n');
}

function segmentRowsIntoBlocks(rows: VisualRow[]): PageBlock[] {
  if (rows.length === 0) return [];

  const blocks: PageBlock[] = [];
  let i = 0;

  while (i < rows.length) {
    // Check if starting a multi-row table (at least 2 consecutive rows with >= 2 cells)
    if (
      rows[i].cells.length >= 2 &&
      i + 1 < rows.length &&
      rows[i + 1].cells.length >= 2
    ) {
      const tableRows: VisualRow[] = [rows[i]];
      let j = i + 1;
      while (j < rows.length && rows[j].cells.length >= 2) {
        // Also stop if there is a very large vertical break indicating a new section
        const verticalGap = Math.abs(rows[j - 1].y - rows[j].y);
        if (verticalGap > rows[j].height * 4.5) break;
        tableRows.push(rows[j]);
        j++;
      }

      const tableMarkdown = formatTableBlock(tableRows);
      if (tableMarkdown) {
        blocks.push({ type: 'table', content: tableMarkdown });
      }
      i = j;
    } else {
      const textLines: string[] = [];
      let prevY: number | null = null;
      let prevHeight = 12;

      while (
        i < rows.length &&
        !(
          rows[i].cells.length >= 2 &&
          i + 1 < rows.length &&
          rows[i + 1].cells.length >= 2
        )
      ) {
        const row = rows[i];
        if (prevY !== null && Math.abs(prevY - row.y) > prevHeight * 1.75) {
          textLines.push('');
        }
        textLines.push(row.fullText);
        prevY = row.y;
        prevHeight = row.height || 12;
        i++;
      }

      const content = textLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
      if (content) {
        blocks.push({ type: 'text', content });
      }
    }
  }

  return blocks;
}

export async function extractPdfPages(buffer: Buffer): Promise<PdfExtractionResult> {
  // Dynamic import of pdfjs-dist legacy Node build for clean ESM compatibility
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');

  let pdfDoc: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']> | null = null;
  const warnings: string[] = [];

  try {
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useWorkerFetch: false,
      isEvalSupported: false,
      useSystemFonts: true,
      verbosity: 0,
    });

    pdfDoc = await loadingTask.promise;
  } catch (err: unknown) {
    const name = (err as { name?: string })?.name || '';
    const msg = err instanceof Error ? err.message : String(err);

    if (name === 'PasswordException' || msg.toLowerCase().includes('password')) {
      throw new UnprocessableEntityError(
        'This PDF is password-protected or encrypted. Please upload an unlocked PDF.',
        'ENCRYPTED_PDF'
      );
    }

    throw new UnprocessableEntityError(
      'Unable to parse PDF file. The file appears corrupted or malformed.',
      'CORRUPTED_PDF',
      { reason: msg }
    );
  }

  try {
    const pageCount = pdfDoc.numPages;
    if (!pageCount || pageCount < 1) {
      throw new UnprocessableEntityError('PDF contains zero pages.', 'EMPTY_PDF');
    }

    if (pageCount > env.MAX_PDF_PAGES) {
      throw new UnprocessableEntityError(
        `PDF has ${pageCount} pages, which exceeds the limit of ${env.MAX_PDF_PAGES} pages.`,
        'PDF_PAGE_LIMIT_EXCEEDED'
      );
    }

    const pages: ExtractedPage[] = [];
    let totalCharacters = 0;
    let emptyPages = 0;

    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
      const page = await pdfDoc.getPage(pageNumber);
      try {
        const textContent = await page.getTextContent();
        const positioned: PositionedItem[] = [];

        for (const rawItem of textContent.items) {
          if (!('str' in rawItem)) continue;
          const item = rawItem as {
            str: string;
            transform: number[];
            width: number;
            height: number;
          };
          if (!item.str || item.str.trim().length === 0) continue;
          const transform = item.transform || [1, 0, 0, 12, 0, 0];
          const fontHeight =
            item.height && item.height > 0
              ? item.height
              : Math.hypot(transform[2] || 0, transform[3] || 12) || 12;

          positioned.push({
            str: item.str,
            x: transform[4] || 0,
            y: transform[5] || 0,
            width: item.width || 0,
            height: fontHeight,
          });
        }

        const visualRows = buildVisualRows(positioned);
        const blocks = segmentRowsIntoBlocks(visualRows);
        const rawText = blocks.map((b) => b.content).join('\n\n').trim();
        const nonWhitespaceLen = rawText.replace(/\s+/g, '').length;

        if (nonWhitespaceLen === 0) {
          emptyPages++;
        } else {
          totalCharacters += nonWhitespaceLen;
        }

        pages.push({
          pageNumber,
          rawText,
          blocks,
        });
      } finally {
        page.cleanup();
      }
    }

    if (totalCharacters < 15) {
      throw new UnprocessableEntityError(
        'No extractable text found in this PDF. It may be a scanned image-only PDF without an embedded text layer (OCR is not supported in v1).',
        'NO_EXTRACTABLE_TEXT'
      );
    }

    if (emptyPages > 0) {
      warnings.push(
        `${emptyPages} of ${pageCount} page(s) contained no extractable text (possibly image-only or blank pages).`
      );
    }

    return {
      pageCount,
      pages,
      warnings,
      totalCharacters,
    };
  } finally {
    if (pdfDoc) {
      await pdfDoc.destroy();
    }
  }
}
