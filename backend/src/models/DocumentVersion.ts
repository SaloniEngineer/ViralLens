import mongoose, { Schema, Document as MongoDoc, Types } from 'mongoose';

export type VersionStatus = 'processing' | 'ready' | 'failed';

export interface IDocumentVersion extends MongoDoc {
  _id: Types.ObjectId;
  documentId: Types.ObjectId;
  userId: Types.ObjectId;
  versionNumber: number;
  originalFilename: string;
  storageKey: string;
  mimeType: string;
  fileSize: number;
  sha256: string;
  pageCount: number;
  chunkCount: number;
  status: VersionStatus;
  errorMessage: string | null;
  isActive: boolean;
  extractionWarnings: string[];
  createdAt: Date;
  processedAt: Date | null;
  updatedAt: Date;
}

const documentVersionSchema = new Schema<IDocumentVersion>(
  {
    documentId: {
      type: Schema.Types.ObjectId,
      ref: 'Document',
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    versionNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    originalFilename: {
      type: String,
      required: true,
    },
    storageKey: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    fileSize: {
      type: Number,
      required: true,
    },
    sha256: {
      type: String,
      required: true,
    },
    pageCount: {
      type: Number,
      default: 0,
    },
    chunkCount: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['processing', 'ready', 'failed'],
      required: true,
      default: 'processing',
    },
    errorMessage: {
      type: String,
      default: null,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: false,
    },
    extractionWarnings: {
      type: [String],
      default: [],
    },
    processedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

documentVersionSchema.index({ documentId: 1, versionNumber: -1 }, { unique: true });
documentVersionSchema.index({ userId: 1, documentId: 1, isActive: 1 });

export const DocumentVersionModel = mongoose.model<IDocumentVersion>(
  'DocumentVersion',
  documentVersionSchema
);
