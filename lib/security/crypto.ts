import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getEncryptionKey, getEnv } from "../env";

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function applicationSecret(kind: "session" | "unsubscribe") {
  const env = getEnv();
  const configured = kind === "session" ? env.SESSION_SECRET : env.UNSUBSCRIBE_SIGNING_SECRET;
  if (configured) return configured;
  if (env.NODE_ENV === "production" && !env.DEMO_MODE) throw new Error(`${kind} signing secret is not configured`);
  return `reachforge-development-${kind}-secret-change-before-production`;
}

export function keyedHash(value: string, kind: "session" | "unsubscribe" = "session") {
  return createHmac("sha256", applicationSecret(kind)).update(value).digest("hex");
}

export function constantTimeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function encryptSecret(plaintext: string) {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

function decodeBase64Url(value: string, field: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error(`Invalid encrypted secret ${field}`);
  const decoded = Buffer.from(value, "base64url");
  if (decoded.toString("base64url") !== value) throw new Error(`Invalid encrypted secret ${field}`);
  return decoded;
}

export function decryptSecret(payload: string) {
  const [version, ivValue, tagValue, encryptedValue] = payload.split(":");
  if (version !== "v1" || !ivValue || !tagValue || !encryptedValue) throw new Error("Invalid encrypted secret payload");
  const decipher = createDecipheriv("aes-256-gcm", getEncryptionKey(), decodeBase64Url(ivValue, "IV"));
  decipher.setAuthTag(decodeBase64Url(tagValue, "authentication tag"));
  return Buffer.concat([decipher.update(decodeBase64Url(encryptedValue, "ciphertext")), decipher.final()]).toString("utf8");
}

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

export function createSignedOpaqueToken() {
  const opaque = randomToken(32);
  const signature = createHmac("sha256", applicationSecret("unsubscribe")).update(opaque).digest("base64url");
  return `${opaque}.${signature}`;
}

export function verifySignedOpaqueToken(token: string) {
  const [opaque, signature] = token.split(".");
  if (!opaque || !signature) throw new Error("Invalid opaque token");
  const expected = createHmac("sha256", applicationSecret("unsubscribe")).update(opaque).digest("base64url");
  if (!constantTimeEqual(signature, expected)) throw new Error("Invalid opaque token signature");
  return token;
}

export function signOpaqueToken(payload: Record<string, string>, expiresAt: Date) {
  const encoded = Buffer.from(JSON.stringify({ ...payload, exp: expiresAt.getTime() })).toString("base64url");
  const signature = createHmac("sha256", applicationSecret("unsubscribe")).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifyOpaqueToken(token: string): Record<string, string> & { exp: number } {
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) throw new Error("Invalid token");
  const expected = createHmac("sha256", applicationSecret("unsubscribe")).update(encoded).digest("base64url");
  if (!constantTimeEqual(signature, expected)) throw new Error("Invalid token signature");
  const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Record<string, string> & { exp: number };
  if (!payload.exp || payload.exp < Date.now()) throw new Error("Expired token");
  return payload;
}
