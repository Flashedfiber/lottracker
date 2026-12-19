import { NextRequest, NextResponse } from "next/server";
import {
  EDIT_MODE_COOKIE_NAME,
  clearEditModeCookie,
  setEditModeCookie,
  signEditSessionToken,
  verifyEditPassword,
  verifyEditSessionToken,
} from "@/lib/edit-auth";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  const token = req.cookies.get(EDIT_MODE_COOKIE_NAME)?.value;
  const result = verifyEditSessionToken(token);

  if (result.valid) {
    return NextResponse.json(
      { unlocked: true, expiresAt: result.session.exp * 1000 },
      { headers: NO_STORE }
    );
  }

  const res = NextResponse.json(
    { unlocked: false, expiresAt: null, expired: result.expired },
    { headers: NO_STORE }
  );
  if (token) {
    clearEditModeCookie(res, req);
  }
  return res;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const password = typeof body.password === "string" ? body.password : "";

  const auth = verifyEditPassword(password);
  if (!auth.ok) {
    // Brief delay on invalid password attempts to deter rapid guessing.
    await new Promise((resolve) => setTimeout(resolve, 250));
    return NextResponse.json({ error: auth.error }, { status: auth.status, headers: NO_STORE });
  }

  const signed = signEditSessionToken();
  if (!signed) {
    return NextResponse.json(
      { error: "Edit password is not configured on the server (set EDIT_PASSWORD in .env)." },
      { status: 503, headers: NO_STORE }
    );
  }

  const res = NextResponse.json(
    { ok: true, unlocked: true, expiresAt: signed.session.exp * 1000 },
    { headers: NO_STORE }
  );
  setEditModeCookie(res, req, signed.token);
  return res;
}

export async function DELETE(req: NextRequest) {
  const res = NextResponse.json(
    { ok: true, unlocked: false, expiresAt: null },
    { headers: NO_STORE }
  );
  clearEditModeCookie(res, req);
  return res;
}
