import type { GmailInboundMessage } from "../providers/gmail";
import { z } from "zod";
import { db } from "../db";
import { getEnv } from "../env";

const emailPattern = /<?([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})>?/i;

export function extractEmail(value: string) {
  return value.match(emailPattern)?.[1]?.toLowerCase() ?? value.trim().toLowerCase();
}

export function classifyReply(subject: string, body: string) {
  const text = `${subject}\n${body}`.toLowerCase();
  if (/unsubscribe|remove me|stop emailing|opt.?out/.test(text)) return { classification: "UNSUBSCRIBE" as const, confidence: 0.99 };
  if (/out of (the )?office|automatic reply|auto.?reply|vacation/.test(text)) return { classification: "OUT_OF_OFFICE" as const, confidence: 0.97 };
  if (/mailer-daemon|delivery status notification|undeliverable|message blocked/.test(text)) return { classification: "AUTOMATIC_RESPONSE" as const, confidence: 0.98 };
  if (/not interested|no thanks|do not contact/.test(text)) return { classification: "NOT_INTERESTED" as const, confidence: 0.96 };
  if (/next quarter|not now|later|circle back/.test(text)) return { classification: "NOT_NOW" as const, confidence: 0.88 };
  if (/speak to|contact my|cc.?ing|introduce you/.test(text)) return { classification: "REFERRAL" as const, confidence: 0.85 };
  if (/interested|sounds good|let.?s talk|book|meeting|call/.test(text)) return { classification: "INTERESTED" as const, confidence: 0.9 };
  if (text.includes("?")) return { classification: "QUESTION" as const, confidence: 0.8 };
  return { classification: "UNKNOWN" as const, confidence: 0.4 };
}

const aiClassificationSchema = z.object({
  classification: z.enum(["INTERESTED", "QUESTION", "REFERRAL", "NOT_NOW", "NOT_INTERESTED", "UNSUBSCRIBE", "OUT_OF_OFFICE", "AUTOMATIC_RESPONSE", "UNKNOWN"]),
  confidence: z.number().min(0).max(1),
  summary: z.string().max(1000),
});

function responseOutputText(data: unknown) {
  const record = data as { output_text?: string; output?: Array<{ content?: Array<{ type?: string; text?: string }> }> };
  return record.output_text ?? record.output?.flatMap((item) => item.content ?? []).find((item) => item.type === "output_text")?.text ?? "";
}

