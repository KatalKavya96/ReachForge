import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const body = await request.json();
  if (process.env.ENABLE_LIVE_SEND !== "true") {
    return NextResponse.json({ queued: false, dryRun: true, message: "Live sending is locked. Configure authenticated sender accounts and set ENABLE_LIVE_SEND=true after deliverability checks.", preview: body }, { status: 202 });
  }
  return NextResponse.json({ queued: false, message: "A production queue adapter must be configured before live sending." }, { status: 501 });
}
