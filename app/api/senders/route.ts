import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(request: NextRequest) {
  const auth = await requireApiSession(request, { csrf: false });
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const senders = await db.senderAccount.findMany({ where: { workspaceId: auth.workspaceId }, select: { id: true, email: true, displayName: true, replyTo: true, status: true, dailyLimit: true, healthScore: true, lastSyncAt: true, lastHealthCheckAt: true, pauseReason: true, reauthRequiredAt: true, createdAt: true } });
  return NextResponse.json({ items: senders });
}
