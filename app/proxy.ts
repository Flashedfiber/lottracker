import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session";

const PUBLIC_PATHS = new Set([
  "/login",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/me",
]);

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const check = verifySessionToken(token);

  if (PUBLIC_PATHS.has(pathname)) {
    // Already logged in visiting /login -> send straight to dashboard.
    if (pathname === "/login" && check.valid) {
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }
    return NextResponse.next();
  }

  if (check.valid) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    const res = NextResponse.json(
      {
        error: check.expired
          ? "Session expired after 1 hour. Please log in again."
          : "Authentication required.",
        expired: check.expired,
      },
      { status: 401 }
    );
    if (token) res.cookies.delete(SESSION_COOKIE_NAME);
    return res;
  }

  const loginUrl = new URL("/login", req.url);
  if (check.expired) loginUrl.searchParams.set("expired", "1");
  const nextPath = `${pathname}${search}`;
  if (nextPath && nextPath !== "/") {
    loginUrl.searchParams.set("next", nextPath);
  }

  const res = NextResponse.redirect(loginUrl);
  if (token) res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}

export const config = {
  matcher: "/((?!_next/static|_next/image|favicon.ico).*)",
};
