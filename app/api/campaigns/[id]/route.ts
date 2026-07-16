import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { campaignUpdateSchema } from "@/lib/validation";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request, { csrf: false });
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    const campaign = await db.campaign.findFirst({ where: { id, workspaceId: auth.workspaceId }, include: { audience: true, sequence: { orderBy: { position: "asc" } }, sender: true, enrollments: { include: { lead: true } } } });
    return campaign ? NextResponse.json(campaign) : NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  } catch (error) { return apiError(error); }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    const existing = await db.campaign.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId } });
    if (["LIVE", "COMPLETED", "ARCHIVED"].includes(existing.status)) return NextResponse.json({ error: "Pause or duplicate this campaign before editing protected configuration" }, { status: 409 });
    const input = campaignUpdateSchema.parse(await request.json());
    const { audienceFilters, ...campaign } = input;
    const filters = audienceFilters as Prisma.InputJsonValue | undefined;
    const updated = await db.campaign.update({ where: { id }, data: { ...campaign, audience: filters ? { upsert: { create: { filters }, update: { filters } } } : undefined }, include: { audience: true, sequence: true } });
    await db.auditLog.create({ data: { workspaceId: auth.workspaceId, userId: auth.session.userId, action: "campaign.updated", entityType: "Campaign", entityId: id } });
    return NextResponse.json(updated);
  } catch (error) { return apiError(error); }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    const campaign = await db.campaign.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId } });
    await db.campaign.update({ where: { id }, data: { status: "ARCHIVED", archivedAt: new Date() } });
    await db.scheduledMessage.updateMany({ where: { campaignId: id, status: "PENDING" }, data: { status: "CANCELLED", lastError: "Campaign archived" } });
    await db.auditLog.create({ data: { workspaceId: auth.workspaceId, userId: auth.session.userId, action: "campaign.archived", entityType: "Campaign", entityId: campaign.id } });
    return NextResponse.json({ ok: true });
  } catch (error) { return apiError(error); }
}
