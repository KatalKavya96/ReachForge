import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { DateTime } from "luxon";
import { db } from "../db";
import { isSuppressed } from "./suppression";
import { verificationEligible, verificationIsFresh } from "./verification";

function deterministicFraction(seed: string) {
  return createHash("sha256").update(seed).digest().readUInt32BE(0) / 0xffffffff;
}

export function nextBusinessTime(input: { after: Date; timezone: string; businessDays: number[]; startMinute: number; endMinute: number; jitterSeed?: string }) {
  let cursor = DateTime.fromJSDate(input.after, { zone: input.timezone });
  if (!cursor.isValid) throw new Error(`Invalid campaign timezone: ${input.timezone}`);
  for (let attempt = 0; attempt < 14; attempt += 1) {
    const start = cursor.startOf("day").plus({ minutes: input.startMinute });
    const end = cursor.startOf("day").plus({ minutes: input.endMinute });
    if (input.businessDays.includes(cursor.weekday)) {
      if (cursor < start) cursor = start;
      if (cursor >= start && cursor < end) {
        const remainingSeconds = Math.max(0, Math.floor(end.diff(cursor, "seconds").seconds));
        const jitter = input.jitterSeed ? Math.floor(remainingSeconds * deterministicFraction(input.jitterSeed)) : 0;
        return cursor.plus({ seconds: jitter }).toUTC().toJSDate();
      }
    }
    cursor = cursor.plus({ days: 1 }).startOf("day");
  }
  throw new Error("Unable to find a sending window in the next 14 days");
}

export function isInsideSendingWindow(now: Date, campaign: { timezone: string; businessDays: number[]; businessStartMinute: number; businessEndMinute: number }) {
  const local = DateTime.fromJSDate(now, { zone: campaign.timezone });
  const minute = local.hour * 60 + local.minute;
  return campaign.businessDays.includes(local.weekday) && minute >= campaign.businessStartMinute && minute < campaign.businessEndMinute;
}

export async function scheduleEnrollment(enrollmentId: string) {
  const enrollment = await db.campaignEnrollment.findUniqueOrThrow({ where: { id: enrollmentId }, include: { campaign: true, lead: true } });
  const step = await db.sequenceStep.findUnique({ where: { campaignId_position: { campaignId: enrollment.campaignId, position: enrollment.nextStepPosition } } });
  if (!step || enrollment.status !== "ACTIVE" || !enrollment.campaign.senderId) return null;
  const base = new Date(Date.now() + step.delayDays * 86_400_000);
  const latest = await db.scheduledMessage.findFirst({ where: { senderId: enrollment.campaign.senderId, status: "PENDING" }, orderBy: { scheduledFor: "desc" }, select: { scheduledFor: true } });
  const range = Math.max(0, enrollment.campaign.maximumSpacingSeconds - enrollment.campaign.minimumSpacingSeconds);
  const spacingSeconds = enrollment.campaign.minimumSpacingSeconds + Math.floor(range * deterministicFraction(`${enrollment.id}:${step.id}:spacing`));
  const afterLatest = latest ? new Date(latest.scheduledFor.getTime() + spacingSeconds * 1000) : base;
  const candidate = afterLatest > base ? afterLatest : base;
  const scheduledFor = nextBusinessTime({ after: candidate, timezone: enrollment.campaign.timezone, businessDays: enrollment.campaign.businessDays, startMinute: enrollment.campaign.businessStartMinute, endMinute: enrollment.campaign.businessEndMinute });
  return db.scheduledMessage.upsert({
    where: { enrollmentId_sequenceStepId: { enrollmentId, sequenceStepId: step.id } },
    update: {},
    create: { campaignId: enrollment.campaignId, enrollmentId, leadId: enrollment.leadId, senderId: enrollment.campaign.senderId, sequenceStepId: step.id, scheduledFor, idempotencyKey: `send:${enrollment.id}:${step.id}` },
  });
}

export async function finalPreSendCheck(scheduledMessageId: string, now = new Date()) {
  return db.$transaction(async (tx) => {
    const message = await tx.scheduledMessage.findUniqueOrThrow({
      where: { id: scheduledMessageId },
      include: { campaign: { include: { workspace: { include: { settings: true } } } }, sender: true, lead: { include: { verificationResults: { orderBy: { verifiedAt: "desc" }, take: 1 }, replies: { take: 1 } } }, enrollment: true, sequenceStep: true, sentMessage: true },
    });
    const failures: string[] = [];
    if (message.status !== "PENDING") failures.push("message-not-pending");
    if (message.sentMessage) failures.push("already-sent");
    if (message.campaign.status !== "LIVE") failures.push("campaign-not-live");
    if (message.sender.status !== "HEALTHY") failures.push("sender-not-healthy");
    if (message.enrollment.status !== "ACTIVE") failures.push("enrollment-stopped");
    if (message.lead.replies.length) failures.push("lead-replied");
    if (message.lead.manualStoppedAt) failures.push("lead-manually-stopped");
    if (await isSuppressed(message.campaign.workspaceId, message.lead.email)) failures.push("lead-suppressed");
    const verification = message.lead.verificationResults[0];
    if (!verification || !verificationIsFresh(verification, message.campaign.workspace.settings?.verificationMaxAgeDays) || !verificationEligible(verification.status, message.campaign)) failures.push("verification-ineligible");
    if (!isInsideSendingWindow(now, message.campaign)) failures.push("outside-sending-window");
    const dayStart = DateTime.fromJSDate(now, { zone: message.campaign.timezone }).startOf("day").toUTC().toJSDate();
    const dayEnd = DateTime.fromJSDate(now, { zone: message.campaign.timezone }).endOf("day").toUTC().toJSDate();
    const [campaignSent, senderSent] = await Promise.all([
      tx.sentMessage.count({ where: { campaignId: message.campaignId, status: "SENT", sentAt: { gte: dayStart, lte: dayEnd } } }),
      tx.sentMessage.count({ where: { senderId: message.senderId, status: "SENT", sentAt: { gte: dayStart, lte: dayEnd } } }),
    ]);
    if (campaignSent >= message.campaign.dailyLimit) failures.push("campaign-capacity-exceeded");
    if (senderSent >= message.sender.dailyLimit) failures.push("sender-capacity-exceeded");
    if (failures.length) return { ok: false as const, failures, message };
    await tx.scheduledMessage.update({ where: { id: message.id }, data: { status: "PROCESSING", lockedAt: now, attempts: { increment: 1 } } });
    return { ok: true as const, failures: [], message };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