export async function classifyReplyWithFallback(subject: string, body: string) {
  const deterministic = classifyReply(subject, body);
  const env = getEnv();
  if (deterministic.confidence >= 0.8 || !env.OPENAI_API_KEY) return { ...deterministic, source: "rules", summary: body.replace(/\s+/g, " ").trim().slice(0, 500) };
  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.OPENAI_API_KEY}` },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({ model: env.OPENAI_MODEL, store: false, max_output_tokens: 500, input: [{ role: "system", content: "Classify this inbound sales email. Use UNKNOWN when evidence is ambiguous. Provide a short factual summary." }, { role: "user", content: JSON.stringify({ subject, body }) }], text: { format: { type: "json_schema", name: "reply_classification", strict: true, schema: { type: "object", additionalProperties: false, properties: { classification: { type: "string", enum: ["INTERESTED", "QUESTION", "REFERRAL", "NOT_NOW", "NOT_INTERESTED", "UNSUBSCRIBE", "OUT_OF_OFFICE", "AUTOMATIC_RESPONSE", "UNKNOWN"] }, confidence: { type: "number", minimum: 0, maximum: 1 }, summary: { type: "string" } }, required: ["classification", "confidence", "summary"] } } } }),
    });
    if (!response.ok) throw new Error(`OpenAI classification failed with status ${response.status}`);
    return { ...aiClassificationSchema.parse(JSON.parse(responseOutputText(await response.json()))), source: "openai" };
  } catch {
    return { ...deterministic, source: "rules-fallback", summary: body.replace(/\s+/g, " ").trim().slice(0, 500) };
  }
}

export async function persistInboundReply(senderId: string, message: GmailInboundMessage) {
  const sender = await db.senderAccount.findUniqueOrThrow({ where: { id: senderId } });
  const fromEmail = extractEmail(message.from);
  const lead = await db.lead.findUnique({ where: { workspaceId_normalizedEmail: { workspaceId: sender.workspaceId, normalizedEmail: fromEmail } } });
  if (!lead) return null;
  const outbound = await db.sentMessage.findFirst({ where: { leadId: lead.id, senderId, OR: [{ providerThreadId: message.threadId }, { rfcMessageId: message.inReplyTo }] }, orderBy: { sentAt: "desc" } });
  const classified = await classifyReplyWithFallback(message.subject, message.body);
  return db.$transaction(async (tx) => {
    const reply = await tx.reply.upsert({
      where: { providerMessageId: message.providerMessageId },
      update: {},
      create: { workspaceId: sender.workspaceId, campaignId: outbound?.campaignId, leadId: lead.id, senderId, sentMessageId: outbound?.id, providerMessageId: message.providerMessageId, providerThreadId: message.threadId, fromEmail, toEmail: extractEmail(message.to), subject: message.subject, body: message.body, receivedAt: message.receivedAt, classification: classified.classification, classificationConfidence: classified.confidence, classificationSource: classified.source, aiSummary: classified.summary, rawHeaders: message.headers },
    });
    await tx.lead.update({ where: { id: lead.id }, data: { status: classified.classification === "NOT_INTERESTED" ? "NOT_INTERESTED" : "REPLIED" } });
    await tx.campaignEnrollment.updateMany({ where: { leadId: lead.id, status: "ACTIVE" }, data: { status: "STOPPED", stoppedAt: message.receivedAt, stopReason: `reply:${classified.classification.toLowerCase()}` } });
    await tx.scheduledMessage.updateMany({ where: { leadId: lead.id, status: "PENDING" }, data: { status: "CANCELLED", lastError: "Lead replied" } });
    if (classified.classification === "UNSUBSCRIBE") {
      await tx.suppression.upsert({ where: { workspaceId_normalizedEmail: { workspaceId: sender.workspaceId, normalizedEmail: lead.normalizedEmail } }, update: { reason: "UNSUBSCRIBE", source: "reply" }, create: { workspaceId: sender.workspaceId, email: lead.email, normalizedEmail: lead.normalizedEmail, reason: "UNSUBSCRIBE", source: "reply" } });
      await tx.lead.update({ where: { id: lead.id }, data: { status: "SUPPRESSED" } });
    }
    if (classified.source === "openai") await tx.providerUsage.create({ data: { workspaceId: sender.workspaceId, provider: "openai", usageType: "AI_GENERATION", success: true, metadata: { purpose: "reply-classification", model: getEnv().OPENAI_MODEL } } });
    return reply;
  });
}

export async function syncSenderReplies(senderId: string) {
  const sender = await db.senderAccount.findUniqueOrThrow({ where: { id: senderId } });
  const { getGmailProvider } = await import("../providers/gmail");
  const provider = getGmailProvider(sender);
  try {
    const result = await provider.sync(sender.googleHistoryId ?? undefined);
    const replies = await Promise.all(result.messages.map((message) => persistInboundReply(senderId, message)));
    await db.$transaction([
      db.senderAccount.update({ where: { id: senderId }, data: { googleHistoryId: result.historyId, lastSyncAt: new Date(), status: sender.status === "REAUTH_REQUIRED" ? "HEALTHY" : undefined, reauthRequiredAt: null } }),
      db.providerUsage.create({ data: { workspaceId: sender.workspaceId, provider: provider.name, usageType: "EMAIL_SYNC", units: result.messages.length || 1, success: true } }),
    ]);
    return replies.filter(Boolean);
  } catch (error) {
    await db.senderAccount.update({ where: { id: senderId }, data: { status: "REAUTH_REQUIRED", reauthRequiredAt: new Date(), pauseReason: error instanceof Error ? error.message : "Reply sync failed" } });
    await db.deliverabilityEvent.create({ data: { workspaceId: sender.workspaceId, senderId, type: "AUTH_FAILURE", provider: provider.name, detail: error instanceof Error ? error.message : "Reply sync failed" } });
    await db.providerUsage.create({ data: { workspaceId: sender.workspaceId, provider: provider.name, usageType: "EMAIL_SYNC", success: false, errorCode: error instanceof Error ? error.message.slice(0, 100) : "sync-failed" } });
    throw error;
  }
}
