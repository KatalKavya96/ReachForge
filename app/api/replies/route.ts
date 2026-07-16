import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { paginationSchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireApiSession(request, { csrf: false });
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const input = paginationSchema.extend({ unread: z.enum(["true", "false"]).optional(), classification: z.string().optional() }).parse(Object.fromEntries(request.nextUrl.searchParams));
    const where = { workspaceId: auth.workspaceId, ...(input.unread ? { unread: input.unread === "true" } : {}), ...(input.classification ? { classification: input.classification as never } : {}), ...(input.search ? { OR: [{ fromEmail: { contains: input.search, mode: "insensitive" as const } }, { subject: { contains: input.search, mode: "insensitive" as const } }, { body: { contains: input.search, mode: "insensitive" as const } }, { lead: { company: { contains: input.search, mode: "insensitive" as const } } }] } : {}) };
    const [items, total] = await Promise.all([db.reply.findMany({ where, include: { lead: { include: { researchResults: { where: { status: "COMPLETE" }, orderBy: { researchedAt: "desc" }, take: 1 }, notes: { orderBy: { createdAt: "desc" }, take: 20 } } }, campaign: true, sender: { select: { id: true, email: true, displayName: true } }, sentMessage: true }, orderBy: { receivedAt: "desc" }, skip: (input.page - 1) * input.pageSize, take: input.pageSize }), db.reply.count({ where })]);
    return NextResponse.json({ items, total, page: input.page, pageSize: input.pageSize });
  } catch (error) { return apiError(error); }
}
