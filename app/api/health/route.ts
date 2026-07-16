import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ status: "ok", service: "reachforge", liveSending: process.env.ENABLE_LIVE_SEND === "true" });
}
