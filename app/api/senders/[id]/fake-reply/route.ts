import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { apiError } from "@/lib/http";
import { fakeInbound } from "@/lib/providers/gmail";
import { persistInboundReply } from "@/lib/services/replies";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    if (!getEnv().DEMO_MODE && getEnv().NODE_ENV !== "test") return NextResponse.json({ error: "Fake replies are only available in demo or test mode" }, { status: 403 });
    const { id } = await params;
    const sender = await db.senderAccount.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId } });
    const input = z.object({ from: z.string().email(), subject: z.string().min(1), body: z.string().min(1), threadId: z.string().optional() }).parse(await request.json());
    const reply = await persistInboundReply(sender.id, fakeInbound({ from: input.from, to: sender.email, subject: input.subject, body: input.body, threadId: input.threadId }));
    return reply ? NextResponse.json(reply, { status: 201 }) : NextResponse.json({ error: "No matching lead for fake reply" }, { status: 404 });
  } catch (error) { return apiError(error); }
}
