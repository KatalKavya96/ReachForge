import { randomUUID } from "node:crypto";
import { google, gmail_v1 } from "googleapis";
import { getEnv } from "../env";
import { decryptSecret } from "../security/crypto";

export type GmailSendInput = { raw: string; threadId?: string; idempotencyKey: string };
export type GmailSendOutput = { messageId: string; threadId?: string; historyId?: string; raw?: unknown };
export type GmailInboundMessage = { providerMessageId: string; threadId?: string; historyId?: string; from: string; to: string; subject: string; body: string; messageIdHeader?: string; inReplyTo?: string; references?: string; receivedAt: Date; headers: Record<string, string> };

export interface GmailProvider {
  name: string;
  send(input: GmailSendInput): Promise<GmailSendOutput>;
  profile(): Promise<{ email: string; historyId?: string }>;
  sync(historyId?: string): Promise<{ historyId?: string; messages: GmailInboundMessage[] }>;
  healthCheck(): Promise<{ ok: boolean; detail?: string }>;
}

export function googleOAuthClient() {
  const env = getEnv();
  return new google.auth.OAuth2(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_REDIRECT_URI);
}

function headerMap(headers: gmail_v1.Schema$MessagePartHeader[] = []) {
  return Object.fromEntries(headers.flatMap((header) => header.name && header.value ? [[header.name.toLowerCase(), header.value]] : []));
}

function decodeBody(data?: string | null) {
  return data ? Buffer.from(data, "base64url").toString("utf8") : "";
}

function plainBody(part?: gmail_v1.Schema$MessagePart | null): string {
  if (!part) return "";
  if (part.mimeType === "text/plain" && part.body?.data) return decodeBody(part.body.data);
  for (const child of part.parts ?? []) {
    const value = plainBody(child);
    if (value) return value;
  }
  if (part.mimeType === "text/html" && part.body?.data) return decodeBody(part.body.data).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return "";
}

export class FakeGmailProvider implements GmailProvider {
  name = "fake-gmail";
  constructor(private email = "fake-sender@reachforge.local") {}
  async send(input: GmailSendInput) { const id = `fake-${input.idempotencyKey.replace(/[^a-z0-9]/gi, "-")}`; return { messageId: id, threadId: `thread-${id}`, historyId: String(Date.now()), raw: { dryRun: true } }; }
  async profile() { return { email: this.email, historyId: String(Date.now()) }; }
  async sync(historyId?: string) { return { historyId: historyId ?? String(Date.now()), messages: [] }; }
  async healthCheck() { return { ok: true }; }
}

export class GoogleGmailProvider implements GmailProvider {
  name = "gmail";
  private gmail: gmail_v1.Gmail;
  constructor(encryptedRefreshToken: string) {
    const auth = googleOAuthClient();
    auth.setCredentials({ refresh_token: decryptSecret(encryptedRefreshToken) });
    this.gmail = google.gmail({ version: "v1", auth });
  }

  async send(input: GmailSendInput) {
    const response = await this.gmail.users.messages.send({ userId: "me", requestBody: { raw: input.raw, threadId: input.threadId } });
    if (!response.data.id) throw new Error("Gmail did not return a message id");
    return { messageId: response.data.id, threadId: response.data.threadId ?? undefined, historyId: response.data.historyId ?? undefined, raw: response.data };
  }

  async profile() {
    const response = await this.gmail.users.getProfile({ userId: "me" });
    if (!response.data.emailAddress) throw new Error("Gmail profile did not return an email address");
    return { email: response.data.emailAddress.toLowerCase(), historyId: response.data.historyId ?? undefined };
  }

  private async message(id: string): Promise<GmailInboundMessage | null> {
    const response = await this.gmail.users.messages.get({ userId: "me", id, format: "full" });
    const message = response.data;
    const headers = headerMap(message.payload?.headers ?? []);
    if (!message.id || !headers.from || !headers.to) return null;
    return {
      providerMessageId: message.id,
      threadId: message.threadId ?? undefined,
      historyId: message.historyId ?? undefined,
      from: headers.from,
      to: headers.to,
      subject: headers.subject ?? "(no subject)",
      body: plainBody(message.payload),
      messageIdHeader: headers["message-id"],
      inReplyTo: headers["in-reply-to"],
      references: headers.references,
      receivedAt: new Date(Number(message.internalDate ?? Date.now())),
      headers,
    };
  }

  async sync(historyId?: string) {
    const ids = new Set<string>();
    let latestHistoryId = historyId;
    if (historyId) {
      try {
        let pageToken: string | undefined;
        do {
          const response = await this.gmail.users.history.list({ userId: "me", startHistoryId: historyId, historyTypes: ["messageAdded"], pageToken });
          latestHistoryId = response.data.historyId ?? latestHistoryId;
          for (const history of response.data.history ?? []) for (const added of history.messagesAdded ?? []) if (added.message?.id) ids.add(added.message.id);
          pageToken = response.data.nextPageToken ?? undefined;
        } while (pageToken);
      } catch {
        historyId = undefined;
      }
    }
    if (!historyId) {
      const after = Math.floor(Date.now() / 1000) - getEnv().GMAIL_POLL_LOOKBACK_DAYS * 86_400;
      const response = await this.gmail.users.messages.list({ userId: "me", q: `in:inbox after:${after}`, maxResults: 100 });
      for (const item of response.data.messages ?? []) if (item.id) ids.add(item.id);
      latestHistoryId = (await this.profile()).historyId;
    }
    const messages = (await Promise.all([...ids].map((id) => this.message(id)))).filter((item): item is GmailInboundMessage => Boolean(item));
    return { historyId: latestHistoryId, messages };
  }

  async healthCheck() {
    try { await this.profile(); return { ok: true }; }
    catch (error) { return { ok: false, detail: error instanceof Error ? error.message : "Gmail health check failed" }; }
  }
}

export function getGmailProvider(sender: { email: string; encryptedRefreshToken: string | null }): GmailProvider {
  const env = getEnv();
  if (env.FAKE_GMAIL || env.DEMO_MODE) return new FakeGmailProvider(sender.email);
  if (!sender.encryptedRefreshToken) throw new Error("Sender does not have a Google refresh token");
  return new GoogleGmailProvider(sender.encryptedRefreshToken);
}

export function fakeInbound(overrides: Partial<GmailInboundMessage> = {}): GmailInboundMessage {
  const id = randomUUID();
  return { providerMessageId: `fake-reply-${id}`, threadId: `fake-thread-${id}`, from: "lead@example.com", to: "sender@example.com", subject: "Re: Hello", body: "Interested, please send more information.", receivedAt: new Date(), headers: {}, ...overrides };
}
