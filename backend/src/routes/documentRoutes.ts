import { Router } from "express";
import { z } from "zod";
import * as documentController from "../controllers/documentController";
import * as shareController from "../controllers/shareController";
import * as versionController from "../controllers/versionController";
import { requireAuth } from "../middleware/auth";
import { validateBody, validateQuery } from "../middleware/validate";

const router = Router();

router.use(requireAuth);

const listQuerySchema = z.object({
  filter: z.enum(["all", "owned", "shared", "starred", "recent", "trashed"]).optional(),
  search: z.string().max(120).optional(),
  sort: z.enum(["updatedAt", "createdAt", "title"]).optional(),
  order: z.enum(["asc", "desc"]).optional(),
});

const createDocumentSchema = z.object({
  title: z.string().trim().max(200).optional(),
  contentMarkdown: z.string().max(500000).optional(),
});

const updateDocumentSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  isStarred: z.boolean().optional(),
  isTrashed: z.boolean().optional(),
  linkAccess: z.enum(["PRIVATE", "VIEWER", "EDITOR"]).optional(),
  contentMarkdown: z.string().max(500000).optional(),
  shareToken: z.string().optional(),
});

const shareSchema = z.object({
  email: z.string().trim().email("Please enter a valid collaborator email").optional(),
  role: z.enum(["VIEWER", "EDITOR"]).optional(),
  linkAccess: z.enum(["PRIVATE", "VIEWER", "EDITOR"]).optional(),
  regenerateToken: z.boolean().optional(),
});

const updateRoleSchema = z.object({
  role: z.enum(["VIEWER", "EDITOR"]),
});

const createVersionSchema = z.object({
  label: z.string().trim().max(120).optional(),
  title: z.string().trim().max(200).optional(),
  contentMarkdown: z.string().max(500000).optional(),
  shareToken: z.string().optional(),
});

router.get("/", validateQuery(listQuerySchema), documentController.list);
router.post("/", validateBody(createDocumentSchema), documentController.create);
router.get("/:id", documentController.getOne);
router.patch("/:id", validateBody(updateDocumentSchema), documentController.update);
router.delete("/:id", documentController.remove);

// Sharing & Permissions
router.get("/:id/permissions", shareController.listPermissions);
router.post("/:id/share", validateBody(shareSchema), shareController.share);
router.patch("/:id/permissions/:permissionId", validateBody(updateRoleSchema), shareController.updateRole);
router.delete("/:id/share/:permissionId", shareController.revoke);

// Version History
router.get("/:id/versions", versionController.list);
router.post("/:id/versions", validateBody(createVersionSchema), versionController.create);
router.post("/:id/versions/:versionId/restore", versionController.restore);

export default router;
