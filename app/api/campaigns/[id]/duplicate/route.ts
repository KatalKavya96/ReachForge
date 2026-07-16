import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { duplicateCampaign } from "@/lib/services/campaigns";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    await db.campaign.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId } });
    const body = z.object({ name: z.string().min(3).max(160).optional() }).parse(await request.json().catch(() => ({})));
    return NextResponse.json(await duplicateCampaign(id, body.name), { status: 201 });
  } catch (error) { return apiError(error); }
}
