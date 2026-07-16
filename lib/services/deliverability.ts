import { DateTime } from "luxon";
import { db } from "../db";

export async function evaluateSenderSafety(senderId: string) {
  const sender = await db.senderAccount.findUniqueOrThrow({ where: { id: senderId }, include: { workspace: { include: { settings: true } } } });
  const settings = sender.workspace.settings;
  const since = DateTime.utc().minus({ days: 7 }).toJSDate();
  const [sent, hardBounces, complaints, providerErrors] = await Promise.all([
    db.sentMessage.count({ where: { senderId, status: "SENT", sentAt: { gte: since } } }),
    db.deliverabilityEvent.count({ where: { senderId, type: "HARD_BOUNCE", occurredAt: { gte: since } } }),
    db.deliverabilityEvent.count({ where: { senderId, type: "COMPLAINT", occurredAt: { gte: since } } }),
    db.deliverabilityEvent.count({ where: { senderId, type: { in: ["AUTH_FAILURE", "PROVIDER_ERROR", "SUPPRESSION_FAILURE"] }, occurredAt: { gte: since } } }),
  ]);
  const hardBounceRate = sent ? (hardBounces / sent) * 100 : 0;
  const complaintRate = sent ? (complaints / sent) * 100 : 0;
  const stale = !sender.lastSyncAt || sender.lastSyncAt.getTime() < Date.now() - (settings?.replySyncStaleMinutes ?? 30) * 60_000;
  const reasons: string[] = [];
  if (sender.status === "REAUTH_REQUIRED") reasons.push("Google authentication requires attention");
  if (hardBounceRate >= (settings?.hardBouncePausePercent ?? 2)) reasons.push(`Hard-bounce rate ${hardBounceRate.toFixed(2)}% exceeds threshold`);
  if (complaints > 0 && complaintRate >= (settings?.complaintPausePercent ?? 0.1)) reasons.push("Complaint signal received");
  if (stale && sent > 0) reasons.push("Reply synchronization is stale");
  if (providerErrors > 0) reasons.push("Recent provider or suppression processing failure");
  const todayStart = DateTime.utc().startOf("day").toJSDate();
  const todaySent = await db.sentMessage.count({ where: { senderId, status: "SENT", sentAt: { gte: todayStart } } });
  if (todaySent > sender.dailyLimit) reasons.push("Daily sender capacity exceeded");
  const healthScore = Math.max(0, Math.round(100 - hardBounceRate * 10 - complaintRate * 20 - providerErrors * 5 - (stale && sent > 0 ? 15 : 0)));
  if (reasons.length) {
    await db.$transaction([
      db.senderAccount.update({ where: { id: senderId }, data: { status: "PAUSED", pausedAt: new Date(), pauseReason: reasons.join("; "), healthScore } }),
      db.scheduledMessage.updateMany({ where: { senderId, status: "PENDING" }, data: { status: "CANCELLED", lastError: `Sender paused: ${reasons.join("; ")}` } }),
    ]);
  } else {
    await db.senderAccount.update({ where: { id: senderId }, data: { healthScore, lastHealthCheckAt: new Date() } });
  }
  return { paused: reasons.length > 0, reasons, healthScore, hardBounceRate, complaintRate, todaySent };
}

export async function evaluateAllSenders() {
  const senders = await db.senderAccount.findMany({ select: { id: true } });
  return Promise.all(senders.map(({ id }) => evaluateSenderSafety(id)));
}
