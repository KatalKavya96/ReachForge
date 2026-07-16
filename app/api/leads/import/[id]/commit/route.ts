import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { enqueueUnique } from "@/lib/queues";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    const batch = await db.importBatch.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId } });
    if (batch.status !== "PREVIEW") return NextResponse.json({ error: "Import batch has already been committed" }, { status: 409 });
    await db.importBatch.update({ where: { id }, data: { status: "QUEUED" } });
    await enqueueUnique("leadImport", "import-batch", { id }, { jobId: `lead-import-${id}` });
    return NextResponse.json({ queued: true, id }, { status: 202 });
  } catch (error) { return apiError(error); }
}
