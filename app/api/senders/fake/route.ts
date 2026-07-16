import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { apiError } from "@/lib/http";

export async function POST(request: NextRequest) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    if (!getEnv().DEMO_MODE && getEnv().NODE_ENV !== "test") return NextResponse.json({ error: "Fake senders are only available in demo or test mode" }, { status: 403 });
    const input = z.object({ email: z.string().email(), displayName: z.string().min(1), dailyLimit: z.number().int().min(1).max(100).default(20) }).parse(await request.json());
    const sender = await db.senderAccount.upsert({ where: { workspaceId_email: { workspaceId: auth.workspaceId, email: input.email.toLowerCase() } }, update: { displayName: input.displayName, status: "HEALTHY", dailyLimit: input.dailyLimit }, create: { workspaceId: auth.workspaceId, email: input.email.toLowerCase(), displayName: input.displayName, status: "HEALTHY", dailyLimit: input.dailyLimit, lastSyncAt: new Date() } });
    return NextResponse.json(sender, { status: 201 });
  } catch (error) { return apiError(error); }
}
