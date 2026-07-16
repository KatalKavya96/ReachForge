import type { NextRequest } from "next/server";
import { sha256 } from "./crypto";
import { getEnv } from "../env";

export function requestIp(request: NextRequest) {
  if (getEnv().TRUST_PROXY) return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip") || "unknown";
}

export function requestIpHash(request: NextRequest) {
  return sha256(requestIp(request));
}
