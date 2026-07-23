import type { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { getEnv } from "./env";
import { constantTimeEqual, keyedHash, randomToken } from "./security/crypto";
import { requestIpHash } from "./security/request";

export const CSRF_COOKIE = "reachforge_csrf";

export async function createSession(userId: string, request: NextRequest) {
  const env = getEnv();
  const token = randomToken();
  const csrfToken = randomToken(24);
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000);
  await db.session.create({
    data: {
      userId,
      tokenHash: keyedHash(token),
      csrfHash: keyedHash(csrfToken),
      ipHash: requestIpHash(request),
      userAgent: request.headers.get("user-agent")?.slice(0, 500),
      expiresAt,
    },
  });
  return { token, csrfToken, expiresAt };
}

export function setSessionCookies(response: NextResponse, session: Awaited<ReturnType<typeof createSession>>) {
  const env = getEnv();
  const secure = env.NODE_ENV === "production";
  response.cookies.set(env.SESSION_COOKIE_NAME, session.token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    expires: session.expiresAt,
  });
  response.cookies.set(CSRF_COOKIE, session.csrfToken, {
    httpOnly: false,
    sameSite: "strict",
    secure,
    path: "/",
    expires: session.expiresAt,
  });
}

export function clearSessionCookies(response: NextResponse) {
  const env = getEnv();
  response.cookies.set(env.SESSION_COOKIE_NAME, "", { httpOnly: true, expires: new Date(0), path: "/" });
  response.cookies.set(CSRF_COOKIE, "", { expires: new Date(0), path: "/" });
}

async function findSession(token?: string | null) {
  if (!token) return null;
  return db.session.findFirst({
    where: { tokenHash: keyedHash(token), revokedAt: null, expiresAt: { gt: new Date() }, user: { active: true } },
    include: { user: { include: { memberships: { include: { workspace: true }, take: 1 } } } },
  });
}

export async function getRequestSession(request: NextRequest) {
  return findSession(request.cookies.get(getEnv().SESSION_COOKIE_NAME)?.value);
}

export async function getPageSession() {
  const store = await cookies();
  return findSession(store.get(getEnv().SESSION_COOKIE_NAME)?.value);
}

export async function requirePageSession(returnTo = "/app") {
  const session = await getPageSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  return session;
}

export async function revokeRequestSession(request: NextRequest) {
  const token = request.cookies.get(getEnv().SESSION_COOKIE_NAME)?.value;
  if (!token) return;
  await db.session.updateMany({ where: { tokenHash: keyedHash(token), revokedAt: null }, data: { revokedAt: new Date() } });
}

export function validateCsrf(request: NextRequest, session: NonNullable<Awaited<ReturnType<typeof getRequestSession>>>) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return true;
  const header = request.headers.get("x-csrf-token");
  const cookie = request.cookies.get(CSRF_COOKIE)?.value;
  if (!header || !cookie || !constantTimeEqual(header, cookie)) return false;
  return constantTimeEqual(keyedHash(header), session.csrfHash);
}

export async function requireApiSession(request: NextRequest, options: { csrf?: boolean; admin?: boolean } = {}) {
  const session = await getRequestSession(request);
  if (!session) return { error: "Unauthorized", status: 401 as const };
  if (options.admin && session.user.role !== "ADMIN") return { error: "Forbidden", status: 403 as const };
  if (options.csrf !== false && !validateCsrf(request, session)) return { error: "Invalid CSRF token", status: 403 as const };
  const membership = session.user.memberships[0];
  if (!membership) return { error: "No workspace access", status: 403 as const };
  return { session, workspaceId: membership.workspaceId, workspace: membership.workspace };
}
