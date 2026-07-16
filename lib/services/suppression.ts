import { db } from "../db";
import { createSignedOpaqueToken, keyedHash, verifySignedOpaqueToken } from "../security/crypto";

export async function isSuppressed(workspaceId: string, email: string) {
  return Boolean(await db.suppression.findUnique({ where: { workspaceId_normalizedEmail: { workspaceId, normalizedEmail: email.toLowerCase() } }, select: { id: true } }));
}

export async function suppressEmail(input: { workspaceId: string; email: string; reason: "UNSUBSCRIBE" | "MANUAL" | "HARD_BOUNCE" | "COMPLAINT" | "INVALID_EMAIL"; source: string; detail?: string; leadId?: string }) {
  const normalizedEmail = input.email.toLowerCase();
  return db.$transaction(async (tx) => {
    const suppression = await tx.suppression.upsert({
      where: { workspaceId_normalizedEmail: { workspaceId: input.workspaceId, normalizedEmail } },
      update: { reason: input.reason, source: input.source, detail: input.detail },
      create: { workspaceId: input.workspaceId, email: input.email, normalizedEmail, reason: input.reason, source: input.source, detail: input.detail },
    });
    const leads = await tx.lead.findMany({ where: { workspaceId: input.workspaceId, normalizedEmail }, select: { id: true } });
    const leadIds = input.leadId ? [input.leadId] : leads.map((lead) => lead.id);
    if (leadIds.length) {
      await tx.lead.updateMany({ where: { id: { in: leadIds } }, data: { status: "SUPPRESSED" } });
      await tx.campaignEnrollment.updateMany({ where: { leadId: { in: leadIds }, status: "ACTIVE" }, data: { status: "STOPPED", stoppedAt: new Date(), stopReason: input.reason.toLowerCase() } });
      await tx.scheduledMessage.updateMany({ where: { leadId: { in: leadIds }, status: "PENDING" }, data: { status: "CANCELLED", lastError: `Suppressed: ${input.reason}` } });
    }
    await tx.auditLog.create({ data: { workspaceId: input.workspaceId, action: "suppression.applied", entityType: "Suppression", entityId: suppression.id, metadata: { normalizedEmail, reason: input.reason, source: input.source, leadIds } } });
    return suppression;
  });
}

export async function createUnsubscribeToken(workspaceId: string, leadId: string, email: string) {
  const token = createSignedOpaqueToken();
  await db.unsubscribe.upsert({
    where: { workspaceId_normalizedEmail: { workspaceId, normalizedEmail: email.toLowerCase() } },
    update: { tokenHash: keyedHash(token, "unsubscribe"), source: "message-link" },
    create: { workspaceId, leadId, email, normalizedEmail: email.toLowerCase(), tokenHash: keyedHash(token, "unsubscribe"), source: "message-link" },
  });
  return token;
}

export async function unsubscribeWithToken(token: string, source = "public-endpoint") {
  verifySignedOpaqueToken(token);
  const record = await db.unsubscribe.findUnique({ where: { tokenHash: keyedHash(token, "unsubscribe") } });
  if (!record) throw new Error("Unknown unsubscribe token");
  await suppressEmail({ workspaceId: record.workspaceId, leadId: record.leadId ?? undefined, email: record.email, reason: "UNSUBSCRIBE", source });
  return record;
}
