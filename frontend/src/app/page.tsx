'use client';

import {
  ArrowRight,
  FileCheck2,
  GitBranch,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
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
    <div className="relative min-h-screen overflow-hidden bg-slate-50 text-slate-900 transition-colors dark:bg-[#070B19] dark:text-slate-100">
      {/* Subtle ambient background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 flex justify-center overflow-hidden blur-3xl"
      >
        <div className="h-[340px] w-[760px] rounded-full bg-gradient-to-tr from-indigo-500/20 via-violet-500/15 to-cyan-400/15 dark:from-indigo-500/25 dark:via-purple-500/15 dark:to-sky-400/10" />
      </div>

      {/* Sticky Glass Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0B1022]/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/30">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-base font-bold leading-none tracking-tight text-slate-900 dark:text-white">
                ViralLens Docs
              </span>
              <span className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Grounded RAG Workspace
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            {!loading && user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 transition hover:bg-indigo-500"
              >
                Open Workspace <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-xl px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/80"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 transition hover:bg-indigo-500"
                >
                  Get Started <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-4 pb-20 pt-16 sm:px-6 lg:pt-24">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-indigo-50/90 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 shadow-xs dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              Retrieval-Augmented Generation from Scratch
            </span>

            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl lg:text-6xl">
              Chat with your PDFs{' '}
              <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-600 bg-clip-text text-transparent dark:from-indigo-400 dark:via-violet-400 dark:to-cyan-400">
                with verified citations.
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
              Upload contracts, policies, manuals, and table-heavy reports. Ask questions in plain
              English and get grounded answers with page-level citations, strict privacy isolation,
              and automatic version control.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
              <Link
                href={user ? '/dashboard' : '/signup'}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:-translate-y-0.5 hover:bg-indigo-500"
              >
                {user ? 'Go to Dashboard' : 'Create Free Account'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:-translate-y-0.5 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800/80"
              >
                Sign In to Existing Workspace
              </Link>
            </div>
          </div>

          {/* Features Grid */}
          <div className="mt-20 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="group rounded-2xl border border-slate-200/90 bg-white/90 p-6 shadow-xs transition duration-200 hover:-translate-y-1 hover:border-indigo-300 hover:shadow-md dark:border-slate-800/90 dark:bg-[#0F162C]/90 dark:hover:border-indigo-500/40"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-500/15 transition group-hover:bg-indigo-600 group-hover:text-white dark:bg-indigo-500/10 dark:text-indigo-400 dark:ring-indigo-400/20">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="mt-5 text-base font-bold text-slate-900 dark:text-white">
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