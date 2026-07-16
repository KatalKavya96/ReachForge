import { Queue, type JobsOptions } from "bullmq";
import { getRedis } from "./redis";

export const queueNames = {
  leadImport: "lead-import",
  leadResearch: "lead-research",
  emailVerification: "email-verification",
  aiDrafting: "ai-drafting",
  enrollment: "enrollment",
  scheduledSending: "scheduled-sending",
  gmailReplySync: "gmail-reply-sync",
  metricsAggregation: "metrics-aggregation",
  suppressionProcessing: "suppression-processing",
  deliverabilityChecks: "deliverability-checks",
} as const;

export type QueueKey = keyof typeof queueNames;

export const defaultJobOptions: JobsOptions = {
  attempts: 5,
  backoff: { type: "exponential", delay: 2_000 },
  removeOnComplete: { age: 86_400, count: 5_000 },
  removeOnFail: { age: 604_800, count: 10_000 },
};

const queues = new Map<QueueKey, Queue>();

export function getQueue(key: QueueKey) {
  const existing = queues.get(key);
  if (existing) return existing;
  const queue = new Queue(queueNames[key], {
    connection: getRedis(),
    defaultJobOptions,
  });
  queues.set(key, queue);
  return queue;
}

export async function enqueueUnique<T extends Record<string, unknown>>(
  key: QueueKey,
  jobName: string,
  data: T,
  options: JobsOptions & { jobId: string },
) {
  return getQueue(key).add(jobName, data, options);
}

export async function closeQueues() {
  await Promise.all([...queues.values()].map((queue) => queue.close()));
  queues.clear();
}
