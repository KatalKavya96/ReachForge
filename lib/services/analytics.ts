import { DateTime } from "luxon";
import { db } from "../db";

export async function aggregateDailyMetrics(date = new Date()) {
  const day = DateTime.fromJSDate(date).toUTC().startOf("day");
  const start = day.toJSDate();
  const end = day.endOf("day").toJSDate();
  const [campaigns, senders] = await Promise.all([db.campaign.findMany({ select: { id: true } }), db.senderAccount.findMany({ select: { id: true } })]);
  for (const campaign of campaigns) {
    const [sent, replies, positiveReplies, meetings, unsubscribes, hardBounces, softBounces, queued, failed] = await Promise.all([
      db.sentMessage.count({ where: { campaignId: campaign.id, status: "SENT", sentAt: { gte: start, lte: end } } }),
      db.reply.count({ where: { campaignId: campaign.id, receivedAt: { gte: start, lte: end } } }),
      db.reply.count({ where: { campaignId: campaign.id, classification: "INTERESTED", receivedAt: { gte: start, lte: end } } }),
      db.reply.count({ where: { campaignId: campaign.id, meetingStatus: { not: null }, receivedAt: { gte: start, lte: end } } }),
      db.reply.count({ where: { campaignId: campaign.id, classification: "UNSUBSCRIBE", receivedAt: { gte: start, lte: end } } }),
      db.deliverabilityEvent.count({ where: { sender: { campaigns: { some: { id: campaign.id } } }, type: "HARD_BOUNCE", occurredAt: { gte: start, lte: end } } }),
      db.deliverabilityEvent.count({ where: { sender: { campaigns: { some: { id: campaign.id } } }, type: "SOFT_BOUNCE", occurredAt: { gte: start, lte: end } } }),
      db.scheduledMessage.count({ where: { campaignId: campaign.id, createdAt: { gte: start, lte: end } } }),
      db.scheduledMessage.count({ where: { campaignId: campaign.id, status: { in: ["FAILED", "DEAD_LETTER"] }, updatedAt: { gte: start, lte: end } } }),
    ]);
    await db.dailyCampaignMetric.upsert({ where: { campaignId_date: { campaignId: campaign.id, date: start } }, update: { messagesQueued: queued, messagesSent: sent, deliveryFailures: failed, replies, positiveReplies, meetings, unsubscribes, hardBounces, softBounces }, create: { campaignId: campaign.id, date: start, messagesQueued: queued, messagesSent: sent, deliveryFailures: failed, replies, positiveReplies, meetings, unsubscribes, hardBounces, softBounces } });
  }
  for (const sender of senders) {
    const [sent, replies, unsubscribes, hardBounces, softBounces, complaints, providerErrors] = await Promise.all([
      db.sentMessage.count({ where: { senderId: sender.id, status: "SENT", sentAt: { gte: start, lte: end } } }),
      db.reply.count({ where: { senderId: sender.id, receivedAt: { gte: start, lte: end } } }),
      db.reply.count({ where: { senderId: sender.id, classification: "UNSUBSCRIBE", receivedAt: { gte: start, lte: end } } }),
      db.deliverabilityEvent.count({ where: { senderId: sender.id, type: "HARD_BOUNCE", occurredAt: { gte: start, lte: end } } }),
      db.deliverabilityEvent.count({ where: { senderId: sender.id, type: "SOFT_BOUNCE", occurredAt: { gte: start, lte: end } } }),
      db.deliverabilityEvent.count({ where: { senderId: sender.id, type: "COMPLAINT", occurredAt: { gte: start, lte: end } } }),
      db.deliverabilityEvent.count({ where: { senderId: sender.id, type: "PROVIDER_ERROR", occurredAt: { gte: start, lte: end } } }),
    ]);
    await db.dailySenderMetric.upsert({ where: { senderId_date: { senderId: sender.id, date: start } }, update: { sent, replies, unsubscribes, hardBounces, softBounces, complaints, providerErrors }, create: { senderId: sender.id, date: start, sent, replies, unsubscribes, hardBounces, softBounces, complaints, providerErrors } });
  }
}

