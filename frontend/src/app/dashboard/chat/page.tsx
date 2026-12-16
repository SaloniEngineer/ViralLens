'use client';

import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { api, ApiError } from '@/lib/api';
import { ChatMessage, ChatSession, Citation, DocumentItem } from '@/lib/types';

function CitationList({ citations }: { citations: Citation[] }) {
  const [expanded, setExpanded] = useState(true);
  if (citations.length === 0) return null;

  return (
    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between text-xs font-semibold text-slate-700"
      >
        <span className="flex items-center gap-1.5">
          <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
          Sources ({citations.length})
        </span>
        {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>

      {expanded && (
        <div className="mt-2.5 space-y-2">
          {citations.map((c, idx) => (
            <div
              key={`${c.chunkId}-${idx}`}
              className="rounded-md border border-slate-200 bg-white p-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">
                  {c.documentTitle} · v{c.versionNumber} · Page {c.pageNumber}
                </span>
                <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">
                  Relevance {(c.score * 100).toFixed(0)}%
                </span>
              </div>
              <p
                className={`mt-1.5 leading-relaxed ${
                  c.documentDeleted ? 'italic text-slate-400' : 'text-slate-600'
                }`}
              >
                {c.snippet}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ChatWorkspaceInner() {
  const searchParams = useSearchParams();
  const initialSessionId = searchParams.get('session');

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(initialSessionId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);

  const [question, setQuestion] = useState('');
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadSessionsAndDocs = useCallback(async () => {
    try {
      const [sessRes, docsRes] = await Promise.all([
        api.listChatSessions(),
        api.listDocuments(),
      ]);
      setSessions(sessRes.sessions);
      setDocuments(docsRes.documents.filter((d) => d.status === 'ready'));

      if (!activeSessionId && sessRes.sessions.length > 0) {
        setActiveSessionId(sessRes.sessions[0]._id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load chat workspace');
    } finally {
      setLoadingSessions(false);
    }
  }, [activeSessionId]);

  useEffect(() => {
    loadSessionsAndDocs();
  }, [loadSessionsAndDocs]);

  const loadMessages = useCallback(async (sessionId: string) => {
    setLoadingMessages(true);
    setError(null);
    try {
      const res = await api.getChatSession(sessionId);
      setMessages(res.messages);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load chat history');
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    if (activeSessionId) {
      loadMessages(activeSessionId);
    } else {
      setMessages([]);
    }
  }, [activeSessionId, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleNewChat = async () => {
    setError(null);
    try {
      const { session } = await api.createChatSession({
        documentIds: selectedDocIds,
      });
      setSessions((prev) => [session, ...prev]);
      setActiveSessionId(session._id);
      setMessages([]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create conversation');
    }
  };

  const handleDeleteSession = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.deleteChatSession(sessionId);
      setSessions((prev) => {
        const remaining = prev.filter((s) => s._id !== sessionId);
        if (activeSessionId === sessionId) {
          setActiveSessionId(remaining[0]?._id || null);
        }
        return remaining;
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete chat session');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || sending) return;

    setError(null);
    setSending(true);

    try {
      let targetSessionId = activeSessionId;
      if (!targetSessionId) {
        const { session } = await api.createChatSession({
          documentIds: selectedDocIds,
        });
        setSessions((prev) => [session, ...prev]);
        targetSessionId = session._id;
        setActiveSessionId(session._id);
      }

      const res = await api.sendChatMessage(targetSessionId, {
        question: trimmed,
        documentIds: selectedDocIds,
      });

      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      setQuestion('');

      // Refresh session list so auto-generated titles appear
      const updated = await api.listChatSessions();
      setSessions(updated.sessions);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to generate answer. Please try again.'
      );
    } finally {
      setSending(false);
    }
  };

  const toggleDocScope = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  return (
    <AppShell>
      <div className="mx-auto flex h-[calc(100vh-7rem)] max-w-6xl flex-col gap-4 lg:flex-row">
        {/* Left pane: Sessions + Document scope */}
        <div className="flex w-full shrink-0 flex-col gap-4 lg:w-72">
          <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-900">Conversations</h2>
              <button
                onClick={handleNewChat}
                className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" /> New
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1 max-h-56 lg:max-h-none">
              {loadingSessions ? (
                <p className="p-3 text-xs text-slate-500">Loading history...</p>
              ) : sessions.length === 0 ? (
                <p className="p-3 text-xs text-slate-500">
                  No chats yet. Ask a question to start.
                </p>
              ) : (
                sessions.map((s, idx) => (
                  <div
                    key={`${s._id}-${idx}`}
                    onClick={() => setActiveSessionId(s._id)}
                    className={`group flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-xs ${
                      activeSessionId === s._id
                        ? 'bg-indigo-50 font-semibold text-indigo-700'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate pr-2">{s.title}</span>
                    <button
                      onClick={(e) => handleDeleteSession(s._id, e)}
                      title="Delete chat"
                      className="rounded p-1 text-slate-400 opacity-0 hover:text-rose-600 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Document Scope Filter */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Document Scope
            </h3>
            <p className="mt-1 text-[11px] text-slate-500">
              {selectedDocIds.length === 0
                ? 'Searching all active documents.'
                : `Searching ${selectedDocIds.length} selected document(s).`}
            </p>
            {documents.length === 0 ? (
              <Link
                href="/dashboard/documents"
                className="mt-2 inline-block text-xs font-medium text-indigo-600 hover:underline"
              >
                Upload a PDF first &rarr;
              </Link>
            ) : (
              <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
                {documents.map((d, idx) => (
                  <label
                    key={`${d._id}-${idx}`}
                    className="flex cursor-pointer items-center gap-2 text-xs text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={selectedDocIds.includes(d._id)}
                      onChange={() => toggleDocScope(d._id)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="truncate">
                      {d.title} (v{d.activeVersionNumber})
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right pane: Messages + Input */}
        <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-indigo-600" />
              <h1 className="text-sm font-semibold text-slate-900">
                Grounded Document Q&amp;A
              </h1>
            </div>
            <span className="text-xs text-slate-500">
              Active versions only · Citations enforced
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {loadingMessages ? (
              <div className="flex items-center justify-center py-12 text-sm text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading messages...
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                <FileText className="h-10 w-10 text-slate-300" />
                <h2 className="mt-3 text-base font-semibold text-slate-800">
                  Ask anything about your uploaded PDFs
                </h2>
                <p className="mt-1 max-w-md text-xs text-slate-500">
                  Answers are generated strictly from semantic chunks retrieved from your active
                  document versions, with exact page citations.
                </p>
              </div>
            ) : (
              messages.map((msg, index) => (
                <div
                  key={`${msg._id}-${index}`}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-800 shadow-sm'
                    }`}
                  >
                    {msg.role === 'assistant' && msg.injectionDetected && (
                      <div className="mb-2 inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Suspicious prompt-injection text inside a PDF was isolated as untrusted data.
                      </div>
                    )}

                    {msg.role === 'assistant' && msg.insufficientEvidence && (
                      <div className="mb-2 inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                        <AlertCircle className="h-3.5 w-3.5" />
                        Insufficient evidence in uploaded documents
                      </div>
                    )}

                    <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>

                    {msg.role === 'assistant' && (
                      <CitationList citations={msg.citations || []} />
                    )}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  Searching document embeddings and verifying citations...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {error && (
            <div className="mx-5 mb-2 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 border-t border-slate-200 p-4"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question grounded in your PDFs..."
              disabled={sending}
              className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-50"
            />
            <button
              type="submit"
              disabled={!question.trim() || sending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" /> Send
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="p-8 text-sm text-slate-500">Loading chat workspace...</div>
        </AppShell>
      }
    >
      <ChatWorkspaceInner />
    </Suspense>
  );
}