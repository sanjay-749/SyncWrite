"use client";

import { Wifi, WifiOff, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { ConnectionStatus } from "@/types";

export function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  const config: Record<
    ConnectionStatus,
    { label: string; classes: string; icon: typeof Wifi; spin?: boolean }
  > = {
    connected: {
      label: "Connected",
      classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
      icon: Wifi,
    },
    connecting: {
      label: "Connecting",
      classes: "bg-amber-50 text-amber-700 border-amber-200",
      icon: RefreshCw,
      spin: true,
    },
    reconnecting: {
      label: "Reconnecting",
      classes: "bg-amber-50 text-amber-700 border-amber-200",
      icon: RefreshCw,
      spin: true,
    },
    offline: {
      label: "Offline",
      classes: "bg-red-50 text-red-700 border-red-200",
      icon: WifiOff,
    },
  };

  const current = config[status];
  const Icon = current.icon;

  return (
    <span
      data-testid="connection-status"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
        current.classes
      )}
    >
      <Icon className={cn("h-3 w-3", current.spin && "animate-spin")} />
      <span className="hidden sm:inline">{current.label}</span>
    </span>
  );
}
