import { prisma } from "../config/prisma";
import { AppError } from "../utils/errors";
import { hashPassword, verifyPassword } from "../utils/password";

export async function getProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      avatar: true,
      avatarColor: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          ownedDocuments: true,
          permissions: true,
        },
      },
    },
  });

  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  return user;
}

export async function updateProfile(
  userId: string,
  data: {
    name?: string;
    avatarColor?: string;
    currentPassword?: string;
    newPassword?: string;
  }
) {
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  const updateData: {
    name?: string;
    avatarColor?: string;
    passwordHash?: string;
  } = {};

  if (data.name !== undefined) {
    updateData.name = data.name.trim();
  }
  if (data.avatarColor !== undefined) {
    updateData.avatarColor = data.avatarColor;
  }

  if (data.newPassword) {
    if (!data.currentPassword) {
      throw new AppError(400, "CURRENT_PASSWORD_REQUIRED", "Current password is required to set a new password");
    }
    const valid = await verifyPassword(data.currentPassword, existing.passwordHash);
    if (!valid) {
      throw new AppError(401, "INVALID_PASSWORD", "Current password is incorrect");
    }
    updateData.passwordHash = await hashPassword(data.newPassword);
  }

  return prisma.user.update({
    where: { id: userId },
    data: updateData,
    select: {
      id: true,
      name: true,
      email: true,
      avatar: true,
      avatarColor: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}
