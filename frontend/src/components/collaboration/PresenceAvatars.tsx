"use client";

import { Avatar } from "@/components/ui/Avatar";
import { ActiveCollaborator } from "@/types";

interface PresenceAvatarsProps {
  collaborators: ActiveCollaborator[];
}

export function PresenceAvatars({ collaborators }: PresenceAvatarsProps) {
  // Deduplicate multiple tabs of the same user while preserving local indicator
  const uniqueByUser = new Map<string, ActiveCollaborator>();
  for (const c of collaborators) {
    const existing = uniqueByUser.get(c.userId);
    if (!existing || c.isLocal) {
      uniqueByUser.set(c.userId, c);
    }
  }
  const list = Array.from(uniqueByUser.values());
  const visible = list.slice(0, 4);
  const overflow = list.length - visible.length;

  return (
    <div className="flex items-center gap-2" title={`${list.length} active collaborator(s)`}>
      <div className="flex -space-x-2">
        {visible.map((c) => (
          <div key={c.userId} className="relative">
            <Avatar
              name={c.name}
              color={c.color}
              size="sm"
              title={`${c.name}${c.isLocal ? " (You)" : ""} • Online`}
            />
            <span
              className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
              aria-hidden="true"
            />
          </div>
        ))}
        {overflow > 0 && (
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600 ring-2 ring-white">
            +{overflow}
          </span>
        )}
      </div>
      <span className="hidden md:inline text-xs font-medium text-slate-500">
        {list.length} online
      </span>
    </div>
  );
}
