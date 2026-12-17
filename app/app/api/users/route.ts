import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureInitialUser, hashPassword } from "@/lib/password";
import { verifyEditRequest } from "@/lib/edit-auth";
import { getActorFromRequest } from "@/lib/session";
import { logChange } from "@/lib/changelog";

type UserPublicRow = {
  id: string;
  username: string;
  display_name: string;
  is_active: boolean;
  created_at: string;
};

const USERNAME_RE = /^[a-z0-9._-]{2,32}$/;

export async function GET() {
  await ensureInitialUser(prisma);
  const users = await prisma.$queryRaw<UserPublicRow[]>`
    SELECT id, username, display_name, is_active, created_at
    FROM users
    ORDER BY created_at ASC, username ASC
  `;
  return NextResponse.json(users);
}

export async function POST(req: NextRequest) {
  const auth = verifyEditRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => ({}));
  const username = String(body.username ?? "").trim().toLowerCase();
  const displayName = String(body.displayName ?? "").trim().replace(/\s+/g, " ");
  const password = typeof body.password === "string" ? body.password : "";

  if (!USERNAME_RE.test(username)) {
    return NextResponse.json(
      { error: "Username must be 2-32 characters (letters, numbers, ., _, -)." },
      { status: 400 }
    );
  }
  if (!displayName || displayName.length > 60) {
    return NextResponse.json({ error: "Display name is required (max 60 chars)." }, { status: 400 });
  }
  if (password.length < 4) {
    return NextResponse.json({ error: "Password must be at least 4 characters." }, { status: 400 });
  }

  const actor = getActorFromRequest(req);
  const passwordHash = hashPassword(password);

  const created = await prisma.$transaction(async (tx) => {
    const inserted = await tx.$queryRaw<UserPublicRow[]>`
      INSERT INTO users (username, display_name, password_hash, is_active)
      VALUES (${username}, ${displayName}, ${passwordHash}, true)
      ON CONFLICT DO NOTHING
      RETURNING id, username, display_name, is_active, created_at
    `;
    if (inserted.length === 0) return null;

    await logChange(tx, {
      action: "USER_ADDED",
      entityType: "user",
      entityId: inserted[0].id,
      entityRef: inserted[0].username,
      summary: `Added staff user ${inserted[0].display_name} (@${inserted[0].username})`,
      details: { username: inserted[0].username, display_name: inserted[0].display_name },
      actor,
    });

    return inserted[0];
  });

  if (!created) {
    return NextResponse.json({ error: `Username "@${username}" already exists.` }, { status: 409 });
  }

  return NextResponse.json({ success: true, user: created });
}
