import { db } from "../db";
import { getEnv } from "../env";

export async function liveSendingStatus(workspaceId: string) {
  const items = await db.activationChecklistItem.findMany({ where: { workspaceId } });
  const required = ["sender_authenticated", "domain_authentication_verified", "verification_operational", "unsubscribe_verified", "suppression_verified", "reply_sync_verified", "queue_monitoring_verified", "dry_run_completed"];
  const missing = required.filter((key) => !items.some((item) => item.key === key && item.passed));
  return { environmentEnabled: getEnv().ENABLE_LIVE_SEND, checklistPassed: missing.length === 0, allowed: getEnv().ENABLE_LIVE_SEND && missing.length === 0, missing };
}
