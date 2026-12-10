import { NextFunction, Request, Response } from 'express';
import {
  createDocumentWithInitialVersion,
  deleteUserDocumentCompletely,
  getDocumentVersionFile,
  getUserDocumentDetail,
  listUserDocuments,
  uploadNewDocumentVersion,
} from '../services/documentService.js';
import { BadRequestError } from '../utils/errors.js';

export async function listDocuments(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const documents = await listUserDocuments(req.user!.id);
    res.status(200).json({ documents });
  } catch (err) {
    next(err);
  }
}

export async function getDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const detail = await getUserDocumentDetail(req.user!.id, req.params.id);
    res.status(200).json(detail);
  } catch (err) {
    next(err);
  }
}

export async function uploadDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.file) {
      throw new BadRequestError('Please attach a PDF file under the "file" field', 'MISSING_FILE');
    }

    const customTitle =
      typeof req.body?.title === 'string' && req.body.title.trim().length > 0
        ? req.body.title.trim()
        : undefined;

    const result = await createDocumentWithInitialVersion({
      userId: req.user!.id,
      title: customTitle,
      originalFilename: req.file.originalname,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      buffer: req.file.buffer,
    });

    const statusCode = result.version.status === 'ready' ? 201 : 422;
    res.status(statusCode).json(result);
  } catch (err) {
    next(err);
  }
}

export async function uploadVersion(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.file) {
      throw new BadRequestError('Please attach a PDF file under the "file" field', 'MISSING_FILE');
    }

    const result = await uploadNewDocumentVersion({
      userId: req.user!.id,
      documentId: req.params.id,
      originalFilename: req.file.originalname,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      buffer: req.file.buffer,
    });

    const statusCode = result.version.status === 'ready' ? 201 : 422;
    res.status(statusCode).json(result);
  } catch (err) {
    next(err);
  }
}

export async function downloadVersion(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { version, buffer } = await getDocumentVersionFile(
      req.user!.id,
      req.params.id,
      req.params.versionId
    );
    const safeFilename = version.originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.status(200).send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function deleteDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const summary = await deleteUserDocumentCompletely(req.user!.id, req.params.id);
    res.status(200).json(summary);
  } catch (err) {
    next(err);
  }
}
