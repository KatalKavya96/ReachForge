import { NextResponse } from "next/server";
import { databaseHealthCheck } from "@/lib/db";
import { redisHealthCheck } from "@/lib/redis";
import { validateRuntimeEnvironment } from "@/lib/env";

export async function GET() {
  const checks = { environment: false, database: false, redis: false };
  try { validateRuntimeEnvironment(); checks.environment = true; } catch {}
  try { checks.database = await databaseHealthCheck(); } catch {}
  try { checks.redis = await redisHealthCheck(); } catch {}
  const ready = Object.values(checks).every(Boolean);
  return NextResponse.json({ status: ready ? "ready" : "not-ready", checks }, { status: ready ? 200 : 503 });
}
