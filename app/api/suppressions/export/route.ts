import { NextRequest, NextResponse } from "next/server";
import Papa from "papaparse";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(request: NextRequest) {
  const auth = await requireApiSession(request, { csrf: false, admin: true });
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const items = await db.suppression.findMany({ where: { workspaceId: auth.workspaceId }, orderBy: { createdAt: "desc" } });
  const csv = Papa.unparse(items.map((item) => ({ email: item.email, normalizedEmail: item.normalizedEmail, reason: item.reason, source: item.source, detail: item.detail ?? "", createdAt: item.createdAt.toISOString(), updatedAt: item.updatedAt.toISOString() })));
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="reachforge-suppressions-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
