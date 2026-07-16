import type { Campaign, Lead, VerificationResult } from "@prisma/client";
import { db } from "../db";
import { getEnv } from "../env";
import { getVerificationProvider } from "../providers/verification";

export function verificationIsFresh(result: Pick<VerificationResult, "verifiedAt"> | null, maxAgeDays = getEnv().VERIFICATION_MAX_AGE_DAYS) {
  return Boolean(result && result.verifiedAt.getTime() > Date.now() - maxAgeDays * 86_400_000);
}

export function verificationEligible(status: VerificationResult["status"], campaign: Pick<Campaign, "allowRisky" | "allowCatchAll">) {
  if (status === "DELIVERABLE") return true;
  if (status === "RISKY") return campaign.allowRisky;
  if (status === "CATCH_ALL") return campaign.allowCatchAll;
  return false;
}

export async function verifyLead(lead: Pick<Lead, "id" | "email" | "workspaceId">, providerName?: string) {
  const provider = getVerificationProvider(providerName);
  let output;
  try {
    output = await provider.verifyOne(lead.email);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Verification provider failed";
    await db.$transaction([
      db.providerUsage.create({ data: { workspaceId: lead.workspaceId, provider: provider.name, usageType: "VERIFICATION", success: false, errorCode: detail.slice(0, 100) } }),
      db.senderAccount.updateMany({ where: { workspaceId: lead.workspaceId, status: "HEALTHY" }, data: { status: "PAUSED", pausedAt: new Date(), pauseReason: "Email verification infrastructure is unavailable" } }),
      db.deliverabilityEvent.create({ data: { workspaceId: lead.workspaceId, type: "PROVIDER_ERROR", provider: provider.name, detail: `Verification unavailable: ${detail}` } }),
    ]);
    throw error;
  }
  return db.$transaction(async (tx) => {
    const result = await tx.verificationResult.create({
      data: { leadId: lead.id, provider: provider.name, status: output.status, riskReason: output.riskReason, rawResponse: output.raw as object | undefined },
    });
    await tx.providerUsage.create({ data: { workspaceId: lead.workspaceId, provider: provider.name, usageType: "VERIFICATION", success: true } });
    if (output.status === "UNDELIVERABLE") {
      await tx.suppression.upsert({
        where: { workspaceId_normalizedEmail: { workspaceId: lead.workspaceId, normalizedEmail: lead.email.toLowerCase() } },
        update: { reason: "INVALID_EMAIL", source: provider.name },
        create: { workspaceId: lead.workspaceId, email: lead.email, normalizedEmail: lead.email.toLowerCase(), reason: "INVALID_EMAIL", source: provider.name },
      });
      await tx.lead.update({ where: { id: lead.id }, data: { status: "SUPPRESSED" } });
    }
    return result;
  });
}
