import { prisma } from "../config/prisma";
import { EffectiveRole } from "../types";
import { AppError } from "./errors";

export async function resolveDocumentAccess(
  documentId: string,
  userId: string,
  userEmail: string,
  shareToken?: string
) {
  const normalizedEmail = userEmail.toLowerCase();

  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      owner: {
        select: { id: true, name: true, email: true, avatar: true, avatarColor: true },
      },
      lastEditedBy: {
        select: { id: true, name: true, email: true, avatar: true, avatarColor: true },
      },
      permissions: {
        include: {
          user: {
            select: { id: true, name: true, email: true, avatar: true, avatarColor: true },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      stars: {
        where: { userId },
        select: { id: true },
      },
      state: {
        select: { updatedAt: true, stateVersion: true },
      },
    },
  });

  if (!doc) {
    throw new AppError(404, "DOCUMENT_NOT_FOUND", "Document not found");
  }

  let effectiveRole: EffectiveRole | null = null;

  if (doc.ownerId === userId) {
    effectiveRole = "OWNER";
  } else if (doc.isTrashed) {
    throw new AppError(404, "DOCUMENT_NOT_FOUND", "Document not found");
  } else {
    const directPerm = doc.permissions.find(
      (p) => p.userId === userId || p.invitedEmail.toLowerCase() === normalizedEmail
    );

    if (directPerm) {
      effectiveRole = directPerm.role;
    } else if (
      shareToken &&
      shareToken === doc.shareToken &&
      doc.linkAccess !== "PRIVATE"
    ) {
      effectiveRole = doc.linkAccess;
    }
  }

  if (!effectiveRole) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to access this document");
  }

  return { document: doc, effectiveRole };
}

export function assertCanEdit(role: EffectiveRole) {
  if (role !== "OWNER" && role !== "EDITOR") {
    throw new AppError(403, "READ_ONLY", "Viewers do not have edit permissions on this document");
  }
}

export function assertIsOwner(role: EffectiveRole) {
  if (role !== "OWNER") {
    throw new AppError(403, "OWNER_REQUIRED", "Only the document owner can perform this action");
  }
}
