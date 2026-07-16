import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import * as cheerio from "cheerio";
import robotsParser from "robots-parser";
import { z } from "zod";
import { db } from "../db";
import { getEnv } from "../env";
import { ensureRedisConnected } from "../redis";

export type ResearchEvidence = { id: string; url: string; snippet: string };

const synthesisSchema = z.object({
  description: z.string().max(1500),
  industry: z.string().max(200).nullable(),
  location: z.string().max(200).nullable(),
  productsOrServices: z.array(z.string().max(300)).max(12),
  visibleProblems: z.array(z.string().max(500)).max(12),
  signals: z.array(z.object({ text: z.string().max(500), evidenceId: z.string() })).max(12),
  recommendedService: z.string().max(200),
  suggestedOutcome: z.string().max(400),
  recommendationReason: z.string().max(800),
  confidenceScore: z.number().min(0).max(1),
  fitScore: z.number().int().min(0).max(100),
  claims: z.array(z.object({ text: z.string().max(500), evidenceId: z.string(), quote: z.string().max(500) })).max(20),
});

function isPrivateAddress(address: string) {
  if (address === "::1" || address === "0.0.0.0") return true;
  if (address.startsWith("fc") || address.startsWith("fd") || address.startsWith("fe80:")) return true;
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some(Number.isNaN)) return false;
  const [a, b] = parts;
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

export async function validatePublicUrl(value: string) {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only HTTP and HTTPS research URLs are allowed");
  if (url.username || url.password) throw new Error("Research URLs cannot include credentials");
  if (["localhost", "localhost.localdomain"].includes(url.hostname.toLowerCase()) || url.hostname.endsWith(".local")) throw new Error("Private hostnames are blocked");
  const literal = isIP(url.hostname);
  const addresses = literal ? [{ address: url.hostname }] : await lookup(url.hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateAddress(address))) throw new Error("Private or internal network addresses are blocked");
  return url;
}

async function throttleDomain(domain: string) {
  const delay = getEnv().RESEARCH_DOMAIN_THROTTLE_MS;
  if (!delay) return;
  try {
    const redis = await ensureRedisConnected();
    const key = `research-throttle:${domain}`;
    const result = await redis.set(key, String(Date.now()), "PX", delay, "NX");
    if (!result) await new Promise((resolve) => setTimeout(resolve, delay));
  } catch {
    // The worker concurrency limit remains a secondary throttle if Redis is unavailable.
  }
}

async function fetchLimited(url: URL, redirects = 0): Promise<{ finalUrl: URL; statusCode: number; contentType: string; body: string }> {
  const env = getEnv();
  await throttleDomain(url.hostname);
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(env.RESEARCH_REQUEST_TIMEOUT_MS), headers: { "User-Agent": "ReachForgeResearchBot/1.0 (+contact your administrator)", Accept: "text/html,text/plain;q=0.9" } });
  if ([301, 302, 303, 307, 308].includes(response.status)) {
    if (redirects >= env.RESEARCH_MAX_REDIRECTS) throw new Error("Research redirect limit exceeded");
    const location = response.headers.get("location");
    if (!location) throw new Error("Research redirect did not include a location");
    return fetchLimited(await validatePublicUrl(new URL(location, url).toString()), redirects + 1);
  }
  if (!response.ok) throw new Error(`Research page returned ${response.status}`);
  const contentLength = Number(response.headers.get("content-length") ?? 0);
  if (contentLength > env.RESEARCH_MAX_RESPONSE_BYTES) throw new Error("Research response exceeds the configured size limit");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Research response did not include a body");
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > env.RESEARCH_MAX_RESPONSE_BYTES) { await reader.cancel(); throw new Error("Research response exceeds the configured size limit"); }
    chunks.push(value);
  }
  return { finalUrl: url, statusCode: response.status, contentType: response.headers.get("content-type") ?? "", body: Buffer.concat(chunks).toString("utf8") };
}

