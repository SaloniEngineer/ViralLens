'use client';

import {
  ArrowRight,
  FileText,
  Layers,
  MessageSquare,
  Plus,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { UploadDropzone } from '@/components/UploadDropzone';
import { useAuth } from '@/context/AuthContext';
import { api, ApiError } from '@/lib/api';
import { ChatSession, DocumentItem } from '@/lib/types';

export default function DashboardPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [docsRes, sessRes] = await Promise.all([
        api.listDocuments(),
        api.listChatSessions(),
      ]);
      setDocuments(docsRes.documents);
      setSessions(sessRes.sessions);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load workspace data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStartChat = async () => {
    try {
      const { session } = await api.createChatSession();
      router.push(`/dashboard/chat?session=${session._id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create chat session');
    }
  };

  const readyDocs = documents.filter((d) => d.status === 'ready');
  const totalChunks = readyDocs.reduce(
    (sum, d) => sum + (d.activeVersion?.chunkCount || 0),
    0
  );

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6 pb-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-xs dark:border-slate-800/90 dark:bg-[#0F162C]/90">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <Sparkles className="h-3.5 w-3.5" />
              Workspace Overview
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Welcome back, {user?.name || 'there'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Upload PDFs, manage document versions, and ask citation-backed questions.
            </p>
          </div>
          <button
            onClick={handleStartChat}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 transition hover:-translate-y-0.5 hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" /> New Chat
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Stats Row */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-indigo-300/80 dark:border-slate-800/90 dark:bg-[#0F162C]/90 dark:hover:border-indigo-500/40">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-500/15 dark:bg-indigo-500/10 dark:text-indigo-400 dark:ring-indigo-400/20">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Active Documents
                </p>
                <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {readyDocs.length}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-emerald-300/80 dark:border-slate-800/90 dark:bg-[#0F162C]/90 dark:hover:border-emerald-500/40">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/15 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-400/20">
                <Layers className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Indexed Vector Chunks
                </p>
                <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {totalChunks}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-amber-300/80 dark:border-slate-800/90 dark:bg-[#0F162C]/90 dark:hover:border-amber-500/40">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-500/15 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-400/20">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Chat Conversations
                </p>
                <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {sessions.length}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Upload + Recent Documents */}
        <div className="grid gap-6 lg:grid-cols-2">
          <UploadDropzone onSuccess={() => loadData()} compact />

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-colors dark:border-slate-800/90 dark:bg-[#0F162C]/90">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Recent Documents
              </h2>
              <Link
                href="/dashboard/documents"
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
              >
                Manage all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {loading ? (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                Loading documents...
              </p>
            ) : documents.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-slate-200 p-6 text-center dark:border-slate-800 dark:bg-slate-950/50">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  No documents uploaded yet
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Upload your first PDF on the left to index pages and tables.
                </p>
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/80">
                {documents.slice(0, 5).map((doc) => (
                  <li
                    key={doc._id}
                    className="flex items-center justify-between rounded-lg px-2 py-2.5 transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {doc.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {doc.activeVersionNumber
                          ? `Active v${doc.activeVersionNumber}`
                          : 'No active version'}
                        {doc.activeVersion
                          ? ` · ${doc.activeVersion.pageCount} pages · ${doc.activeVersion.chunkCount} chunks`
                          : ''}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        doc.status === 'ready'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : doc.status === 'processing'
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                      }`}
                    >
                      {doc.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Recent Chat Sessions */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-colors dark:border-slate-800/90 dark:bg-[#0F162C]/90">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent Chat Sessions
            </h2>
            <Link
              href="/dashboard/chat"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              Open Chat <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {sessions.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              No conversations yet. Click &ldquo;New Chat&rdquo; to ask questions about your PDFs.
            </p>
          ) : (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {sessions.slice(0, 6).map((s) => (
                <Link
                  key={s._id}
                  href={`/dashboard/chat?session=${s._id}`}
                  className="rounded-xl border border-slate-200/90 p-3.5 transition duration-150 hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-indigo-500/50 dark:hover:bg-slate-800/70"
                >
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                    {s.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Updated {new Date(s.updatedAt).toLocaleDateString()}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}