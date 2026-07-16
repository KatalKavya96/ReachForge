import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { emailDraftSchema, validateDraftEvidence } from "@/lib/services/ai";

const selectedDraftSchema = emailDraftSchema.extend({ modelVersion: z.string().min(1).max(100), promptVersion: z.string().min(1).max(100) });

export async function POST(request: NextRequest) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const input = z.object({ leadId: z.string(), campaignId: z.string(), draft: selectedDraftSchema }).parse(await request.json());
    const [campaign, lead] = await Promise.all([
      db.campaign.findFirstOrThrow({ where: { id: input.campaignId, workspaceId: auth.workspaceId } }),
      db.lead.findFirstOrThrow({ where: { id: input.leadId, workspaceId: auth.workspaceId }, include: { researchResults: { where: { status: "COMPLETE" }, orderBy: { researchedAt: "desc" }, take: 1 } } }),
    ]);
    if (!["DRAFT", "REVIEW"].includes(campaign.status)) return NextResponse.json({ error: "Generated content can only be applied before launch" }, { status: 409 });
    const evidence = z.array(z.object({ id: z.string(), url: z.string(), snippet: z.string() })).parse(lead.researchResults[0]?.rawEvidence ?? []);
    validateDraftEvidence(input.draft, evidence);
    const steps = [{ delayDays: 0, subject: input.draft.subject, body: input.draft.firstEmail }, ...input.draft.followUps];
    const applied = await db.$transaction(steps.map((step, index) => db.sequenceStep.upsert({
      where: { campaignId_position: { campaignId: campaign.id, position: index + 1 } },
      update: { ...step, approvalStatus: "GENERATED", approvedAt: null, lockedAt: null, personalizationExplanation: input.draft.personalizationExplanation, researchReferences: input.draft.researchReferences, qualityWarnings: input.draft.qualityWarnings, modelVersion: input.draft.modelVersion, promptVersion: input.draft.promptVersion },
      create: { campaignId: campaign.id, position: index + 1, ...step, approvalStatus: "GENERATED", personalizationExplanation: input.draft.personalizationExplanation, researchReferences: input.draft.researchReferences, qualityWarnings: input.draft.qualityWarnings, modelVersion: input.draft.modelVersion, promptVersion: input.draft.promptVersion },
    })));
    await db.auditLog.create({ data: { workspaceId: auth.workspaceId, userId: auth.session.userId, action: "sequence.ai_variant.applied", entityType: "Campaign", entityId: campaign.id, metadata: { leadId: lead.id, stepCount: applied.length, modelVersion: input.draft.modelVersion, promptVersion: input.draft.promptVersion } } });
    return NextResponse.json({ steps: applied }, { status: 201 });
  } catch (error) { return apiError(error); }
}
