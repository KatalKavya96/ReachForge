import { NextRequest, NextResponse } from "next/server";

const publicPaths = ["/", "/login"];
const publicPrefixes = ["/api/auth/login", "/api/health", "/api/ready", "/api/integrations/google/callback", "/api/unsubscribe", "/unsubscribe"];

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (publicPaths.includes(pathname) || publicPrefixes.some((prefix) => pathname.startsWith(prefix))) return NextResponse.next();
  const cookieName = process.env.SESSION_COOKIE_NAME || "reachforge_session";
  if (!request.cookies.get(cookieName)?.value) {
    if (request.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const login = new URL("/login", request.url);
    login.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
