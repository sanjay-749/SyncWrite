import crypto from "crypto";
import { IncomingMessage } from "http";
import jwt from "jsonwebtoken";
import { env } from "./config/env";
import { prisma } from "./config/prisma";

export type EffectiveRole = "OWNER" | "EDITOR" | "VIEWER";

export interface CollabAuthContext {
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  documentId: string;
  role: EffectiveRole;
  supportsSaveAck: boolean;
}

interface WsTicketPayload {
  userId: string;
  email: string;
  name: string;
  avatarColor: string;
  sessionId: string;
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;

  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = decodeURIComponent(part.slice(0, idx).trim());
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

export async function authenticateUpgrade(
  req: IncomingMessage
): Promise<{ ok: true; context: CollabAuthContext } | { ok: false; status: number; reason: string }> {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const documentId = url.pathname.replace(/^\/+/, "").split("/")[0];

  if (!documentId || !/^[a-zA-Z0-9_-]{8,64}$/.test(documentId)) {
    return { ok: false, status: 400, reason: "Invalid document identifier" };
  }

  const tokenParam = url.searchParams.get("token");
  const shareParam = url.searchParams.get("share") || undefined;
  const supportsSaveAck = url.searchParams.get("capabilities") === "save-ack";

  let user: {
    id: string;
    name: string;
    email: string;
    avatarColor: string;
  } | null = null;

  if (tokenParam) {
    try {
      const decoded = jwt.verify(tokenParam, env.wsTokenSecret) as WsTicketPayload;
      const session = await prisma.session.findUnique({
        where: { id: decoded.sessionId },
        include: {
          user: {
            select: { id: true, name: true, email: true, avatarColor: true },
          },
        },
      });
      if (!session || session.expiresAt <= new Date() || session.userId !== decoded.userId) {
        return { ok: false, status: 401, reason: "Session expired" };
      }
      user = session.user;
    } catch {
      return { ok: false, status: 401, reason: "Invalid collaboration token" };
    }
  } else {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[env.cookieName];
    if (!rawToken) {
      return { ok: false, status: 401, reason: "Authentication required" };
    }

    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: { id: true, name: true, email: true, avatarColor: true },
        },
      },
    });
    if (!session || session.expiresAt <= new Date()) {
      return { ok: false, status: 401, reason: "Session expired" };
    }
    user = session.user;
  }

  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      permissions: true,
    },
  });

  if (!doc) {
    return { ok: false, status: 404, reason: "Document not found" };
  }

  if (doc.isTrashed && doc.ownerId !== user.id) {
    return { ok: false, status: 404, reason: "Document not found" };
  }

  let role: EffectiveRole | null = null;
  const normalizedEmail = user.email.toLowerCase();

  if (doc.ownerId === user.id) {
    role = "OWNER";
  } else {
    const perm = doc.permissions.find(
      (p) => p.userId === user.id || p.invitedEmail.toLowerCase() === normalizedEmail
    );
    if (perm) {
      role = perm.role;
    } else if (shareParam && shareParam === doc.shareToken && doc.linkAccess !== "PRIVATE") {
      role = doc.linkAccess;
    }
  }

  if (!role) {
    return { ok: false, status: 403, reason: "Access denied" };
  }

  return {
    ok: true,
    context: {
      userId: user.id,
      name: user.name,
      email: user.email,
      avatarColor: user.avatarColor,
      documentId,
      role,
      supportsSaveAck,
    },
  };
}
