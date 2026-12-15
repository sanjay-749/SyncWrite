"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCursor from "@tiptap/extension-collaboration-cursor";
import LinkExtension from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import Table from "@tiptap/extension-table";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TableRow from "@tiptap/extension-table-row";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import Underline from "@tiptap/extension-underline";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import * as decoding from "lib0/decoding";
import {
  ArrowLeft,
  Eye,
  History,
  Lock,
  LogOut,
  Settings,
  Share2,
  Star,
} from "lucide-react";
import { IndexeddbPersistence } from "y-indexeddb";
import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";
import { ConnectionBadge } from "@/components/collaboration/ConnectionBadge";
import { PresenceAvatars } from "@/components/collaboration/PresenceAvatars";
import { SaveStatusBadge } from "@/components/collaboration/SaveStatusBadge";
import { EditorToolbar, EditorViewMode } from "@/components/editor/EditorToolbar";
import { MarkdownPreview } from "@/components/editor/MarkdownPreview";
import { ShareDialog } from "@/components/editor/ShareDialog";
import { VersionHistoryPanel } from "@/components/editor/VersionHistoryPanel";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api";
import { htmlToMarkdown, markdownToSafeHtml } from "@/lib/markdown";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";
import {
  ActiveCollaborator,
  ConnectionStatus,
  DocumentItem,
  SaveStatus,
  User,
} from "@/types";

const COLLAB_URL = process.env.NEXT_PUBLIC_COLLAB_URL || "ws://localhost:1234";

interface CollaborativeEditorProps {
  initialDoc: DocumentItem;
  user: User;
  shareToken?: string;
}

interface TipTapSessionProps {
  initialDoc: DocumentItem;
  user: User;
  ydoc: Y.Doc;
  provider: WebsocketProvider;
  readOnly: boolean;
  onMarkdownChange: (md: string) => void;
  onSaveStatusChange: (status: SaveStatus) => void;
  onTitleSync: (nextTitle: string) => void;
  registerRestoreHandler: (fn: (title: string, md: string) => void) => void;
  viewMode: EditorViewMode;
  onViewModeChange: (mode: EditorViewMode) => void;
  liveMarkdown: string;
  title: string;
}

