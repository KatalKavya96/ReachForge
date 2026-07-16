import { NextRequest, NextResponse } from "next/server";
import { createSession, setSessionCookies } from "@/lib/auth";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { apiError } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyPassword } from "@/lib/security/password";
import { requestIpHash } from "@/lib/security/request";
import { loginSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  try {
    const env = getEnv();
    const limit = await checkRateLimit(`login:${requestIpHash(request)}`, env.LOGIN_RATE_LIMIT_MAX, env.LOGIN_RATE_LIMIT_WINDOW_SECONDS);
    if (!limit.allowed) return NextResponse.json({ error: "Too many login attempts" }, { status: 429 });
    const input = loginSchema.parse(await request.json());
    const user = await db.user.findUnique({ where: { email: input.email } });
    if (!user || !user.active || !(await verifyPassword(input.password, user.passwordHash))) return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    const session = await createSession(user.id, request);
    const response = NextResponse.json({ ok: true, user: { name: user.displayName, email: user.email, role: user.role } });
    setSessionCookies(response, session);
    await db.auditLog.create({ data: { userId: user.id, action: "auth.login", ipHash: requestIpHash(request) } });
    return response;
  } catch (error) { return apiError(error); }
}
