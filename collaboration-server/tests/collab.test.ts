import { afterAll, beforeAll, describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { WebSocket } from "ws";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { createCollabServer } from "../src/server";

function connectYjsClient(url: string, ydoc: Y.Doc) {
  const ws = new WebSocket(url);
  const awareness = new awarenessProtocol.Awareness(ydoc);
  let synced = false;
  let onSyncedResolve: (() => void) | null = null;
  const syncedPromise = new Promise<void>((resolve) => {
    onSyncedResolve = resolve;
  });

  const onDocUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === "remote" || ws.readyState !== WebSocket.OPEN) return;
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, 0);
    syncProtocol.writeUpdate(encoder, update);
    ws.send(encoding.toUint8Array(encoder));
  };
  ydoc.on("update", onDocUpdate);

  const onAwarenessUpdate = ({
    added,
    updated,
    removed,
  }: {
    added: number[];
    updated: number[];
    removed: number[];
  }) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, 1);
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(awareness, added.concat(updated, removed))
    );
    ws.send(encoding.toUint8Array(encoder));
  };
  awareness.on("update", onAwarenessUpdate);

  ws.on("open", () => {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, 0);
    syncProtocol.writeSyncStep1(encoder, ydoc);
    ws.send(encoding.toUint8Array(encoder));
  });

  ws.on("message", (raw: Buffer) => {
    const decoder = decoding.createDecoder(new Uint8Array(raw));
    const messageType = decoding.readVarUint(decoder);
    if (messageType === 0) {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 0);
      const syncType = syncProtocol.readSyncMessage(decoder, encoder, ydoc, "remote");
      if (encoding.length(encoder) > 1 && ws.readyState === WebSocket.OPEN) {
        ws.send(encoding.toUint8Array(encoder));
      }
      if ((syncType === 1 || syncType === 0) && !synced) {
        synced = true;
        onSyncedResolve?.();
      }
    } else if (messageType === 1) {
      awarenessProtocol.applyAwarenessUpdate(
        awareness,
        decoding.readVarUint8Array(decoder),
        "remote"
      );
    }
  });

  return {
    ws,
    awareness,
    synced: syncedPromise,
    destroy: () => {
      ydoc.off("update", onDocUpdate);
      awareness.off("update", onAwarenessUpdate);
      awareness.destroy();
      ws.close();
    },
  };
}

