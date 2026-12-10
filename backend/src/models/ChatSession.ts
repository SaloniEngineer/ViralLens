import mongoose, { Schema, Document as MongoDoc, Types } from 'mongoose';

export interface IChatSession extends MongoDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  documentIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const chatSessionSchema = new Schema<IChatSession>(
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
      maxlength: 200,
      default: 'New Conversation',
    },
    documentIds: {
      type: [Schema.Types.ObjectId],
      ref: 'Document',
      default: [],
    },
  },
  { timestamps: true }
);

chatSessionSchema.index({ userId: 1, updatedAt: -1 });

export const ChatSessionModel = mongoose.model<IChatSession>('ChatSession', chatSessionSchema);
