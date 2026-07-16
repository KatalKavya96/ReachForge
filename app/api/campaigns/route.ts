import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { campaignInputSchema, paginationSchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireApiSession(request, { csrf: false });
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const input = paginationSchema.parse(Object.fromEntries(request.nextUrl.searchParams));
    const where = { workspaceId: auth.workspaceId, status: { not: "ARCHIVED" as const }, ...(input.search ? { OR: [{ name: { contains: input.search, mode: "insensitive" as const } }, { segment: { contains: input.search, mode: "insensitive" as const } }, { service: { contains: input.search, mode: "insensitive" as const } }] } : {}) };
    const [items, total] = await Promise.all([db.campaign.findMany({ where, include: { audience: true, sequence: { orderBy: { position: "asc" } }, sender: { select: { id: true, email: true, displayName: true, status: true } }, _count: { select: { enrollments: true, sentMessages: true, replies: true } } }, orderBy: { updatedAt: "desc" }, skip: (input.page - 1) * input.pageSize, take: input.pageSize }), db.campaign.count({ where })]);
    return NextResponse.json({ items, total, page: input.page, pageSize: input.pageSize });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const input = campaignInputSchema.parse(await request.json());
    const { audienceFilters, ...campaign } = input;
    const created = await db.campaign.create({ data: { ...campaign, workspaceId: auth.workspaceId, audience: { create: { filters: audienceFilters as Prisma.InputJsonValue } } }, include: { audience: true, sequence: true } });
    await db.auditLog.create({ data: { workspaceId: auth.workspaceId, userId: auth.session.userId, action: "campaign.created", entityType: "Campaign", entityId: created.id } });
    return NextResponse.json(created, { status: 201 });
  } catch (error) { return apiError(error); }
}
