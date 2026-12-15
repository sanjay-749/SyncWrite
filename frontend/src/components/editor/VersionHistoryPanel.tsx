"use client";

import { useCallback, useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { History, Loader2, Plus, RotateCcw, X } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { api } from "@/lib/api";
import { cn, formatRelativeTime } from "@/lib/utils";
import { toast } from "@/store/toastStore";
import { DocumentVersion, EffectiveRole } from "@/types";

interface VersionHistoryPanelProps {
  open: boolean;
  onClose: () => void;
  documentId: string;
  effectiveRole: EffectiveRole;
  shareToken?: string;
  currentTitle: string;
  getCurrentMarkdown: () => string;
  onRestored: (title: string, markdown: string) => void;
}

export function VersionHistoryPanel({
  open,
  onClose,
  documentId,
  effectiveRole,
  shareToken,
  currentTitle,
  getCurrentMarkdown,
  onRestored,
}: VersionHistoryPanelProps) {
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<DocumentVersion | null>(null);
  const [label, setLabel] = useState("");
  const [savingCheckpoint, setSavingCheckpoint] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const canEdit = effectiveRole === "OWNER" || effectiveRole === "EDITOR";

  const loadVersions = useCallback(async () => {
    setLoading(true);
    try {
      const { versions: list } = await api.versions.list(documentId, shareToken);
      setVersions(list);
      if (list.length > 0) {
        setSelected((prev) => prev || list[0]);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load version history", "error");
    } finally {
      setLoading(false);
    }
  }, [documentId, shareToken]);

  useEffect(() => {
    if (open) {
      void loadVersions();
    }
  }, [open, loadVersions]);

  async function handleSaveCheckpoint(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    setSavingCheckpoint(true);
    try {
      const { version } = await api.versions.create(documentId, {
        label: label.trim() || "Manual checkpoint",
        title: currentTitle,
        contentMarkdown: getCurrentMarkdown(),
        shareToken,
      });
      setVersions((prev) => [version, ...prev]);
      setSelected(version);
      setLabel("");
      toast("Version checkpoint saved", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save checkpoint", "error");
    } finally {
      setSavingCheckpoint(false);
    }
  }

  async function handleRestore(version: DocumentVersion) {
    if (!canEdit) return;
    setRestoring(true);
    try {
      const res = await api.versions.restore(documentId, version.id, shareToken);
      setVersions((prev) => [res.version, ...prev]);
      setSelected(res.version);
      onRestored(res.restoredTitle, res.restoredContentMarkdown);
      toast("Document restored to selected version", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to restore version", "error");
    } finally {
      setRestoring(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/30 backdrop-blur-[1px]" onClick={onClose}>
      <aside
        className="h-full w-full max-w-2xl bg-white border-l border-slate-200 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
        aria-label="Version history panel"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-semibold text-slate-900">Version History</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close version history"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {canEdit && (
          <form
            onSubmit={handleSaveCheckpoint}
            className="px-5 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center gap-2"
          >
            <Input
              placeholder="Checkpoint label (optional, e.g. Before review)"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="h-9 text-xs bg-white"
              maxLength={120}
            />
            <Button type="submit" size="sm" disabled={savingCheckpoint}>
              {savingCheckpoint ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Save Checkpoint
            </Button>
          </form>
        )}

        <div className="flex-1 grid md:grid-cols-5 min-h-0">
          {/* Version list */}
          <div className="md:col-span-2 border-r border-slate-200 overflow-y-auto divide-y divide-slate-100">
            {loading ? (
              <div className="p-6 flex justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
              </div>
            ) : versions.length === 0 ? (
              <p className="p-5 text-xs text-slate-500">No saved versions yet.</p>
            ) : (
              versions.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelected(v)}
                  className={cn(
                    "w-full text-left px-4 py-3 hover:bg-slate-50 transition",
                    selected?.id === v.id && "bg-blue-50/70 border-l-2 border-l-blue-600"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {v.label || "Snapshot"}
                    </span>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {formatRelativeTime(v.createdAt)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <Avatar
                      name={v.createdBy.name}
                      color={v.createdBy.avatarColor}
                      size="xs"
                    />
                    <span className="text-xs text-slate-600 truncate">{v.createdBy.name}</span>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Selected version preview */}
          <div className="md:col-span-3 flex flex-col min-h-0 bg-slate-50/30">
            {selected ? (
              <>
                <div className="px-5 py-3 border-b border-slate-100 bg-white flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{selected.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {new Date(selected.createdAt).toLocaleString()}
                    </p>
                  </div>
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={restoring}
                      onClick={() => void handleRestore(selected)}
                    >
                      {restoring ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" />
                      )}
                      Restore
                    </Button>
                  )}
                </div>
                <div className="flex-1 overflow-y-auto p-5">
                  {selected.contentMarkdown.trim() ? (
                    <article className="prose prose-sm prose-slate max-w-none">
                      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]}>
                        {selected.contentMarkdown}
                      </ReactMarkdown>
                    </article>
                  ) : (
                    <p className="text-xs italic text-slate-400">This snapshot was empty.</p>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center p-6 text-xs text-slate-400">
                Select a version to preview its contents
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
