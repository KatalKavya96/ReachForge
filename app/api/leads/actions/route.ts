import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { enqueueUnique } from "@/lib/queues";
import { suppressEmail } from "@/lib/services/suppression";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("verify"), leadIds: z.array(z.string()).min(1).max(500), provider: z.string().optional() }),
  z.object({ action: z.literal("research"), leadIds: z.array(z.string()).min(1).max(500) }),
  z.object({ action: z.literal("enroll"), leadIds: z.array(z.string()).min(1).max(500), campaignId: z.string() }),
  z.object({ action: z.literal("suppress"), leadIds: z.array(z.string()).min(1).max(500), reason: z.string().max(500).optional() }),
  z.object({ action: z.literal("stop"), leadIds: z.array(z.string()).min(1).max(500), reason: z.string().min(1).max(500) }),
]);

export async function POST(request: NextRequest) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const input = schema.parse(await request.json());
    const leads = await db.lead.findMany({ where: { workspaceId: auth.workspaceId, id: { in: input.leadIds } } });
    if (leads.length !== new Set(input.leadIds).size) return NextResponse.json({ error: "One or more leads were not found" }, { status: 404 });
    if (input.action === "verify") await Promise.all(leads.map((lead) => enqueueUnique("emailVerification", "verify-lead", { id: lead.id, provider: input.provider }, { jobId: `verify-${lead.id}` })));
    if (input.action === "research") await Promise.all(leads.map((lead) => enqueueUnique("leadResearch", "research-lead", { id: lead.id }, { jobId: `research-${lead.id}` })));
    if (input.action === "enroll") {
      await db.campaign.findFirstOrThrow({ where: { id: input.campaignId, workspaceId: auth.workspaceId } });
      await Promise.all(leads.map((lead) => enqueueUnique("enrollment", "enroll-lead", { leadId: lead.id, campaignId: input.campaignId }, { jobId: `enroll-${input.campaignId}-${lead.id}` })));
    }
    if (input.action === "suppress") await Promise.all(leads.map((lead) => suppressEmail({ workspaceId: auth.workspaceId, leadId: lead.id, email: lead.email, reason: "MANUAL", source: "admin", detail: input.reason })));
    if (input.action === "stop") {
      await db.lead.updateMany({ where: { id: { in: input.leadIds } }, data: { manualStoppedAt: new Date(), manualStopReason: input.reason } });
      await db.campaignEnrollment.updateMany({ where: { leadId: { in: input.leadIds }, status: "ACTIVE" }, data: { status: "STOPPED", stoppedAt: new Date(), stopReason: input.reason } });
      await db.scheduledMessage.updateMany({ where: { leadId: { in: input.leadIds }, status: "PENDING" }, data: { status: "CANCELLED", lastError: input.reason } });
    }
    await db.auditLog.create({ data: { workspaceId: auth.workspaceId, userId: auth.session.userId, action: `lead.bulk.${input.action}`, entityType: "Lead", metadata: { leadIds: input.leadIds } } });
    return NextResponse.json({ accepted: leads.length, action: input.action }, { status: 202 });
  } catch (error) { return apiError(error); }
}
