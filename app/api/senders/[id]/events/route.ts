import { DeliverabilityEventType } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { evaluateSenderSafety } from "@/lib/services/deliverability";
import { suppressEmail } from "@/lib/services/suppression";
import { emailSchema } from "@/lib/validation";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request, { admin: true });
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    const sender = await db.senderAccount.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId } });
    const input = z.object({ type: z.nativeEnum(DeliverabilityEventType), email: emailSchema.optional(), provider: z.string().max(100).optional(), detail: z.string().max(2000).optional() }).parse(await request.json());
    if (["HARD_BOUNCE", "COMPLAINT"].includes(input.type) && !input.email) return NextResponse.json({ error: "An email is required for hard-bounce and complaint suppression" }, { status: 400 });
    const event = await db.deliverabilityEvent.create({ data: { workspaceId: auth.workspaceId, senderId: sender.id, type: input.type, provider: input.provider, detail: input.detail } });
    if (input.type === "HARD_BOUNCE" && input.email) await suppressEmail({ workspaceId: auth.workspaceId, email: input.email, reason: "HARD_BOUNCE", source: input.provider ?? "deliverability-event", detail: input.detail });
    if (input.type === "COMPLAINT" && input.email) await suppressEmail({ workspaceId: auth.workspaceId, email: input.email, reason: "COMPLAINT", source: input.provider ?? "deliverability-event", detail: input.detail });
    const safety = await evaluateSenderSafety(sender.id);
    await db.auditLog.create({ data: { workspaceId: auth.workspaceId, userId: auth.session.userId, action: "sender.deliverability_event.recorded", entityType: "DeliverabilityEvent", entityId: event.id, metadata: { senderId: sender.id, type: input.type, email: input.email } } });
    return NextResponse.json({ event, safety }, { status: 201 });
  } catch (error) { return apiError(error); }
}
