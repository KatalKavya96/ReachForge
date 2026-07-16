import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { liveSendingStatus } from "@/lib/services/activation";

export async function GET(request: NextRequest) {
  const auth = await requireApiSession(request, { csrf: false });
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const items = await db.activationChecklistItem.findMany({ where: { workspaceId: auth.workspaceId }, orderBy: { key: "asc" } });
  return NextResponse.json({ items, status: await liveSendingStatus(auth.workspaceId) });
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireApiSession(request, { admin: true });
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const input = z.object({ key: z.string().min(1), passed: z.boolean(), detail: z.string().max(1000).optional() }).parse(await request.json());
    const item = await db.activationChecklistItem.upsert({ where: { workspaceId_key: { workspaceId: auth.workspaceId, key: input.key } }, update: { passed: input.passed, detail: input.detail, checkedAt: new Date() }, create: { workspaceId: auth.workspaceId, key: input.key, passed: input.passed, detail: input.detail, checkedAt: new Date() } });
    await db.auditLog.create({ data: { workspaceId: auth.workspaceId, userId: auth.session.userId, action: "activation.checklist.updated", entityType: "ActivationChecklistItem", entityId: item.id, metadata: input } });
    return NextResponse.json({ item, status: await liveSendingStatus(auth.workspaceId) });
  } catch (error) { return apiError(error); }
}
