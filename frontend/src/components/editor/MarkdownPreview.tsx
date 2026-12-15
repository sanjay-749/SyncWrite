"use client";

import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { Copy, Check } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { toast } from "@/store/toastStore";

interface MarkdownPreviewProps {
  markdown: string;
  title?: string;
}

export function MarkdownPreview({ markdown, title }: MarkdownPreviewProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopyMarkdown() {
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    toast("Markdown copied to clipboard", "success");
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-2.5 bg-slate-50/60">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
          Markdown Preview (Sanitized)
        </span>
        <Button size="sm" variant="ghost" onClick={() => void handleCopyMarkdown()}>
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy Markdown"}
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 sm:px-10 py-8">
        {title && (
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 mb-6 pb-3 border-b border-slate-100">
            {title}
          </h1>
        )}
        {markdown.trim() ? (
          <article className="prose prose-slate max-w-none prose-headings:tracking-tight prose-a:text-blue-600 prose-pre:bg-slate-900 prose-pre:text-slate-100 prose-code:before:content-none prose-code:after:content-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]}>
              {markdown}
            </ReactMarkdown>
          </article>
        ) : (
          <p className="text-sm italic text-slate-400">
            Nothing to preview yet. Switch to Editor mode or Split view to start writing.
          </p>
        )}
      </div>
    </div>
  );
}
