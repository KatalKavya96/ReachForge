import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { sequenceStepSchema } from "@/lib/validation";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    const campaign = await db.campaign.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId } });
    if (["LIVE", "COMPLETED", "ARCHIVED"].includes(campaign.status)) return NextResponse.json({ error: "Sequence cannot be edited in the current campaign state" }, { status: 409 });
    const input = sequenceStepSchema.parse(await request.json());
    const step = await db.sequenceStep.create({ data: { campaignId: id, ...input } });
    return NextResponse.json(step, { status: 201 });
  } catch (error) { return apiError(error); }
}
