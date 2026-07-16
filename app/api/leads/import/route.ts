import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { createImportBatch, csvMappingSchema } from "@/lib/services/csv-import";

const inputSchema = z.object({ filename: z.string().min(1).max(255), content: z.string().min(1).max(10_000_000), mapping: csvMappingSchema.partial().optional() });

export async function POST(request: NextRequest) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const input = inputSchema.parse(await request.json());
    const batch = await createImportBatch(auth.workspaceId, input.filename, input.content, input.mapping);
    return NextResponse.json(batch, { status: 201 });
  } catch (error) { return apiError(error); }
}
