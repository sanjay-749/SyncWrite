"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";

interface RenameDocumentDialogProps {
  open: boolean;
  currentTitle: string;
  onClose: () => void;
  onRename: (nextTitle: string) => Promise<void>;
}

export function RenameDocumentDialog({
  open,
  currentTitle,
  onClose,
  onRename,
}: RenameDocumentDialogProps) {
  const [title, setTitle] = useState(currentTitle);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) setTitle(currentTitle);
  }, [open, currentTitle]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      await onRename(trimmed);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Rename document">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="rename-doc-title" className="block text-sm font-medium text-slate-700 mb-1.5">
            New title
          </label>
          <Input
            id="rename-doc-title"
            autoFocus
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || !title.trim()}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Title
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
