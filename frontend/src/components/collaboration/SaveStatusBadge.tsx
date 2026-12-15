"use client";

import { AlertCircle, Check, CloudOff, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { SaveStatus } from "@/types";

export function SaveStatusBadge({ status }: { status: SaveStatus }) {
  if (status === "idle") return null;

  const map: Record<
    Exclude<SaveStatus, "idle">,
    { label: string; classes: string; icon: typeof Check; spin?: boolean }
  > = {
    saving: {
      label: "Saving...",
      classes: "text-slate-500",
      icon: Loader2,
      spin: true,
    },
    saved: {
      label: "Saved",
      classes: "text-emerald-600",
      icon: Check,
    },
    offline: {
      label: "Offline (cached locally)",
      classes: "text-amber-600",
      icon: CloudOff,
    },
    error: {
      label: "Save failed",
      classes: "text-red-600",
      icon: AlertCircle,
    },
  };

  const item = map[status];
  const Icon = item.icon;

  return (
    <span
      data-testid="save-status"
      className={cn("inline-flex items-center gap-1 text-xs font-medium", item.classes)}
    >
      <Icon className={cn("h-3.5 w-3.5", item.spin && "animate-spin")} />
      <span className="hidden sm:inline">{item.label}</span>
    </span>
  );
}
