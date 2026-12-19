import { NextRequest, NextResponse } from "next/server";

export function proxy(req: NextRequest) {
  const auth = req.headers.get("authorization");

  const user = process.env.BASIC_AUTH_USER;
  const pass = process.env.BASIC_AUTH_PASS;

  if (auth && user && pass) {
    const [scheme, encoded] = auth.split(" ");
    if (scheme === "Basic" && encoded) {
      const decoded = Buffer.from(encoded, "base64").toString();
      const sepIndex = decoded.indexOf(":");
      if (sepIndex !== -1) {
        const reqUser = decoded.slice(0, sepIndex);
        const reqPass = decoded.slice(sepIndex + 1);
        if (reqUser === user && reqPass === pass) {
          return NextResponse.next();
        }
      }
    }
  }

  return new NextResponse("Authentication required.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Lot Tracker"' },
  });
}

export const config = {
  matcher: "/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest).*)",
};
