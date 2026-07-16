import { NextRequest, NextResponse } from "next/server";
import Papa from "papaparse";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(request: NextRequest) {
  const auth = await requireApiSession(request, { csrf: false });
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const leads = await db.lead.findMany({ where: { workspaceId: auth.workspaceId }, orderBy: { createdAt: "desc" } });
  const csv = Papa.unparse(leads.map((lead) => ({ firstName: lead.firstName, lastName: lead.lastName, company: lead.company, title: lead.title, email: lead.email, country: lead.country, region: lead.region, website: lead.website, status: lead.status, fitScore: lead.fitScore, service: lead.bestService, tags: lead.tags.join(";") })));
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="reachforge-leads-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
