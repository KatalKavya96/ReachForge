import { DateTime } from "luxon";
import { db } from "../db";
import { getEnv } from "../env";
import { liveSendingStatus } from "./activation";

function titleCase(value: string) { return value.toLowerCase().replace(/(^|_)([a-z])/g, (_match, space, letter) => `${space ? " " : ""}${letter.toUpperCase()}`); }
function colorFor(value: string) { return ["violet", "cyan", "amber", "rose"][value.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0) % 4]; }

export async function getDashboardData(workspaceId: string) {
  const todayStart = DateTime.utc().startOf("day").toJSDate();
  const [campaignRows, leadRows, senderRows, replyRows, totals, activation, settings, recentAudit, recentDelivery] = await Promise.all([
    db.campaign.findMany({ where: { workspaceId, status: { not: "ARCHIVED" } }, include: { sequence: { orderBy: { position: "asc" } }, _count: { select: { enrollments: true, sentMessages: true, replies: true } }, replies: { select: { classification: true, meetingStatus: true } } }, orderBy: { updatedAt: "desc" } }),
    db.lead.findMany({ where: { workspaceId }, include: { verificationResults: { orderBy: { verifiedAt: "desc" }, take: 1 }, researchResults: { where: { status: "COMPLETE" }, orderBy: { researchedAt: "desc" }, take: 1 } }, orderBy: { updatedAt: "desc" }, take: 100 }),
    db.senderAccount.findMany({ where: { workspaceId }, include: { _count: { select: { sentMessages: true } } }, orderBy: { createdAt: "asc" } }),
    db.reply.findMany({ where: { workspaceId }, include: { lead: true, campaign: true, sentMessage: true }, orderBy: { receivedAt: "desc" }, take: 50 }),
    Promise.all([
      db.lead.count({ where: { workspaceId } }),
      db.lead.count({ where: { workspaceId, status: { in: ["READY", "ENROLLED", "CONTACTED", "REPLIED", "QUALIFIED"] } } }),
      db.sentMessage.count({ where: { campaign: { workspaceId }, status: "SENT" } }),
      db.reply.count({ where: { workspaceId } }),
      db.reply.count({ where: { workspaceId, classification: "INTERESTED" } }),
      db.reply.count({ where: { workspaceId, meetingStatus: { not: null } } }),
      db.suppression.count({ where: { workspaceId } }),
    ]),
    liveSendingStatus(workspaceId),
    db.workspaceSettings.findUnique({ where: { workspaceId } }),
    db.auditLog.findMany({ where: { workspaceId }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.deliverabilityEvent.findMany({ where: { workspaceId }, orderBy: { occurredAt: "desc" }, take: 10 }),
  ]);
  const [leadCount, qualified, sentCount, replyCount, positiveCount, meetingCount, suppressionCount] = totals;
  const campaigns = campaignRows.map((campaign) => {
    const positive = campaign.replies.filter((reply) => reply.classification === "INTERESTED").length;
    const meetings = campaign.replies.filter((reply) => reply.meetingStatus).length;
    return { id: campaign.id, name: campaign.name, segment: campaign.segment, offer: campaign.offer, service: campaign.service, region: campaign.region, status: titleCase(campaign.status), progress: campaign._count.enrollments ? Math.min(100, Math.round((campaign._count.sentMessages / campaign._count.enrollments) * 100)) : 0, leads: campaign._count.enrollments, sent: campaign._count.sentMessages, replies: campaign._count.replies, positive, meetings, color: colorFor(campaign.id), dailyLimit: campaign.dailyLimit, timezone: campaign.timezone, senderId: campaign.senderId, sequence: campaign.sequence.map((step) => ({ id: step.id, position: step.position, delayDays: step.delayDays, subject: step.subject, body: step.body, approvalStatus: titleCase(step.approvalStatus), qualityWarnings: step.qualityWarnings })) };
  });
  const leads = leadRows.map((lead) => ({ id: lead.id, name: [lead.firstName, lead.lastName].filter(Boolean).join(" ") || "Unknown contact", firstName: lead.firstName, lastName: lead.lastName, company: lead.company, title: lead.title || "", email: lead.email, country: lead.country, region: lead.region, website: lead.website, score: lead.fitScore ?? 0, status: titleCase(lead.status), signal: lead.signal || "Research pending", service: lead.bestService || "To be classified", verification: lead.verificationResults[0] ? titleCase(lead.verificationResults[0].status) : "Unverified", researched: Boolean(lead.researchResults[0]), tags: lead.tags }));
  const senders = await Promise.all(senderRows.map(async (sender) => ({ id: sender.id, email: sender.email, name: sender.displayName, status: sender.status === "CONNECTING" ? "Warming" : titleCase(sender.status), sent: await db.sentMessage.count({ where: { senderId: sender.id, status: "SENT", sentAt: { gte: todayStart } } }), limit: sender.dailyLimit, health: sender.healthScore, pauseReason: sender.pauseReason, lastSyncAt: sender.lastSyncAt?.toISOString() ?? null })));
  const conversations = replyRows.map((reply) => ({ id: reply.id, initials: `${reply.lead.firstName?.[0] ?? ""}${reply.lead.lastName?.[0] ?? ""}` || "?", name: [reply.lead.firstName, reply.lead.lastName].filter(Boolean).join(" ") || reply.fromEmail, company: reply.lead.company, preview: reply.body.slice(0, 120), receivedAt: reply.receivedAt.toISOString(), tag: titleCase(reply.classification), unread: reply.unread, subject: reply.subject, body: reply.body, aiSummary: reply.aiSummary, campaign: reply.campaign?.name ?? "Unknown campaign", lead: { id: reply.lead.id, title: reply.lead.title, score: reply.lead.fitScore, signal: reply.lead.signal, service: reply.lead.bestService, location: reply.lead.location || reply.lead.country, stage: reply.lead.stage }, outbound: reply.sentMessage ? { subject: reply.sentMessage.subject, body: reply.sentMessage.body, sentAt: reply.sentMessage.sentAt?.toISOString() } : null }));
  const activities = [
    ...replyRows.slice(0, 5).map((reply) => ({ title: `${titleCase(reply.classification)} reply from ${reply.lead.company}`, detail: reply.body.slice(0, 100), time: reply.receivedAt.toISOString(), tone: reply.classification === "INTERESTED" ? "positive" : "info" })),
    ...recentDelivery.map((event) => ({ title: titleCase(event.type), detail: event.detail ?? "Deliverability event", time: event.occurredAt.toISOString(), tone: ["HARD_BOUNCE", "COMPLAINT", "AUTH_FAILURE"].includes(event.type) ? "warning" : "neutral" })),
    ...recentAudit.map((event) => ({ title: titleCase(event.action.replaceAll(".", "_")), detail: event.entityType ? `${event.entityType} ${event.entityId ?? ""}` : "Administrative action", time: event.createdAt.toISOString(), tone: "neutral" })),
  ].sort((a, b) => b.time.localeCompare(a.time)).slice(0, 8);
  return {
    mode: getEnv().DEMO_MODE ? "demo" : "production",
    campaigns, leads, senders, conversations, activities,
    totals: { leads: leadCount, qualified, sent: sentCount, replies: replyCount, positive: positiveCount, meetings: meetingCount, suppressions: suppressionCount },
    settings,
    activation,
    integrations: { google: senders.some((sender) => !sender.email.endsWith(".example")), openai: Boolean(getEnv().OPENAI_API_KEY), apollo: Boolean(getEnv().APOLLO_API_KEY), zeroBounce: Boolean(getEnv().ZEROBOUNCE_API_KEY) },
  };
}
