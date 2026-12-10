import mongoose, { Schema, Document as MongoDoc, Types } from 'mongoose';

export interface ICitation {
  documentId: Types.ObjectId;
  documentTitle: string;
  versionNumber: number;
  pageNumber: number;
  chunkId: Types.ObjectId;
  snippet: string;
  score: number;
  documentDeleted?: boolean;
}

export interface IChatMessage extends MongoDoc {
  _id: Types.ObjectId;
  sessionId: Types.ObjectId;
  userId: Types.ObjectId;
  role: 'user' | 'assistant';
  content: string;
  citations: ICitation[];
  grounded: boolean;
  insufficientEvidence: boolean;
  injectionDetected: boolean;
  createdAt: Date;
}

const citationSchema = new Schema<ICitation>(
  {
    documentId: { type: Schema.Types.ObjectId, required: true },
    documentTitle: { type: String, required: true },
    versionNumber: { type: Number, required: true },
    pageNumber: { type: Number, required: true },
    chunkId: { type: Schema.Types.ObjectId, required: true },
    snippet: { type: String, required: true },
    score: { type: Number, required: true },
    documentDeleted: { type: Boolean, default: false },
  },
  { _id: false }
);

const chatMessageSchema = new Schema<IChatMessage>(
  {
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: 'ChatSession',
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    citations: {
      type: [citationSchema],
      default: [],
    },
    grounded: {
      type: Boolean,
      default: true,
    },
    insufficientEvidence: {
      type: Boolean,
      default: false,
    },
    injectionDetected: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

chatMessageSchema.index({ sessionId: 1, createdAt: 1 });

export const ChatMessageModel = mongoose.model<IChatMessage>('ChatMessage', chatMessageSchema);
