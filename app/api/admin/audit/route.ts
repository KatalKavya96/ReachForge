import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(request: NextRequest) {
  const auth = await requireApiSession(request, { csrf: false, admin: true });
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const items = await db.auditLog.findMany({ where: { workspaceId: auth.workspaceId }, include: { user: { select: { email: true, displayName: true } } }, orderBy: { createdAt: "desc" }, take: 250 });
  return NextResponse.json({ items });
}