export async function dashboardAnalytics(workspaceId: string, from?: Date, to?: Date) {
  const dateFilter = from || to ? { gte: from, lte: to } : undefined;
  const [campaigns, leads, sent, replies, positive, meetings, suppressions, providerUsage, sequenceSteps, stepReplies, senders] = await Promise.all([
    db.campaign.findMany({ where: { workspaceId, status: { not: "ARCHIVED" } }, include: { dailyMetrics: { where: dateFilter ? { date: dateFilter } : undefined }, _count: { select: { enrollments: true } } }, orderBy: { createdAt: "desc" } }),
    db.lead.count({ where: { workspaceId } }),
    db.sentMessage.count({ where: { campaign: { workspaceId }, sentAt: dateFilter } }),
    db.reply.count({ where: { workspaceId, receivedAt: dateFilter } }),
    db.reply.count({ where: { workspaceId, classification: "INTERESTED", receivedAt: dateFilter } }),
    db.reply.count({ where: { workspaceId, meetingStatus: { not: null }, receivedAt: dateFilter } }),
    db.suppression.count({ where: { workspaceId, createdAt: dateFilter } }),
    db.providerUsage.groupBy({ by: ["provider", "usageType"], where: { workspaceId, occurredAt: dateFilter }, _sum: { units: true, estimatedCost: true } }),
    db.sequenceStep.findMany({ where: { campaign: { workspaceId } }, include: { campaign: { select: { name: true } }, _count: { select: { sentMessages: { where: { status: "SENT", sentAt: dateFilter } } } } }, orderBy: [{ campaignId: "asc" }, { position: "asc" }] }),
    db.reply.findMany({ where: { workspaceId, receivedAt: dateFilter, sentMessageId: { not: null } }, select: { classification: true, meetingStatus: true, sentMessage: { select: { sequenceStepId: true } } } }),
    db.senderAccount.findMany({ where: { workspaceId }, include: { dailyMetrics: { where: dateFilter ? { date: dateFilter } : undefined } }, orderBy: { email: "asc" } }),
  ]);
  const metricRows = campaigns.flatMap((campaign) => campaign.dailyMetrics);
  const sum = (field: keyof (typeof metricRows)[number]) => metricRows.reduce((total, row) => total + Number(row[field] ?? 0), 0);
  const groupCampaigns = (field: "service" | "segment" | "region") => Object.values(campaigns.reduce<Record<string, { label: string; campaigns: number; sent: number; replies: number; positiveReplies: number; meetings: number }>>((groups, campaign) => {
    const label = campaign[field];
    const group = groups[label] ?? { label, campaigns: 0, sent: 0, replies: 0, positiveReplies: 0, meetings: 0 };
    group.campaigns += 1;
    for (const row of campaign.dailyMetrics) { group.sent += row.messagesSent; group.replies += row.replies; group.positiveReplies += row.positiveReplies; group.meetings += row.meetings; }
    groups[label] = group;
    return groups;
  }, {}));
  const repliesByStep = stepReplies.reduce<Record<string, { replies: number; positiveReplies: number; meetings: number }>>((map, reply) => {
    const stepId = reply.sentMessage?.sequenceStepId;
    if (!stepId) return map;
    const row = map[stepId] ?? { replies: 0, positiveReplies: 0, meetings: 0 };
    row.replies += 1; if (reply.classification === "INTERESTED") row.positiveReplies += 1; if (reply.meetingStatus) row.meetings += 1; map[stepId] = row; return map;
  }, {});
  const sequencePerformance = sequenceSteps.map((step) => ({ id: step.id, campaign: step.campaign.name, position: step.position, sent: step._count.sentMessages, ...(repliesByStep[step.id] ?? { replies: 0, positiveReplies: 0, meetings: 0 }) }));
  const senderPerformance = senders.map((sender) => ({ id: sender.id, email: sender.email, status: sender.status, healthScore: sender.healthScore, sent: sender.dailyMetrics.reduce((total, row) => total + row.sent, 0), replies: sender.dailyMetrics.reduce((total, row) => total + row.replies, 0), unsubscribes: sender.dailyMetrics.reduce((total, row) => total + row.unsubscribes, 0), hardBounces: sender.dailyMetrics.reduce((total, row) => total + row.hardBounces, 0), complaints: sender.dailyMetrics.reduce((total, row) => total + row.complaints, 0), providerErrors: sender.dailyMetrics.reduce((total, row) => total + row.providerErrors, 0) }));
  return {
    totals: { leads, leadsImported: sum("leadsImported"), leadsQualified: sum("leadsQualified"), leadsVerified: sum("leadsVerified"), messagesQueued: sum("messagesQueued"), sent, deliveryFailures: sum("deliveryFailures"), replies, positive, meetings, suppressions, unsubscribes: sum("unsubscribes"), hardBounces: sum("hardBounces"), softBounces: sum("softBounces"), replyRate: sent ? replies / sent : 0, positiveReplyRate: sent ? positive / sent : 0, meetingRate: sent ? meetings / sent : 0, unsubscribeRate: sent ? sum("unsubscribes") / sent : 0, bounceRate: sent ? (sum("hardBounces") + sum("softBounces")) / sent : 0 },
    campaigns,
    sequencePerformance,
    senderPerformance,
    breakdowns: { service: groupCampaigns("service"), segment: groupCampaigns("segment"), region: groupCampaigns("region") },
    providerUsage,
  };
}
