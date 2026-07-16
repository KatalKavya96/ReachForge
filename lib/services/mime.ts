function cleanHeader(value: string) {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function encodedSubject(value: string) {
  return `=?UTF-8?B?${Buffer.from(cleanHeader(value), "utf8").toString("base64")}?=`;
}

export function buildMimeMessage(input: {
  fromEmail: string;
  displayName: string;
  replyTo?: string | null;
  to: string;
  subject: string;
  body: string;
  messageId: string;
  inReplyTo?: string | null;
  references?: string | null;
  unsubscribeUrl?: string;
  idempotencyKey: string;
}) {
  const body = Buffer.from(input.body.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64").replace(/(.{76})/g, "$1\r\n");
  const headers = [
    `From: "${cleanHeader(input.displayName).replaceAll('"', "'")}" <${cleanHeader(input.fromEmail)}>`,
    `To: ${cleanHeader(input.to)}`,
    `Reply-To: ${cleanHeader(input.replyTo || input.fromEmail)}`,
    `Subject: ${encodedSubject(input.subject)}`,
    `Message-ID: ${cleanHeader(input.messageId)}`,
    `Date: ${new Date().toUTCString()}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    `X-ReachForge-Idempotency-Key: ${cleanHeader(input.idempotencyKey)}`,
  ];
  if (input.unsubscribeUrl) headers.push(`List-Unsubscribe: <${cleanHeader(input.unsubscribeUrl)}>`, "List-Unsubscribe-Post: List-Unsubscribe=One-Click");
  if (input.inReplyTo) headers.push(`In-Reply-To: ${cleanHeader(input.inReplyTo)}`);
  if (input.references) headers.push(`References: ${cleanHeader(input.references)}`);
  return Buffer.from(`${headers.join("\r\n")}\r\n\r\n${body}`, "utf8").toString("base64url");
}
