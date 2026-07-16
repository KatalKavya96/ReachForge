import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { getQueue, queueNames, type QueueKey } from "@/lib/queues";

export async function GET(request: NextRequest) {
  const auth = await requireApiSession(request, { csrf: false, admin: true });
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const queues = await Promise.all((Object.keys(queueNames) as QueueKey[]).map(async (key) => ({ key, name: queueNames[key], counts: await getQueue(key).getJobCounts("waiting", "active", "completed", "failed", "delayed", "paused") })));
  return NextResponse.json({ queues });
}
