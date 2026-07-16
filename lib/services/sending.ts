import { createHash } from "node:crypto";
import { db } from "../db";
import { getEnv } from "../env";
import { FakeGmailProvider, getGmailProvider } from "../providers/gmail";
import { createUnsubscribeToken } from "./suppression";
import { buildMimeMessage } from "./mime";
import { finalPreSendCheck, scheduleEnrollment } from "./scheduling";
import { liveSendingStatus } from "./activation";

function render(template: string, values: Record<string, string>) {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_match, key: string) => values[key] ?? "");
}

export async function processScheduledMessage(scheduledMessageId: string, options: { dryRun?: boolean } = {}) {
  const existing = await db.sentMessage.findUnique({ where: { scheduledMessageId } });
  if (existing?.status === "SENT") return { sent: true, idempotent: true, sentMessage: existing };
  if (existing) throw new Error("A prior delivery attempt has an uncertain outcome; automatic resend is blocked");
  const check = await finalPreSendCheck(scheduledMessageId);
  if (!check.ok) {
    await db.scheduledMessage.update({ where: { id: scheduledMessageId }, data: { status: "CANCELLED", lastError: check.failures.join(",") } });
    return { sent: false, failures: check.failures };
  }
  const { message } = check;
  const env = getEnv();
  if (!options.dryRun && !env.ENABLE_LIVE_SEND) {
    await db.scheduledMessage.update({ where: { id: message.id }, data: { status: "PENDING", lockedAt: null, lastError: "Live sending is locked" } });
    return { sent: false, dryRunRequired: true, failures: ["live-send-locked"] };
  }
  if (!options.dryRun) {
    const activation = await liveSendingStatus(message.campaign.workspaceId);
    if (!activation.allowed) {
      await db.scheduledMessage.update({ where: { id: message.id }, data: { status: "PENDING", lockedAt: null, lastError: `Activation checklist incomplete: ${activation.missing.join(",")}` } });
      return { sent: false, dryRunRequired: true, failures: ["activation-checklist-incomplete"] };
    }
  }
  const research = await db.leadResearchResult.findFirst({ where: { leadId: message.leadId, status: "COMPLETE" }, orderBy: { researchedAt: "desc" } });
  const structured = (research?.structuredResearch ?? {}) as { suggestedOutcome?: string; signals?: Array<{ text: string }> };
  const values = {
    first_name: message.lead.firstName || "there", company: message.lead.company, segment: message.campaign.segment,
    research_signal: structured.signals?.[0]?.text || "an opportunity worth validating", desired_outcome: message.campaign.desiredOutcome || structured.suggestedOutcome || "improve a focused business outcome",
    recommended_service: message.campaign.service, value_add: message.campaign.offer,
  };
  const subject = render(message.sequenceStep.subject, values).trim();
  const visibleOptOut = `\n\nIf this is not relevant, you can opt out here: {{unsubscribe_url}}`;
  const token = await createUnsubscribeToken(message.campaign.workspaceId, message.leadId, message.lead.email);
  const unsubscribeUrl = `${env.APP_URL}/unsubscribe/${encodeURIComponent(token)}`;
  const body = render(`${message.sequenceStep.body}${visibleOptOut}`, { ...values, unsubscribe_url: unsubscribeUrl }).trim();
  const rfcMessageId = `<${createHash("sha256").update(message.idempotencyKey).digest("hex").slice(0, 32)}@reachforge.local>`;
  const sentRecord = await db.sentMessage.create({ data: { campaignId: message.campaignId, enrollmentId: message.enrollmentId, leadId: message.leadId, senderId: message.senderId, sequenceStepId: message.sequenceStepId, scheduledMessageId: message.id, status: "QUEUED", subject, body, rfcMessageId } });
  const provider = options.dryRun ? new FakeGmailProvider(message.sender.email) : getGmailProvider(message.sender);
  try {
    const raw = buildMimeMessage({ fromEmail: message.sender.email, displayName: message.sender.displayName, replyTo: message.sender.replyTo, to: message.lead.email, subject, body, messageId: rfcMessageId, unsubscribeUrl, idempotencyKey: message.idempotencyKey });
    const result = await provider.send({ raw, idempotencyKey: message.idempotencyKey });
    const updated = await db.$transaction(async (tx) => {
      const sent = await tx.sentMessage.update({ where: { id: sentRecord.id }, data: { status: "SENT", providerMessageId: result.messageId, providerThreadId: result.threadId, providerResponse: { ...(result.raw as object ?? {}), dryRun: Boolean(options.dryRun) }, sentAt: new Date() } });
      await tx.scheduledMessage.update({ where: { id: message.id }, data: { status: "SENT", lastError: null } });
      await tx.lead.update({ where: { id: message.leadId }, data: { status: "CONTACTED" } });
      await tx.providerUsage.create({ data: { workspaceId: message.campaign.workspaceId, provider: provider.name, usageType: "EMAIL_SEND", success: true, metadata: { dryRun: Boolean(options.dryRun) } } });
      const nextPosition = message.sequenceStep.position + 1;
      const remaining = await tx.sequenceStep.findUnique({ where: { campaignId_position: { campaignId: message.campaignId, position: nextPosition } } });
      await tx.campaignEnrollment.update({ where: { id: message.enrollmentId }, data: remaining ? { nextStepPosition: nextPosition } : { status: "COMPLETED", completedAt: new Date() } });
      return sent;
    });
    if (await db.campaignEnrollment.findFirst({ where: { id: message.enrollmentId, status: "ACTIVE" } })) await scheduleEnrollment(message.enrollmentId);
    return { sent: true, sentMessage: updated };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Provider send failed";
    await db.$transaction([
      db.sentMessage.update({ where: { id: sentRecord.id }, data: { status: "FAILED", failureReason: detail } }),
      db.scheduledMessage.update({ where: { id: message.id }, data: { status: "FAILED", lastError: detail } }),
      db.senderAccount.update({ where: { id: message.senderId }, data: { status: "PAUSED", pausedAt: new Date(), pauseReason: "Provider delivery state is uncertain" } }),
      db.deliverabilityEvent.create({ data: { workspaceId: message.campaign.workspaceId, senderId: message.senderId, type: "PROVIDER_ERROR", provider: provider.name, detail } }),
      db.providerUsage.create({ data: { workspaceId: message.campaign.workspaceId, provider: provider.name, usageType: "EMAIL_SEND", success: false, errorCode: detail.slice(0, 100) } }),
    ]);
    throw error;
  }
}
