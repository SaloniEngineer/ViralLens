export interface User {
  id: string;
  email: string;
  name: string;
  createdAt?: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export type DocumentStatus = 'processing' | 'ready' | 'failed';

export interface DocumentVersion {
  _id: string;
  documentId: string;
  userId: string;
  versionNumber: number;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  sha256: string;
  pageCount: number;
  chunkCount: number;
  status: DocumentStatus;
  errorMessage: string | null;
  isActive: boolean;
  extractionWarnings: string[];
  createdAt: string;
  processedAt: string | null;
}

export interface DocumentItem {
  _id: string;
  userId: string;
  title: string;
  activeVersionId: string | null;
  activeVersionNumber: number | null;
  latestVersionNumber: number;
  status: DocumentStatus;
  createdAt: string;
  updatedAt: string;
  activeVersion: DocumentVersion | null;
  versionCount: number;
}

export interface Citation {
  documentId: string;
  documentTitle: string;
  versionNumber: number;
  pageNumber: number;
  chunkId: string;
  snippet: string;
  score: number;
  documentDeleted?: boolean;
}

export interface ChatSession {
  _id: string;
  userId: string;
  title: string;
  documentIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  _id: string;
  sessionId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  citations: Citation[];
  grounded: boolean;
  insufficientEvidence: boolean;
  injectionDetected: boolean;
  createdAt: string;
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  database: 'connected' | 'disconnected';
  vectorSearchMode: 'auto' | 'atlas' | 'local';
  aiConfigured: boolean;
  chatModel: string;
  embeddingModel: string;
}
