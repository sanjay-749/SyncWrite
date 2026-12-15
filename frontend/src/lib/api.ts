import {
  CollaboratorPermission,
  DocumentItem,
  DocumentVersion,
  LinkAccess,
  PermissionRole,
  User,
} from "@/types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const payload = await res.json().catch(() => null);

  if (!res.ok || !payload?.success) {
    throw new ApiError(
      res.status,
      payload?.error?.code || "REQUEST_FAILED",
      payload?.error?.message || `Request failed with status ${res.status}`
    );
  }

  return payload.data as T;
}

export const api = {
  auth: {
    register: (data: { name: string; email: string; password: string }) =>
      request<{ user: User }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    login: (data: { email: string; password: string }) =>
      request<{ user: User }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    logout: () =>
      request<{ message: string }>("/api/auth/logout", {
        method: "POST",
      }),
    me: () => request<{ user: User }>("/api/auth/me"),
    wsToken: () => request<{ token: string }>("/api/auth/ws-token"),
  },

  users: {
    me: () => request<{ user: User }>("/api/users/me"),
    updateMe: (data: {
      name?: string;
      avatarColor?: string;
      currentPassword?: string;
      newPassword?: string;
    }) =>
      request<{ user: User }>("/api/users/me", {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
  },

  documents: {
    list: (params?: {
      filter?: "all" | "owned" | "shared" | "starred" | "recent" | "trashed";
      search?: string;
      sort?: "updatedAt" | "createdAt" | "title";
      order?: "asc" | "desc";
    }) => {
      const qs = new URLSearchParams();
      if (params?.filter) qs.set("filter", params.filter);
      if (params?.search) qs.set("search", params.search);
      if (params?.sort) qs.set("sort", params.sort);
      if (params?.order) qs.set("order", params.order);
      const query = qs.toString() ? `?${qs.toString()}` : "";
      return request<{ documents: DocumentItem[] }>(`/api/documents${query}`);
    },
    create: (data: { title?: string; contentMarkdown?: string }) =>
      request<{ document: DocumentItem }>("/api/documents", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    get: (id: string, shareToken?: string) => {
      const query = shareToken ? `?share=${encodeURIComponent(shareToken)}` : "";
      return request<{ document: DocumentItem }>(`/api/documents/${id}${query}`);
    },
    update: (
      id: string,
      data: {
        title?: string;
        isStarred?: boolean;
        isTrashed?: boolean;
        linkAccess?: LinkAccess;
        contentMarkdown?: string;
        shareToken?: string;
      }
    ) =>
      request<{ document: DocumentItem }>(`/api/documents/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    delete: (id: string, permanent = false) =>
      request<{ deleted: boolean; permanent: boolean }>(
        `/api/documents/${id}${permanent ? "?permanent=true" : ""}`,
        { method: "DELETE" }
      ),
  },

  sharing: {
    getPermissions: (id: string, shareToken?: string) => {
      const query = shareToken ? `?share=${encodeURIComponent(shareToken)}` : "";
      return request<{
        owner: DocumentItem["owner"];
        linkAccess: LinkAccess;
        shareToken?: string;
        effectiveRole: DocumentItem["effectiveRole"];
        permissions: CollaboratorPermission[];
      }>(`/api/documents/${id}/permissions${query}`);
    },
    share: (
      id: string,
      data: {
        email?: string;
        role?: PermissionRole;
        linkAccess?: LinkAccess;
        regenerateToken?: boolean;
      }
    ) =>
      request<{
        owner: DocumentItem["owner"];
        linkAccess: LinkAccess;
        shareToken?: string;
        permissions: CollaboratorPermission[];
      }>(`/api/documents/${id}/share`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    updateRole: (id: string, permissionId: string, role: PermissionRole) =>
      request<{ permissions: CollaboratorPermission[] }>(
        `/api/documents/${id}/permissions/${permissionId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ role }),
        }
      ),
    revoke: (id: string, permissionId: string) =>
      request<{ permissions: CollaboratorPermission[] }>(
        `/api/documents/${id}/share/${permissionId}`,
        { method: "DELETE" }
      ),
  },

  versions: {
    list: (id: string, shareToken?: string) => {
      const query = shareToken ? `?share=${encodeURIComponent(shareToken)}` : "";
      return request<{ versions: DocumentVersion[] }>(`/api/documents/${id}/versions${query}`);
    },
    create: (
      id: string,
      data: { label?: string; title?: string; contentMarkdown?: string; shareToken?: string }
    ) =>
      request<{ version: DocumentVersion }>(`/api/documents/${id}/versions`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    restore: (id: string, versionId: string, shareToken?: string) =>
      request<{
        version: DocumentVersion;
        restoredContentMarkdown: string;
        restoredTitle: string;
      }>(`/api/documents/${id}/versions/${versionId}/restore`, {
        method: "POST",
        body: JSON.stringify({ shareToken }),
      }),
  },
};
