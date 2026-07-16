import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { generateEmailDraft, generateEmailVariants } from "@/lib/services/ai";
import { checkRateLimit } from "@/lib/rate-limit";
import { getEnv } from "@/lib/env";

export async function POST(request: NextRequest) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const env = getEnv();
    if (!(await checkRateLimit(`ai-draft:${auth.session.userId}`, env.API_RATE_LIMIT_MAX, env.API_RATE_LIMIT_WINDOW_SECONDS)).allowed) return NextResponse.json({ error: "AI drafting rate limit exceeded" }, { status: 429 });
    const input = z.object({ leadId: z.string(), campaignId: z.string(), variants: z.number().int().min(1).max(3).optional() }).parse(await request.json());
    const [lead, campaign] = await Promise.all([db.lead.findFirstOrThrow({ where: { id: input.leadId, workspaceId: auth.workspaceId } }), db.campaign.findFirstOrThrow({ where: { id: input.campaignId, workspaceId: auth.workspaceId } })]);
    if (input.variants && input.variants > 1) return NextResponse.json({ variants: await generateEmailVariants({ leadId: lead.id, campaignId: campaign.id, count: input.variants }) });
    return NextResponse.json(await generateEmailDraft({ leadId: lead.id, campaignId: campaign.id }));
  } catch (error) { return apiError(error); }
}
