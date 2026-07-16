import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { generateReplyDraft } from "@/lib/services/ai";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    return NextResponse.json(await generateReplyDraft(id, auth.workspaceId));
  } catch (error) { return apiError(error); }
}
