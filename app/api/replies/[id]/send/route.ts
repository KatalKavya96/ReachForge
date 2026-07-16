import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { apiError } from "@/lib/http";
import { getGmailProvider } from "@/lib/providers/gmail";
import { buildMimeMessage } from "@/lib/services/mime";
import { createUnsubscribeToken } from "@/lib/services/suppression";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    const input = z.object({ subject: z.string().min(1).max(200), body: z.string().min(1).max(10000), approved: z.literal(true) }).parse(await request.json());
    const reply = await db.reply.findFirstOrThrow({ where: { id, workspaceId: auth.workspaceId }, include: { sender: true, sentMessage: true, lead: true } });
    if (!reply.sentMessage) throw new Error("Cannot reply without an associated outbound message");
    const key = `manual-reply:${reply.id}:${Date.now()}`;
    const rfcMessageId = `<${createHash("sha256").update(key).digest("hex").slice(0, 32)}@reachforge.local>`;
    const token = await createUnsubscribeToken(auth.workspaceId, reply.leadId, reply.lead.email);
    const unsubscribeUrl = `${getEnv().APP_URL}/unsubscribe/${encodeURIComponent(token)}`;
    const raw = buildMimeMessage({ fromEmail: reply.sender.email, displayName: reply.sender.displayName, replyTo: reply.sender.replyTo, to: reply.fromEmail, subject: input.subject, body: input.body, messageId: rfcMessageId, inReplyTo: reply.sentMessage.rfcMessageId, references: [reply.sentMessage.referencesHeader, reply.sentMessage.rfcMessageId].filter(Boolean).join(" "), unsubscribeUrl, idempotencyKey: key });
    const provider = getGmailProvider(reply.sender);
    const result = await provider.send({ raw, threadId: reply.providerThreadId ?? undefined, idempotencyKey: key });
    const sent = await db.sentMessage.create({ data: { campaignId: reply.sentMessage.campaignId, enrollmentId: reply.sentMessage.enrollmentId, leadId: reply.leadId, senderId: reply.senderId, sequenceStepId: reply.sentMessage.sequenceStepId, direction: "OUTBOUND", status: "SENT", subject: input.subject, body: input.body, providerMessageId: result.messageId, providerThreadId: result.threadId, rfcMessageId, inReplyTo: reply.sentMessage.rfcMessageId, referencesHeader: reply.sentMessage.rfcMessageId, providerResponse: result.raw as object | undefined, sentAt: new Date() } });
    await db.providerUsage.create({ data: { workspaceId: auth.workspaceId, provider: provider.name, usageType: "EMAIL_SEND", success: true, metadata: { purpose: "manual-reply" } } });
    await db.reply.update({ where: { id }, data: { unread: false } });
    await db.auditLog.create({ data: { workspaceId: auth.workspaceId, userId: auth.session.userId, action: "reply.sent", entityType: "SentMessage", entityId: sent.id } });
    return NextResponse.json(sent, { status: 201 });
  } catch (error) { return apiError(error); }
}
