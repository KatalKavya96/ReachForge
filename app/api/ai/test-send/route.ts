import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { apiError } from "@/lib/http";
import { FakeGmailProvider, getGmailProvider } from "@/lib/providers/gmail";
import { buildMimeMessage } from "@/lib/services/mime";
import { emailSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  try {
    const auth = await requireApiSession(request, { admin: true });
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const input = z.object({ senderId: z.string(), to: emailSchema, subject: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(10000), approved: z.literal(true) }).parse(await request.json());
    const sender = await db.senderAccount.findFirstOrThrow({ where: { id: input.senderId, workspaceId: auth.workspaceId } });
    const env = getEnv();
    const allowed = env.INTERNAL_TEST_RECIPIENTS.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
    if (!env.DEMO_MODE && !env.FAKE_GMAIL && !allowed.includes(input.to)) return NextResponse.json({ error: "Recipient is not in INTERNAL_TEST_RECIPIENTS" }, { status: 403 });
    const key = `internal-test:${sender.id}:${Date.now()}`;
    const messageId = `<${createHash("sha256").update(key).digest("hex").slice(0, 32)}@reachforge.local>`;
    const raw = buildMimeMessage({ fromEmail: sender.email, displayName: sender.displayName, replyTo: sender.replyTo, to: input.to, subject: input.subject, body: input.body, messageId, idempotencyKey: key });
    const provider = env.DEMO_MODE || env.FAKE_GMAIL ? new FakeGmailProvider(sender.email) : getGmailProvider(sender);
    const result = await provider.send({ raw, idempotencyKey: key });
    await db.auditLog.create({ data: { workspaceId: auth.workspaceId, userId: auth.session.userId, action: "email.internal_test.sent", entityType: "SenderAccount", entityId: sender.id, metadata: { recipient: input.to, provider: provider.name, providerMessageId: result.messageId } } });
    return NextResponse.json({ sent: true, provider: provider.name, messageId: result.messageId });
  } catch (error) { return apiError(error); }
}
