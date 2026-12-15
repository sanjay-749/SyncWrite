export type EffectiveRole = "OWNER" | "EDITOR" | "VIEWER";
export type LinkAccess = "PRIVATE" | "VIEWER" | "EDITOR";
export type PermissionRole = "VIEWER" | "EDITOR";

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
  avatarColor: string;
  createdAt: string;
  updatedAt: string;
  _count?: {
    ownedDocuments: number;
    permissions: number;
  };
}

export interface CollaboratorPermission {
  id: string;
  invitedEmail: string;
  role: PermissionRole;
  createdAt?: string;
  user: {
    id: string;
    name: string;
    email: string;
    avatar: string | null;
    avatarColor: string;
  } | null;
}

export interface DocumentItem {
  id: string;
  title: string;
  ownerId: string;
  owner: {
    id: string;
    name: string;
    email: string;
    avatar: string | null;
    avatarColor: string;
  };
  lastEditedBy: {
    id: string;
    name: string;
    email: string;
    avatar: string | null;
    avatarColor: string;
  } | null;
  isStarred: boolean;
  effectiveRole: EffectiveRole;
  linkAccess: LinkAccess;
  shareToken?: string;
  isTrashed: boolean;
  trashedAt: string | null;
  previewText: string;
  contentMarkdown: string;
  collaborators: CollaboratorPermission[];
  createdAt: string;
  updatedAt: string;
  hasBinaryState?: boolean;
  stateUpdatedAt?: string | null;
}

export interface DocumentVersion {
  id: string;
  documentId: string;
  label: string | null;
  title: string;
  contentMarkdown: string;
  createdAt: string;
  createdBy: {
    id: string;
    name: string;
    email: string;
    avatar: string | null;
    avatarColor: string;
  };
}

export interface ActiveCollaborator {
  clientId: number;
  userId: string;
  name: string;
  email?: string;
  color: string;
  isLocal?: boolean;
}

export type ConnectionStatus = "connecting" | "connected" | "reconnecting" | "offline";
export type SaveStatus = "idle" | "saving" | "saved" | "offline" | "error";
