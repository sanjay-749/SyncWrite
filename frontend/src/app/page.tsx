"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  GitBranch,
  History,
  Lock,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Button } from "@/components/ui/Button";
import { useAuthStore } from "@/store/authStore";

const FEATURES = [
  {
    icon: Zap,
    title: "Conflict-Free CRDT Sync",
    description:
      "Powered by Yjs CRDTs over WebSockets so simultaneous edits in the same paragraph converge cleanly without overwriting.",
  },
  {
    icon: Users,
    title: "Live Cursors & Presence",
    description:
      "See every collaborator's cursor position, text selection, and online status in real time via the Awareness protocol.",
  },
  {
    icon: Eye,
    title: "Markdown & Split Preview",
    description:
      "Write in a distraction-free rich editor with Markdown shortcuts, or switch to sanitized live preview and split view.",
  },
  {
    icon: History,
    title: "Version History & Restore",
    description:
      "Save checkpoints and inspect earlier snapshots anytime. Restoring creates a new state without destroying history.",
  },
  {
    icon: Lock,
    title: "Role-Based Sharing",
    description:
      "Invite collaborators by email as Viewers or Editors, or share controlled document links enforced by the backend.",
  },
  {
    icon: GitBranch,
    title: "Durable PostgreSQL Persistence",
    description:
      "Binary Yjs document updates are debounced and persisted to PostgreSQL with real-time save acknowledgments.",
  },
];

export default function LandingPage() {
  const { user, initialized } = useAuthStore();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between">
          <Logo />
          <nav className="flex items-center gap-3">
            {initialized && user ? (
              <Link href="/dashboard">
                <Button>
                  Open Dashboard <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="ghost">Sign in</Button>
                </Link>
                <Link href="/register">
                  <Button>Get started</Button>
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-16 pb-20">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="text-center max-w-3xl mx-auto"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 text-xs font-medium text-blue-700 mb-6">
              <Sparkles className="h-3.5 w-3.5" />
              Real-time CRDT Collaboration • TipTap + Yjs + PostgreSQL
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12]">
              Write together in real time,{" "}
              <span className="text-blue-600">without conflicts.</span>
            </h1>
            <p className="mt-5 text-lg text-slate-600 leading-relaxed">
              SyncWrite combines a Google Docs-grade collaborative editing experience with clean
              Markdown workflows, live collaborator cursors, instant synchronization, and
              versioned PostgreSQL persistence.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link href={user ? "/dashboard" : "/register"}>
                <Button size="lg" className="px-6">
                  {user ? "Go to Dashboard" : "Start Writing Free"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/login">
                <Button size="lg" variant="outline" className="px-6">
                  Try Demo Accounts
                </Button>
              </Link>
            </div>
          </motion.div>

          {/* Product Preview Mockup */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.1 }}
            className="mt-14 rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden"
          >
            <div className="border-b border-slate-200 bg-slate-50/80 px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                </div>
                <span className="text-xs font-medium text-slate-600">
                  Architecture RFC: Collaboration Engine.md
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" /> Saved
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex -space-x-2">
                  <span className="h-6 w-6 rounded-full bg-blue-600 text-white text-[10px] font-semibold flex items-center justify-center ring-2 ring-white">
                    AJ
                  </span>
                  <span className="h-6 w-6 rounded-full bg-emerald-600 text-white text-[10px] font-semibold flex items-center justify-center ring-2 ring-white">
                    BC
                  </span>
                </div>
                <span className="text-xs text-slate-500 hidden sm:inline">2 active</span>
              </div>
            </div>
            <div className="p-6 sm:p-10 grid md:grid-cols-2 gap-8 items-start">
              <div className="space-y-4">
                <h2 className="text-2xl font-bold text-slate-900">
                  Distributed State Convergence
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Every edit generates a compact Yjs binary delta instead of overwriting the full
                  document. Even when Alice and Bob type simultaneously{" "}
                  <span className="relative inline-block border-l-2 border-emerald-600 pl-1">
                    <span className="absolute -top-5 left-0 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap">
                      Bob Chen
                    </span>
                    in the same sentence
                  </span>
                  , updates merge deterministically across every connected browser.
                </p>
                <div className="rounded-lg bg-slate-900 text-slate-100 p-4 font-mono text-xs overflow-x-auto">
                  <code>
                    {`// Yjs CRDT delta sync\nydoc.on("update", (delta) => ws.send(encodeSyncUpdate(delta)));`}
                  </code>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  System Architecture
                </div>
                <div className="space-y-2 text-xs text-slate-700 font-mono">
                  <div className="rounded-lg bg-white border border-slate-200 p-2.5 flex items-center justify-between">
                    <span>Next.js + TipTap + Yjs</span>
                    <span className="text-blue-600 font-semibold">:3000</span>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200 p-2.5 flex items-center justify-between">
                    <span>WebSocket Collaboration Server</span>
                    <span className="text-emerald-600 font-semibold">:1234</span>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200 p-2.5 flex items-center justify-between">
                    <span>Express REST API + Auth</span>
                    <span className="text-violet-600 font-semibold">:4000</span>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200 p-2.5 flex items-center justify-between">
                    <span>PostgreSQL + Prisma ORM</span>
                    <span className="text-slate-600 font-semibold">:5432</span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        {/* Features */}
        <section className="border-t border-slate-200 bg-white py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
                Engineered for real-time reliability
              </h2>
              <p className="mt-3 text-slate-600">
                Built from the ground up with clean separation between REST metadata, WebSocket CRDT
                synchronization, and durable database storage.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-6 hover:border-blue-200 hover:bg-white transition"
                  >
                    <div className="h-10 w-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">{feat.title}</h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                      {feat.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50 py-8">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <Logo />
          <p>SyncWrite — Real-time Collaborative Markdown Editor</p>
        </div>
      </footer>
    </div>
  );
}