async function robotsAllows(url: URL) {
  try {
    const robotsUrl = await validatePublicUrl(`${url.origin}/robots.txt`);
    const response = await fetchLimited(robotsUrl);
    return robotsParser(robotsUrl.toString(), response.body).isAllowed(url.toString(), "ReachForgeResearchBot") !== false;
  } catch {
    return true;
  }
}

function htmlToText(html: string) {
  const $ = cheerio.load(html);
  $("script,style,noscript,svg,iframe,form").remove();
  return $("body").text().replace(/\s+/g, " ").trim().slice(0, 50_000);
}

export async function fetchPublicPage(value: string) {
  const url = await validatePublicUrl(value);
  const urlHash = createHash("sha256").update(url.toString()).digest("hex");
  const cached = await db.researchContentCache.findUnique({ where: { urlHash } });
  if (cached && cached.expiresAt > new Date() && cached.textContent) return { url: cached.url, text: cached.textContent, cached: true };
  if (!(await robotsAllows(url))) throw new Error("Automated access is disallowed by robots.txt");
  const response = await fetchLimited(url);
  const text = response.contentType.includes("html") ? htmlToText(response.body) : response.body.replace(/\s+/g, " ").trim().slice(0, 50_000);
  await db.researchContentCache.upsert({
    where: { urlHash },
    update: { url: response.finalUrl.toString(), domain: response.finalUrl.hostname, statusCode: response.statusCode, contentType: response.contentType, textContent: text, fetchedAt: new Date(), expiresAt: new Date(Date.now() + getEnv().RESEARCH_CACHE_TTL_HOURS * 3_600_000) },
    create: { urlHash, url: response.finalUrl.toString(), domain: response.finalUrl.hostname, statusCode: response.statusCode, contentType: response.contentType, textContent: text, expiresAt: new Date(Date.now() + getEnv().RESEARCH_CACHE_TTL_HOURS * 3_600_000) },
  });
  return { url: response.finalUrl.toString(), text, cached: false };
}

function outputText(data: unknown) {
  const record = data as { output_text?: string; output?: Array<{ content?: Array<{ type?: string; text?: string }> }> };
  return record.output_text ?? record.output?.flatMap((item) => item.content ?? []).find((item) => item.type === "output_text")?.text ?? "";
}

export function assertEvidenceSupport(synthesis: z.infer<typeof synthesisSchema>, evidence: ResearchEvidence[]) {
  const byId = new Map(evidence.map((item) => [item.id, item]));
  for (const signal of synthesis.signals) if (!byId.has(signal.evidenceId)) throw new Error(`Research referenced unknown evidence ${signal.evidenceId}`);
  for (const claim of synthesis.claims) {
    const item = byId.get(claim.evidenceId);
    if (!item) throw new Error(`Research referenced unknown evidence ${claim.evidenceId}`);
    if (!item.snippet.toLowerCase().includes(claim.quote.trim().toLowerCase())) throw new Error(`Research quote is not supported by stored evidence ${claim.evidenceId}`);
  }
  return synthesis;
}

