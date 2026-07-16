import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { aggregateDailyMetrics } from "../lib/services/analytics";
import { transitionCampaign } from "../lib/services/campaigns";
import { enrollLead } from "../lib/services/enrollment";
import { persistInboundReply } from "../lib/services/replies";
import { processScheduledMessage } from "../lib/services/sending";
import { unsubscribeWithToken } from "../lib/services/suppression";

const runId = randomUUID().slice(0, 8);
const slug = `dry-run-${runId}`;
let workspaceId: string | undefined;

try {
  const workspace = await db.workspace.create({
    data: {
      name: `ReachForge dry run ${runId}`,
      slug,
      settings: { create: { defaultTimezone: "UTC", requireHumanApproval: true } },
      activationItems: { create: [
        { key: "unsubscribe_verified", passed: true, detail: "Automated dry-run assertion", checkedAt: new Date() },
        { key: "suppression_verified", passed: true, detail: "Automated dry-run assertion", checkedAt: new Date() },
      ] },
    },
  });
  workspaceId = workspace.id;
  const sender = await db.senderAccount.create({ data: { workspaceId, email: `sender-${runId}@example.com`, displayName: "Dry Run Sender", status: "HEALTHY", dailyLimit: 20, healthScore: 100 } });
  const campaign = await db.campaign.create({
    data: {
      workspaceId,
      senderId: sender.id,
      name: `Controlled dry run ${runId}`,
      region: "Global",
      segment: "Qualified test accounts",
      service: "Workflow automation",
      offer: "A concise workflow opportunity map",
      desiredOutcome: "reduce manual qualification work",
      timezone: "UTC",
      businessDays: [1, 2, 3, 4, 5, 6, 7],
      businessStartMinute: 0,
      businessEndMinute: 1440,
      dailyLimit: 10,
      audience: { create: { filters: { mode: "automated-dry-run" } } },
      sequence: { create: [
        { position: 1, delayDays: 0, subject: "A practical idea for {{company}}", body: "Hi {{first_name}},\n\nI noticed {{research_signal}}. Would {{desired_outcome}} be useful?", approvalStatus: "LOCKED", approvedAt: new Date(), lockedAt: new Date(), promptVersion: "dry-run-v1", modelVersion: "local-template" },
        { position: 2, delayDays: 2, subject: "Re: {{company}}", body: "Hi {{first_name}},\n\nOne additional thought: {{value_add}}. Useful?", approvalStatus: "LOCKED", approvedAt: new Date(), lockedAt: new Date(), promptVersion: "dry-run-v1", modelVersion: "local-template" },
      ] },
    },
  });
  const lead = await db.lead.create({
    data: {
      workspaceId,
      firstName: "Asha",
      lastName: "Rao",
      company: `Dry Run Company ${runId}`,
      title: "Founder",
      email: `lead-${runId}@example.com`,
      normalizedEmail: `lead-${runId}@example.com`,
      country: "India",
      region: "South Asia",
      website: "https://example.com",
      status: "READY",
      sources: { create: { provider: "dry-run", sourceUrl: "https://example.com", metadata: { licensed: true } } },
      verificationResults: { create: { provider: "fake-deterministic", status: "DELIVERABLE", rawResponse: { dryRun: true } } },
      researchResults: { create: { status: "COMPLETE", rawEvidence: [{ url: "https://example.com", snippet: "The public site describes a manually coordinated intake workflow." }], sourceUrls: ["https://example.com"], structuredResearch: { signals: [{ text: "a manually coordinated intake workflow", sourceUrl: "https://example.com" }] }, confidenceScore: 0.95, fitScore: 90, recommendedService: "Workflow automation", recommendationReason: "Evidence-backed manual workflow", researchedAt: new Date() } },
    },
  });

  const enrollment = await enrollLead(campaign.id, lead.id);
  await transitionCampaign(campaign.id, "REVIEW");
  await transitionCampaign(campaign.id, "LIVE");
  const scheduled = await db.scheduledMessage.findFirstOrThrow({ where: { enrollmentId: enrollment.id, status: "PENDING" } });
  await db.scheduledMessage.update({ where: { id: scheduled.id }, data: { scheduledFor: new Date() } });
  const delivery = await processScheduledMessage(scheduled.id, { dryRun: true });
  if (!delivery.sent || !delivery.sentMessage) throw new Error(`Dry-run delivery failed: ${JSON.stringify(delivery)}`);

  const reply = await persistInboundReply(sender.id, {
    providerMessageId: `dry-run-reply-${runId}`,
    threadId: delivery.sentMessage.providerThreadId ?? undefined,
    from: lead.email,
    to: sender.email,
    subject: `Re: ${delivery.sentMessage.subject}`,
    body: "Interested. Can we book a call next week?",
    receivedAt: new Date(),
    headers: {},
  });
  if (!reply) throw new Error("Dry-run reply was not associated with the lead");
  const stopped = await db.campaignEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } });
  if (stopped.status !== "STOPPED") throw new Error("Reply did not stop the enrollment");
  const pending = await db.scheduledMessage.count({ where: { enrollmentId: enrollment.id, status: "PENDING" } });
  if (pending !== 0) throw new Error("Reply did not cancel all pending follow-ups");

  const unsubscribeUrl = delivery.sentMessage.body.match(/https?:\/\/\S+\/unsubscribe\/([^\s]+)/);
  if (!unsubscribeUrl?.[1]) throw new Error("Sent message did not include a signed unsubscribe URL");
  await unsubscribeWithToken(decodeURIComponent(unsubscribeUrl[1]), "automated-dry-run");
  const suppression = await db.suppression.findUnique({ where: { workspaceId_normalizedEmail: { workspaceId, normalizedEmail: lead.normalizedEmail } } });
  if (!suppression) throw new Error("Unsubscribe did not create permanent suppression");

  await aggregateDailyMetrics();
  const metrics = await db.dailyCampaignMetric.findFirstOrThrow({ where: { campaignId: campaign.id }, orderBy: { date: "desc" } });
  process.stdout.write(`${JSON.stringify({ ok: true, mode: "forced-fake-gmail", campaign: campaign.name, messageStatus: delivery.sentMessage.status, replyClassification: reply.classification, enrollmentStatus: stopped.status, suppression: suppression.reason, metrics: { messagesSent: metrics.messagesSent, replies: metrics.replies, positiveReplies: metrics.positiveReplies } }, null, 2)}\n`);
} finally {
  if (workspaceId) await db.workspace.delete({ where: { id: workspaceId } }).catch(() => undefined);
  await db.$disconnect();
}