describe("SyncWrite Yjs WebSocket Collaboration Server", () => {
  const testPrefix = `collab_${Date.now()}`;
  let port = 0;
  let closeServer: () => Promise<void>;

  let aliceId = "";
  let bobId = "";
  let viewerId = "";
  let outsiderId = "";
  let aliceToken = "";
  let bobToken = "";
  let viewerToken = "";
  let outsiderToken = "";
  let docId = "";

  beforeAll(async () => {
    await prisma.$connect();

    const dummyHash = "$2a$10$dummyhashforcollaborationtests12345678901234567890";
    const [alice, bob, viewer, outsider] = await Promise.all([
      prisma.user.create({
        data: { name: "Alice Collab", email: `${testPrefix}_a@example.com`, passwordHash: dummyHash },
      }),
      prisma.user.create({
        data: { name: "Bob Collab", email: `${testPrefix}_b@example.com`, passwordHash: dummyHash },
      }),
      prisma.user.create({
        data: { name: "Viewer Collab", email: `${testPrefix}_v@example.com`, passwordHash: dummyHash },
      }),
      prisma.user.create({
        data: { name: "Outsider Collab", email: `${testPrefix}_o@example.com`, passwordHash: dummyHash },
      }),
    ]);

    aliceId = alice.id;
    bobId = bob.id;
    viewerId = viewer.id;
    outsiderId = outsider.id;

    const expiresAt = new Date(Date.now() + 3600_000);
    const [sA, sB, sV, sO] = await Promise.all([
      prisma.session.create({ data: { tokenHash: `${testPrefix}_sA`, userId: aliceId, expiresAt } }),
      prisma.session.create({ data: { tokenHash: `${testPrefix}_sB`, userId: bobId, expiresAt } }),
      prisma.session.create({ data: { tokenHash: `${testPrefix}_sV`, userId: viewerId, expiresAt } }),
      prisma.session.create({ data: { tokenHash: `${testPrefix}_sO`, userId: outsiderId, expiresAt } }),
    ]);

    aliceToken = jwt.sign(
      { userId: aliceId, email: alice.email, name: alice.name, avatarColor: alice.avatarColor, sessionId: sA.id },
      env.wsTokenSecret
    );
    bobToken = jwt.sign(
      { userId: bobId, email: bob.email, name: bob.name, avatarColor: bob.avatarColor, sessionId: sB.id },
      env.wsTokenSecret
    );
    viewerToken = jwt.sign(
      { userId: viewerId, email: viewer.email, name: viewer.name, avatarColor: viewer.avatarColor, sessionId: sV.id },
      env.wsTokenSecret
    );
    outsiderToken = jwt.sign(
      { userId: outsiderId, email: outsider.email, name: outsider.name, avatarColor: outsider.avatarColor, sessionId: sO.id },
      env.wsTokenSecret
    );

    const doc = await prisma.document.create({
      data: {
        title: "Collab Test Doc",
        ownerId: aliceId,
        permissions: {
          create: [
            { userId: bobId, invitedEmail: bob.email, role: "EDITOR" },
            { userId: viewerId, invitedEmail: viewer.email, role: "VIEWER" },
          ],
        },
      },
    });
    docId = doc.id;

    const { httpServer, roomManager } = createCollabServer();
    await new Promise<void>((resolve) => {
      httpServer.listen(0, () => {
        const addr = httpServer.address();
        port = typeof addr === "object" && addr ? addr.port : 1235;
        resolve();
      });
    });

    closeServer = async () => {
      await roomManager.shutdown();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    };
  });

  afterAll(async () => {
    if (closeServer) await closeServer();
    await prisma.document.deleteMany({ where: { id: docId } });
    await prisma.user.deleteMany({
      where: { id: { in: [aliceId, bobId, viewerId, outsiderId] } },
    });
    await prisma.$disconnect();
  });

  it("rejects unauthorized WebSocket upgrade attempts", async () => {
    await expect(
      new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`ws://localhost:${port}/${docId}?token=${outsiderToken}`);
        ws.on("open", () => {
          ws.close();
          resolve();
        });
        ws.on("error", (err) => reject(err));
      })
    ).rejects.toThrow();
  });

  it("converges concurrent Yjs updates across two clients, syncs awareness, and persists to PostgreSQL", async () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();

    const clientA = connectYjsClient(`ws://localhost:${port}/${docId}?token=${aliceToken}`, docA);
    const clientB = connectYjsClient(`ws://localhost:${port}/${docId}?token=${bobToken}`, docB);

    await Promise.all([clientA.synced, clientB.synced]);

    clientA.awareness.setLocalStateField("user", { name: "Alice Collab", color: "#2563EB" });
    clientB.awareness.setLocalStateField("user", { name: "Bob Collab", color: "#059669" });

    docA.getText("content").insert(0, "Hello ");
    await new Promise((r) => setTimeout(r, 120));
    docB.getText("content").insert(docB.getText("content").length, "SyncWrite!");

    await new Promise((r) => setTimeout(r, 250));

    expect(docA.getText("content").toString()).toBe("Hello SyncWrite!");
    expect(docB.getText("content").toString()).toBe("Hello SyncWrite!");
    expect(clientA.awareness.getStates().size).toBe(2);

    clientA.destroy();
    clientB.destroy();
    docA.destroy();
    docB.destroy();

    await new Promise((r) => setTimeout(r, 400));

    const persisted = await prisma.documentState.findUnique({ where: { documentId: docId } });
    expect(persisted).not.toBeNull();
    expect(persisted!.yjsState.length).toBeGreaterThan(0);

    // Reconnect a new client and verify persisted state restores
    const docC = new Y.Doc();
    const clientC = connectYjsClient(`ws://localhost:${port}/${docId}?token=${aliceToken}`, docC);
    await clientC.synced;
    await new Promise((r) => setTimeout(r, 100));
    expect(docC.getText("content").toString()).toBe("Hello SyncWrite!");

    clientC.destroy();
    docC.destroy();
  });

  it("prevents VIEWER clients from mutating Yjs document state on the server", async () => {
    const docViewer = new Y.Doc();
    const clientViewer = connectYjsClient(
      `ws://localhost:${port}/${docId}?token=${viewerToken}`,
      docViewer
    );
    await clientViewer.synced;
    await new Promise((r) => setTimeout(r, 100));

    docViewer.getText("content").insert(0, "UNAUTHORIZED ");
    await new Promise((r) => setTimeout(r, 250));

    clientViewer.destroy();
    docViewer.destroy();

    const docCheck = new Y.Doc();
    const clientCheck = connectYjsClient(
      `ws://localhost:${port}/${docId}?token=${aliceToken}`,
      docCheck
    );
    await clientCheck.synced;
    await new Promise((r) => setTimeout(r, 100));
    expect(docCheck.getText("content").toString()).toBe("Hello SyncWrite!");

    clientCheck.destroy();
    docCheck.destroy();
  });
});
