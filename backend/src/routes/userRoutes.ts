import { Router } from "express";
import { z } from "zod";
import * as userController from "../controllers/userController";
import { requireAuth } from "../middleware/auth";
import { validateBody } from "../middleware/validate";

const router = Router();

router.use(requireAuth);

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  avatarColor: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Invalid color hex code")
    .optional(),
  currentPassword: z.string().min(1).optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

router.get("/me", userController.getMe);
router.patch("/me", validateBody(updateProfileSchema), userController.updateMe);

export default router;
