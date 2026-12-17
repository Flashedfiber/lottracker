import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const check = verifySessionToken(token);
  if (!check.valid) {
    return NextResponse.json({ authenticated: false, expired: check.expired });
  }
  return NextResponse.json({ authenticated: true, user: check.session });
}
