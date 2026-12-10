import mongoose, { Schema, Document as MongoDoc, Types } from 'mongoose';

export type ChunkContentType = 'text' | 'table' | 'mixed';

export interface IChunk extends MongoDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  documentId: Types.ObjectId;
  versionId: Types.ObjectId;
  versionNumber: number;
  isActiveVersion: boolean;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  contentType: ChunkContentType;
  tokenEstimate: number;
  embedding: number[];
  createdAt: Date;
}

const chunkSchema = new Schema<IChunk>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    documentId: {
      type: Schema.Types.ObjectId,
      ref: 'Document',
      required: true,
      index: true,
    },
    versionId: {
      type: Schema.Types.ObjectId,
      ref: 'DocumentVersion',
      required: true,
      index: true,
    },
    versionNumber: {
      type: Number,
      required: true,
    },
    isActiveVersion: {
      type: Boolean,
      required: true,
      default: false,
      index: true,
    },
    pageNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    content: {
      type: String,
      required: true,
    },
    contentType: {
      type: String,
      enum: ['text', 'table', 'mixed'],
      required: true,
      default: 'text',
    },
    tokenEstimate: {
      type: Number,
      required: true,
    },
    embedding: {
      type: [Number],
      required: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

chunkSchema.index({ userId: 1, isActiveVersion: 1, documentId: 1 });
chunkSchema.index({ versionId: 1, chunkIndex: 1 });

export const ChunkModel = mongoose.model<IChunk>('Chunk', chunkSchema);
