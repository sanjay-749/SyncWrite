import { LinkAccess, Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { assertCanEdit, assertIsOwner, resolveDocumentAccess } from "../utils/permissions";
import { EffectiveRole } from "../types";

export interface ListDocumentsQuery {
  filter?: "all" | "owned" | "shared" | "starred" | "recent" | "trashed";
  search?: string;
  sort?: "updatedAt" | "createdAt" | "title";
  order?: "asc" | "desc";
}

function formatDocumentSummary(
  doc: {
    id: string;
    title: string;
    ownerId: string;
    lastEditedById: string | null;
    contentMarkdown: string;
    linkAccess: LinkAccess;
    shareToken: string;
    isTrashed: boolean;
    trashedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    owner: { id: string; name: string; email: string; avatar: string | null; avatarColor: string };
    lastEditedBy: {
      id: string;
      name: string;
      email: string;
      avatar: string | null;
      avatarColor: string;
    } | null;
    permissions: Array<{
      id: string;
      invitedEmail: string;
      role: "VIEWER" | "EDITOR";
      user: {
        id: string;
        name: string;
        email: string;
        avatar: string | null;
        avatarColor: string;
      } | null;
    }>;
    stars: Array<{ id: string }>;
  },
  effectiveRole: EffectiveRole
) {
  return {
    id: doc.id,
    title: doc.title,
    ownerId: doc.ownerId,
    owner: doc.owner,
    lastEditedBy: doc.lastEditedBy,
    isStarred: doc.stars.length > 0,
    effectiveRole,
    linkAccess: doc.linkAccess,
    shareToken: effectiveRole === "OWNER" ? doc.shareToken : undefined,
    isTrashed: doc.isTrashed,
    trashedAt: doc.trashedAt,
    previewText: doc.contentMarkdown.slice(0, 180),
    contentMarkdown: doc.contentMarkdown,
    collaborators: doc.permissions.map((p) => ({
      id: p.id,
      invitedEmail: p.invitedEmail,
      role: p.role,
      user: p.user,
    })),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function listDocuments(
  userId: string,
  userEmail: string,
  query: ListDocumentsQuery
) {
  const normalizedEmail = userEmail.toLowerCase();
  const filter = query.filter || "all";
  const sort = query.sort || "updatedAt";
  const order = query.order || (sort === "title" ? "asc" : "desc");

  const accessOr: Prisma.DocumentWhereInput[] = [
    { ownerId: userId },
    {
      permissions: {
        some: {
          OR: [{ userId }, { invitedEmail: normalizedEmail }],
        },
      },
    },
  ];

  let where: Prisma.DocumentWhereInput = {};

  if (filter === "trashed") {
    where = { ownerId: userId, isTrashed: true };
  } else if (filter === "owned") {
    where = { ownerId: userId, isTrashed: false };
  } else if (filter === "shared") {
    where = {
      isTrashed: false,
      ownerId: { not: userId },
      permissions: {
        some: {
          OR: [{ userId }, { invitedEmail: normalizedEmail }],
        },
      },
    };
  } else if (filter === "starred") {
    where = {
      isTrashed: false,
      OR: accessOr,
      stars: { some: { userId } },
    };
  } else {
    where = {
      isTrashed: false,
      OR: accessOr,
    };
  }

  if (query.search && query.search.trim()) {
    where = {
      AND: [
        where,
        {
          OR: [
            { title: { contains: query.search.trim(), mode: "insensitive" } },
            { contentMarkdown: { contains: query.search.trim(), mode: "insensitive" } },
          ],
        },
      ],
    };
  }

  const docs = await prisma.document.findMany({
    where,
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
      },
      stars: {
        where: { userId },
        select: { id: true },
      },
    },
    orderBy: { [sort]: order },
    take: filter === "recent" ? 12 : 100,
  });

  return docs.map((doc) => {
    let role: EffectiveRole = "VIEWER";
    if (doc.ownerId === userId) {
      role = "OWNER";
    } else {
      const perm = doc.permissions.find(
        (p) => p.userId === userId || p.invitedEmail.toLowerCase() === normalizedEmail
      );
      if (perm) role = perm.role;
    }
    return formatDocumentSummary(doc, role);
  });
}

export async function createDocument(
  userId: string,
  data: { title?: string; contentMarkdown?: string }
) {
  const title = (data.title || "Untitled Document").trim() || "Untitled Document";
  const contentMarkdown = data.contentMarkdown ?? "";

  const doc = await prisma.document.create({
    data: {
      title,
      ownerId: userId,
      lastEditedById: userId,
      contentMarkdown,
      versions: {
        create: {
          createdById: userId,
          label: "Initial version",
          title,
          contentMarkdown,
        },
      },
    },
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
      },
      stars: {
        where: { userId },
        select: { id: true },
      },
    },
  });

  return formatDocumentSummary(doc, "OWNER");
}

export async function getDocumentById(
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
    ...formatDocumentSummary(document, effectiveRole),
    hasBinaryState: Boolean(document.state),
    stateUpdatedAt: document.state?.updatedAt ?? null,
  };
}

export async function updateDocument(
  documentId: string,
  userId: string,
  userEmail: string,
  data: {
    title?: string;
    isStarred?: boolean;
    isTrashed?: boolean;
    linkAccess?: LinkAccess;
    contentMarkdown?: string;
    shareToken?: string;
  }
) {
  const { document, effectiveRole } = await resolveDocumentAccess(
    documentId,
    userId,
    userEmail,
    data.shareToken
  );

  if (data.isStarred !== undefined) {
    if (data.isStarred) {
      await prisma.documentStar.upsert({
        where: { documentId_userId: { documentId, userId } },
        update: {},
        create: { documentId, userId },
      });
    } else {
      await prisma.documentStar.deleteMany({ where: { documentId, userId } });
    }
  }

  const updateData: Prisma.DocumentUpdateInput = {};

  if (data.title !== undefined) {
    assertCanEdit(effectiveRole);
    updateData.title = data.title.trim() || "Untitled Document";
    updateData.lastEditedBy = { connect: { id: userId } };
  }

  if (data.contentMarkdown !== undefined) {
    assertCanEdit(effectiveRole);
    updateData.contentMarkdown = data.contentMarkdown;
    updateData.lastEditedBy = { connect: { id: userId } };
  }

  if (data.isTrashed !== undefined) {
    assertIsOwner(effectiveRole);
    updateData.isTrashed = data.isTrashed;
    updateData.trashedAt = data.isTrashed ? new Date() : null;
  }

  if (data.linkAccess !== undefined) {
    assertIsOwner(effectiveRole);
    updateData.linkAccess = data.linkAccess;
  }

  if (Object.keys(updateData).length > 0) {
    await prisma.document.update({
      where: { id: document.id },
      data: updateData,
    });
  }

  return getDocumentById(documentId, userId, userEmail, data.shareToken);
}

export async function deleteDocument(
  documentId: string,
  userId: string,
  userEmail: string,
  permanent = false
) {
  const { document, effectiveRole } = await resolveDocumentAccess(documentId, userId, userEmail);
  assertIsOwner(effectiveRole);

  if (permanent || document.isTrashed) {
    await prisma.document.delete({ where: { id: document.id } });
    return { deleted: true, permanent: true };
  }

  await prisma.document.update({
    where: { id: document.id },
    data: { isTrashed: true, trashedAt: new Date() },
  });

  return { deleted: true, permanent: false };
}
