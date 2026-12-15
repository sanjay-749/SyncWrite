import { PrismaClient } from "@prisma/client";

declare global {
  var __syncwritePrisma: PrismaClient | undefined;
}

export const prisma =
  global.__syncwritePrisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  global.__syncwritePrisma = prisma;
}
