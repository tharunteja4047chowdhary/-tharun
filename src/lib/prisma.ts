import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function getServerlessDbUrl(): string | undefined {
  if (process.env.VERCEL !== "1") return undefined;
  const tmpDb = "/tmp/aegis.db";
  if (!fs.existsSync(tmpDb)) {
    const candidates = [
      path.join(process.cwd(), "prisma", "template.sqlite"),
      path.join(process.cwd(), "prisma", "dev.db"),
    ];
    for (const src of candidates) {
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, tmpDb);
        break;
      }
    }
  }
  return `file:${tmpDb}`;
}

const serverlessUrl = getServerlessDbUrl();

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ["error"],
    ...(serverlessUrl ? { datasources: { db: { url: serverlessUrl } } } : {}),
  });

globalForPrisma.prisma = prisma;
