import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { enrollLead } from "@/lib/services/enrollment";
import { transitionCampaign } from "@/lib/services/campaigns";
import { processScheduledMessage } from "@/lib/services/sending";
import { fakeInbound } from "@/lib/providers/gmail";
import { persistInboundReply } from "@/lib/services/replies";
import { createUnsubscribeToken, unsubscribeWithToken } from "@/lib/services/suppression";
import { aggregateDailyMetrics } from "@/lib/services/analytics";
import { getQueue } from "@/lib/queues";
import { evaluateSenderSafety } from "@/lib/services/deliverability";

describe("persistent dry-run outbound flow", () => {
  const suffix = randomUUID().slice(0, 8);
  let workspaceId = ""; let userId = ""; let campaignId = ""; let leadId = ""; let senderId = "";

  beforeAll(async () => {
    const workspace = await db.workspace.create({ data: {
      name: `Integration ${suffix}`,
      slug: `integration-${suffix}`,
      settings: { create: { verificationMaxAgeDays: 30 } },
      activationItems: { create: [{ key: "unsubscribe_verified", passed: true }, { key: "suppression_verified", passed: true }] },
    } });
    workspaceId = workspace.id;
    const user = await db.user.create({ data: { email: `integration-${suffix}@example.com`, displayName: "Integration Admin", passwordHash: "not-used", role: "ADMIN", memberships: { create: { workspaceId, role: "ADMIN" } } } });
    userId = user.id;
    const sender = await db.senderAccount.create({ data: { workspaceId, email: `sender-${suffix}@example.com`, displayName: "Integration Sender", status: "HEALTHY", dailyLimit: 20, lastSyncAt: new Date() } });
    senderId = sender.id;
    const campaign = await db.campaign.create({ data: {
      workspaceId, senderId, name: `Flow ${suffix}`, region: "India", segment: "Service businesses", service: "Automation", offer: "Workflow map",
      desiredOutcome: "reduce manual work", status: "DRAFT", dailyLimit: 20, timezone: "UTC", businessDays: [1, 2, 3, 4, 5, 6, 7], businessStartMinute: 0, businessEndMinute: 1440,
      sequence: { create: [
        { position: 1, delayDays: 0, subject: "Idea for {{company}}", body: "Hi {{first_name}}, worth discussing {{desired_outcome}}?", approvalStatus: "APPROVED", approvedAt: new Date() },
        { position: 2, delayDays: 1, subject: "Re: {{company}}", body: "One additional thought for {{company}}.", approvalStatus: "APPROVED", approvedAt: new Date() },
      ] },
    } });
    campaignId = campaign.id;
    const lead = await db.lead.create({ data: {
      workspaceId, firstName: "Test", lastName: "Lead", company: "Integration Co", email: `lead-${suffix}@example.com`, normalizedEmail: `lead-${suffix}@example.com`, status: "READY",
      verificationResults: { create: { provider: "fake", status: "DELIVERABLE", verifiedAt: new Date() } },
      researchResults: { create: {
        status: "COMPLETE",
        rawEvidence: [{ id: "e1", url: "https://example.com", snippet: "Integration Co uses manual workflows." }],
        sourceUrls: ["https://example.com"],
        structuredResearch: { signals: [{ text: "uses manual workflows", evidenceId: "e1" }] },
        confidenceScore: 0.9, fitScore: 90, recommendedService: "Automation", recommendationReason: "Manual workflows", researchedAt: new Date(),
      } },
    } });
    leadId = lead.id;
  });

  afterAll(async () => {
    await db.workspace.delete({ where: { id: workspaceId } }).catch(() => undefined);
    await db.user.delete({ where: { id: userId } }).catch(() => undefined);
  });

  it("deduplicates workspace emails", async () => {
    await expect(db.lead.create({ data: { workspaceId, company: "Duplicate", email: `LEAD-${suffix}@example.com`, normalizedEmail: `lead-${suffix}@example.com` } })).rejects.toMatchObject({ code: "P2002" });
  });

  it("enrolls once, sends idempotently, and stops after a reply", async () => {
    const enrollment = await enrollLead(campaignId, leadId);
    await expect(enrollLead(campaignId, leadId)).rejects.toMatchObject({ code: "P2002" });
    await transitionCampaign(campaignId, "REVIEW", userId);
    await transitionCampaign(campaignId, "LIVE", userId);
    const scheduled = await db.scheduledMessage.findFirstOrThrow({ where: { enrollmentId: enrollment.id, status: "PENDING" } });
    await db.scheduledMessage.update({ where: { id: scheduled.id }, data: { scheduledFor: new Date() } });
    const result = await processScheduledMessage(scheduled.id, { dryRun: true });
    expect(result.sent).toBe(true);
    const sent = await db.sentMessage.findUniqueOrThrow({ where: { scheduledMessageId: scheduled.id } });
    expect(sent.providerMessageId).toMatch(/^fake-/);
    const repeat = await processScheduledMessage(scheduled.id, { dryRun: true });
    expect(repeat.sent).toBe(true);
    expect(repeat.idempotent).toBe(true);
    const reply = await persistInboundReply(senderId, fakeInbound({ from: `lead-${suffix}@example.com`, to: `sender-${suffix}@example.com`, threadId: sent.providerThreadId ?? undefined, subject: `Re: ${sent.subject}`, body: "Interested, can we book a call?" }));
    expect(reply?.classification).toBe("INTERESTED");
    const stopped = await db.campaignEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } });
    expect(stopped.status).toBe("STOPPED");
    expect(await db.scheduledMessage.count({ where: { enrollmentId: enrollment.id, status: "PENDING" } })).toBe(0);
  });

  it("permanently suppresses through an idempotent unsubscribe token", async () => {
    const token = await createUnsubscribeToken(workspaceId, leadId, `lead-${suffix}@example.com`);
    await unsubscribeWithToken(token);
    await unsubscribeWithToken(token);
    expect(await db.suppression.count({ where: { workspaceId, normalizedEmail: `lead-${suffix}@example.com` } })).toBe(1);
  });

  it("automatically pauses a sender after a hard-bounce threshold breach", async () => {
    await db.deliverabilityEvent.create({ data: { workspaceId, senderId, type: "HARD_BOUNCE", detail: "Integration safety signal" } });
    const result = await evaluateSenderSafety(senderId);
    expect(result.paused).toBe(true);
    await expect(db.senderAccount.findUniqueOrThrow({ where: { id: senderId } })).resolves.toMatchObject({ status: "PAUSED" });
  });

  it("aggregates metrics and connects to BullMQ", async () => {
    await aggregateDailyMetrics();
    expect(await db.dailyCampaignMetric.count({ where: { campaignId } })).toBeGreaterThan(0);
    const queue = getQueue("metricsAggregation");
    const job = await queue.add("integration-test", {}, { jobId: `integration-${suffix}` });
    expect(job.id).toBe(`integration-${suffix}`);
    await job.remove();
  });
});
