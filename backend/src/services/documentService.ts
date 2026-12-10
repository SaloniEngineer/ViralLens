import { Types } from 'mongoose';
import { assertPdfMagicBytes } from '../middleware/upload.js';
import { ChatMessageModel } from '../models/ChatMessage.js';
import { ChatSessionModel } from '../models/ChatSession.js';
import { ChunkModel } from '../models/Chunk.js';
import { DocumentModel } from '../models/Document.js';
import { DocumentVersionModel, IDocumentVersion } from '../models/DocumentVersion.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { getAiProvider } from './aiService.js';
import { chunkExtractedPages } from './chunkingService.js';
import { extractPdfPages } from './pdfService.js';
import { storageService } from './storageService.js';

function sanitizeTitle(filename: string, customTitle?: string): string {
  const base = (customTitle || filename.replace(/\.pdf$/i, '')).trim();
  return base.slice(0, 200) || 'Untitled Document';
}

async function processVersionAsyncOrAwait(params: {
  userId: string;
  documentId: Types.ObjectId;
  version: IDocumentVersion;
  documentTitle: string;
  buffer: Buffer;
}): Promise<IDocumentVersion> {
  const { userId, documentId, version, documentTitle, buffer } = params;
  const userObjectId = new Types.ObjectId(userId);

  try {
    // 1. Extract text page-by-page with coordinate-based table formatting
    const extraction = await extractPdfPages(buffer);

    // 2. Chunk extracted pages while keeping page numbers & table headers intact
    const chunks = chunkExtractedPages(extraction.pages);
    if (chunks.length === 0) {
      throw new BadRequestError(
        'Document produced zero searchable chunks after extraction.',
        'EMPTY_CHUNKS'
      );
    }

    // 3. Generate embeddings for each chunk
    const ai = getAiProvider();
    const embeddings = await ai.embedDocuments(
      chunks.map((c) => c.content),
      documentTitle
    );

    // 4. Insert new chunks initially with isActiveVersion: false so partial/unready versions are never queried
    const chunkDocs = chunks.map((chunk, idx) => ({
      userId: userObjectId,
      documentId,
      versionId: version._id,
      versionNumber: version.versionNumber,
      isActiveVersion: false,
      pageNumber: chunk.pageNumber,
      chunkIndex: chunk.chunkIndex,
      content: chunk.content,
      contentType: chunk.contentType,
      tokenEstimate: chunk.tokenEstimate,
      embedding: embeddings[idx],
    }));

    await ChunkModel.insertMany(chunkDocs, { ordered: true });

    // 5. Atomically deactivate previous versions and activate this version
    await ChunkModel.updateMany(
      { documentId, userId: userObjectId, versionId: { $ne: version._id }, isActiveVersion: true },
      { $set: { isActiveVersion: false } }
    );
    await DocumentVersionModel.updateMany(
      { documentId, userId: userObjectId, _id: { $ne: version._id }, isActive: true },
      { $set: { isActive: false } }
    );

    await ChunkModel.updateMany(
      { versionId: version._id, userId: userObjectId },
      { $set: { isActiveVersion: true } }
    );

    version.pageCount = extraction.pageCount;
    version.chunkCount = chunks.length;
    version.status = 'ready';
    version.isActive = true;
    version.errorMessage = null;
    version.extractionWarnings = extraction.warnings;
    version.processedAt = new Date();
    await version.save();

    await DocumentModel.updateOne(
      { _id: documentId, userId: userObjectId },
      {
        $set: {
          activeVersionId: version._id,
          activeVersionNumber: version.versionNumber,
          status: 'ready',
        },
      }
    );

    return version;
  } catch (err) {
    // Cleanup any partial chunks written for this failed version
    await ChunkModel.deleteMany({ versionId: version._id, userId: userObjectId });

    const errorMessage =
      err instanceof Error ? err.message : 'Document processing failed unexpectedly';

    version.status = 'failed';
    version.isActive = false;
    version.errorMessage = errorMessage;
    version.processedAt = new Date();
    await version.save();

    // Only mark parent Document as failed if it has NO prior active version
    const doc = await DocumentModel.findOne({ _id: documentId, userId: userObjectId });
    if (doc) {
      if (doc.activeVersionId) {
        doc.status = 'ready';
      } else {
        doc.status = 'failed';
      }
      await doc.save();
    }

    return version;
  }
}

