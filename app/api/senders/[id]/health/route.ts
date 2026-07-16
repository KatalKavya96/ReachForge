import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { getGmailProvider } from "@/lib/providers/gmail";
import { evaluateSenderSafety } from "@/lib/services/deliverability";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    const sender = await db.senderAccount.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId } });
    const provider = await getGmailProvider(sender).healthCheck();
    const safety = await evaluateSenderSafety(id);
    return NextResponse.json({ provider, safety });
  } catch (error) { return apiError(error); }
}
