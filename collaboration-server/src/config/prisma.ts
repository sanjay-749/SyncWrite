import { PrismaClient } from "@prisma/client";

declare global {
  var __syncwriteCollabPrisma: PrismaClient | undefined;
}

export const prisma =
  global.__syncwriteCollabPrisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  global.__syncwriteCollabPrisma = prisma;
}
