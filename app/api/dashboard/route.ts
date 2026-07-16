import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { getDashboardData } from "@/lib/services/dashboard";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireApiSession(request, { csrf: false });
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    return NextResponse.json(await getDashboardData(auth.workspaceId));
  } catch (error) { return apiError(error); }
}
