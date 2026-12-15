import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { WebSocket } from "ws";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { CollabAuthContext } from "./auth";
import { loadDocumentState, saveDocumentState } from "./persistence";

export const MESSAGE_SYNC = 0;
export const MESSAGE_AWARENESS = 1;
export const MESSAGE_SAVE_ACK = 3;

const DEBOUNCE_MS = 1200;
const MAX_WAIT_MS = 5000;
const HEARTBEAT_INTERVAL_MS = 20000;

interface ConnectionMeta {
  auth: CollabAuthContext;
  controlledIds: Set<number>;
  isAlive: boolean;
}

interface Room {
  documentId: string;
  ydoc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  conns: Map<WebSocket, ConnectionMeta>;
  ready: Promise<void>;
  debounceTimer: NodeJS.Timeout | null;
  maxWaitTimer: NodeJS.Timeout | null;
  lastEditorUserId?: string;
  dirty: boolean;
  isSaving: boolean;
  destroyed: boolean;
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private heartbeatInterval: NodeJS.Timeout;

  constructor() {
    this.heartbeatInterval = setInterval(() => {
      this.sweepStaleConnections();
    }, HEARTBEAT_INTERVAL_MS);
  }

  public getActiveRoomCount(): number {
    return this.rooms.size;
  }

  public getTotalConnectionCount(): number {
    let total = 0;
    for (const room of this.rooms.values()) {
      total += room.conns.size;
    }
    return total;
  }

  private getOrCreateRoom(documentId: string): Room {
    const existing = this.rooms.get(documentId);
    if (existing && !existing.destroyed) {
      return existing;
    }

    const ydoc = new Y.Doc();
    const awareness = new awarenessProtocol.Awareness(ydoc);
    awareness.setLocalState(null);

    const room: Room = {
      documentId,
      ydoc,
      awareness,
      conns: new Map(),
      ready: loadDocumentState(documentId, ydoc),
      debounceTimer: null,
      maxWaitTimer: null,
      dirty: false,
      isSaving: false,
      destroyed: false,
    };

    ydoc.on("update", (update: Uint8Array, origin: unknown) => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.writeUpdate(encoder, update);
      const payload = encoding.toUint8Array(encoder);

      for (const [conn] of room.conns) {
        if (conn !== origin && conn.readyState === WebSocket.OPEN) {
          conn.send(payload);
        }
      }

      if (origin && origin instanceof WebSocket) {
        const meta = room.conns.get(origin);
        if (meta) {
          room.lastEditorUserId = meta.auth.userId;
        }
        this.schedulePersistence(room);
      }
    });

    awareness.on(
      "update",
      (
        { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
        origin: unknown
      ) => {
        const changedClients = added.concat(updated, removed);
        if (origin && origin instanceof WebSocket) {
          const meta = room.conns.get(origin);
          if (meta) {
            for (const id of added) meta.controlledIds.add(id);
            for (const id of removed) meta.controlledIds.delete(id);
          }
        }

        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
        encoding.writeVarUint8Array(
          encoder,
          awarenessProtocol.encodeAwarenessUpdate(awareness, changedClients)
        );
        const payload = encoding.toUint8Array(encoder);

        for (const [conn] of room.conns) {
          if (conn.readyState === WebSocket.OPEN) {
            conn.send(payload);
          }
        }
      }
    );

    this.rooms.set(documentId, room);
    return room;
  }

  private broadcastSaveStatus(
    room: Room,
    status: "saving" | "saved" | "error",
    updatedAt?: Date
  ) {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SAVE_ACK);
    encoding.writeVarString(
      encoder,
      JSON.stringify({
        status,
        updatedAt: updatedAt ? updatedAt.toISOString() : undefined,
      })
    );
    const payload = encoding.toUint8Array(encoder);

