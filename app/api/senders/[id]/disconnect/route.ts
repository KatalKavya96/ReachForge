import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    await db.senderAccount.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId } });
    await db.$transaction([
      db.senderAccount.update({ where: { id }, data: { encryptedRefreshToken: null, status: "DISCONNECTED", pauseReason: "Disconnected by administrator" } }),
      db.campaign.updateMany({ where: { senderId: id, status: "LIVE" }, data: { status: "PAUSED" } }),
      db.scheduledMessage.updateMany({ where: { senderId: id, status: "PENDING" }, data: { status: "CANCELLED", lastError: "Sender disconnected" } }),
      db.auditLog.create({ data: { workspaceId: auth.workspaceId, userId: auth.session.userId, action: "sender.google.disconnected", entityType: "SenderAccount", entityId: id } }),
    ]);
    return NextResponse.json({ ok: true });
  } catch (error) { return apiError(error); }
}
