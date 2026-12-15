import { prisma } from "../config/prisma";
import { AppError } from "../utils/errors";
import { assertCanEdit, resolveDocumentAccess } from "../utils/permissions";

export async function listVersions(
  documentId: string,
  userId: string,
  userEmail: string,
  shareToken?: string
) {
  await resolveDocumentAccess(documentId, userId, userEmail, shareToken);

  const versions = await prisma.documentVersion.findMany({
    where: { documentId },
    select: {
      id: true,
      documentId: true,
      label: true,
      title: true,
      contentMarkdown: true,
      createdAt: true,
      createdBy: {
        select: { id: true, name: true, email: true, avatar: true, avatarColor: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return versions;
}

export async function createVersion(
  documentId: string,
  userId: string,
  userEmail: string,
  input: {
    label?: string;
    title?: string;
    contentMarkdown?: string;
    shareToken?: string;
  }
) {
  const { document, effectiveRole } = await resolveDocumentAccess(
    documentId,
    userId,
    userEmail,
    input.shareToken
  );
  assertCanEdit(effectiveRole);

  const docState = await prisma.documentState.findUnique({
    where: { documentId },
    select: { yjsState: true },
  });

  const contentMarkdown = input.contentMarkdown ?? document.contentMarkdown;
  const title = input.title ?? document.title;

  if (input.contentMarkdown !== undefined) {
    await prisma.document.update({
      where: { id: documentId },
      data: {
        contentMarkdown,
        lastEditedById: userId,
      },
    });
  }

  const version = await prisma.documentVersion.create({
    data: {
      documentId,
      createdById: userId,
      label: input.label?.trim() || "Manual checkpoint",
      title,
      contentMarkdown,
      yjsState: docState?.yjsState ?? null,
    },
    select: {
      id: true,
      documentId: true,
      label: true,
      title: true,
      contentMarkdown: true,
      createdAt: true,
      createdBy: {
        select: { id: true, name: true, email: true, avatar: true, avatarColor: true },
      },
    },
  });

  return version;
}

export async function restoreVersion(
  documentId: string,
  versionId: string,
  userId: string,
  userEmail: string,
  shareToken?: string
) {
  const { effectiveRole } = await resolveDocumentAccess(documentId, userId, userEmail, shareToken);
  assertCanEdit(effectiveRole);

  const target = await prisma.documentVersion.findFirst({
    where: { id: versionId, documentId },
  });

  if (!target) {
    throw new AppError(404, "VERSION_NOT_FOUND", "Document version not found");
  }

  // Append a new restoration snapshot so historical versions remain intact
  const restoredSnapshot = await prisma.documentVersion.create({
    data: {
      documentId,
      createdById: userId,
      label: `Restored from ${new Date(target.createdAt).toLocaleString()}`,
      title: target.title,
      contentMarkdown: target.contentMarkdown,
      yjsState: target.yjsState,
    },
    select: {
      id: true,
      documentId: true,
      label: true,
      title: true,
      contentMarkdown: true,
      createdAt: true,
      createdBy: {
        select: { id: true, name: true, email: true, avatar: true, avatarColor: true },
      },
    },
  });

  await prisma.document.update({
    where: { id: documentId },
    data: {
      title: target.title,
      contentMarkdown: target.contentMarkdown,
      lastEditedById: userId,
    },
  });

  if (target.yjsState) {
    await prisma.documentState.upsert({
      where: { documentId },
      update: {
        yjsState: target.yjsState,
        stateVersion: { increment: 1 },
      },
      create: {
        documentId,
        yjsState: target.yjsState,
      },
    });
  }

  return {
    version: restoredSnapshot,
    restoredContentMarkdown: target.contentMarkdown,
    restoredTitle: target.title,
  };
}
