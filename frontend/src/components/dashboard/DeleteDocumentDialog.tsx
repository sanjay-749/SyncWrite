"use client";

import { useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";

interface DeleteDocumentDialogProps {
  open: boolean;
  title: string;
  permanent: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function DeleteDocumentDialog({
  open,
  title,
  permanent,
  onClose,
  onConfirm,
}: DeleteDocumentDialogProps) {
  const [submitting, setSubmitting] = useState(false);

  async function handleConfirm() {
    setSubmitting(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={permanent ? "Delete document permanently" : "Move document to Trash"}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
          <p>
            {permanent
              ? `Are you sure you want to permanently delete "${title}"? All version history and collaborator permissions will be removed.`
              : `Are you sure you want to move "${title}" to Trash? You can restore it later from the Trash view.`}
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" variant="danger" onClick={handleConfirm} disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {permanent ? "Delete Permanently" : "Move to Trash"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
