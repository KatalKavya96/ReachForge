import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request, { csrf: false });
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    const batch = await db.importBatch.findFirst({ where: { id, workspaceId: auth.workspaceId }, include: { rows: { orderBy: { rowNumber: "asc" }, take: 100 } } });
    return batch ? NextResponse.json(batch) : NextResponse.json({ error: "Import batch not found" }, { status: 404 });
  } catch (error) { return apiError(error); }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    const batch = await db.importBatch.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId } });
    if (batch.status !== "PREVIEW") return NextResponse.json({ error: "Only uncommitted previews can be deleted" }, { status: 409 });
    await db.importBatch.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) { return apiError(error); }
}
