import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { verifyEditRequest } from "@/lib/edit-auth";
import { getSessionFromRequest } from "@/lib/session";
import { logChange } from "@/lib/changelog";

class UserEditError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyEditRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await params;
  const session = getSessionFromRequest(req);
  const actor = session ? { username: session.username, name: session.name } : null;

  const body = await req.json().catch(() => ({}));
  const displayName =
    typeof body.displayName === "string" ? body.displayName.trim().replace(/\s+/g, " ") : undefined;
  const isActive = typeof body.isActive === "boolean" ? body.isActive : undefined;
  const newPassword = typeof body.password === "string" && body.password.length > 0 ? body.password : undefined;

  if (displayName !== undefined && (!displayName || displayName.length > 60)) {
    return NextResponse.json({ error: "Display name must be 1-60 characters." }, { status: 400 });
  }
  if (newPassword !== undefined && newPassword.length < 4) {
    return NextResponse.json({ error: "New password must be at least 4 characters." }, { status: 400 });
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.$queryRaw<
        { id: string; username: string; display_name: string; is_active: boolean }[]
      >`
        SELECT id, username, display_name, is_active FROM users WHERE id = ${id} FOR UPDATE
      `;
      if (existing.length === 0) throw new UserEditError("User not found.", 404);
      const prev = existing[0];

      if (isActive === false) {
        if (session && session.uid === id) {
          throw new UserEditError("You cannot disable your own currently signed-in account.", 409);
        }
        const activeCountRows = await tx.$queryRaw<{ cnt: string }[]>`
          SELECT count(*)::text AS cnt FROM users WHERE is_active = true AND id <> ${id}
        `;
        if (Number(activeCountRows[0]?.cnt ?? 0) === 0) {
          throw new UserEditError("At least one active user account must remain.", 409);
        }
      }

      const nextName = displayName ?? prev.display_name;
      const nextActive = isActive ?? prev.is_active;

      if (newPassword) {
        const hash = hashPassword(newPassword);
        await tx.$executeRaw`
          UPDATE users
          SET display_name = ${nextName}, is_active = ${nextActive}, password_hash = ${hash}
          WHERE id = ${id}
        `;
      } else {
        await tx.$executeRaw`
          UPDATE users
          SET display_name = ${nextName}, is_active = ${nextActive}
          WHERE id = ${id}
        `;
      }

      const changes: string[] = [];
      if (prev.display_name !== nextName) changes.push(`name ${prev.display_name} -> ${nextName}`);
      if (prev.is_active !== nextActive) changes.push(nextActive ? "enabled" : "disabled");
      if (newPassword) changes.push("password reset");

      await logChange(tx, {
        action: "USER_UPDATED",
        entityType: "user",
        entityId: id,
        entityRef: prev.username,
        summary:
          changes.length > 0
            ? `Updated staff user @${prev.username}: ${changes.join(", ")}`
            : `Saved staff user @${prev.username} (no changes)`,
        details: { username: prev.username, changes },
        actor,
      });

      return { id, username: prev.username, display_name: nextName, is_active: nextActive };
    });

    return NextResponse.json({ success: true, user: updated });
  } catch (err: unknown) {
    if (err instanceof UserEditError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error(err);
    return NextResponse.json({ error: "Failed to update user." }, { status: 500 });
  }
}
