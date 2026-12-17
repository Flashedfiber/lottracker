import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { PrismaClient } from "@/app/generated/prisma/client";

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(hashHex, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

// Seeds the first user from BASIC_AUTH_USER / BASIC_AUTH_PASS if the users table is empty.
export async function ensureInitialUser(prisma: PrismaClient): Promise<void> {
  const countRows = await prisma.$queryRaw<{ cnt: string }[]>`
    SELECT count(*)::text AS cnt FROM users
  `;
  if (Number(countRows[0]?.cnt ?? 0) > 0) return;

  const envUser = (process.env.BASIC_AUTH_USER ?? "").trim().toLowerCase();
  const envPass = process.env.BASIC_AUTH_PASS ?? "";
  if (!envUser || !envPass) return;

  const displayName = envUser.charAt(0).toUpperCase() + envUser.slice(1);
  const hash = hashPassword(envPass);

  await prisma.$executeRaw`
    INSERT INTO users (username, display_name, password_hash, is_active)
    VALUES (${envUser}, ${displayName}, ${hash}, true)
    ON CONFLICT DO NOTHING
  `;
}
