import { NextFunction, Response } from "express";
import * as versionService from "../services/versionService";
import { AuthenticatedRequest } from "../types";

export async function list(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const shareToken = typeof req.query.share === "string" ? req.query.share : undefined;
    const versions = await versionService.listVersions(
      String(req.params.id),
      req.user!.id,
      req.user!.email,
      shareToken
    );
    res.status(200).json({ success: true, data: { versions } });
  } catch (err) {
    next(err);
  }
}

export async function create(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const version = await versionService.createVersion(
      String(req.params.id),
      req.user!.id,
      req.user!.email,
      req.body
    );
    res.status(201).json({ success: true, data: { version } });
  } catch (err) {
    next(err);
  }
}

export async function restore(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const shareToken =
      typeof req.body?.shareToken === "string"
        ? req.body.shareToken
        : typeof req.query.share === "string"
        ? req.query.share
        : undefined;

    const result = await versionService.restoreVersion(
      String(req.params.id),
      String(req.params.versionId),
      req.user!.id,
      req.user!.email,
      shareToken
    );
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
