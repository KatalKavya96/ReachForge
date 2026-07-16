import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { unsubscribeWithToken } from "@/lib/services/suppression";

export async function POST(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    await unsubscribeWithToken(decodeURIComponent(token), "one-click");
    return NextResponse.json({ ok: true, message: "The address has been permanently suppressed" });
  } catch (error) { return apiError(error); }
}
