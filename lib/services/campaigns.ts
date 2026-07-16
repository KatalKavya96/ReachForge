import type { CampaignStatus, Prisma } from "@prisma/client";
import { db } from "../db";
import { getVerificationProvider } from "../providers/verification";
import { verificationEligible, verificationIsFresh } from "./verification";

const transitions: Record<CampaignStatus, CampaignStatus[]> = {
  DRAFT: ["REVIEW", "ARCHIVED"],
  REVIEW: ["DRAFT", "LIVE", "ARCHIVED"],
  LIVE: ["PAUSED", "COMPLETED"],
  PAUSED: ["LIVE", "COMPLETED", "ARCHIVED"],
  COMPLETED: ["ARCHIVED"],
  ARCHIVED: [],
};

export function canTransition(from: CampaignStatus, to: CampaignStatus) {
  return transitions[from].includes(to);
}

export async function campaignSafetyChecks(campaignId: string) {
  const campaign = await db.campaign.findUniqueOrThrow({
    where: { id: campaignId },
    include: {
      sequence: true,
      sender: true,
      workspace: { include: { activationItems: true, settings: true } },
      enrollments: { where: { status: "ACTIVE" }, include: { lead: { include: { verificationResults: { orderBy: { verifiedAt: "desc" }, take: 1 } } } } },
    },
  });
  const checks: { key: string; passed: boolean; detail: string }[] = [];
  checks.push({ key: "sequence", passed: campaign.sequence.length > 0, detail: "At least one sequence step is required" });
  checks.push({ key: "approval", passed: !campaign.requireHumanApproval || campaign.sequence.every((step) => ["APPROVED", "LOCKED"].includes(step.approvalStatus)), detail: "All sequence steps require approval" });
  checks.push({ key: "sender", passed: campaign.sender?.status === "HEALTHY", detail: "An active healthy sender is required" });
  checks.push({ key: "hours", passed: campaign.businessDays.length > 0 && campaign.businessStartMinute < campaign.businessEndMinute, detail: "Valid sending days and hours are required" });
  checks.push({ key: "limits", passed: campaign.dailyLimit > 0 && Boolean(campaign.sender && campaign.sender.dailyLimit > 0), detail: "Campaign and sender capacity must be positive" });
  const eligible = campaign.enrollments.filter((enrollment) => {
    const result = enrollment.lead.verificationResults[0];
    return result && verificationIsFresh(result, campaign.workspace.settings?.verificationMaxAgeDays) && verificationEligible(result.status, campaign);
  });
  checks.push({ key: "eligible-leads", passed: eligible.length > 0, detail: "At least one currently verified eligible lead must be enrolled" });
  for (const key of ["unsubscribe_verified", "suppression_verified"]) {
    checks.push({ key, passed: campaign.workspace.activationItems.some((item) => item.key === key && item.passed), detail: `${key.replaceAll("_", " ")} must pass` });
  }
  const providerHealth = await getVerificationProvider().healthCheck();
  checks.push({ key: "verification-provider", passed: providerHealth.ok, detail: providerHealth.detail ?? "Verification provider is healthy" });
  return { campaign, checks, passing: checks.every((check) => check.passed) };
}

export async function transitionCampaign(campaignId: string, nextStatus: CampaignStatus, userId?: string) {
  const current = await db.campaign.findUniqueOrThrow({ where: { id: campaignId } });
  if (!canTransition(current.status, nextStatus)) throw new Error(`Invalid campaign transition: ${current.status} -> ${nextStatus}`);
  if (nextStatus === "LIVE") {
    const safety = await campaignSafetyChecks(campaignId);
    if (!safety.passing) throw new Error(`Campaign safety checks failed: ${safety.checks.filter((check) => !check.passed).map((check) => check.detail).join("; ")}`);
  }
  return db.$transaction(async (tx) => {
    const campaign = await tx.campaign.update({ where: { id: campaignId }, data: { status: nextStatus, launchedAt: nextStatus === "LIVE" && !current.launchedAt ? new Date() : undefined, completedAt: nextStatus === "COMPLETED" ? new Date() : undefined, archivedAt: nextStatus === "ARCHIVED" ? new Date() : undefined } });
    await tx.auditLog.create({ data: { workspaceId: current.workspaceId, userId, action: "campaign.status.changed", entityType: "Campaign", entityId: campaignId, metadata: { from: current.status, to: nextStatus } } });
    if (["PAUSED", "COMPLETED", "ARCHIVED"].includes(nextStatus)) await tx.scheduledMessage.updateMany({ where: { campaignId, status: "PENDING" }, data: { status: "CANCELLED", lastError: `Campaign ${nextStatus.toLowerCase()}` } });
    return campaign;
  });
}

export async function duplicateCampaign(campaignId: string, name?: string) {
  const source = await db.campaign.findUniqueOrThrow({ where: { id: campaignId }, include: { audience: true, sequence: true } });
  return db.campaign.create({ data: {
    workspaceId: source.workspaceId, senderId: source.senderId, name: name ?? `${source.name} copy`, region: source.region, segment: source.segment, service: source.service, offer: source.offer,
    desiredOutcome: source.desiredOutcome, dailyLimit: source.dailyLimit, timezone: source.timezone, businessDays: source.businessDays, businessStartMinute: source.businessStartMinute,
    businessEndMinute: source.businessEndMinute, minimumSpacingSeconds: source.minimumSpacingSeconds, maximumSpacingSeconds: source.maximumSpacingSeconds, allowRisky: source.allowRisky,
    allowCatchAll: source.allowCatchAll, requireHumanApproval: source.requireHumanApproval, audience: source.audience ? { create: { filters: source.audience.filters as Prisma.InputJsonValue, description: source.audience.description } } : undefined,
    sequence: { create: source.sequence.map((step) => ({ position: step.position, delayDays: step.delayDays, subject: step.subject, body: step.body, approvalStatus: "DRAFT" })) },
  } });
}
