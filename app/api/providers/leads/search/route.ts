import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { getLeadProvider } from "@/lib/providers/lead";
import { db } from "@/lib/db";

export async function POST(request: NextRequest) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const input = z.object({ provider: z.enum(["apollo", "fake"]).optional(), query: z.string().optional(), industry: z.string().optional(), country: z.string().optional(), page: z.number().int().min(1).optional(), pageSize: z.number().int().min(1).max(100).optional() }).parse(await request.json());
    const provider = getLeadProvider(input.provider);
    try {
      const companies = await provider.searchCompanies(input);
      await db.providerUsage.create({
        data: {
          workspaceId: auth.workspaceId,
          provider: provider.name,
          usageType: "LEAD_SEARCH",
          units: companies.length || 1,
          success: true,
          metadata: {
            ...(input.query ? { query: input.query } : {}),
            page: input.page ?? 1,
          },
        },
      });
      return NextResponse.json({ provider: provider.name, companies });
    } catch (error) {
      await db.providerUsage.create({ data: { workspaceId: auth.workspaceId, provider: provider.name, usageType: "LEAD_SEARCH", success: false, errorCode: error instanceof Error ? error.message.slice(0, 100) : "provider-error" } });
      throw error;
    }
  } catch (error) { return apiError(error); }
}
