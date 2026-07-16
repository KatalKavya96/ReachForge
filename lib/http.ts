import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { captureException } from "./monitoring";

export function apiError(error: unknown) {
  if (error instanceof ZodError) return NextResponse.json({ error: "Validation failed", issues: error.issues }, { status: 400 });
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return NextResponse.json({ error: "A record with these unique fields already exists" }, { status: 409 });
    if (error.code === "P2025") return NextResponse.json({ error: "Record not found" }, { status: 404 });
  }
  const message = error instanceof Error ? error.message : "Unexpected server error";
  captureException(error, { surface: "api" });
  return NextResponse.json({ error: message }, { status: message.toLowerCase().includes("not found") ? 404 : 400 });
}
