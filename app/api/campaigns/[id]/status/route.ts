import { CampaignStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { campaignSafetyChecks, transitionCampaign } from "@/lib/services/campaigns";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request, { csrf: false });
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    await db.campaign.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId } });
    return NextResponse.json(await campaignSafetyChecks(id));
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    await db.campaign.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId } });
    const { status } = z.object({ status: z.nativeEnum(CampaignStatus) }).parse(await request.json());
    return NextResponse.json(await transitionCampaign(id, status, auth.session.userId));
  } catch (error) { return apiError(error); }
}
