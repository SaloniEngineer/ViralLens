'use client';

import {
  AlertTriangle,
  Download,
  FileText,
  GitBranch,
  History,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { UploadDropzone } from '@/components/UploadDropzone';
import { api, ApiError } from '@/lib/api';
import { DocumentItem, DocumentVersion } from '@/lib/types';

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Version management modal state
  const [selectedDoc, setSelectedDoc] = useState<DocumentItem | null>(null);
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [showVersionUpload, setShowVersionUpload] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDocuments = useCallback(async () => {
    try {
      setError(null);
      const res = await api.listDocuments();
      setDocuments(res.documents);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const openVersionsModal = async (doc: DocumentItem, startInUploadMode = false) => {
    setSelectedDoc(doc);
    setShowVersionUpload(startInUploadMode);
    setVersionsLoading(true);
    try {
      const res = await api.getDocument(doc._id);
      setVersions(res.versions);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load version history');
    } finally {
      setVersionsLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteDocument(deleteTarget._id);
      setDeleteTarget(null);
      if (selectedDoc?._id === deleteTarget._id) {
        setSelectedDoc(null);
      }
      await loadDocuments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete document');
    } finally {
      setDeleting(false);
    }
  };

  const filteredDocs = documents.filter((d) =>
    d.title.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Document Library</h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload PDFs, manage newer versions safely, and permanently delete files and vectors.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <UploadDropzone
          onSuccess={() => {
            loadDocuments();
          }}
        />

        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Your Documents ({filteredDocs.length})
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by title..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading documents...</div>
          ) : filteredDocs.length === 0 ? (
            <div className="p-10 text-center">
              <FileText className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                {documents.length === 0
                  ? 'No documents uploaded yet'
                  : 'No documents match your filter'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Upload a PDF above to start extracting text, tables, and vector embeddings.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredDocs.map((doc) => (
                <div
                  key={doc._id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {doc.title}
                      </p>
                      {doc.activeVersionNumber && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                          <GitBranch className="h-3 w-3" /> v{doc.activeVersionNumber} active
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          doc.status === 'ready'
                            ? 'bg-emerald-50 text-emerald-700'
                            : doc.status === 'processing'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {doc.status}
                      </span>
                    </div>

                    <p className="mt-1 text-xs text-slate-500">
                      {doc.activeVersion
                        ? `${doc.activeVersion.originalFilename} · ${doc.activeVersion.pageCount} page(s) · ${doc.activeVersion.chunkCount} chunk(s) · ${(
                            doc.activeVersion.fileSize / 1024
                          ).toFixed(1)} KB`
                        : `Latest attempt: v${doc.latestVersionNumber} (no active version)`}
                      {' · '}
                      {doc.versionCount} version(s)
                    </p>

                    {doc.activeVersion?.extractionWarnings &&
                      doc.activeVersion.extractionWarnings.length > 0 && (
                        <p className="mt-1 flex items-center gap-1 text-xs text-amber-700">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          {doc.activeVersion.extractionWarnings[0]}
                        </p>
                      )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openVersionsModal(doc, true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Upload className="h-3.5 w-3.5" /> New Version
                    </button>
                    <button
                      onClick={() => openVersionsModal(doc, false)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <History className="h-3.5 w-3.5" /> Versions
                    </button>
                    <button
                      onClick={() => setDeleteTarget(doc)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Version History & New Version Modal */}
      {selectedDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{selectedDoc.title}</h3>
                <p className="text-xs text-slate-500">
                  Version history — only the active version is used in RAG retrieval.
                </p>
              </div>
              <button
                onClick={() => setSelectedDoc(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
              <button
                onClick={() => setShowVersionUpload((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Upload className="h-3.5 w-3.5" />
                {showVersionUpload ? 'Hide Upload Form' : 'Upload New Version'}
              </button>
            </div>

            {showVersionUpload && (
              <div className="mt-4">
                <UploadDropzone
                  targetDocumentId={selectedDoc._id}
                  targetDocumentTitle={selectedDoc.title}
                  onSuccess={async () => {
                    await loadDocuments();
                    const detail = await api.getDocument(selectedDoc._id);
                    setSelectedDoc({
                      ...selectedDoc,
                      activeVersionNumber: detail.document.activeVersionNumber,
                      status: detail.document.status,
                    });
                    setVersions(detail.versions);
                  }}
                />
              </div>
            )}

            <div className="mt-5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                All Versions
              </h4>
              {versionsLoading ? (
                <p className="mt-3 text-sm text-slate-500">Loading versions...</p>
              ) : (
                <div className="mt-2 space-y-2.5">
                  {versions.map((v) => (
                    <div
                      key={v._id}
                      className={`rounded-lg border p-3.5 ${
                        v.isActive
                          ? 'border-indigo-200 bg-indigo-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            v{v.versionNumber}
                          </span>
                          {v.isActive ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                              Active in Search
                            </span>
                          ) : v.status === 'ready' ? (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              Superseded (Excluded)
                            </span>
                          ) : (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                              {v.status}
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() =>
                            api.downloadDocumentVersion(
                              selectedDoc._id,
                              v._id,
                              v.originalFilename
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" /> Download PDF
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {v.originalFilename} · {v.pageCount} pages · {v.chunkCount} chunks ·{' '}
                        {new Date(v.createdAt).toLocaleString()}
                      </p>
                      {v.errorMessage && (
                        <p className="mt-1.5 rounded bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">
                          Processing error: {v.errorMessage}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              Permanently Delete Document?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Deleting <span className="font-semibold text-slate-900">{deleteTarget.title}</span>{' '}
              will permanently remove:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-600">
              <li>All stored PDF files across all versions</li>
              <li>All extracted text chunks and vector embeddings</li>
              <li>Document metadata and version history</li>
              <li>Extracted source snippets in your chat citations</li>
            </ul>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Yes, Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
