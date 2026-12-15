import crypto from "crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

export function generateSessionToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(rawToken);
  return { rawToken, tokenHash };
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export interface WsTicketPayload {
  userId: string;
  email: string;
  name: string;
  avatarColor: string;
  sessionId: string;
}

export function signWsTicket(payload: WsTicketPayload): string {
  return jwt.sign(payload, env.wsTokenSecret, { expiresIn: "15m" });
}

export function verifyWsTicket(token: string): WsTicketPayload {
  return jwt.verify(token, env.wsTokenSecret) as WsTicketPayload;
}
