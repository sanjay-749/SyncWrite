import crypto from "crypto";
import { LinkAccess, PermissionRole } from "@prisma/client";
import { prisma } from "../config/prisma";
import { AppError } from "../utils/errors";
import { assertIsOwner, resolveDocumentAccess } from "../utils/permissions";

export async function getPermissions(
  documentId: string,
  userId: string,
  userEmail: string,
  shareToken?: string
) {
  const { document, effectiveRole } = await resolveDocumentAccess(
    documentId,
    userId,
    userEmail,
    shareToken
  );

  return {
    owner: document.owner,
    linkAccess: document.linkAccess,
    shareToken: effectiveRole === "OWNER" ? document.shareToken : undefined,
    effectiveRole,
    permissions: document.permissions.map((p) => ({
      id: p.id,
      invitedEmail: p.invitedEmail,
      role: p.role,
      createdAt: p.createdAt,
      user: p.user,
    })),
  };
}

export async function shareDocument(
  documentId: string,
  userId: string,
  userEmail: string,
  input: {
    email?: string;
    role?: PermissionRole;
    linkAccess?: LinkAccess;
    regenerateToken?: boolean;
  }
) {
  const { document, effectiveRole } = await resolveDocumentAccess(documentId, userId, userEmail);
  assertIsOwner(effectiveRole);

  if (input.linkAccess !== undefined || input.regenerateToken) {
    const nextToken = input.regenerateToken
      ? crypto.randomBytes(16).toString("hex")
      : document.shareToken;

    await prisma.document.update({
      where: { id: documentId },
      data: {
        ...(input.linkAccess !== undefined ? { linkAccess: input.linkAccess } : {}),
        ...(input.regenerateToken ? { shareToken: nextToken } : {}),
      },
    });
  }

  if (input.email) {
    const normalizedEmail = input.email.trim().toLowerCase();
    if (normalizedEmail === document.owner.email.toLowerCase()) {
      throw new AppError(400, "CANNOT_INVITE_OWNER", "The document owner already has full access");
    }

    const invitedUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    await prisma.documentPermission.upsert({
      where: {
        documentId_invitedEmail: {
          documentId,
          invitedEmail: normalizedEmail,
        },
      },
      update: {
        role: input.role || "VIEWER",
        userId: invitedUser?.id ?? null,
      },
      create: {
        documentId,
        invitedEmail: normalizedEmail,
        userId: invitedUser?.id ?? null,
        role: input.role || "VIEWER",
      },
    });
  }

  return getPermissions(documentId, userId, userEmail);
}

export async function updatePermissionRole(
  documentId: string,
  permissionId: string,
  userId: string,
  userEmail: string,
  role: PermissionRole
) {
  const { effectiveRole } = await resolveDocumentAccess(documentId, userId, userEmail);
  assertIsOwner(effectiveRole);

  const existing = await prisma.documentPermission.findFirst({
    where: { id: permissionId, documentId },
  });
  if (!existing) {
    throw new AppError(404, "PERMISSION_NOT_FOUND", "Collaborator permission not found");
  }

  await prisma.documentPermission.update({
    where: { id: permissionId },
    data: { role },
  });

  return getPermissions(documentId, userId, userEmail);
}

export async function revokePermission(
  documentId: string,
  permissionId: string,
  userId: string,
  userEmail: string
) {
  const { effectiveRole } = await resolveDocumentAccess(documentId, userId, userEmail);
  assertIsOwner(effectiveRole);

  const existing = await prisma.documentPermission.findFirst({
    where: { id: permissionId, documentId },
  });
  if (!existing) {
    throw new AppError(404, "PERMISSION_NOT_FOUND", "Collaborator permission not found");
  }

  await prisma.documentPermission.delete({ where: { id: permissionId } });
  return getPermissions(documentId, userId, userEmail);
}
