import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { dashboardAnalytics } from "@/lib/services/analytics";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireApiSession(request, { csrf: false });
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const query = z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional() }).parse(Object.fromEntries(request.nextUrl.searchParams));
    return NextResponse.json(await dashboardAnalytics(auth.workspaceId, query.from, query.to));
  } catch (error) { return apiError(error); }
}
