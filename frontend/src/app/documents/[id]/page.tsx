"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, FileWarning, Lock, ShieldAlert } from "lucide-react";
import { CollaborativeEditor } from "@/components/editor/CollaborativeEditor";
import { Button } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { DocumentItem } from "@/types";

function DocumentPageContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const documentId = String(params.id);
  const shareToken = searchParams.get("share") || undefined;

  const { user, loading: authLoading, initialized } = useAuthStore();
  const [doc, setDoc] = useState<DocumentItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<{
    status: number;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!initialized || authLoading) return;
    if (!user) {
      const redirectUrl = `/documents/${documentId}${
        shareToken ? `?share=${encodeURIComponent(shareToken)}` : ""
      }`;
      router.replace(`/login?redirect=${encodeURIComponent(redirectUrl)}`);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorState(null);

    api.documents
      .get(documentId, shareToken)
      .then(({ document }) => {
        if (!cancelled) setDoc(document);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError) {
          if (err.status === 401) {
            router.replace("/login");
            return;
          }
          setErrorState({ status: err.status, message: err.message });
        } else {
          setErrorState({ status: 500, message: "Unable to load document" });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialized, authLoading, user, documentId, shareToken, router]);

  if (!initialized || authLoading || loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <div className="h-14 border-b border-slate-200 bg-white px-6 flex items-center justify-between animate-pulse">
          <div className="h-5 w-48 rounded bg-slate-200" />
          <div className="flex gap-2">
            <div className="h-8 w-20 rounded-lg bg-slate-200" />
            <div className="h-8 w-20 rounded-lg bg-slate-200" />
          </div>
        </div>
        <div className="flex-1 p-8 flex justify-center">
          <div className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white p-12 space-y-4 animate-pulse">
            <div className="h-8 w-1/2 rounded bg-slate-200" />
            <div className="h-4 w-full rounded bg-slate-100" />
            <div className="h-4 w-5/6 rounded bg-slate-100" />
            <div className="h-4 w-2/3 rounded bg-slate-100" />
          </div>
        </div>
      </div>
    );
  }

  if (errorState) {
    const isForbidden = errorState.status === 403;
    const isNotFound = errorState.status === 404;

    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 text-center">
        <div className="h-14 w-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mb-5">
          {isForbidden ? (
            <ShieldAlert className="h-7 w-7" />
          ) : isNotFound ? (
            <FileWarning className="h-7 w-7" />
          ) : (
            <AlertCircle className="h-7 w-7" />
          )}
        </div>
        <h1 className="text-2xl font-bold text-slate-900">
          {isForbidden
            ? "Access Denied"
            : isNotFound
            ? "Document Not Found"
            : "Could Not Open Document"}
        </h1>
        <p className="mt-2 text-sm text-slate-500 max-w-md">{errorState.message}</p>
        {isForbidden && (
          <p className="mt-1 text-xs text-slate-400 flex items-center gap-1">
            <Lock className="h-3 w-3" /> Ask the document owner to invite your email or enable link
            sharing.
          </p>
        )}
        <div className="mt-6 flex gap-3">
          <Link href="/dashboard">
            <Button>Back to Dashboard</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!doc || !user) return null;

  return <CollaborativeEditor initialDoc={doc} user={user} shareToken={shareToken} />;
}

export default function DocumentPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <DocumentPageContent />
    </Suspense>
  );
}
