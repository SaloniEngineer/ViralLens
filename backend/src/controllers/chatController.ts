import { NextFunction, Request, Response } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { ChatMessageModel } from '../models/ChatMessage.js';
import { ChatSessionModel } from '../models/ChatSession.js';
import { DocumentModel } from '../models/Document.js';
import { askQuestionInSession } from '../services/ragService.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';

export const createSessionSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  documentIds: z.array(z.string()).optional(),
});

export const sendMessageSchema = z.object({
  question: z.string().trim().min(1, 'Question is required').max(2000),
  documentIds: z.array(z.string()).optional(),
});

export async function listSessions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const sessions = await ChatSessionModel.find({
      userId: new Types.ObjectId(req.user!.id),
    })
      .sort({ updatedAt: -1 })
      .lean();
    res.status(200).json({ sessions });
  } catch (err) {
    next(err);
  }
}

export async function createSession(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userObjectId = new Types.ObjectId(req.user!.id);
    const { title, documentIds } = req.body as z.infer<typeof createSessionSchema>;

    let validDocIds: Types.ObjectId[] = [];
    if (documentIds && documentIds.length > 0) {
      if (!documentIds.every((id) => Types.ObjectId.isValid(id))) {
        throw new BadRequestError('Invalid documentId provided', 'INVALID_DOCUMENT_ID');
      }
      validDocIds = documentIds.map((id) => new Types.ObjectId(id));
      const ownedCount = await DocumentModel.countDocuments({
        _id: { $in: validDocIds },
        userId: userObjectId,
      });
      if (ownedCount !== validDocIds.length) {
        throw new NotFoundError('One or more documents were not found', 'DOCUMENT_NOT_FOUND');
      }
    }

    const session = await ChatSessionModel.create({
      userId: userObjectId,
      title: title || 'New Conversation',
      documentIds: validDocIds,
    });

    res.status(201).json({ session });
  } catch (err) {
    next(err);
  }
}

export async function getSession(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!Types.ObjectId.isValid(req.params.id)) {
      throw new NotFoundError('Chat session not found', 'SESSION_NOT_FOUND');
    }

    const userObjectId = new Types.ObjectId(req.user!.id);
    const session = await ChatSessionModel.findOne({
      _id: new Types.ObjectId(req.params.id),
      userId: userObjectId,
    }).lean();

    if (!session) {
      throw new NotFoundError('Chat session not found', 'SESSION_NOT_FOUND');
    }

    const messages = await ChatMessageModel.find({
      sessionId: session._id,
      userId: userObjectId,
    })
      .sort({ createdAt: 1 })
      .lean();

    res.status(200).json({ session, messages });
  } catch (err) {
    next(err);
  }
}

export async function deleteSession(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!Types.ObjectId.isValid(req.params.id)) {
      throw new NotFoundError('Chat session not found', 'SESSION_NOT_FOUND');
    }

    const userObjectId = new Types.ObjectId(req.user!.id);
    const sessionId = new Types.ObjectId(req.params.id);

    const session = await ChatSessionModel.findOneAndDelete({
      _id: sessionId,
      userId: userObjectId,
    }).lean();

    if (!session) {
      throw new NotFoundError('Chat session not found', 'SESSION_NOT_FOUND');
    }

    await ChatMessageModel.deleteMany({
      sessionId,
      userId: userObjectId,
    });

    res.status(200).json({ deletedSessionId: req.params.id });
  } catch (err) {
    next(err);
  }
}

export async function postMessage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { question, documentIds } = req.body as z.infer<typeof sendMessageSchema>;
    const result = await askQuestionInSession({
      userId: req.user!.id,
      sessionId: req.params.id,
      question,
      documentIds,
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}
