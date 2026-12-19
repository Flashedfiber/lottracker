import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

export const EDIT_MODE_COOKIE_NAME = "lt_edit_mode";
export const EDIT_MODE_TTL_SECONDS = 3600; // 60 minutes

export type EditAuthResult =
  | { ok: true }
  | { ok: false; status: 403 | 503; error: string };

export type EditSessionPayload = {
  iat: number;
  exp: number;
};

export type VerifyEditTokenResult =
  | { valid: true; session: EditSessionPayload }
  | { valid: false; expired: boolean };

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function getSigningKey(): Buffer | null {
  const configured = process.env.EDIT_PASSWORD;
  if (!configured) return null;
  return createHash("sha256").update(`lt-edit-mode-v1:${configured}`, "utf8").digest();
}

function signSegment(payloadB64: string, key: Buffer): string {
  return createHmac("sha256", key).update(payloadB64).digest("base64url");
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

export function signEditSessionToken(): { token: string; session: EditSessionPayload } | null {
  const key = getSigningKey();
  if (!key) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  const session: EditSessionPayload = {
    iat: nowSec,
    exp: nowSec + EDIT_MODE_TTL_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
  const sigB64 = signSegment(payloadB64, key);
  return { token: `${payloadB64}.${sigB64}`, session };
}

export function verifyEditSessionToken(token: string | undefined): VerifyEditTokenResult {
  if (!token) return { valid: false, expired: false };
  const key = getSigningKey();
  if (!key) return { valid: false, expired: false };

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx === token.length - 1) {
    return { valid: false, expired: false };
  }

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  const expectedSig = signSegment(payloadB64, key);

  const sigBuf = Buffer.from(sigB64, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, expired: false };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as EditSessionPayload;
    if (
      !parsed ||
      typeof parsed.iat !== "number" ||
      typeof parsed.exp !== "number"
    ) {
      return { valid: false, expired: false };
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec >= parsed.exp) {
      return { valid: false, expired: true };
    }
    return { valid: true, session: parsed };
  } catch {
    return { valid: false, expired: false };
  }
}

export function isHttpsRequest(req: NextRequest): boolean {
  const forwarded = req.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0].trim() === "https";
  return req.nextUrl.protocol === "https:";
}

export function setEditModeCookie(res: NextResponse, req: NextRequest, token: string) {
  res.cookies.set(EDIT_MODE_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: EDIT_MODE_TTL_SECONDS,
  });
}

export function clearEditModeCookie(res: NextResponse, req: NextRequest) {
  res.cookies.set(EDIT_MODE_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: 0,
  });
}

export function verifyEditRequest(req: NextRequest): EditAuthResult {
  if (!process.env.EDIT_PASSWORD) {
    return {
      ok: false,
      status: 503,
      error: "Edit password is not configured on the server (set EDIT_PASSWORD in .env).",
    };
  }

  const cookieToken = req.cookies.get(EDIT_MODE_COOKIE_NAME)?.value;
  const cookieResult = verifyEditSessionToken(cookieToken);
  if (cookieResult.valid) {
    return { ok: true };
  }

  const headerPassword = req.headers.get("x-edit-password") ?? "";
  if (headerPassword) {
    return verifyEditPassword(headerPassword);
  }

  if (cookieResult.expired) {
    return {
      ok: false,
      status: 403,
      error: "Edit Mode expired. Please unlock Edit Mode again.",
    };
  }

  return {
    ok: false,
    status: 403,
    error: "Edit Mode is locked. Unlock Edit Mode first.",
  };
}
