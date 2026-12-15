import { NextFunction, Response } from "express";
import * as shareService from "../services/shareService";
import { AuthenticatedRequest } from "../types";

export async function listPermissions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const shareToken = typeof req.query.share === "string" ? req.query.share : undefined;
    const data = await shareService.getPermissions(
      String(req.params.id),
      req.user!.id,
      req.user!.email,
      shareToken
    );
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function share(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await shareService.shareDocument(
      String(req.params.id),
      req.user!.id,
      req.user!.email,
      req.body
    );
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateRole(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await shareService.updatePermissionRole(
      String(req.params.id),
      String(req.params.permissionId),
      req.user!.id,
      req.user!.email,
      req.body.role
    );
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function revoke(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await shareService.revokePermission(
      String(req.params.id),
      String(req.params.permissionId),
      req.user!.id,
      req.user!.email
    );
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
