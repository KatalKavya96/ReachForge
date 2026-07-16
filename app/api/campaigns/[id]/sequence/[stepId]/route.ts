import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { sequenceStepSchema } from "@/lib/validation";

async function owned(workspaceId: string, campaignId: string, stepId: string) {
  return db.sequenceStep.findFirstOrThrow({ where: { id: stepId, campaignId, campaign: { workspaceId } }, include: { campaign: true } });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string; stepId: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id, stepId } = await params; const step = await owned(auth.workspaceId, id, stepId);
    if (["LIVE", "COMPLETED", "ARCHIVED"].includes(step.campaign.status)) return NextResponse.json({ error: "Sequence cannot be edited in the current campaign state" }, { status: 409 });
    const input = sequenceStepSchema.partial().extend({ approvalStatus: z.enum(["DRAFT", "APPROVED", "LOCKED"]).optional() }).parse(await request.json());
    const updated = await db.sequenceStep.update({ where: { id: stepId }, data: { ...input, approvedAt: input.approvalStatus === "APPROVED" ? new Date() : undefined, lockedAt: input.approvalStatus === "LOCKED" ? new Date() : undefined } });
    return NextResponse.json(updated);
  } catch (error) { return apiError(error); }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string; stepId: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id, stepId } = await params; const step = await owned(auth.workspaceId, id, stepId);
    if (["LIVE", "COMPLETED", "ARCHIVED"].includes(step.campaign.status)) return NextResponse.json({ error: "Sequence cannot be edited in the current campaign state" }, { status: 409 });
    await db.sequenceStep.delete({ where: { id: stepId } });
    return NextResponse.json({ ok: true });
  } catch (error) { return apiError(error); }
}
