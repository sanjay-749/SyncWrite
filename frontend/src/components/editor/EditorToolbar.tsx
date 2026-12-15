"use client";

import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  Bold,
  CheckSquare,
  Code,
  Code2,
  Columns2,
  Eye,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  PenLine,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";

export type EditorViewMode = "editor" | "split" | "preview";

interface EditorToolbarProps {
  editor: Editor | null;
  readOnly: boolean;
  viewMode: EditorViewMode;
  onViewModeChange: (mode: EditorViewMode) => void;
}

export function EditorToolbar({
  editor,
  readOnly,
  viewMode,
  onViewModeChange,
}: EditorToolbarProps) {
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [, setTxTick] = useState(0);

  useEffect(() => {
    if (!editor) return;
    const onTx = () => setTxTick((n) => n + 1);
    editor.on("transaction", onTx);
    return () => {
      editor.off("transaction", onTx);
    };
  }, [editor]);

  function openLinkModal() {
    if (!editor) return;
    const prev = editor.getAttributes("link").href as string | undefined;
    setLinkUrl(prev || "https://");
    setLinkDialogOpen(true);
  }

  function applyLink(e: React.FormEvent) {
    e.preventDefault();
    if (!editor) return;
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href: trimmed }).run();
    }
    setLinkDialogOpen(false);
  }

  const ToolbarBtn = ({
    active,
    disabled,
    onClick,
    title,
    children,
  }: {
    active?: boolean;
    disabled?: boolean;
    onClick: () => void;
    title: string;
    children: React.ReactNode;
  }) => (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled || readOnly}
      title={title}
      aria-label={title}
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 disabled:pointer-events-none",
        active && "bg-blue-50 text-blue-700 hover:bg-blue-100"
      )}
    >
      {children}
    </button>
  );

  return (
    <>
      <div className="border-b border-slate-200 bg-white px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-0.5 flex-wrap" role="toolbar" aria-label="Formatting toolbar">
          {editor && viewMode !== "preview" && (
            <>
              <ToolbarBtn
                title="Undo (Ctrl+Z)"
                disabled={!editor.can().undo()}
                onClick={() => editor.chain().focus().undo().run()}
              >
                <Undo2 className="h-4 w-4" />
              </ToolbarBtn>
              <ToolbarBtn
                title="Redo (Ctrl+Y)"
                disabled={!editor.can().redo()}
                onClick={() => editor.chain().focus().redo().run()}
              >
                <Redo2 className="h-4 w-4" />
              </ToolbarBtn>

              <span className="mx-1.5 h-5 w-px bg-slate-200" />

              <ToolbarBtn
                title="Heading 1"
                active={editor.isActive("heading", { level: 1 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
              >
                <Heading1 className="h-4 w-4" />
              </ToolbarBtn>
              <ToolbarBtn
                title="Heading 2"
                active={editor.isActive("heading", { level: 2 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              >
                <Heading2 className="h-4 w-4" />
              </ToolbarBtn>
              <ToolbarBtn
                title="Heading 3"
                active={editor.isActive("heading", { level: 3 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
              >
                <Heading3 className="h-4 w-4" />
              </ToolbarBtn>

              <span className="mx-1.5 h-5 w-px bg-slate-200" />

              <ToolbarBtn
                title="Bold (Ctrl+B)"
                active={editor.isActive("bold")}
                onClick={() => editor.chain().focus().toggleBold().run()}
              >
                <Bold className="h-4 w-4" />
              </ToolbarBtn>
              <ToolbarBtn
                title="Italic (Ctrl+I)"
                active={editor.isActive("italic")}
                onClick={() => editor.chain().focus().toggleItalic().run()}
              >
                <Italic className="h-4 w-4" />
              </ToolbarBtn>
              <ToolbarBtn
                title="Underline (Ctrl+U)"
                active={editor.isActive("underline")}
                onClick={() => editor.chain().focus().toggleUnderline().run()}
              >
                <Underline className="h-4 w-4" />
              </ToolbarBtn>
              <ToolbarBtn
                title="Strikethrough"
                active={editor.isActive("strike")}
                onClick={() => editor.chain().focus().toggleStrike().run()}
              >
                <Strikethrough className="h-4 w-4" />
              </ToolbarBtn>
              <ToolbarBtn
                title="Inline code"
                active={editor.isActive("code")}
                onClick={() => editor.chain().focus().toggleCode().run()}
              >
                <Code className="h-4 w-4" />
              </ToolbarBtn>

              <span className="mx-1.5 h-5 w-px bg-slate-200" />

              <ToolbarBtn
                title="Bullet list"
                active={editor.isActive("bulletList")}
                onClick={() => editor.chain().focus().toggleBulletList().run()}
              >
                <List className="h-4 w-4" />
              </ToolbarBtn>
              <ToolbarBtn
                title="Numbered list"
                active={editor.isActive("orderedList")}
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
              >
                <ListOrdered className="h-4 w-4" />
              </ToolbarBtn>
              <ToolbarBtn
                title="Checklist"
                active={editor.isActive("taskList")}
                onClick={() => editor.chain().focus().toggleTaskList().run()}
              >
                <CheckSquare className="h-4 w-4" />
              </ToolbarBtn>

              <span className="mx-1.5 h-5 w-px bg-slate-200" />

              <ToolbarBtn
                title="Blockquote"
                active={editor.isActive("blockquote")}
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
              >
                <Quote className="h-4 w-4" />
              </ToolbarBtn>
              <ToolbarBtn
                title="Code block"
                active={editor.isActive("codeBlock")}
                onClick={() => editor.chain().focus().toggleCodeBlock().run()}
              >
                <Code2 className="h-4 w-4" />
              </ToolbarBtn>
              <ToolbarBtn
                title="Insert link"
                active={editor.isActive("link")}
                onClick={openLinkModal}
              >
                <LinkIcon className="h-4 w-4" />
              </ToolbarBtn>
              <ToolbarBtn
                title="Horizontal rule"
                onClick={() => editor.chain().focus().setHorizontalRule().run()}
              >
                <Minus className="h-4 w-4" />
              </ToolbarBtn>
            </>
          )}
          {viewMode === "preview" && (
            <span className="text-xs text-slate-500 px-1">
              Viewing sanitized Markdown output
            </span>
          )}
        </div>

        {/* Mode Switcher: Editor | Split | Preview */}
        <div
          className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
          role="tablist"
          aria-label="Editor display mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "editor"}
            onClick={() => onViewModeChange("editor")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition",
              viewMode === "editor"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            <PenLine className="h-3.5 w-3.5" />
            <span>Editor</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "split"}
            onClick={() => onViewModeChange("split")}
            className={cn(
              "hidden md:inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition",
              viewMode === "split"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span>Split</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "preview"}
            onClick={() => onViewModeChange("preview")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition",
              viewMode === "preview"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Preview</span>
          </button>
        </div>
      </div>

      <Dialog
        open={linkDialogOpen}
        onClose={() => setLinkDialogOpen(false)}
        title="Insert or edit link"
      >
        <form onSubmit={applyLink} className="space-y-4">
          <div>
            <label htmlFor="link-url" className="block text-sm font-medium text-slate-700 mb-1.5">
              Destination URL
            </label>
            <Input
              id="link-url"
              type="url"
              placeholder="https://example.com"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              autoFocus
            />
            <p className="mt-1 text-xs text-slate-400">Leave empty to remove the link.</p>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLinkDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Apply Link</Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