    for (const [conn, meta] of room.conns) {
      if (meta.auth.supportsSaveAck && conn.readyState === WebSocket.OPEN) {
        conn.send(payload);
      }
    }
  }

  private schedulePersistence(room: Room) {
    room.dirty = true;
    this.broadcastSaveStatus(room, "saving");

    if (room.debounceTimer) {
      clearTimeout(room.debounceTimer);
    }

    room.debounceTimer = setTimeout(() => {
      void this.flushRoom(room);
    }, DEBOUNCE_MS);

    if (!room.maxWaitTimer) {
      room.maxWaitTimer = setTimeout(() => {
        void this.flushRoom(room);
      }, MAX_WAIT_MS);
    }
  }

  private async flushRoom(room: Room) {
    if (room.debounceTimer) {
      clearTimeout(room.debounceTimer);
      room.debounceTimer = null;
    }
    if (room.maxWaitTimer) {
      clearTimeout(room.maxWaitTimer);
      room.maxWaitTimer = null;
    }

    if (!room.dirty || room.isSaving) return;

    room.isSaving = true;
    room.dirty = false;

    try {
      const savedAt = await saveDocumentState(
        room.documentId,
        room.ydoc,
        room.lastEditorUserId
      );
      this.broadcastSaveStatus(room, "saved", savedAt);
    } catch (err) {
      console.error(`[Collab] Failed to persist document ${room.documentId}:`, err);
      room.dirty = true;
      this.broadcastSaveStatus(room, "error");
    } finally {
      room.isSaving = false;
      if (room.dirty && !room.destroyed) {
        this.schedulePersistence(room);
      }
    }
  }

  public handleConnection(ws: WebSocket, auth: CollabAuthContext) {
    const room = this.getOrCreateRoom(auth.documentId);
    const meta: ConnectionMeta = {
      auth,
      controlledIds: new Set<number>(),
      isAlive: true,
    };
    room.conns.set(ws, meta);

    ws.on("pong", () => {
      meta.isAlive = true;
    });

    const pendingMessages: Uint8Array[] = [];
    let isReady = false;

    const processIncomingMessage = (data: Uint8Array) => {
      try {
        const decoder = decoding.createDecoder(data);
        const messageType = decoding.readVarUint(decoder);

        if (messageType === MESSAGE_SYNC) {
          // Peek at the sync sub-type so VIEWER clients cannot inject CRDT edits
          const peekDecoder = decoding.createDecoder(data);
          decoding.readVarUint(peekDecoder);
          const syncSubtype = decoding.readVarUint(peekDecoder);

          if (
            meta.auth.role === "VIEWER" &&
            (syncSubtype === syncProtocol.messageYjsSyncStep2 ||
              syncSubtype === syncProtocol.messageYjsUpdate)
          ) {
            return;
          }

          const encoder = encoding.createEncoder();
          encoding.writeVarUint(encoder, MESSAGE_SYNC);
          syncProtocol.readSyncMessage(decoder, encoder, room.ydoc, ws);
          if (encoding.length(encoder) > 1 && ws.readyState === WebSocket.OPEN) {
            ws.send(encoding.toUint8Array(encoder));
          }
        } else if (messageType === MESSAGE_AWARENESS) {
          awarenessProtocol.applyAwarenessUpdate(
            room.awareness,
            decoding.readVarUint8Array(decoder),
            ws
          );
        }
      } catch (err) {
        console.error(`[Collab] Error processing message for doc ${auth.documentId}:`, err);
      }
    };

    ws.on("message", (raw: Buffer | ArrayBuffer | Buffer[]) => {
      const uint8 =
        raw instanceof ArrayBuffer
          ? new Uint8Array(raw)
          : Array.isArray(raw)
          ? new Uint8Array(Buffer.concat(raw))
          : new Uint8Array(raw);

      if (!isReady) {
        pendingMessages.push(uint8);
        return;
      }
      processIncomingMessage(uint8);
    });

    ws.on("close", () => {
      void this.handleDisconnect(room, ws);
    });

    ws.on("error", () => {
      void this.handleDisconnect(room, ws);
    });

    room.ready
      .then(() => {
        if (ws.readyState !== WebSocket.OPEN) return;

        isReady = true;

        // Send initial SyncStep1 to client
        const syncEncoder = encoding.createEncoder();
        encoding.writeVarUint(syncEncoder, MESSAGE_SYNC);
        syncProtocol.writeSyncStep1(syncEncoder, room.ydoc);
        ws.send(encoding.toUint8Array(syncEncoder));

        // Send existing awareness states
        const awarenessStates = room.awareness.getStates();
        if (awarenessStates.size > 0) {
          const awarenessEncoder = encoding.createEncoder();
          encoding.writeVarUint(awarenessEncoder, MESSAGE_AWARENESS);
          encoding.writeVarUint8Array(
            awarenessEncoder,
            awarenessProtocol.encodeAwarenessUpdate(
              room.awareness,
              Array.from(awarenessStates.keys())
            )
          );
          ws.send(encoding.toUint8Array(awarenessEncoder));
        }

        // Flush messages buffered while PostgreSQL state was loading
        while (pendingMessages.length > 0) {
          const msg = pendingMessages.shift();
          if (msg) processIncomingMessage(msg);
        }
      })
      .catch((err) => {
        console.error(`[Collab] Failed loading doc ${auth.documentId}:`, err);
        ws.close(1011, "Failed to load document state");
      });
  }

  private async handleDisconnect(room: Room, ws: WebSocket) {
    const meta = room.conns.get(ws);
    if (!meta) return;

    room.conns.delete(ws);

    if (meta.controlledIds.size > 0) {
      awarenessProtocol.removeAwarenessStates(
        room.awareness,
        Array.from(meta.controlledIds),
        null
      );
    }

    if (room.conns.size === 0) {
      await this.flushRoom(room);
      if (room.conns.size === 0) {
        room.destroyed = true;
        room.awareness.destroy();
        room.ydoc.destroy();
        this.rooms.delete(room.documentId);
      }
    }
  }

  private sweepStaleConnections() {
    for (const room of this.rooms.values()) {
      for (const [ws, meta] of room.conns) {
        if (!meta.isAlive) {
          ws.terminate();
          continue;
        }
        meta.isAlive = false;
        if (ws.readyState === WebSocket.OPEN) {
          ws.ping();
        }
      }
    }
  }

  public async shutdown() {
    clearInterval(this.heartbeatInterval);
    const flushes: Promise<void>[] = [];
    for (const room of this.rooms.values()) {
      flushes.push(this.flushRoom(room));
      for (const [ws] of room.conns) {
        ws.close(1001, "Server shutting down");
      }
    }
    await Promise.allSettled(flushes);
  }
}
