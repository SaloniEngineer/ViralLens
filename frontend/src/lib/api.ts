import {
  AuthResponse,
  ChatMessage,
  ChatSession,
  DocumentItem,
  DocumentVersion,
  HealthStatus,
  User,
} from './types';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:4000/api';

const TOKEN_STORAGE_KEY = 'virallens_auth_token';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      'Unable to reach the backend server. Please verify the API is running.',
      0,
      'NETWORK_ERROR'
    );
  }

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? await res.json() : null;

  if (!res.ok) {
    const errObj = payload?.error;
    throw new ApiError(
      errObj?.message || `Request failed with status ${res.status}`,
      res.status,
      errObj?.code || 'HTTP_ERROR',
      errObj?.details
    );
  }

  return payload as T;
}

function uploadWithProgress<T>(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}${path}`);

    const token = getStoredToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (onProgress) onProgress(100);
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as T);
          return;
        }
        const errMessage =
          parsed?.error?.message ||
          parsed?.version?.errorMessage ||
          `Upload failed (${xhr.status})`;
        reject(
          new ApiError(
            errMessage,
            xhr.status,
            parsed?.error?.code || 'UPLOAD_FAILED',
            parsed
          )
        );
      } catch {
        reject(new ApiError(`Upload failed (${xhr.status})`, xhr.status, 'UPLOAD_FAILED'));
      }
    };

    xhr.onerror = () => {
      reject(new ApiError('Network error while uploading file', 0, 'NETWORK_ERROR'));
    };

    xhr.send(formData);
  });
}

export const api = {
  health: () => request<HealthStatus>('/health'),

  signup: (data: { name: string; email: string; password: string }) =>
    request<AuthResponse>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  login: (data: { email: string; password: string }) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  me: () => request<{ user: User }>('/auth/me'),

  listDocuments: () => request<{ documents: DocumentItem[] }>('/documents'),

  getDocument: (documentId: string) =>
    request<{ document: DocumentItem; versions: DocumentVersion[] }>(
      `/documents/${documentId}`
    ),

  uploadDocument: (
    file: File,
    title?: string,
    onProgress?: (percent: number) => void
  ) => {
    const fd = new FormData();
    fd.append('file', file);
    if (title?.trim()) fd.append('title', title.trim());
    return uploadWithProgress<{ document: DocumentItem; version: DocumentVersion }>(
      '/documents',
      fd,
      onProgress
    );
  },

  uploadDocumentVersion: (
    documentId: string,
    file: File,
    onProgress?: (percent: number) => void
  ) => {
    const fd = new FormData();
    fd.append('file', file);
    return uploadWithProgress<{ document: DocumentItem; version: DocumentVersion }>(
      `/documents/${documentId}/versions`,
      fd,
      onProgress
    );
  },

  downloadDocumentVersion: async (
    documentId: string,
    versionId: string,
    filename: string
  ) => {
    const token = getStoredToken();
    const res = await fetch(
      `${API_BASE}/documents/${documentId}/versions/${versionId}/download`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }
    );
    if (!res.ok) {
      throw new ApiError('Failed to download document version', res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  deleteDocument: (documentId: string) =>
    request<{
      deletedDocumentId: string;
      deletedVersions: number;
      deletedChunks: number;
    }>(`/documents/${documentId}`, {
      method: 'DELETE',
    }),

  listChatSessions: () => request<{ sessions: ChatSession[] }>('/chat/sessions'),

  createChatSession: (data?: { title?: string; documentIds?: string[] }) =>
    request<{ session: ChatSession }>('/chat/sessions', {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }),

  getChatSession: (sessionId: string) =>
    request<{ session: ChatSession; messages: ChatMessage[] }>(
      `/chat/sessions/${sessionId}`
    ),

  deleteChatSession: (sessionId: string) =>
    request<{ deletedSessionId: string }>(`/chat/sessions/${sessionId}`, {
      method: 'DELETE',
    }),

  sendChatMessage: (
    sessionId: string,
    data: { question: string; documentIds?: string[] }
  ) =>
    request<{
      userMessage: ChatMessage;
      assistantMessage: ChatMessage;
      vectorSearchMode: string;
    }>(`/chat/sessions/${sessionId}/messages`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};
