import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { leadInputSchema, paginationSchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireApiSession(request, { csrf: false });
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const params = paginationSchema.extend({ status: z.string().optional(), country: z.string().optional(), tag: z.string().optional() }).parse(Object.fromEntries(request.nextUrl.searchParams));
    const where = { workspaceId: auth.workspaceId, ...(params.status ? { status: params.status as never } : {}), ...(params.country ? { country: params.country } : {}), ...(params.tag ? { tags: { has: params.tag } } : {}), ...(params.search ? { OR: [{ email: { contains: params.search, mode: "insensitive" as const } }, { company: { contains: params.search, mode: "insensitive" as const } }, { firstName: { contains: params.search, mode: "insensitive" as const } }, { lastName: { contains: params.search, mode: "insensitive" as const } }] } : {}) };
    const [items, total] = await Promise.all([db.lead.findMany({ where, include: { sources: true, verificationResults: { orderBy: { verifiedAt: "desc" }, take: 1 }, researchResults: { orderBy: { createdAt: "desc" }, take: 1 } }, orderBy: { updatedAt: "desc" }, skip: (params.page - 1) * params.pageSize, take: params.pageSize }), db.lead.count({ where })]);
    return NextResponse.json({ items, total, page: params.page, pageSize: params.pageSize });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireApiSession(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const input = leadInputSchema.parse(await request.json());
    const suppressed = await db.suppression.findUnique({ where: { workspaceId_normalizedEmail: { workspaceId: auth.workspaceId, normalizedEmail: input.email } } });
    if (suppressed) return NextResponse.json({ error: "This email is permanently suppressed" }, { status: 409 });
    const lead = await db.lead.create({ data: { workspaceId: auth.workspaceId, ...input, normalizedEmail: input.email, sources: { create: { provider: "manual" } } } });
    return NextResponse.json(lead, { status: 201 });
  } catch (error) { return apiError(error); }
}
