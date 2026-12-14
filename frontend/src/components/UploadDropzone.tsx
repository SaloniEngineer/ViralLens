'use client';

import { AlertCircle, CheckCircle2, FileUp, Loader2 } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { DocumentItem, DocumentVersion } from '@/lib/types';

interface UploadDropzoneProps {
  targetDocumentId?: string;
  targetDocumentTitle?: string;
  onSuccess: (result: { document: DocumentItem; version: DocumentVersion }) => void;
  compact?: boolean;
}

export function UploadDropzone({
  targetDocumentId,
  targetDocumentTitle,
  onSuccess,
  compact = false,
}: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [phase, setPhase] = useState<'idle' | 'uploading' | 'processing' | 'done' | 'error'>(
    'idle'
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleFileSelect = (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setPhase('error');
      setFeedback('Only PDF (.pdf) files are supported.');
      return;
    }
    setSelectedFile(file);
    setPhase('idle');
    setFeedback(null);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setPhase('uploading');
    setProgress(0);
    setFeedback(null);

    try {
      const onProgress = (pct: number) => {
        setProgress(pct);
        if (pct >= 100) {
          setPhase('processing');
        }
      };

      const res = targetDocumentId
        ? await api.uploadDocumentVersion(targetDocumentId, selectedFile, onProgress)
        : await api.uploadDocument(selectedFile, title, onProgress);

      setPhase('done');
      setFeedback(
        `Processed ${res.version.pageCount} page(s) into ${res.version.chunkCount} searchable chunks (v${res.version.versionNumber}).`
      );
      setSelectedFile(null);
      setTitle('');
      if (inputRef.current) inputRef.current.value = '';
      onSuccess(res);
    } catch (err) {
      setPhase('error');
      setFeedback(
        err instanceof ApiError
          ? err.message
          : 'Failed to process PDF. Please check the file and try again.'
      );
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {targetDocumentId
              ? `Upload New Version for "${targetDocumentTitle || 'Document'}"`
              : 'Upload PDF Document'}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {targetDocumentId
              ? 'If processing fails, your current active version remains intact.'
              : 'PDFs up to 25 MB. Tables and page numbers are extracted automatically.'}
          </p>
        </div>
      </div>

      {!targetDocumentId && !compact && (
        <div className="mt-3">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Document Title (optional)
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., 2026 Vendor MSA Contract"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-indigo-900/60"
          />
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          handleFileSelect(e.dataTransfer.files?.[0]);
        }}
        onClick={() => inputRef.current?.click()}
        className={`mt-3 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors ${
          dragActive
            ? 'border-indigo-500 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-950/50'
            : 'border-slate-300 bg-slate-50 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-950/60 dark:hover:border-slate-600'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => handleFileSelect(e.target.files?.[0])}
        />
        <FileUp className="h-7 w-7 text-indigo-600 dark:text-indigo-400" />
        <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
          {selectedFile ? selectedFile.name : 'Click to select or drag a PDF here'}
        </p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {selectedFile
            ? `${(selectedFile.size / 1024 / 1024).toFixed(2)} MB`
            : 'Text-based PDFs including multi-page reports & tables'}
        </p>
      </div>

      {(phase === 'uploading' || phase === 'processing') && (
        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600 dark:text-indigo-400" />
              {phase === 'uploading'
                ? `Uploading PDF (${progress}%)...`
                : 'Extracting pages, parsing tables & generating embeddings...'}
            </span>
            <span>{progress}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full bg-indigo-600 transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
            phase === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300'
          }`}
        >
          {phase === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback}</span>
        </div>
      )}

      <div className="mt-3 flex justify-end">
        <button
          type="button"
          disabled={!selectedFile || phase === 'uploading' || phase === 'processing'}
          onClick={handleUpload}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {phase === 'uploading' || phase === 'processing' ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Processing...
            </>
          ) : targetDocumentId ? (
            'Upload New Version'
          ) : (
            'Upload & Index PDF'
          )}
        </button>
      </div>
    </div>
  );
}