async function synthesize(evidence: ResearchEvidence[], lead: { company: string; country: string | null; signal: string | null; bestService: string | null }) {
  const env = getEnv();
  if (!env.OPENAI_API_KEY && !env.DEMO_MODE) throw new Error("OpenAI is not configured for production research synthesis");
  if (!env.OPENAI_API_KEY) {
    const first = evidence[0];
    return synthesisSchema.parse({
      description: `${lead.company} was researched from the stored public evidence.`, industry: null, location: lead.country,
      productsOrServices: [], visibleProblems: first ? [first.snippet] : [], signals: first ? [{ text: first.snippet, evidenceId: first.id }] : [],
      recommendedService: lead.bestService ?? "Discovery", suggestedOutcome: "Clarify one measurable operational improvement", recommendationReason: first?.snippet ?? "No evidence-backed recommendation is available yet",
      confidenceScore: first ? 0.75 : 0, fitScore: first ? 70 : 0, claims: first ? [{ text: first.snippet, evidenceId: first.id, quote: first.snippet.slice(0, 500) }] : [],
    });
  }
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.OPENAI_API_KEY}` }, signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({ model: env.OPENAI_MODEL, store: false, max_output_tokens: 2500, input: [{ role: "system", content: "Synthesize B2B company research using only the supplied evidence. Every signal and claim must cite an evidenceId, and every claim quote must be an exact substring of its evidence snippet. Do not infer unsupported facts." }, { role: "user", content: JSON.stringify({ lead, evidence }) }], text: { format: { type: "json_schema", name: "company_research", strict: true, schema: { type: "object", additionalProperties: false, properties: { description: { type: "string" }, industry: { type: ["string", "null"] }, location: { type: ["string", "null"] }, productsOrServices: { type: "array", items: { type: "string" } }, visibleProblems: { type: "array", items: { type: "string" } }, signals: { type: "array", items: { type: "object", additionalProperties: false, properties: { text: { type: "string" }, evidenceId: { type: "string" } }, required: ["text", "evidenceId"] } }, recommendedService: { type: "string" }, suggestedOutcome: { type: "string" }, recommendationReason: { type: "string" }, confidenceScore: { type: "number" }, fitScore: { type: "integer" }, claims: { type: "array", items: { type: "object", additionalProperties: false, properties: { text: { type: "string" }, evidenceId: { type: "string" }, quote: { type: "string" } }, required: ["text", "evidenceId", "quote"] } } }, required: ["description", "industry", "location", "productsOrServices", "visibleProblems", "signals", "recommendedService", "suggestedOutcome", "recommendationReason", "confidenceScore", "fitScore", "claims"] } } } }),
  });
  if (!response.ok) throw new Error(`OpenAI research synthesis failed with status ${response.status}`);
  return synthesisSchema.parse(JSON.parse(outputText(await response.json())));
}

export async function researchLead(leadId: string) {
  const lead = await db.lead.findUniqueOrThrow({ where: { id: leadId } });
  const pending = await db.leadResearchResult.create({ data: { leadId, status: "PENDING", rawEvidence: [] } });
  try {
    const evidence: ResearchEvidence[] = [];
    if (getEnv().DEMO_MODE) {
      evidence.push({ id: "demo-provider-record", url: "https://example.com/demo-provider", snippet: lead.signal || `Licensed demo provider record for ${lead.company}` });
    } else if (lead.website) {
      const page = await fetchPublicPage(lead.website);
      if (page.text) evidence.push({ id: "company-homepage", url: page.url, snippet: page.text.slice(0, 4_000) });
    }
    if (!evidence.length) throw new Error("No permitted public research evidence was available");
    const synthesis = assertEvidenceSupport(await synthesize(evidence, lead), evidence);
    return await db.$transaction(async (tx) => {
      const result = await tx.leadResearchResult.update({ where: { id: pending.id }, data: { status: "COMPLETE", rawEvidence: evidence, sourceUrls: evidence.map((item) => item.url), structuredResearch: synthesis, confidenceScore: synthesis.confidenceScore, fitScore: synthesis.fitScore, recommendedService: synthesis.recommendedService, recommendationReason: synthesis.recommendationReason, researchedAt: new Date() } });
      await tx.lead.update({ where: { id: leadId }, data: { status: "READY", fitScore: synthesis.fitScore, bestService: synthesis.recommendedService, signal: synthesis.signals[0]?.text ?? lead.signal } });
      await tx.providerUsage.create({ data: { workspaceId: lead.workspaceId, provider: getEnv().OPENAI_API_KEY ? "openai" : "local", usageType: "RESEARCH", success: true } });
      return result;
    });
  } catch (error) {
    await db.leadResearchResult.update({ where: { id: pending.id }, data: { status: "FAILED", error: error instanceof Error ? error.message : "Research failed" } });
    throw error;
  }
}
