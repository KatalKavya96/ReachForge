import { NextRequest, NextResponse } from "next/server";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: NextRequest) {
  const body = await request.json();
  const rows: Array<Record<string, unknown>> = Array.isArray(body?.leads) ? body.leads : [];
  const accepted = rows.filter((lead) => emailPattern.test(String(lead.email || "")));
  const rejected = rows.length - accepted.length;
  return NextResponse.json({ accepted: accepted.length, rejected, leads: accepted, mode: "validation-preview" });
}
