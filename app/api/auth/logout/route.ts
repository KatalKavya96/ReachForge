import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookies, requireApiSession, revokeRequestSession } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const auth = await requireApiSession(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  await revokeRequestSession(request);
  const response = NextResponse.json({ ok: true });
  clearSessionCookies(response);
  return response;
}