export async function createDocumentWithInitialVersion(params: {
  userId: string;
  title?: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  buffer: Buffer;
}) {
  assertPdfMagicBytes(params.buffer);

  const userObjectId = new Types.ObjectId(params.userId);
  const title = sanitizeTitle(params.originalFilename, params.title);

  const { storageKey, sha256 } = await storageService.savePdf(params.userId, params.buffer);

  const doc = await DocumentModel.create({
    userId: userObjectId,
    title,
    activeVersionId: null,
    activeVersionNumber: null,
    latestVersionNumber: 1,
    status: 'processing',
  });

  const version = await DocumentVersionModel.create({
    documentId: doc._id,
    userId: userObjectId,
    versionNumber: 1,
    originalFilename: params.originalFilename,
    storageKey,
    mimeType: params.mimeType,
    fileSize: params.fileSize,
    sha256,
    status: 'processing',
    isActive: false,
  });

  // Process synchronously so API callers immediately know if PDF extraction/embedding succeeded or failed
  const processedVersion = await processVersionAsyncOrAwait({
    userId: params.userId,
    documentId: doc._id,
    version,
    documentTitle: title,
    buffer: params.buffer,
  });

  const refreshedDoc = await DocumentModel.findById(doc._id).lean();
  return {
    document: refreshedDoc,
    version: processedVersion.toObject(),
  };
}

export async function uploadNewDocumentVersion(params: {
  userId: string;
  documentId: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  buffer: Buffer;
}) {
  assertPdfMagicBytes(params.buffer);

  if (!Types.ObjectId.isValid(params.documentId)) {
    throw new NotFoundError('Document not found', 'DOCUMENT_NOT_FOUND');
  }

  const userObjectId = new Types.ObjectId(params.userId);
  const doc = await DocumentModel.findOne({
    _id: new Types.ObjectId(params.documentId),
    userId: userObjectId,
  });

  if (!doc) {
    throw new NotFoundError('Document not found', 'DOCUMENT_NOT_FOUND');
  }

  const { storageKey, sha256 } = await storageService.savePdf(params.userId, params.buffer);
  const nextVersionNumber = doc.latestVersionNumber + 1;

  doc.latestVersionNumber = nextVersionNumber;
  // Note: If doc already has a ready active version, keep doc.status = 'ready' until new version succeeds or fails
  if (!doc.activeVersionId) {
    doc.status = 'processing';
  }
  await doc.save();

  const version = await DocumentVersionModel.create({
    documentId: doc._id,
    userId: userObjectId,
    versionNumber: nextVersionNumber,
    originalFilename: params.originalFilename,
    storageKey,
    mimeType: params.mimeType,
    fileSize: params.fileSize,
    sha256,
    status: 'processing',
    isActive: false,
  });

  const processedVersion = await processVersionAsyncOrAwait({
    userId: params.userId,
    documentId: doc._id,
    version,
    documentTitle: doc.title,
    buffer: params.buffer,
  });

  const refreshedDoc = await DocumentModel.findById(doc._id).lean();
  return {
    document: refreshedDoc,
    version: processedVersion.toObject(),
  };
}

export async function listUserDocuments(userId: string) {
  const userObjectId = new Types.ObjectId(userId);
  const docs = await DocumentModel.find({ userId: userObjectId })
    .sort({ updatedAt: -1 })
    .lean();

  const activeVersionIds = docs
    .map((d) => d.activeVersionId)
    .filter((id): id is Types.ObjectId => Boolean(id));

  const latestVersions = await DocumentVersionModel.find({
    userId: userObjectId,
    $or: [
      { _id: { $in: activeVersionIds } },
      { documentId: { $in: docs.map((d) => d._id) } },
    ],
  })
    .sort({ versionNumber: -1 })
    .lean();

  const versionsByDoc = new Map<string, typeof latestVersions>();
  for (const v of latestVersions) {
    const key = v.documentId.toString();
    const arr = versionsByDoc.get(key) || [];
    arr.push(v);
    versionsByDoc.set(key, arr);
  }

  return docs.map((doc) => {
    const versions = versionsByDoc.get(doc._id.toString()) || [];
    const activeVersion = versions.find((v) => v.isActive) || versions[0] || null;
    return {
      ...doc,
      activeVersion,
      versionCount: versions.length,
    };
  });
}

