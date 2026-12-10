import { PipelineStage, Types } from 'mongoose';
import { env } from '../config/env.js';
import { ChunkModel } from '../models/Chunk.js';
import { DocumentModel } from '../models/Document.js';

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  versionId: string;
  versionNumber: number;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  contentType: 'text' | 'table' | 'mixed';
  score: number;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

async function runAtlasVectorSearch(params: {
  userObjectId: Types.ObjectId;
  queryVector: number[];
  documentObjectIds: Types.ObjectId[];
  limit: number;
}): Promise<Array<{
  _id: Types.ObjectId;
  documentId: Types.ObjectId;
  versionId: Types.ObjectId;
  versionNumber: number;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  contentType: 'text' | 'table' | 'mixed';
  score: number;
}>> {
  const filter: Record<string, unknown> = {
    userId: params.userObjectId,
    isActiveVersion: true,
  };

  if (params.documentObjectIds.length > 0) {
    filter.documentId = { $in: params.documentObjectIds };
  }

  const pipeline: PipelineStage[] = [
    {
      $vectorSearch: {
        index: env.VECTOR_INDEX_NAME,
        path: 'embedding',
        queryVector: params.queryVector,
        numCandidates: Math.max(50, params.limit * 12),
        limit: params.limit,
        filter,
      },
    } as unknown as PipelineStage,
    {
      $project: {
        _id: 1,
        documentId: 1,
        versionId: 1,
        versionNumber: 1,
        pageNumber: 1,
        chunkIndex: 1,
        content: 1,
        contentType: 1,
        score: { $meta: 'vectorSearchScore' },
      },
    },
  ];

  return ChunkModel.aggregate(pipeline);
}

async function runLocalCosineSearch(params: {
  userObjectId: Types.ObjectId;
  queryVector: number[];
  documentObjectIds: Types.ObjectId[];
  limit: number;
}): Promise<Array<{
  _id: Types.ObjectId;
  documentId: Types.ObjectId;
  versionId: Types.ObjectId;
  versionNumber: number;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  contentType: 'text' | 'table' | 'mixed';
  score: number;
}>> {
  const query: Record<string, unknown> = {
    userId: params.userObjectId,
    isActiveVersion: true,
  };

  if (params.documentObjectIds.length > 0) {
    query.documentId = { $in: params.documentObjectIds };
  }

  const candidates = await ChunkModel.find(query)
    .select('_id documentId versionId versionNumber pageNumber chunkIndex content contentType embedding')
    .lean();

  const scored = candidates.map((chunk) => ({
    _id: chunk._id,
    documentId: chunk.documentId,
    versionId: chunk.versionId,
    versionNumber: chunk.versionNumber,
    pageNumber: chunk.pageNumber,
    chunkIndex: chunk.chunkIndex,
    content: chunk.content,
    contentType: chunk.contentType,
    score: cosineSimilarity(params.queryVector, chunk.embedding),
  }));

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, params.limit);
}

export async function searchActiveUserChunks(params: {
  userId: string;
  queryVector: number[];
  documentIds?: string[];
  limit?: number;
}): Promise<{ chunks: RetrievedChunk[]; modeUsed: 'atlas' | 'local' }> {
  const userObjectId = new Types.ObjectId(params.userId);
  const documentObjectIds = (params.documentIds || [])
    .filter((id) => Types.ObjectId.isValid(id))
    .map((id) => new Types.ObjectId(id));
  const limit = params.limit ?? 8;

  let rawMatches: Array<{
    _id: Types.ObjectId;
    documentId: Types.ObjectId;
    versionId: Types.ObjectId;
    versionNumber: number;
    pageNumber: number;
    chunkIndex: number;
    content: string;
    contentType: 'text' | 'table' | 'mixed';
    score: number;
  }> = [];
  let modeUsed: 'atlas' | 'local' = 'local';

  if (env.VECTOR_SEARCH_MODE === 'atlas') {
    rawMatches = await runAtlasVectorSearch({
      userObjectId,
      queryVector: params.queryVector,
      documentObjectIds,
      limit,
    });
    modeUsed = 'atlas';
  } else if (env.VECTOR_SEARCH_MODE === 'local') {
    rawMatches = await runLocalCosineSearch({
      userObjectId,
      queryVector: params.queryVector,
      documentObjectIds,
      limit,
    });
    modeUsed = 'local';
  } else {
    // 'auto': try Atlas $vectorSearch first, fall back cleanly on non-Atlas MongoDB deployments
    try {
      rawMatches = await runAtlasVectorSearch({
        userObjectId,
        queryVector: params.queryVector,
        documentObjectIds,
        limit,
      });
      modeUsed = 'atlas';
    } catch {
      rawMatches = await runLocalCosineSearch({
        userObjectId,
        queryVector: params.queryVector,
        documentObjectIds,
        limit,
      });
      modeUsed = 'local';
    }
  }

  if (rawMatches.length === 0) {
    return { chunks: [], modeUsed };
  }

  // Strictly verify document metadata belongs to the same user
  const uniqueDocIds = Array.from(
    new Set(rawMatches.map((m) => m.documentId.toString()))
  ).map((id) => new Types.ObjectId(id));

  const docs = await DocumentModel.find({
    _id: { $in: uniqueDocIds },
    userId: userObjectId,
    status: 'ready',
  })
    .select('_id title activeVersionId activeVersionNumber')
    .lean();

  const docMap = new Map(docs.map((d) => [d._id.toString(), d]));

  const verifiedChunks: RetrievedChunk[] = [];
  for (const match of rawMatches) {
    const doc = docMap.get(match.documentId.toString());
    if (!doc || !doc.activeVersionId) continue;
    // Double-check version invariant: only surface chunks matching the document's activeVersionId
    if (match.versionId.toString() !== doc.activeVersionId.toString()) continue;

    verifiedChunks.push({
      chunkId: match._id.toString(),
      documentId: doc._id.toString(),
      documentTitle: doc.title,
      versionId: match.versionId.toString(),
      versionNumber: match.versionNumber,
      pageNumber: match.pageNumber,
      chunkIndex: match.chunkIndex,
      content: match.content,
      contentType: match.contentType,
      score: Number(match.score.toFixed(4)),
    });
  }

  return { chunks: verifiedChunks, modeUsed };
}
