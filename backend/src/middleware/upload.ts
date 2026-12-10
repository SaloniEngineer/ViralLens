import multer from 'multer';
import { env } from '../config/env.js';
import { BadRequestError } from '../utils/errors.js';

const storage = multer.memoryStorage();

export const pdfUpload = multer({
  storage,
  limits: {
    fileSize: env.MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const lowerName = file.originalname.toLowerCase();
    const isPdfMime =
      file.mimetype === 'application/pdf' ||
      file.mimetype === 'application/x-pdf' ||
      (file.mimetype === 'application/octet-stream' && lowerName.endsWith('.pdf'));

    if (!isPdfMime || !lowerName.endsWith('.pdf')) {
      cb(new BadRequestError('Only PDF files (.pdf) are supported', 'INVALID_FILE_TYPE'));
      return;
    }
    cb(null, true);
  },
});

export function assertPdfMagicBytes(buffer: Buffer): void {
  if (!buffer || buffer.length < 5) {
    throw new BadRequestError('Uploaded file is empty or too small to be a valid PDF', 'EMPTY_FILE');
  }
  const header = buffer.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    throw new BadRequestError(
      'File content does not match PDF signature (%PDF-). Corrupted or disguised file rejected.',
      'INVALID_PDF_SIGNATURE'
    );
  }
}
