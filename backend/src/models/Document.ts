import mongoose, { Schema, Document as MongoDoc, Types } from 'mongoose';

export type DocumentStatus = 'processing' | 'ready' | 'failed';

export interface IDocument extends MongoDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  activeVersionId: Types.ObjectId | null;
  activeVersionNumber: number | null;
  latestVersionNumber: number;
  status: DocumentStatus;
  createdAt: Date;
  updatedAt: Date;
}

const documentSchema = new Schema<IDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    activeVersionId: {
      type: Schema.Types.ObjectId,
      ref: 'DocumentVersion',
      default: null,
    },
    activeVersionNumber: {
      type: Number,
      default: null,
    },
    latestVersionNumber: {
      type: Number,
      required: true,
      default: 0,
    },
    status: {
      type: String,
      enum: ['processing', 'ready', 'failed'],
      required: true,
      default: 'processing',
    },
  },
  { timestamps: true }
);

documentSchema.index({ userId: 1, createdAt: -1 });

export const DocumentModel = mongoose.model<IDocument>('Document', documentSchema);
