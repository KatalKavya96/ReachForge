import { z } from "zod";
import { db } from "../db";
import { getEnv } from "../env";
import type { ResearchEvidence } from "./research";

export const emailDraftSchema = z.object({
  subject: z.string().trim().min(1).max(120),
  firstEmail: z.string().trim().min(1).max(5000),
  followUps: z.array(z.object({ delayDays: z.number().int().min(1).max(60), subject: z.string().max(120), body: z.string().min(1).max(5000) })).max(6),
  personalizationExplanation: z.string().max(1000),
  researchReferences: z.array(z.string()).max(20),
  factsUsed: z.array(z.object({ evidenceId: z.string(), quote: z.string().max(500) })).max(20),
  qualityWarnings: z.array(z.string().max(300)).max(20),
});

export const replyDraftSchema = z.object({ subject: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(5000) });

function responseOutputText(data: unknown) {
  const record = data as { output_text?: string; output?: Array<{ content?: Array<{ type?: string; text?: string }> }> };
  return record.output_text ?? record.output?.flatMap((item) => item.content ?? []).find((item) => item.type === "output_text")?.text ?? "";
}

export function validateDraftEvidence(draft: z.infer<typeof emailDraftSchema>, evidence: ResearchEvidence[]) {
  const byId = new Map(evidence.map((item) => [item.id, item]));
  for (const id of draft.researchReferences) if (!byId.has(id)) throw new Error(`Draft referenced unknown evidence ${id}`);
  for (const fact of draft.factsUsed) {
    const source = byId.get(fact.evidenceId);
    if (!source || !source.snippet.toLowerCase().includes(fact.quote.trim().toLowerCase())) throw new Error(`Draft contains an unsupported personalization fact (${fact.evidenceId})`);
  }
  return draft;
}

function qualityWarnings(text: string) {
  const warnings: string[] = [];
  const lowered = text.toLowerCase();
  for (const phrase of ["guaranteed", "act now", "limited time", "just following up", "best-in-class", "revolutionary"]) if (lowered.includes(phrase)) warnings.push(`Avoid spam-like or unsupported phrase: ${phrase}`);
  const questions = (text.match(/\?/g) ?? []).length;
  if (questions > 1) warnings.push("Use one low-friction question");
  if (text.split(/\s+/).length > 180) warnings.push("Email is longer than the recommended concise format");
  return warnings;
}

