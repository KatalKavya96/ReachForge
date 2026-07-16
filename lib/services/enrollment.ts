import { db } from "../db";
import { isSuppressed } from "./suppression";
import { scheduleEnrollment } from "./scheduling";
import { verificationEligible, verificationIsFresh } from "./verification";

export async function enrollLead(campaignId: string, leadId: string) {
  const [campaign, lead] = await Promise.all([
    db.campaign.findUniqueOrThrow({ where: { id: campaignId }, include: { workspace: { include: { settings: true } } } }),
    db.lead.findUniqueOrThrow({ where: { id: leadId }, include: { verificationResults: { orderBy: { verifiedAt: "desc" }, take: 1 } } }),
  ]);
  if (campaign.workspaceId !== lead.workspaceId) throw new Error("Lead and campaign belong to different workspaces");
  if (await isSuppressed(campaign.workspaceId, lead.email)) throw new Error("Lead is permanently suppressed");
  const verification = lead.verificationResults[0];
  if (!verification || !verificationIsFresh(verification, campaign.workspace.settings?.verificationMaxAgeDays)) throw new Error("Lead requires current email verification");
  if (!verificationEligible(verification.status, campaign)) throw new Error(`Lead verification status ${verification.status} is not eligible for this campaign`);
  if (!campaign.senderId) throw new Error("Campaign requires a sender before enrollment");
  const enrollment = await db.campaignEnrollment.create({ data: { campaignId, leadId, status: "ACTIVE" } });
  await db.lead.update({ where: { id: leadId }, data: { status: "ENROLLED" } });
  await scheduleEnrollment(enrollment.id);
  return enrollment;
}

export async function stopEnrollment(enrollmentId: string, reason: string) {
  return db.$transaction(async (tx) => {
    const enrollment = await tx.campaignEnrollment.update({ where: { id: enrollmentId }, data: { status: "STOPPED", stoppedAt: new Date(), stopReason: reason } });
    await tx.scheduledMessage.updateMany({ where: { enrollmentId, status: "PENDING" }, data: { status: "CANCELLED", lastError: reason } });
    return enrollment;
  });
}
