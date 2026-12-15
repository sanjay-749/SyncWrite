"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Save, Shield } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { api, ApiError } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";

const COLOR_OPTIONS = [
  "#2563EB",
  "#DC2626",
  "#059669",
  "#D97706",
  "#7C3AED",
  "#DB2777",
  "#0891B2",
  "#4F46E5",
];

export default function SettingsPage() {
  const { user, setUser } = useAuthStore();
  const [name, setName] = useState(user?.name || "");
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || "#2563EB");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [stats, setStats] = useState<{ ownedDocuments: number; permissions: number } | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setAvatarColor(user.avatarColor);
    }
    api.users
      .me()
      .then(({ user: full }) => {
        if (full._count) setStats(full._count);
      })
      .catch(() => undefined);
  }, [user]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const { user: updated } = await api.users.updateMe({
        name: name.trim(),
        avatarColor,
      });
      setUser(updated);
      toast("Profile updated", "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to update profile", "error");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast("New password must be at least 8 characters", "error");
      return;
    }
    setSavingPassword(true);
    try {
      await api.users.updateMe({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      toast("Password updated successfully", "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to change password", "error");
    } finally {
      setSavingPassword(false);
    }
  }

  if (!user) return null;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Profile & Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your collaborator identity, cursor color, and account security.
        </p>
      </div>

      {/* Overview Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={name || user.name} color={avatarColor} size="lg" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">{user.name}</h2>
            <p className="text-sm text-slate-500">{user.email}</p>
            <p className="mt-1 text-xs text-slate-400">
              Member since {new Date(user.createdAt).toLocaleDateString()}
            </p>
          </div>
        </div>
        {stats && (
          <div className="flex gap-6 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100 text-center">
            <div>
              <div className="text-lg font-bold text-slate-900">{stats.ownedDocuments}</div>
              <div className="text-xs text-slate-500">Owned Docs</div>
            </div>
            <div>
              <div className="text-lg font-bold text-slate-900">{stats.permissions}</div>
              <div className="text-xs text-slate-500">Shared Access</div>
            </div>
          </div>
        )}
      </div>

      {/* Profile Form */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5"
      >
        <h3 className="text-base font-semibold text-slate-900">Collaborator Identity</h3>

        <div>
          <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700 mb-1.5">
            Display name
          </label>
          <Input
            id="profile-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
          />
        </div>

        <div>
          <span className="block text-sm font-medium text-slate-700 mb-2">
            Cursor & Avatar Color
          </span>
          <div className="flex flex-wrap gap-2.5">
            {COLOR_OPTIONS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setAvatarColor(hex)}
                aria-label={`Select color ${hex}`}
                style={{ backgroundColor: hex }}
                className="h-8 w-8 rounded-full flex items-center justify-center text-white ring-offset-2 transition focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {avatarColor === hex && <Check className="h-4 w-4" />}
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={savingProfile}>
            {savingProfile ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save Profile
          </Button>
        </div>
      </form>

      {/* Password Form */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-blue-600" />
          <h3 className="text-base font-semibold text-slate-900">Security</h3>
        </div>

        <div>
          <label htmlFor="current-pw" className="block text-sm font-medium text-slate-700 mb-1.5">
            Current password
          </label>
          <Input
            id="current-pw"
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="new-pw" className="block text-sm font-medium text-slate-700 mb-1.5">
            New password
          </label>
          <Input
            id="new-pw"
            type="password"
            required
            minLength={8}
            placeholder="Minimum 8 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="outline" disabled={savingPassword}>
            {savingPassword && <Loader2 className="h-4 w-4 animate-spin" />}
            Update Password
          </Button>
        </div>
      </form>
    </div>
  );
}
