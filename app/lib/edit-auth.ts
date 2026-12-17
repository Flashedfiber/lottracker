import { createHash, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

export type EditAuthResult =
  | { ok: true }
  | { ok: false; status: 403 | 503; error: string };

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

export function verifyEditPassword(candidate: string): EditAuthResult {
  const configured = process.env.EDIT_PASSWORD;
  if (!configured) {
    return {
      ok: false,
      status: 503,
      error: "Edit password is not configured on the server (set EDIT_PASSWORD in .env).",
    };
  }

  if (!candidate) {
    return {
      ok: false,
      status: 403,
      error: "Edit password is required.",
    };
  }

  const a = sha256(candidate);
  const b = sha256(configured);
  if (!timingSafeEqual(a, b)) {
    return {
      ok: false,
      status: 403,
      error: "Incorrect edit password.",
    };
  }

  return { ok: true };
}

export function verifyEditRequest(req: NextRequest): EditAuthResult {
  const candidate = req.headers.get("x-edit-password") ?? "";
  return verifyEditPassword(candidate);
}
