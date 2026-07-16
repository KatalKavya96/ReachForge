import { Worker, type Job } from "bullmq";
import { z } from "zod";
import { db } from "../lib/db";
import { validateRuntimeEnvironment, getEnv } from "../lib/env";
import { logger } from "../lib/logger";
import { captureException } from "../lib/monitoring";
import { closeQueues, getQueue, queueNames } from "../lib/queues";
import { closeRedis, getRedis } from "../lib/redis";
import { processImportBatch } from "../lib/services/csv-import";
import { researchLead } from "../lib/services/research";
import { verifyLead } from "../lib/services/verification";
import { generateEmailDraft } from "../lib/services/ai";
import { enrollLead } from "../lib/services/enrollment";
import { processScheduledMessage } from "../lib/services/sending";
import { syncSenderReplies } from "../lib/services/replies";
import { aggregateDailyMetrics } from "../lib/services/analytics";
import { suppressEmail } from "../lib/services/suppression";
import { evaluateAllSenders, evaluateSenderSafety } from "../lib/services/deliverability";

validateRuntimeEnvironment();

const id = z.object({ id: z.string().min(1) });
const processors: Record<string, (job: Job) => Promise<unknown>> = {
  [queueNames.leadImport]: async (job) => processImportBatch(id.parse(job.data).id),
  [queueNames.leadResearch]: async (job) => researchLead(id.parse(job.data).id),
  [queueNames.emailVerification]: async (job) => {
    const lead = await db.lead.findUniqueOrThrow({ where: { id: id.parse(job.data).id } });
    return verifyLead(lead, z.object({ provider: z.string().optional() }).passthrough().parse(job.data).provider);
  },
  [queueNames.aiDrafting]: async (job) => generateEmailDraft(z.object({ leadId: z.string(), campaignId: z.string(), variantIndex: z.number().int().min(0).max(2).optional() }).parse(job.data)),
  [queueNames.enrollment]: async (job) => { const data = z.object({ leadId: z.string(), campaignId: z.string() }).parse(job.data); return enrollLead(data.campaignId, data.leadId); },
  [queueNames.scheduledSending]: async (job) => { const data = z.object({ id: z.string(), dryRun: z.boolean().optional() }).parse(job.data); return processScheduledMessage(data.id, { dryRun: data.dryRun }); },
  [queueNames.gmailReplySync]: async (job) => {
    const senderId = z.object({ id: z.string().optional() }).parse(job.data).id;
    if (senderId) return syncSenderReplies(senderId);
    const senders = await db.senderAccount.findMany({ where: { status: { in: ["HEALTHY", "REAUTH_REQUIRED"] } }, select: { id: true } });
    return Promise.allSettled(senders.map((sender) => syncSenderReplies(sender.id)));
  },
  [queueNames.metricsAggregation]: async () => aggregateDailyMetrics(),
  [queueNames.suppressionProcessing]: async (job) => suppressEmail(z.object({ workspaceId: z.string(), leadId: z.string().optional(), email: z.string().email(), reason: z.enum(["UNSUBSCRIBE", "MANUAL", "HARD_BOUNCE", "COMPLAINT", "INVALID_EMAIL"]), source: z.string(), detail: z.string().optional() }).parse(job.data)),
  [queueNames.deliverabilityChecks]: async (job) => { const senderId = z.object({ id: z.string().optional() }).parse(job.data).id; return senderId ? evaluateSenderSafety(senderId) : evaluateAllSenders(); },
};

const workers = Object.entries(processors).map(([name, processor]) => {
  const worker = new Worker(name, processor, { connection: getRedis().duplicate(), concurrency: name === queueNames.scheduledSending ? 2 : 4, lockDuration: 60_000 });
  worker.on("completed", (job) => logger.info({ queue: name, jobId: job.id }, "Job completed"));
  worker.on("failed", async (job, error) => {
    logger.error({ queue: name, jobId: job?.id, attemptsMade: job?.attemptsMade, error }, "Job failed");
    captureException(error, { surface: "worker", queue: name, jobId: job?.id });
    const maxAttempts = Number(job?.opts.attempts ?? 1);
    if (job && job.attemptsMade >= maxAttempts && name === queueNames.scheduledSending) {
      const messageId = z.object({ id: z.string() }).safeParse(job.data);
      if (messageId.success) await db.scheduledMessage.updateMany({ where: { id: messageId.data.id, status: { in: ["PENDING", "PROCESSING", "FAILED"] } }, data: { status: "DEAD_LETTER", lastError: error.message } });
    }
    if (job && job.attemptsMade >= maxAttempts && name === queueNames.suppressionProcessing) {
      const data = z.object({ workspaceId: z.string() }).passthrough().safeParse(job.data);
      if (data.success) await db.$transaction([
        db.deliverabilityEvent.create({ data: { workspaceId: data.data.workspaceId, type: "SUPPRESSION_FAILURE", detail: error.message } }),
        db.senderAccount.updateMany({ where: { workspaceId: data.data.workspaceId, status: "HEALTHY" }, data: { status: "PAUSED", pausedAt: new Date(), pauseReason: "Suppression processing failed" } }),
      ]);
    }
  });
  worker.on("error", (error) => captureException(error, { surface: "worker-runtime", queue: name }));
  return worker;
});

await Promise.all([
  getQueue("gmailReplySync").add("periodic-sync", {}, { jobId: "periodic-gmail-sync", repeat: { every: getEnv().GMAIL_SYNC_INTERVAL_SECONDS * 1000 } }),
  getQueue("metricsAggregation").add("periodic-metrics", {}, { jobId: "periodic-metrics", repeat: { every: 15 * 60 * 1000 } }),
  getQueue("deliverabilityChecks").add("periodic-safety", {}, { jobId: "periodic-safety", repeat: { every: 10 * 60 * 1000 } }),
]);

logger.info({ queues: Object.values(queueNames) }, "ReachForge worker started");

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "Worker shutdown started");
  await Promise.all(workers.map((worker) => worker.close()));
  await closeQueues();
  await closeRedis();
  await db.$disconnect();
  logger.info("Worker shutdown complete");
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
