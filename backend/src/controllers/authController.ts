import { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import * as authService from "../services/authService";
import { AuthenticatedRequest } from "../types";

function setSessionCookie(res: Response, rawToken: string) {
  res.cookie(env.cookieName, rawToken, {
    httpOnly: true,
    sameSite: env.cookieSameSite,
    secure: env.nodeEnv === "production",
    path: "/",
    maxAge: env.sessionTtlDays * 24 * 60 * 60 * 1000,
  });
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, email, password } = req.body;
    const { user, rawToken } = await authService.registerUser(
      { name, email, password },
      { userAgent: req.get("user-agent"), ipAddress: req.ip }
    );
    setSessionCookie(res, rawToken);
    res.status(201).json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = req.body;
    const { user, rawToken } = await authService.loginUser(
      { email, password },
      { userAgent: req.get("user-agent"), ipAddress: req.ip }
    );
    setSessionCookie(res, rawToken);
    res.status(200).json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    await authService.logoutSession(req.sessionId);
    res.clearCookie(env.cookieName, {
      httpOnly: true,
      sameSite: env.cookieSameSite,
      secure: env.nodeEnv === "production",
      path: "/",
    });
    res.status(200).json({ success: true, data: { message: "Signed out successfully" } });
  } catch (err) {
    next(err);
  }
}

export async function me(req: AuthenticatedRequest, res: Response) {
  res.status(200).json({ success: true, data: { user: req.user } });
}

export async function wsToken(req: AuthenticatedRequest, res: Response) {
  const token = authService.issueWsToken(req.user!, req.sessionId!);
  res.status(200).json({ success: true, data: { token } });
}
