"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpDown,
  FileText,
  LayoutGrid,
  List as ListIcon,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Users,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { RenameDocumentDialog } from "@/components/dashboard/RenameDocumentDialog";
import { DeleteDocumentDialog } from "@/components/dashboard/DeleteDocumentDialog";
import { api, ApiError } from "@/lib/api";
import { cn, formatRelativeTime } from "@/lib/utils";
import { toast } from "@/store/toastStore";
import { DocumentItem } from "@/types";

interface DocumentListProps {
  filter: "all" | "owned" | "shared" | "starred" | "recent" | "trashed";
  heading: string;
  subheading: string;
  onCreateRequest?: () => void;
  refreshTrigger?: number;
}

export function DocumentList({
  filter,
  heading,
  subheading,
  onCreateRequest,
  refreshTrigger = 0,
}: DocumentListProps) {
  const router = useRouter();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sort, setSort] = useState<"updatedAt" | "createdAt" | "title">("updatedAt");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const [renameTarget, setRenameTarget] = useState<DocumentItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    doc: DocumentItem;
    permanent: boolean;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { documents: items } = await api.documents.list({
        filter,
        search: debouncedSearch || undefined,
        sort,
        order: sort === "title" ? "asc" : "desc",
      });
      setDocuments(items);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(err instanceof Error ? err.message : "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }, [filter, debouncedSearch, sort, router]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments, refreshTrigger]);

  async function handleToggleStar(doc: DocumentItem) {
    try {
      const { document: updated } = await api.documents.update(doc.id, {
        isStarred: !doc.isStarred,
      });
      setDocuments((prev) =>
        filter === "starred" && !updated.isStarred
          ? prev.filter((d) => d.id !== doc.id)
          : prev.map((d) => (d.id === doc.id ? updated : d))
      );
      toast(updated.isStarred ? "Added to Starred" : "Removed from Starred", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update star", "error");
    }
  }

  async function handleRename(nextTitle: string) {
    if (!renameTarget) return;
    const { document: updated } = await api.documents.update(renameTarget.id, {
      title: nextTitle,
    });
    setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    toast("Document renamed", "success");
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    await api.documents.delete(deleteTarget.doc.id, deleteTarget.permanent);
    setDocuments((prev) => prev.filter((d) => d.id !== deleteTarget.doc.id));
    toast(
      deleteTarget.permanent ? "Document permanently deleted" : "Document moved to Trash",
      "success"
    );
  }

  async function handleRestoreFromTrash(doc: DocumentItem) {
    try {
      await api.documents.update(doc.id, { isTrashed: false });
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      toast(`Restored "${doc.title}"`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not restore document", "error");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{heading}</h1>
          <p className="mt-1 text-sm text-slate-500">{subheading}</p>
        </div>
        {filter !== "trashed" && onCreateRequest && (
          <Button onClick={onCreateRequest}>
            <Plus className="h-4 w-4" /> Create Document
          </Button>
        )}
      </div>

      {/* Toolbar: Search, Sort, View Mode */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search documents by title or content..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
            aria-label="Search documents"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 h-10 text-xs font-medium text-slate-600">
            <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
            <select
              aria-label="Sort documents"
              value={sort}
              onChange={(e) => setSort(e.target.value as "updatedAt" | "createdAt" | "title")}
              className="bg-transparent focus:outline-none text-slate-700 cursor-pointer"
            >
              <option value="updatedAt">Last edited</option>
              <option value="createdAt">Date created</option>
              <option value="title">Title (A–Z)</option>
            </select>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 h-10">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
              className={cn(
                "rounded-md px-2.5 flex items-center justify-center transition",
                viewMode === "grid"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-400 hover:text-slate-700"
              )}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-label="List view"
              className={cn(
                "rounded-md px-2.5 flex items-center justify-center transition",
                viewMode === "list"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-400 hover:text-slate-700"
              )}
            >
              <ListIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Loading skeleton */}
      {loading && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-label="Loading documents">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-40 rounded-xl border border-slate-200 bg-white p-5 animate-pulse space-y-3"
            >
              <div className="h-4 w-2/3 rounded bg-slate-200" />
              <div className="h-3 w-full rounded bg-slate-100" />
              <div className="h-3 w-4/5 rounded bg-slate-100" />
              <div className="pt-4 flex justify-between">
                <div className="h-6 w-16 rounded-full bg-slate-100" />
                <div className="h-4 w-20 rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error state */}
      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
          <AlertCircle className="h-8 w-8 text-red-500 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900">Failed to load documents</h3>
          <p className="mt-1 text-sm text-slate-500">{error}</p>
          <Button variant="outline" className="mt-4" onClick={() => void loadDocuments()}>
            <RefreshCw className="h-4 w-4" /> Retry
          </Button>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && documents.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="mx-auto h-12 w-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
            <FileText className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">
            {debouncedSearch
              ? "No documents match your search"
              : filter === "trashed"
              ? "Trash is empty"
              : filter === "shared"
              ? "No documents shared with you yet"
              : filter === "starred"
              ? "No starred documents yet"
              : "No documents yet"}
          </h3>
          <p className="mt-1.5 text-sm text-slate-500 max-w-sm mx-auto">
            {debouncedSearch
              ? `No results found for "${debouncedSearch}". Try a different keyword.`
              : filter === "trashed"
              ? "Deleted documents appear here before permanent removal."
              : "Create your first collaborative Markdown document and invite your team."}
          </p>
          {!debouncedSearch && filter !== "trashed" && filter !== "shared" && onCreateRequest && (
            <Button className="mt-5" onClick={onCreateRequest}>
              <Plus className="h-4 w-4" /> Create Document
            </Button>
          )}
        </div>
      )}

      {/* Grid view */}
      {!loading && !error && documents.length > 0 && viewMode === "grid" && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="group relative flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs hover:border-blue-300 hover:shadow-md transition-all"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={doc.isTrashed ? "#" : `/documents/${doc.id}`}
                    onClick={(e) => {
                      if (doc.isTrashed) e.preventDefault();
                    }}
                    className="font-semibold text-slate-900 hover:text-blue-600 transition line-clamp-1"
                  >
                    {doc.title}
                  </Link>
                  {!doc.isTrashed && (
                    <button
                      type="button"
                      onClick={() => void handleToggleStar(doc)}
                      aria-label={doc.isStarred ? "Unstar document" : "Star document"}
                      className={cn(
                        "rounded-md p-1 transition",
                        doc.isStarred
                          ? "text-amber-500 hover:bg-amber-50"
                          : "text-slate-300 hover:text-amber-500 hover:bg-slate-50"
                      )}
                    >
                      <Star className={cn("h-4 w-4", doc.isStarred && "fill-amber-400")} />
                    </button>
                  )}
                </div>

                <p className="mt-2 text-xs text-slate-500 line-clamp-2 min-h-[2.25rem]">
                  {doc.previewText.replace(/[#>*`[\]]/g, "").trim() || "Empty document — click to start writing"}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex -space-x-1.5">
                    <Avatar
                      name={doc.owner.name}
                      color={doc.owner.avatarColor}
                      size="xs"
                      title={`Owner: ${doc.owner.name}`}
                    />
                    {doc.collaborators.slice(0, 2).map((c) => (
                      <Avatar
                        key={c.id}
                        name={c.user?.name || c.invitedEmail}
                        color={c.user?.avatarColor || "#64748B"}
                        size="xs"
                        title={`${c.user?.name || c.invitedEmail} (${c.role})`}
                      />
                    ))}
                  </div>
                  <span className="text-[11px] text-slate-400 truncate">
                    {formatRelativeTime(doc.updatedAt)}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  {doc.isTrashed ? (
                    <>
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Restore"
                        onClick={() => void handleRestoreFromTrash(doc)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Delete permanently"
                        onClick={() => setDeleteTarget({ doc, permanent: true })}
                        className="text-red-500 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  ) : (
                    <>
                      {(doc.effectiveRole === "OWNER" || doc.effectiveRole === "EDITOR") && (
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Rename"
                          aria-label={`Rename ${doc.title}`}
                          onClick={() => setRenameTarget(doc)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {doc.effectiveRole === "OWNER" && (
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Move to Trash"
                          aria-label={`Delete ${doc.title}`}
                          onClick={() => setDeleteTarget({ doc, permanent: false })}
                          className="text-slate-400 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* List view */}
      {!loading && !error && documents.length > 0 && viewMode === "list" && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
              <tr>
                <th className="py-3 px-4">Title</th>
                <th className="py-3 px-4 hidden md:table-cell">Owner</th>
                <th className="py-3 px-4 hidden sm:table-cell">Role</th>
                <th className="py-3 px-4">Last Updated</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {documents.map((doc) => (
                <tr key={doc.id} className="hover:bg-slate-50/70 transition">
                  <td className="py-3 px-4 font-medium text-slate-900">
                    <div className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                      <Link
                        href={doc.isTrashed ? "#" : `/documents/${doc.id}`}
                        className="hover:text-blue-600 truncate max-w-[260px]"
                      >
                        {doc.title}
                      </Link>
                      {doc.collaborators.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <Users className="h-3 w-3" /> {doc.collaborators.length}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 hidden md:table-cell text-slate-600">
                    {doc.owner.name}
                  </td>
                  <td className="py-3 px-4 hidden sm:table-cell">
                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {doc.effectiveRole}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500">
                    {formatRelativeTime(doc.updatedAt)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      {!doc.isTrashed ? (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => void handleToggleStar(doc)}
                          >
                            <Star
                              className={cn(
                                "h-3.5 w-3.5",
                                doc.isStarred ? "fill-amber-400 text-amber-500" : "text-slate-400"
                              )}
                            />
                          </Button>
                          {(doc.effectiveRole === "OWNER" || doc.effectiveRole === "EDITOR") && (
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => setRenameTarget(doc)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {doc.effectiveRole === "OWNER" && (
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => setDeleteTarget({ doc, permanent: false })}
                              className="text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </>
                      ) : (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => void handleRestoreFromTrash(doc)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => setDeleteTarget({ doc, permanent: true })}
                            className="text-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <RenameDocumentDialog
        open={Boolean(renameTarget)}
        currentTitle={renameTarget?.title || ""}
        onClose={() => setRenameTarget(null)}
        onRename={handleRename}
      />

      <DeleteDocumentDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.doc.title || ""}
        permanent={Boolean(deleteTarget?.permanent)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
