import { NextRequest, NextResponse } from "next/server";

type DraftRequest = {
  firstName?: string;
  company?: string;
  signal?: string;
  outcome?: string;
  offer?: string;
};

function fallbackDraft(input: DraftRequest) {
  const firstName = input.firstName || "there";
  const company = input.company || "your company";
  const signal = input.signal || "an opportunity to simplify the customer experience";
  const outcome = input.outcome || "turn more interest into qualified conversations";
  const offer = input.offer || "a short opportunity map";
  return {
    subject: `A small idea for ${company}`,
    body: `Hi ${firstName},\n\nI came across ${company} and noticed ${signal}.\n\nWe help teams design and build focused digital systems that ${outcome}. I have a specific idea for ${company} and can put together ${offer}—no generic pitch deck.\n\nWorth sending it over?\n\nBest,\nKavya`,
    source: "local-template",
  };
}

export async function POST(request: NextRequest) {
  const input = (await request.json()) as DraftRequest;
  if (!process.env.OPENAI_API_KEY) return NextResponse.json(fallbackDraft(input));

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      input: `Write one concise, honest B2B cold email. No hype, fabricated claims, or fake familiarity. Use this data: ${JSON.stringify(input)}. Return JSON with subject and body.`,
      text: { format: { type: "json_schema", name: "email", schema: { type: "object", properties: { subject: { type: "string" }, body: { type: "string" } }, required: ["subject", "body"], additionalProperties: false } } },
    }),
  });

  if (!response.ok) return NextResponse.json(fallbackDraft(input));
  const data = await response.json();
  try {
    return NextResponse.json({ ...JSON.parse(data.output_text), source: "openai" });
  } catch {
    return NextResponse.json(fallbackDraft(input));
  }
}
