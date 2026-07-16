import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { enqueueUnique } from "@/lib/queues";
import { liveSendingStatus } from "@/lib/services/activation";
import { checkRateLimit } from "@/lib/rate-limit";
import { getEnv } from "@/lib/env";

export async function POST(request: NextRequest) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const env = getEnv();
    if (!(await checkRateLimit(`send:${auth.session.userId}`, env.API_RATE_LIMIT_MAX, env.API_RATE_LIMIT_WINDOW_SECONDS)).allowed) return NextResponse.json({ error: "Send rate limit exceeded" }, { status: 429 });
    const input = z.object({ scheduledMessageId: z.string(), dryRun: z.boolean().default(true) }).parse(await request.json());
    const message = await db.scheduledMessage.findFirstOrThrow({ where: { id: input.scheduledMessageId, campaign: { workspaceId: auth.workspaceId } } });
    const activation = await liveSendingStatus(auth.workspaceId);
    if (!input.dryRun && !activation.allowed) return NextResponse.json({ error: "Live sending is locked", activation }, { status: 423 });
    await enqueueUnique("scheduledSending", "send-message", { id: message.id, dryRun: input.dryRun }, { jobId: `scheduled-send-${message.id}` });
    return NextResponse.json({ queued: true, dryRun: input.dryRun, activation }, { status: 202 });
  } catch (error) { return apiError(error); }
}