function TipTapSession({
  initialDoc,
  user,
  ydoc,
  provider,
  readOnly,
  onMarkdownChange,
  onSaveStatusChange,
  onTitleSync,
  registerRestoreHandler,
  viewMode,
  onViewModeChange,
  liveMarkdown,
  title,
}: TipTapSessionProps) {
  const seededRef = useRef(false);
  const markdownSyncTimerRef = useRef<NodeJS.Timeout | null>(null);

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        history: false,
      }),
      Underline,
      LinkExtension.configure({
        openOnClick: false,
        HTMLAttributes: {
          rel: "noopener noreferrer nofollow",
          target: "_blank",
        },
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      Table.configure({
        resizable: true,
      }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder: readOnly
          ? "Read-only document"
          : "Start writing in Markdown or use the toolbar above...",
      }),
      Collaboration.configure({
        document: ydoc,
      }),
      CollaborationCursor.configure({
        provider,
        user: {
          name: user.name,
          color: user.avatarColor,
        },
      }),
    ],
    [ydoc, provider, user.name, user.avatarColor, readOnly]
  );

  const editor = useEditor({
    extensions,
    editable: !readOnly,
    immediatelyRender: false,
    onUpdate: ({ editor: currentEditor }) => {
      const md = htmlToMarkdown(currentEditor.getHTML());
      onMarkdownChange(md);

      if (!readOnly) {
        onSaveStatusChange("saving");
        if (markdownSyncTimerRef.current) {
          clearTimeout(markdownSyncTimerRef.current);
        }
        markdownSyncTimerRef.current = setTimeout(() => {
          void api.documents
            .update(initialDoc.id, { contentMarkdown: md })
            .catch(() => undefined);
        }, 2500);
      }
    },
  });

  // Register handler for restoring a historical version directly into the live Yjs doc
  useEffect(() => {
    registerRestoreHandler((restoredTitle: string, restoredMarkdown: string) => {
      if (!editor) return;
      const html = markdownToSafeHtml(restoredMarkdown);
      editor.commands.setContent(html, true);
      const metaMap = ydoc.getMap<string>("docMeta");
      metaMap.set("title", restoredTitle);
      onTitleSync(restoredTitle);
      onMarkdownChange(restoredMarkdown);
    });
  }, [editor, registerRestoreHandler, ydoc, onTitleSync, onMarkdownChange]);

  // Seed initial markdown into Yjs once synced if the document has no binary Yjs state yet
  useEffect(() => {
    if (!editor) return;

    const trySeed = (isSynced: boolean) => {
      if (!isSynced || seededRef.current) return;
      seededRef.current = true;

      const fragment = ydoc.getXmlFragment("default");
      if (
        fragment.length === 0 &&
        !initialDoc.hasBinaryState &&
        initialDoc.contentMarkdown.trim().length > 0 &&
        !readOnly
      ) {
        const html = markdownToSafeHtml(initialDoc.contentMarkdown);
        editor.commands.setContent(html, false);
        onMarkdownChange(initialDoc.contentMarkdown);
      } else {
        const currentMd = htmlToMarkdown(editor.getHTML());
        onMarkdownChange(currentMd || initialDoc.contentMarkdown);
      }
    };

    if (provider.synced) {
      trySeed(true);
    }
    provider.on("sync", trySeed);
    return () => {
      provider.off("sync", trySeed);
    };
  }, [editor, provider, ydoc, initialDoc.hasBinaryState, initialDoc.contentMarkdown, readOnly, onMarkdownChange]);

  useEffect(() => {
    return () => {
      if (markdownSyncTimerRef.current) {
        clearTimeout(markdownSyncTimerRef.current);
      }
    };
  }, []);

  const wordCount = useMemo(() => {
    const text = liveMarkdown.trim();
    if (!text) return 0;
    return text.split(/\s+/).length;
  }, [liveMarkdown]);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <EditorToolbar
        editor={editor}
        readOnly={readOnly}
        viewMode={viewMode}
        onViewModeChange={onViewModeChange}
      />

      {readOnly && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-1.5 text-xs text-amber-800 flex items-center justify-center gap-2">
          <Lock className="h-3.5 w-3.5" />
          <span>
            You have <strong>Viewer</strong> access to this document. Editing is disabled.
          </span>
        </div>
      )}

      <div className="flex-1 overflow-hidden bg-slate-50">
        {viewMode === "editor" && (
          <div className="h-full overflow-y-auto px-4 sm:px-8 py-8">
            <div className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white shadow-xs px-6 sm:px-12 py-10 min-h-[72vh]">
              <EditorContent editor={editor} />
            </div>
          </div>
        )}

        {viewMode === "preview" && (
          <div className="h-full overflow-y-auto px-4 sm:px-8 py-8">
            <div className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden min-h-[72vh]">
              <MarkdownPreview markdown={liveMarkdown} title={title} />
            </div>
          </div>
        )}

        {viewMode === "split" && (
          <div className="h-full grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
            <div className="h-full overflow-y-auto bg-white px-6 sm:px-10 py-8">
              <EditorContent editor={editor} />
            </div>
            <div className="h-full overflow-y-auto bg-white">
              <MarkdownPreview markdown={liveMarkdown} />
            </div>
          </div>
        )}
      </div>

      <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 py-1.5 flex items-center justify-between text-[11px] text-slate-400">
        <div className="flex items-center gap-3">
          <span>{wordCount} words</span>
          <span>{liveMarkdown.length} chars</span>
        </div>
        <span className="hidden sm:inline">
          Markdown shortcuts enabled • Real-time Yjs CRDT synchronization
        </span>
      </footer>
    </div>
  );
}

