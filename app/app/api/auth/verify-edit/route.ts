import { NextRequest, NextResponse } from "next/server";
import { verifyEditPassword } from "@/lib/edit-auth";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const password = typeof body.password === "string" ? body.password : "";

  const result = verifyEditPassword(password);
  if (!result.ok) {
    // Brief delay on invalid password attempts to deter rapid guessing.
    await new Promise((resolve) => setTimeout(resolve, 250));
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ ok: true });
}
