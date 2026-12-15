import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { AppError } from "../utils/errors";
import { hashPassword, verifyPassword } from "../utils/password";
import { generateSessionToken, signWsTicket } from "../utils/jwt";
import { pickAvatarColor } from "../utils/colors";

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

function sanitizeUser(user: {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
  avatarColor: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatar: user.avatar,
    avatarColor: user.avatarColor,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

async function createSessionForUser(
  userId: string,
  meta?: { userAgent?: string; ipAddress?: string }
) {
  const { rawToken, tokenHash } = generateSessionToken();
  const expiresAt = new Date(Date.now() + env.sessionTtlDays * 24 * 60 * 60 * 1000);

  const session = await prisma.session.create({
    data: {
      tokenHash,
      userId,
      userAgent: meta?.userAgent?.slice(0, 255),
      ipAddress: meta?.ipAddress?.slice(0, 64),
      expiresAt,
    },
  });

  return { rawToken, session };
}

export async function registerUser(
  input: RegisterInput,
  meta?: { userAgent?: string; ipAddress?: string }
) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError(409, "EMAIL_EXISTS", "An account with this email already exists");
  }

  const passwordHash = await hashPassword(input.password);
  const avatarColor = pickAvatarColor(normalizedEmail);

  const user = await prisma.user.create({
    data: {
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
      avatarColor,
    },
  });

  // Link any pending invitations sent to this email before registration
  await prisma.documentPermission.updateMany({
    where: { invitedEmail: normalizedEmail, userId: null },
    data: { userId: user.id },
  });

  const { rawToken, session } = await createSessionForUser(user.id, meta);
  return { user: sanitizeUser(user), rawToken, sessionId: session.id };
}

export async function loginUser(
  input: LoginInput,
  meta?: { userAgent?: string; ipAddress?: string }
) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }

  const isValid = await verifyPassword(input.password, user.passwordHash);
  if (!isValid) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }

  await prisma.documentPermission.updateMany({
    where: { invitedEmail: normalizedEmail, userId: null },
    data: { userId: user.id },
  });

  const { rawToken, session } = await createSessionForUser(user.id, meta);
  return { user: sanitizeUser(user), rawToken, sessionId: session.id };
}

export async function logoutSession(sessionId?: string) {
  if (!sessionId) return;
  await prisma.session.delete({ where: { id: sessionId } }).catch(() => undefined);
}

export function issueWsToken(user: {
  id: string;
  email: string;
  name: string;
  avatarColor: string;
}, sessionId: string) {
  return signWsTicket({
    userId: user.id,
    email: user.email,
    name: user.name,
    avatarColor: user.avatarColor,
    sessionId,
  });
}
