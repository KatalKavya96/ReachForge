import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { googleOAuthClient } from "@/lib/providers/gmail";
import { ensureRedisConnected } from "@/lib/redis";
import { encryptSecret } from "@/lib/security/crypto";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  if (!code || !state) return NextResponse.redirect(new URL("/?integration=google&error=missing_callback_parameters", getEnv().APP_URL));
  const redis = await ensureRedisConnected();
  const stateValue = await redis.getdel(`google-oauth:${state}`);
  if (!stateValue) return NextResponse.redirect(new URL("/?integration=google&error=invalid_state", getEnv().APP_URL));
  const context = JSON.parse(stateValue) as { workspaceId: string; userId: string };
  try {
    const oauth = googleOAuthClient();
    const { tokens } = await oauth.getToken(code);
    oauth.setCredentials(tokens);
    const profile = await (await import("googleapis")).google.gmail({ version: "v1", auth: oauth }).users.getProfile({ userId: "me" });
    const email = profile.data.emailAddress?.toLowerCase();
    if (!email || !tokens.refresh_token) throw new Error("Google did not return an email and refresh token; revoke prior consent and reconnect");
    const sender = await db.senderAccount.upsert({ where: { workspaceId_email: { workspaceId: context.workspaceId, email } }, update: { encryptedRefreshToken: encryptSecret(tokens.refresh_token), status: "HEALTHY", googleHistoryId: profile.data.historyId, reauthRequiredAt: null, pauseReason: null }, create: { workspaceId: context.workspaceId, email, displayName: email.split("@")[0], status: "HEALTHY", encryptedRefreshToken: encryptSecret(tokens.refresh_token), googleHistoryId: profile.data.historyId, lastSyncAt: new Date() } });
    await db.activationChecklistItem.updateMany({ where: { workspaceId: context.workspaceId, key: "sender_authenticated" }, data: { passed: true, checkedAt: new Date(), detail: sender.email } });
    await db.auditLog.create({ data: { workspaceId: context.workspaceId, userId: context.userId, action: "sender.google.connected", entityType: "SenderAccount", entityId: sender.id } });
    return NextResponse.redirect(new URL("/?integration=google&connected=true", getEnv().APP_URL));
  } catch (error) {
    const url = new URL("/", getEnv().APP_URL); url.searchParams.set("integration", "google"); url.searchParams.set("error", error instanceof Error ? error.message : "oauth_failed");
    return NextResponse.redirect(url);
  }
}
