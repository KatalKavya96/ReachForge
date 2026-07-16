import type { Prisma } from "@prisma/client";
import { db } from "./db";

export function writeAudit(input: {
  workspaceId?: string;
  userId?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  ipHash?: string;
  metadata?: Prisma.InputJsonValue;
}) {
  return db.auditLog.create({ data: input });
}
