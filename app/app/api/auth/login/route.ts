import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureInitialUser, verifyPassword } from "@/lib/password";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  isHttpsRequest,
  signSessionToken,
} from "@/lib/session";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const username = String(body.username ?? "").trim();
  const password = typeof body.password === "string" ? body.password : "";

  if (!username || !password) {
    return NextResponse.json({ error: "Username and password are required." }, { status: 400 });
  }

  await ensureInitialUser(prisma);

  const rows = await prisma.$queryRaw<
    { id: string; username: string; display_name: string; password_hash: string; is_active: boolean }[]
  >`
    SELECT id, username, display_name, password_hash, is_active
    FROM users
    WHERE lower(username) = lower(${username})
    LIMIT 1
  `;

  if (rows.length === 0 || !verifyPassword(password, rows[0].password_hash)) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
  }

  const user = rows[0];
  if (!user.is_active) {
    return NextResponse.json({ error: "This user account has been disabled." }, { status: 403 });
  }

  const { token, session } = signSessionToken({
    uid: user.id,
    username: user.username,
    name: user.display_name,
  });

  const res = NextResponse.json({ ok: true, user: session });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return res;
}
