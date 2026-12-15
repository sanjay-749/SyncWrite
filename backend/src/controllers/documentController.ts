import { NextFunction, Response } from "express";
import * as documentService from "../services/documentService";
import { AuthenticatedRequest } from "../types";

export async function list(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const docs = await documentService.listDocuments(
      req.user!.id,
      req.user!.email,
      req.query as unknown as documentService.ListDocumentsQuery
    );
    res.status(200).json({ success: true, data: { documents: docs } });
  } catch (err) {
    next(err);
  }
}

export async function create(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const doc = await documentService.createDocument(req.user!.id, req.body);
    res.status(201).json({ success: true, data: { document: doc } });
  } catch (err) {
    next(err);
  }
}

export async function getOne(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const shareToken = typeof req.query.share === "string" ? req.query.share : undefined;
    const doc = await documentService.getDocumentById(
      String(req.params.id),
      req.user!.id,
      req.user!.email,
      shareToken
    );
    res.status(200).json({ success: true, data: { document: doc } });
  } catch (err) {
    next(err);
  }
}

export async function update(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const doc = await documentService.updateDocument(
      String(req.params.id),
      req.user!.id,
      req.user!.email,
      req.body
    );
    res.status(200).json({ success: true, data: { document: doc } });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const permanent = req.query.permanent === "true";
    const result = await documentService.deleteDocument(
      String(req.params.id),
      req.user!.id,
      req.user!.email,
      permanent
    );
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
