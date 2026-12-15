import { NextFunction, Response } from "express";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { AuthenticatedRequest } from "../types";
import { AppError } from "../utils/errors";
import { hashSessionToken } from "../utils/jwt";

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
) {
  try {
    const rawToken = req.cookies?.[env.cookieName] as string | undefined;
    if (!rawToken) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    const tokenHash = hashSessionToken(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatar: true,
            avatarColor: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!session || session.expiresAt <= new Date()) {
      if (session) {
        await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
      }
      throw new AppError(401, "SESSION_EXPIRED", "Your session has expired. Please sign in again.");
    }

    req.user = session.user;
    req.sessionId = session.id;
    next();
  } catch (err) {
    next(err);
  }
}
