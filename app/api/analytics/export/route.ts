import { NextRequest, NextResponse } from "next/server";
import Papa from "papaparse";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(request: NextRequest) {
  const auth = await requireApiSession(request, { csrf: false });
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const metrics = await db.dailyCampaignMetric.findMany({ where: { campaign: { workspaceId: auth.workspaceId } }, include: { campaign: { select: { name: true, service: true, segment: true, region: true } } }, orderBy: { date: "desc" } });
  const csv = Papa.unparse(metrics.map((item) => ({ date: item.date.toISOString().slice(0, 10), campaign: item.campaign.name, service: item.campaign.service, segment: item.campaign.segment, region: item.campaign.region, messagesSent: item.messagesSent, replies: item.replies, positiveReplies: item.positiveReplies, meetings: item.meetings, unsubscribes: item.unsubscribes, hardBounces: item.hardBounces, softBounces: item.softBounces })));
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="reachforge-analytics-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
