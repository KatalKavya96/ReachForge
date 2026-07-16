import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { emailSchema } from "@/lib/validation";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request, { admin: true });
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    await db.senderAccount.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId } });
    const input = z.object({ displayName: z.string().trim().min(1).max(120).optional(), replyTo: emailSchema.nullable().optional(), dailyLimit: z.number().int().min(1).max(500).optional() }).parse(await request.json());
    const sender = await db.senderAccount.update({ where: { id }, data: input });
    await db.auditLog.create({ data: { workspaceId: auth.workspaceId, userId: auth.session.userId, action: "sender.settings.updated", entityType: "SenderAccount", entityId: id, metadata: { displayName: input.displayName, replyTo: input.replyTo, dailyLimit: input.dailyLimit } } });
    return NextResponse.json(sender);
  } catch (error) { return apiError(error); }
}
