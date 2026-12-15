import { NextFunction, Response } from "express";
import * as userService from "../services/userService";
import { AuthenticatedRequest } from "../types";

export async function getMe(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const profile = await userService.getProfile(req.user!.id);
    res.status(200).json({ success: true, data: { user: profile } });
  } catch (err) {
    next(err);
  }
}

export async function updateMe(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const updated = await userService.updateProfile(req.user!.id, req.body);
    res.status(200).json({ success: true, data: { user: updated } });
  } catch (err) {
    next(err);
  }
}
