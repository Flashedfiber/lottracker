import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

export const SESSION_COOKIE_NAME = "lt_session";
export const SESSION_TTL_SECONDS = 3600; // 1 hour auto-logout

export type SessionUser = {
  uid: string;
  username: string;
  name: string;
  iat: number;
  exp: number;
};

export type VerifySessionResult =
  | { valid: true; session: SessionUser }
  | { valid: false; expired: boolean };

function getSigningKey(): Buffer {
  const raw =
    process.env.SESSION_SECRET ||
    process.env.EDIT_PASSWORD ||
    process.env.BASIC_AUTH_PASS ||
    "lottracker-fallback-secret";
  return createHash("sha256").update(`lt-session-v1:${raw}`, "utf8").digest();
}

function signSegment(payloadB64: string): string {
  return createHmac("sha256", getSigningKey()).update(payloadB64).digest("base64url");
}

export function signSessionToken(user: { uid: string; username: string; name: string }): {
  token: string;
  session: SessionUser;
} {
  const nowSec = Math.floor(Date.now() / 1000);
  const session: SessionUser = {
    uid: user.uid,
    username: user.username,
    name: user.name,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
  const sigB64 = signSegment(payloadB64);
  return { token: `${payloadB64}.${sigB64}`, session };
}

export function verifySessionToken(token: string | undefined): VerifySessionResult {
  if (!token) return { valid: false, expired: false };
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx === token.length - 1) {
    return { valid: false, expired: false };
  }

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  const expectedSig = signSegment(payloadB64);

  const sigBuf = Buffer.from(sigB64, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, expired: false };
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as SessionUser;
    if (!parsed || !parsed.uid || !parsed.username || !parsed.name || typeof parsed.exp !== "number") {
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

export function getSessionFromRequest(req: NextRequest): SessionUser | null {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const res = verifySessionToken(token);
  return res.valid ? res.session : null;
}

export function getActorFromRequest(req: NextRequest): { username: string; name: string } | null {
  const session = getSessionFromRequest(req);
  if (!session) return null;
  return { username: session.username, name: session.name };
}

export function isHttpsRequest(req: NextRequest): boolean {
  const forwarded = req.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0].trim() === "https";
  return req.nextUrl.protocol === "https:";
}
