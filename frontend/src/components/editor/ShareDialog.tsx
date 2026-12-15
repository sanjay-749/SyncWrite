"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Globe, Loader2, Lock, RefreshCw, Trash2, UserPlus } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { api, ApiError } from "@/lib/api";
import { toast } from "@/store/toastStore";
import { CollaboratorPermission, EffectiveRole, LinkAccess, PermissionRole } from "@/types";

interface ShareDialogProps {
  open: boolean;
  onClose: () => void;
  documentId: string;
  effectiveRole: EffectiveRole;
  shareToken?: string;
}

export function ShareDialog({
  open,
  onClose,
  documentId,
  effectiveRole,
  shareToken: initialShareToken,
}: ShareDialogProps) {
  const [loading, setLoading] = useState(true);
  const [owner, setOwner] = useState<{
    id: string;
    name: string;
    email: string;
    avatarColor: string;
  } | null>(null);
  const [permissions, setPermissions] = useState<CollaboratorPermission[]>([]);
  const [linkAccess, setLinkAccess] = useState<LinkAccess>("PRIVATE");
  const [shareToken, setShareToken] = useState<string | undefined>(initialShareToken);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<PermissionRole>("EDITOR");
  const [inviting, setInviting] = useState(false);
  const [copied, setCopied] = useState(false);

  const isOwner = effectiveRole === "OWNER";

  const loadPermissions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.sharing.getPermissions(documentId, initialShareToken);
      setOwner(data.owner);
      setPermissions(data.permissions);
      setLinkAccess(data.linkAccess);
      if (data.shareToken) setShareToken(data.shareToken);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load sharing settings", "error");
    } finally {
      setLoading(false);
    }
  }, [documentId, initialShareToken]);

  useEffect(() => {
    if (open) {
      void loadPermissions();
    }
  }, [open, loadPermissions]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    try {
      const data = await api.sharing.share(documentId, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setPermissions(data.permissions);
      setInviteEmail("");
      toast(`Invitation granted to ${inviteEmail.trim()}`, "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not invite collaborator", "error");
    } finally {
      setInviting(false);
    }
  }

  async function handleLinkAccessChange(nextAccess: LinkAccess) {
    try {
      const data = await api.sharing.share(documentId, { linkAccess: nextAccess });
      setLinkAccess(data.linkAccess);
      if (data.shareToken) setShareToken(data.shareToken);
      toast("Link access updated", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update link access", "error");
    }
  }

  async function handleRegenerateToken() {
    try {
      const data = await api.sharing.share(documentId, { regenerateToken: true });
      if (data.shareToken) setShareToken(data.shareToken);
      toast("Share link reset — previous link is now invalid", "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to reset link", "error");
    }
  }

  async function handleRoleChange(permissionId: string, role: PermissionRole) {
    try {
      const data = await api.sharing.updateRole(documentId, permissionId, role);
      setPermissions(data.permissions);
      toast("Collaborator role updated", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update role", "error");
    }
  }

  async function handleRevoke(permissionId: string) {
    try {
      const data = await api.sharing.revoke(documentId, permissionId);
      setPermissions(data.permissions);
      toast("Access revoked", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to revoke access", "error");
    }
  }

  function getShareUrl() {
    if (typeof window === "undefined") return "";
    const base = `${window.location.origin}/documents/${documentId}`;
    if (linkAccess !== "PRIVATE" && shareToken) {
      return `${base}?share=${encodeURIComponent(shareToken)}`;
    }
    return base;
  }

  async function handleCopyLink() {
    await navigator.clipboard.writeText(getShareUrl());
    setCopied(true);
    toast("Document link copied to clipboard", "success");
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Share document"
      description="Invite authenticated collaborators by email or configure controlled link access."
      maxWidthClass="max-w-lg"
    >
      {loading ? (
        <div className="py-10 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : (
        <div className="space-y-5">
          {isOwner && (
            <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-2">
              <Input
                type="email"
                placeholder="collaborator@example.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                required
                className="flex-1"
              />
              <select
                aria-label="Collaborator role"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as PermissionRole)}
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                <option value="EDITOR">Editor</option>
                <option value="VIEWER">Viewer</option>
              </select>
              <Button type="submit" disabled={inviting}>
                {inviting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                Invite
              </Button>
            </form>
          )}

          {/* People with access */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              People with access
            </h3>
            <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/40">
              {owner && (
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={owner.name} color={owner.avatarColor} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{owner.name}</p>
                      <p className="text-xs text-slate-500 truncate">{owner.email}</p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full">
                    Owner
                  </span>
                </div>
              )}

              {permissions.map((perm) => (
                <div key={perm.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      name={perm.user?.name || perm.invitedEmail}
                      color={perm.user?.avatarColor || "#64748B"}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {perm.user?.name || perm.invitedEmail}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {perm.user ? perm.invitedEmail : "Pending registration"}
                      </p>
                    </div>
                  </div>

                  {isOwner ? (
                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label={`Role for ${perm.invitedEmail}`}
                        value={perm.role}
                        onChange={(e) =>
                          void handleRoleChange(perm.id, e.target.value as PermissionRole)
                        }
                        className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
                      >
                        <option value="EDITOR">Editor</option>
                        <option value="VIEWER">Viewer</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleRevoke(perm.id)}
                        title="Revoke access"
                        aria-label={`Revoke access for ${perm.invitedEmail}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs font-medium text-slate-600">{perm.role}</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Link sharing settings */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {linkAccess === "PRIVATE" ? (
                  <Lock className="h-4 w-4 text-slate-500" />
                ) : (
                  <Globe className="h-4 w-4 text-blue-600" />
                )}
                <div>
                  <p className="text-sm font-medium text-slate-900">Link access</p>
                  <p className="text-xs text-slate-500">
                    {linkAccess === "PRIVATE"
                      ? "Only invited collaborators can open"
                      : `Signed-in users with the link can ${
                          linkAccess === "EDITOR" ? "edit" : "view"
                        }`}
                  </p>
                </div>
              </div>

              {isOwner && (
                <select
                  aria-label="Link access level"
                  value={linkAccess}
                  onChange={(e) => void handleLinkAccessChange(e.target.value as LinkAccess)}
                  className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
                >
                  <option value="PRIVATE">Restricted</option>
                  <option value="VIEWER">Link: Viewer</option>
                  <option value="EDITOR">Link: Editor</option>
                </select>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Input readOnly value={getShareUrl()} className="h-9 text-xs bg-white font-mono" />
              <Button type="button" variant="outline" size="sm" onClick={() => void handleCopyLink()}>
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </Button>
              {isOwner && linkAccess !== "PRIVATE" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  title="Reset share link"
                  onClick={() => void handleRegenerateToken()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}
