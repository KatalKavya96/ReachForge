import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { googleOAuthClient } from "@/lib/providers/gmail";
import { ensureRedisConnected } from "@/lib/redis";
import { randomToken } from "@/lib/security/crypto";

export async function GET(request: NextRequest) {
  const auth = await requireApiSession(request, { csrf: false });
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const state = randomToken(24);
  const redis = await ensureRedisConnected();
  await redis.set(`google-oauth:${state}`, JSON.stringify({ workspaceId: auth.workspaceId, userId: auth.session.userId }), "EX", 600, "NX");
  const url = googleOAuthClient().generateAuthUrl({ access_type: "offline", prompt: "consent", include_granted_scopes: true, state, scope: getEnv().GOOGLE_OAUTH_SCOPES.split(/\s+/).filter(Boolean) });
  return NextResponse.redirect(url);
}
