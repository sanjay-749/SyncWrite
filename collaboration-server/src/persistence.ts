import * as Y from "yjs";
import { prisma } from "./config/prisma";

export async function loadDocumentState(documentId: string, ydoc: Y.Doc): Promise<void> {
  const stateRow = await prisma.documentState.findUnique({
    where: { documentId },
    select: { yjsState: true },
  });

  if (stateRow && stateRow.yjsState.length > 0) {
    Y.applyUpdate(ydoc, new Uint8Array(stateRow.yjsState));
  }
}

export async function saveDocumentState(
  documentId: string,
  ydoc: Y.Doc,
  lastEditedById?: string
): Promise<Date> {
  const encoded = Buffer.from(Y.encodeStateAsUpdate(ydoc));
  const now = new Date();

  await prisma.$transaction([
    prisma.documentState.upsert({
      where: { documentId },
      update: {
        yjsState: encoded,
        stateVersion: { increment: 1 },
      },
      create: {
        documentId,
        yjsState: encoded,
        stateVersion: 1,
      },
    }),
    prisma.document.update({
      where: { id: documentId },
      data: {
        updatedAt: now,
        ...(lastEditedById ? { lastEditedById } : {}),
      },
    }),
  ]);

  return now;
}