export async function getUserDocumentDetail(userId: string, documentId: string) {
  if (!Types.ObjectId.isValid(documentId)) {
    throw new NotFoundError('Document not found', 'DOCUMENT_NOT_FOUND');
  }

  const userObjectId = new Types.ObjectId(userId);
  const doc = await DocumentModel.findOne({
    _id: new Types.ObjectId(documentId),
    userId: userObjectId,
  }).lean();

  if (!doc) {
    throw new NotFoundError('Document not found', 'DOCUMENT_NOT_FOUND');
  }

  const versions = await DocumentVersionModel.find({
    documentId: doc._id,
    userId: userObjectId,
  })
    .sort({ versionNumber: -1 })
    .lean();

  return {
    document: doc,
    versions,
  };
}

export async function getDocumentVersionFile(
  userId: string,
  documentId: string,
  versionId: string
) {
  if (!Types.ObjectId.isValid(documentId) || !Types.ObjectId.isValid(versionId)) {
    throw new NotFoundError('Document version not found', 'VERSION_NOT_FOUND');
  }

  const userObjectId = new Types.ObjectId(userId);
  const version = await DocumentVersionModel.findOne({
    _id: new Types.ObjectId(versionId),
    documentId: new Types.ObjectId(documentId),
    userId: userObjectId,
  }).lean();

  if (!version) {
    throw new NotFoundError('Document version not found', 'VERSION_NOT_FOUND');
  }

  const buffer = await storageService.readPdf(version.storageKey);
  return { version, buffer };
}

export async function deleteUserDocumentCompletely(userId: string, documentId: string) {
  if (!Types.ObjectId.isValid(documentId)) {
    throw new NotFoundError('Document not found', 'DOCUMENT_NOT_FOUND');
  }

  const userObjectId = new Types.ObjectId(userId);
  const docObjectId = new Types.ObjectId(documentId);

  const doc = await DocumentModel.findOne({ _id: docObjectId, userId: userObjectId }).lean();
  if (!doc) {
    throw new NotFoundError('Document not found', 'DOCUMENT_NOT_FOUND');
  }

  const versions = await DocumentVersionModel.find({
    documentId: docObjectId,
    userId: userObjectId,
  }).lean();

  // 1. Delete all chunks/vectors FIRST so retrieval can never return deleted content
  const chunkDeleteRes = await ChunkModel.deleteMany({
    documentId: docObjectId,
    userId: userObjectId,
  });

  // 2. Delete all stored PDF files across all versions
  await Promise.all(versions.map((v) => storageService.deleteFile(v.storageKey)));

  // 3. Delete all DocumentVersion records and Document metadata
  const versionDeleteRes = await DocumentVersionModel.deleteMany({
    documentId: docObjectId,
    userId: userObjectId,
  });
  await DocumentModel.deleteOne({ _id: docObjectId, userId: userObjectId });

  // 4. Scrub document references & snippets from chat history so no extracted text persists
  await ChatSessionModel.updateMany(
    { userId: userObjectId, documentIds: docObjectId },
    { $pull: { documentIds: docObjectId } }
  );

  await ChatMessageModel.updateMany(
    { userId: userObjectId, 'citations.documentId': docObjectId },
    {
      $set: {
        'citations.$[elem].snippet': '[Source removed — document deleted]',
        'citations.$[elem].documentDeleted': true,
      },
    },
    { arrayFilters: [{ 'elem.documentId': docObjectId }] }
  );

  return {
    deletedDocumentId: documentId,
    deletedVersions: versionDeleteRes.deletedCount || 0,
    deletedChunks: chunkDeleteRes.deletedCount || 0,
  };
}