export function CollaborativeEditor({
  initialDoc,
  user,
  shareToken,
}: CollaborativeEditorProps) {
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);

  const [title, setTitle] = useState(initialDoc.title);
  const [isStarred, setIsStarred] = useState(initialDoc.isStarred);
  const [liveMarkdown, setLiveMarkdown] = useState(initialDoc.contentMarkdown);
  const [viewMode, setViewMode] = useState<EditorViewMode>(
    initialDoc.effectiveRole === "VIEWER" ? "editor" : "editor"
  );
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("connecting");
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [collaborators, setCollaborators] = useState<ActiveCollaborator[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [sessionState, setSessionState] = useState<{
    ydoc: Y.Doc;
    provider: WebsocketProvider;
  } | null>(null);

  const restoreFnRef = useRef<((title: string, md: string) => void) | null>(null);
  const titleTimerRef = useRef<NodeJS.Timeout | null>(null);
  const hasConnectedOnceRef = useRef(false);

  const readOnly = initialDoc.effectiveRole === "VIEWER";

  // Initialize Y.Doc + IndexedDB + WebsocketProvider with authenticated ticket
  useEffect(() => {
    let active = true;
    const ydoc = new Y.Doc();
    const idb = new IndexeddbPersistence(`syncwrite-doc-${initialDoc.id}`, ydoc);
    let wsProvider: WebsocketProvider | null = null;

    async function connectCollab() {
      try {
        const { token } = await api.auth.wsToken();
        if (!active) return;

        const params: Record<string, string> = {
          token,
          capabilities: "save-ack",
        };
        if (shareToken) {
          params.share = shareToken;
        }

        wsProvider = new WebsocketProvider(COLLAB_URL, initialDoc.id, ydoc, {
          connect: false,
          params,
        });

        // Register custom Save Ack handler (message type 3) before connecting
        const providerInternal = wsProvider as unknown as {
          messageHandlers: Array<
            (
              encoder: unknown,
              decoder: decoding.Decoder,
              provider: WebsocketProvider,
              emitSynced: boolean,
              messageType: number
            ) => void
          >;
        };
        providerInternal.messageHandlers[3] = (_encoder, decoder) => {
          try {
            const raw = decoding.readVarString(decoder);
            const parsed = JSON.parse(raw) as { status: "saving" | "saved" | "error" };
            setSaveStatus(parsed.status);
          } catch {
            // ignore malformed ack
          }
        };

        wsProvider.awareness.setLocalStateField("user", {
          id: user.id,
          name: user.name,
          email: user.email,
          color: user.avatarColor,
        });

        const updatePresence = () => {
          if (!wsProvider) return;
          const states = wsProvider.awareness.getStates();
          const list: ActiveCollaborator[] = [];
          states.forEach((state, clientId) => {
            const u = state?.user as
              | { id?: string; name?: string; email?: string; color?: string }
              | undefined;
            if (u?.name) {
              list.push({
                clientId,
                userId: u.id || String(clientId),
                name: u.name,
                email: u.email,
                color: u.color || "#2563EB",
                isLocal: clientId === wsProvider?.awareness.clientID,
              });
            }
          });
          setCollaborators(list);
        };

        wsProvider.awareness.on("change", updatePresence);

        wsProvider.on("status", ({ status }: { status: string }) => {
          if (status === "connected") {
            hasConnectedOnceRef.current = true;
            setConnectionStatus("connected");
            setSaveStatus((prev) => (prev === "offline" ? "saved" : prev));
          } else if (status === "connecting") {
            setConnectionStatus(hasConnectedOnceRef.current ? "reconnecting" : "connecting");
          } else {
            if (typeof navigator !== "undefined" && !navigator.onLine) {
              setConnectionStatus("offline");
              setSaveStatus("offline");
            } else {
              setConnectionStatus(hasConnectedOnceRef.current ? "reconnecting" : "offline");
            }
          }
        });

        // Listen for shared document title updates via Y.Map
        const metaMap = ydoc.getMap<string>("docMeta");
        metaMap.observe(() => {
          const remoteTitle = metaMap.get("title");
          if (remoteTitle) {
            setTitle(remoteTitle);
          }
        });

        wsProvider.connect();
        updatePresence();
        setSessionState({ ydoc, provider: wsProvider });
      } catch (err) {
        console.error("[SyncWrite Collab Init Error]", err);
        setConnectionStatus("offline");
      }
    }

    void connectCollab();

    const handleOffline = () => {
      setConnectionStatus("offline");
      setSaveStatus("offline");
      wsProvider?.disconnect();
    };
    const handleOnline = () => {
      setConnectionStatus("reconnecting");
      if (wsProvider) {
        wsProvider.awareness.setLocalStateField("user", {
          id: user.id,
          name: user.name,
          email: user.email,
          color: user.avatarColor,
        });
        wsProvider.connect();
      }
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      active = false;
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      if (titleTimerRef.current) clearTimeout(titleTimerRef.current);
      if (wsProvider) {
        wsProvider.awareness.setLocalState(null);
        wsProvider.destroy();
      }
      void idb.destroy();
      ydoc.destroy();
    };
  }, [initialDoc.id, shareToken, user.id, user.name, user.email, user.avatarColor]);

  function handleTitleChange(nextTitle: string) {
    if (readOnly) return;
    setTitle(nextTitle);
    if (sessionState) {
      sessionState.ydoc.getMap<string>("docMeta").set("title", nextTitle);
    }
    setSaveStatus("saving");
    if (titleTimerRef.current) clearTimeout(titleTimerRef.current);
    titleTimerRef.current = setTimeout(() => {
      const clean = nextTitle.trim() || "Untitled Document";
      void api.documents
        .update(initialDoc.id, { title: clean })
        .then(() => setSaveStatus("saved"))
        .catch(() => setSaveStatus("error"));
    }, 600);
  }

  async function handleToggleStar() {
    try {
      const { document: updated } = await api.documents.update(initialDoc.id, {
        isStarred: !isStarred,
        shareToken,
      });
      setIsStarred(updated.isStarred);
      toast(updated.isStarred ? "Document starred" : "Star removed", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update star", "error");
    }
  }

  const registerRestoreHandler = useCallback((fn: (t: string, md: string) => void) => {
    restoreFnRef.current = fn;
  }, []);

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  return (
    <div className="h-screen flex flex-col bg-slate-50 overflow-hidden">
      {/* Editor Header */}
      <header className="border-b border-slate-200 bg-white px-3 sm:px-5 h-14 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <Link
            href="/dashboard"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition shrink-0"
            title="Back to dashboard"
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <input
            type="text"
            aria-label="Document title"
            value={title}
            readOnly={readOnly}
            onChange={(e) => handleTitleChange(e.target.value)}
            className={cn(
              "min-w-0 flex-1 max-w-xs sm:max-w-md rounded-md px-2 py-1 text-sm sm:text-base font-semibold text-slate-900 bg-transparent focus:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500/30 truncate",
              readOnly && "cursor-default focus:bg-transparent focus:ring-0"
            )}
          />

          <button
            type="button"
            onClick={() => void handleToggleStar()}
            aria-label={isStarred ? "Unstar document" : "Star document"}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-amber-500 transition shrink-0"
          >
            <Star className={cn("h-4 w-4", isStarred && "fill-amber-400 text-amber-500")} />
          </button>

          <div className="hidden sm:flex items-center gap-2.5 pl-1">
            <SaveStatusBadge status={saveStatus} />
            <ConnectionBadge status={connectionStatus} />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PresenceAvatars collaborators={collaborators} />

          <Button
            size="sm"
            variant="outline"
            onClick={() => setViewMode((m) => (m === "preview" ? "editor" : "preview"))}
            className="hidden lg:inline-flex"
            title="Toggle Markdown Preview"
          >
            <Eye className="h-3.5 w-3.5" />
            {viewMode === "preview" ? "Edit" : "Preview"}
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setHistoryOpen(true)}
            title="Version History"
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden md:inline">History</span>
          </Button>

          <Button size="sm" onClick={() => setShareOpen(true)}>
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share</span>
          </Button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setProfileMenuOpen((v) => !v)}
              aria-label="User menu"
              className="rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <Avatar name={user.name} color={user.avatarColor} size="sm" />
            </button>
            {profileMenuOpen && (
              <div
                className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white shadow-lg py-1.5 z-50"
                onMouseLeave={() => setProfileMenuOpen(false)}
              >
                <div className="px-3.5 py-2 border-b border-slate-100">
                  <p className="text-xs font-semibold text-slate-900 truncate">{user.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                </div>
                <Link
                  href="/dashboard/settings"
                  className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <Settings className="h-3.5 w-3.5 text-slate-400" /> Profile & Settings
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-red-600 hover:bg-red-50 text-left"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Editor Area */}
      {sessionState ? (
        <TipTapSession
          initialDoc={initialDoc}
          user={user}
          ydoc={sessionState.ydoc}
          provider={sessionState.provider}
          readOnly={readOnly}
          onMarkdownChange={setLiveMarkdown}
          onSaveStatusChange={setSaveStatus}
          onTitleSync={setTitle}
          registerRestoreHandler={registerRestoreHandler}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          liveMarkdown={liveMarkdown}
          title={title}
        />
      ) : (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center space-y-3">
            <div className="mx-auto h-8 w-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
            <p className="text-sm text-slate-500">Connecting to collaboration room...</p>
          </div>
        </div>
      )}

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        documentId={initialDoc.id}
        effectiveRole={initialDoc.effectiveRole}
        shareToken={shareToken || initialDoc.shareToken}
      />

      <VersionHistoryPanel
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        documentId={initialDoc.id}
        effectiveRole={initialDoc.effectiveRole}
        shareToken={shareToken || initialDoc.shareToken}
        currentTitle={title}
        getCurrentMarkdown={() => liveMarkdown}
        onRestored={(restoredTitle, restoredMd) => {
          restoreFnRef.current?.(restoredTitle, restoredMd);
        }}
      />
    </div>
  );
}
