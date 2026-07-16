import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireApiSession(request, { admin: true });
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const input = z.object({ defaultTimezone: z.string().optional(), verificationMaxAgeDays: z.number().int().min(1).max(365).optional(), hardBouncePausePercent: z.number().min(0.1).max(20).optional(), complaintPausePercent: z.number().min(0).max(10).optional(), replySyncStaleMinutes: z.number().int().min(5).max(1440).optional(), globalDailyLeadCeiling: z.number().int().min(1).max(100000).optional(), requireHumanApproval: z.boolean().optional() }).parse(await request.json());
    const settings = await db.workspaceSettings.upsert({ where: { workspaceId: auth.workspaceId }, update: input, create: { workspaceId: auth.workspaceId, ...input } });
    await db.auditLog.create({ data: { workspaceId: auth.workspaceId, userId: auth.session.userId, action: "settings.updated", entityType: "WorkspaceSettings", entityId: settings.id } });
    return NextResponse.json(settings);
  } catch (error) { return apiError(error); }
}