export async function generateEmailDraft(input: { leadId: string; campaignId: string; variantIndex?: number }) {
  const env = getEnv();
  const [lead, campaign] = await Promise.all([
    db.lead.findUniqueOrThrow({ where: { id: input.leadId }, include: { researchResults: { where: { status: "COMPLETE" }, orderBy: { researchedAt: "desc" }, take: 1 } } }),
    db.campaign.findUniqueOrThrow({ where: { id: input.campaignId } }),
  ]);
  if (lead.workspaceId !== campaign.workspaceId) throw new Error("Lead and campaign belong to different workspaces");
  const research = lead.researchResults[0];
  const evidence = z.array(z.object({ id: z.string(), url: z.string(), snippet: z.string() })).parse(research?.rawEvidence ?? []);
  const firstName = lead.firstName || "there";
  let draft: z.infer<typeof emailDraftSchema>;
  if (!env.OPENAI_API_KEY && !env.DEMO_MODE) throw new Error("OpenAI is not configured for production drafting");
  if (!env.OPENAI_API_KEY) {
    const fact = evidence[0];
    const observation = fact?.snippet.slice(0, 240);
    const variant = input.variantIndex ?? 0;
    const subjects = [`A practical idea for ${lead.company}`, `${lead.company} and ${campaign.desiredOutcome || "one focused outcome"}`, `A short ${campaign.service.toLowerCase()} thought`];
    const questions = ["Worth sharing?", "Would the short version be useful?", "Open to a concise breakdown?"];
    draft = {
      subject: subjects[variant % subjects.length],
      firstEmail: `Hi ${firstName},\n\n${observation ? `I noticed ${observation}.\n\n` : ""}We help ${campaign.segment} teams ${campaign.desiredOutcome || "improve a focused business workflow"} through ${campaign.service}. I can send ${campaign.offer.toLowerCase()} tailored to ${lead.company}.\n\n${questions[variant % questions.length]}\n\nBest,\nKavya`,
      followUps: [{ delayDays: 3, subject: `Re: ${lead.company}`, body: `Hi ${firstName},\n\nOne useful addition: I can keep the scope focused on ${campaign.desiredOutcome || "one measurable outcome"}.\n\nShould I send the short breakdown?\n\nBest,\nKavya` }],
      personalizationExplanation: fact ? `Uses stored evidence ${fact.id}.` : "Uses only lead and campaign fields; no external fact was available.",
      researchReferences: fact ? [fact.id] : [], factsUsed: fact ? [{ evidenceId: fact.id, quote: observation! }] : [], qualityWarnings: [],
    };
  } else {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.OPENAI_API_KEY}` }, signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({ model: env.OPENAI_MODEL, store: false, max_output_tokens: 2500, input: [{ role: "system", content: "Write concise, honest plain-text B2B outreach. Never invent familiarity, results, urgency, or evidence. Use one service, one outcome, and one low-friction question. Every specific factual personalization must be listed in factsUsed with an exact quote from the supplied evidence." }, { role: "user", content: JSON.stringify({ lead: { firstName: lead.firstName, company: lead.company, title: lead.title }, campaign: { segment: campaign.segment, service: campaign.service, offer: campaign.offer, desiredOutcome: campaign.desiredOutcome }, evidence, variantDirection: input.variantIndex === undefined ? "balanced" : ["direct", "consultative", "outcome-led"][input.variantIndex % 3] }) }], text: { format: { type: "json_schema", name: "outreach_draft", strict: true, schema: { type: "object", additionalProperties: false, properties: { subject: { type: "string" }, firstEmail: { type: "string" }, followUps: { type: "array", items: { type: "object", additionalProperties: false, properties: { delayDays: { type: "integer" }, subject: { type: "string" }, body: { type: "string" } }, required: ["delayDays", "subject", "body"] } }, personalizationExplanation: { type: "string" }, researchReferences: { type: "array", items: { type: "string" } }, factsUsed: { type: "array", items: { type: "object", additionalProperties: false, properties: { evidenceId: { type: "string" }, quote: { type: "string" } }, required: ["evidenceId", "quote"] } }, qualityWarnings: { type: "array", items: { type: "string" } } }, required: ["subject", "firstEmail", "followUps", "personalizationExplanation", "researchReferences", "factsUsed", "qualityWarnings"] } } } }),
    });
    if (!response.ok) throw new Error(`OpenAI drafting failed with status ${response.status}`);
    draft = emailDraftSchema.parse(JSON.parse(responseOutputText(await response.json())));
  }
  draft.qualityWarnings = [...new Set([...draft.qualityWarnings, ...qualityWarnings(`${draft.subject}\n${draft.firstEmail}`)])];
  validateDraftEvidence(draft, evidence);
  await db.providerUsage.create({ data: { workspaceId: campaign.workspaceId, provider: env.OPENAI_API_KEY ? "openai" : "local", usageType: "AI_GENERATION", success: true, metadata: { model: env.OPENAI_MODEL, promptVersion: env.OPENAI_PROMPT_VERSION } } });
  return { ...draft, modelVersion: env.OPENAI_API_KEY ? env.OPENAI_MODEL : "local-template", promptVersion: env.OPENAI_PROMPT_VERSION };
}

export async function generateEmailVariants(input: { leadId: string; campaignId: string; count: number }) {
  const variants = [];
  for (let index = 0; index < input.count; index += 1) variants.push(await generateEmailDraft({ leadId: input.leadId, campaignId: input.campaignId, variantIndex: index }));
  return variants;
}

export async function generateReplyDraft(replyId: string, workspaceId: string) {
  const env = getEnv();
  const reply = await db.reply.findFirstOrThrow({ where: { id: replyId, workspaceId }, include: { lead: { include: { researchResults: { where: { status: "COMPLETE" }, orderBy: { researchedAt: "desc" }, take: 1 } } }, campaign: true } });
  const subject = reply.subject.toLowerCase().startsWith("re:") ? reply.subject : `Re: ${reply.subject}`;
  let draft: z.infer<typeof replyDraftSchema>;
  if (!env.OPENAI_API_KEY && !env.DEMO_MODE) throw new Error("OpenAI is not configured for production reply drafting");
  if (!env.OPENAI_API_KEY) {
    const firstName = reply.lead.firstName || "there";
    draft = { subject, body: `Hi ${firstName},\n\nThanks for the reply. ${reply.classification === "QUESTION" ? "I’ll answer the question directly and keep the scope focused." : "I’m glad this is relevant."}\n\nI can send the concise next step here, or we can cover it in a short call—whichever is easier.\n\nBest,\nKavya` };
  } else {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.OPENAI_API_KEY}` },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({ model: env.OPENAI_MODEL, store: false, max_output_tokens: 1200, input: [{ role: "system", content: "Draft a concise, honest plain-text response to an inbound sales reply. Answer only from the supplied conversation and evidence. Do not invent commitments, pricing, results, or availability. End with one clear next-step question." }, { role: "user", content: JSON.stringify({ inbound: { subject: reply.subject, body: reply.body, classification: reply.classification }, lead: { firstName: reply.lead.firstName, company: reply.lead.company, title: reply.lead.title }, campaign: reply.campaign ? { service: reply.campaign.service, offer: reply.campaign.offer, desiredOutcome: reply.campaign.desiredOutcome } : null, research: reply.lead.researchResults[0]?.structuredResearch ?? null }) }], text: { format: { type: "json_schema", name: "reply_draft", strict: true, schema: { type: "object", additionalProperties: false, properties: { subject: { type: "string" }, body: { type: "string" } }, required: ["subject", "body"] } } } }),
    });
    if (!response.ok) throw new Error(`OpenAI reply drafting failed with status ${response.status}`);
    draft = replyDraftSchema.parse(JSON.parse(responseOutputText(await response.json())));
  }
  await db.providerUsage.create({ data: { workspaceId, provider: env.OPENAI_API_KEY ? "openai" : "local", usageType: "AI_GENERATION", success: true, metadata: { model: env.OPENAI_API_KEY ? env.OPENAI_MODEL : "local-template", promptVersion: env.OPENAI_PROMPT_VERSION, purpose: "reply-draft" } } });
  return { ...draft, requiresHumanApproval: true, modelVersion: env.OPENAI_API_KEY ? env.OPENAI_MODEL : "local-template", promptVersion: env.OPENAI_PROMPT_VERSION };
}
