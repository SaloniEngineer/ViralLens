'use client';

import {
  ArrowRight,
  FileCheck2,
  GitBranch,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Table2,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

const FEATURES = [
  {
    icon: FileCheck2,
    title: 'Verified Page-Level Citations',
    desc: 'Every answer links back to exact document title, active version, page number, and source snippet. When evidence is missing, the assistant abstains.',
  },
  {
    icon: Lock,
    title: 'Strict User Data Isolation',
    desc: 'Every upload, chunk, vector query, and chat thread is enforced per-user on the backend. Nobody else can access your files or extracted text.',
  },
  {
    icon: GitBranch,
    title: 'Safe Version Management',
    desc: 'Upload v2 or v3 anytime. Superseded versions are immediately excluded from retrieval, and failed updates never break your active version.',
  },
  {
    icon: Table2,
    title: 'Long PDFs & Table Extraction',
    desc: 'Coordinate-aware PDF parsing reconstructs multi-column tables into structured Markdown and preserves table headers across chunks.',
  },
  {
    icon: ShieldAlert,
    title: 'Prompt Injection Defense',
    desc: 'Third-party PDFs are treated strictly as untrusted data inside isolated delimiters. Embedded instructions cannot override system rules.',
  },
  {
    icon: Trash2,
    title: 'Complete Hard Deletion',
    desc: 'Deleting a document purges the stored file, all versions, text chunks, vector embeddings, and scrubs snippets from chat history.',
  },
];

export default function LandingPage() {
  const { user, loading } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              ViralLens Docs
            </span>
          </div>

          <div className="flex items-center gap-3">
            {!loading && user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Open Workspace <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  Get Started <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300">
              Retrieval-Augmented Generation from Scratch
            </span>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
              Chat with your PDFs without guessing where answers came from.
            </h1>
            <p className="mt-5 text-lg text-slate-600 dark:text-slate-400">
              Upload contracts, policies, manuals, and table-heavy reports. Ask questions in plain
              English and get grounded answers with page-level citations, strict privacy isolation,
              and automatic version control.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link
                href={user ? '/dashboard' : '/signup'}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                {user ? 'Go to Dashboard' : 'Create Free Account'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Sign In to Existing Workspace
              </Link>
            </div>
          </div>

          <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                    {f.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {f.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}