import { ReplyClassification } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    await db.reply.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId } });
    const input = z.object({ unread: z.boolean().optional(), classification: z.nativeEnum(ReplyClassification).optional(), meetingStatus: z.string().max(100).nullable().optional(), leadStage: z.string().max(100).optional(), assignedToId: z.string().nullable().optional(), note: z.string().max(5000).optional() }).parse(await request.json());
    const reply = await db.reply.update({ where: { id }, data: { unread: input.unread, classification: input.classification, classificationSource: input.classification ? "human" : undefined, classificationConfidence: input.classification ? 1 : undefined, meetingStatus: input.meetingStatus } });
    const current = await db.reply.findUniqueOrThrow({ where: { id }, select: { leadId: true } });
    if (input.leadStage || input.assignedToId !== undefined) await db.lead.update({ where: { id: current.leadId }, data: { stage: input.leadStage, assignedToId: input.assignedToId } });
    if (input.note) await db.leadNote.create({ data: { leadId: current.leadId, authorId: auth.session.userId, body: input.note } });
    return NextResponse.json(reply);
  } catch (error) { return apiError(error); }
}
