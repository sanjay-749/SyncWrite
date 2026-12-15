import http from "http";
import { WebSocketServer, WebSocket } from "ws";
import { authenticateUpgrade, CollabAuthContext } from "./auth";
import { env } from "./config/env";
import { prisma } from "./config/prisma";
import { RoomManager } from "./roomManager";

export function createCollabServer() {
  const roomManager = new RoomManager();

  const httpServer = http.createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          status: "healthy",
          service: "syncwrite-collaboration-server",
          activeRooms: roomManager.getActiveRoomCount(),
          activeConnections: roomManager.getTotalConnectionCount(),
          timestamp: new Date().toISOString(),
        })
      );
      return;
    }

    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("SyncWrite Yjs WebSocket Collaboration Server");
  });

  const wss = new WebSocketServer({ noServer: true });

  httpServer.on("upgrade", async (req, socket, head) => {
    try {
      const result = await authenticateUpgrade(req);
      if (!result.ok) {
        socket.write(`HTTP/1.1 ${result.status} ${result.reason}\r\nConnection: close\r\n\r\n`);
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws: WebSocket) => {
        wss.emit("connection", ws, result.context);
      });
    } catch (err) {
      console.error("[Collab] Upgrade error:", err);
      socket.write("HTTP/1.1 500 Internal Server Error\r\nConnection: close\r\n\r\n");
      socket.destroy();
    }
  });

  wss.on("connection", (ws: WebSocket, context: CollabAuthContext) => {
    roomManager.handleConnection(ws, context);
  });

  return { httpServer, wss, roomManager };
}

if (require.main === module) {
  const { httpServer, roomManager } = createCollabServer();

  httpServer.listen(env.port, () => {
    console.log(`[SyncWrite Collab] WebSocket server running on ws://localhost:${env.port}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[SyncWrite Collab] Received ${signal}, flushing rooms...`);
    await roomManager.shutdown();
    httpServer.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}
