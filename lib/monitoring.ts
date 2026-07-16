import { getEnv } from "./env";
import { logger } from "./logger";

export type ErrorReporter = (error: unknown, context?: Record<string, unknown>) => void | Promise<void>;

let reporter: ErrorReporter | undefined;

export function registerErrorReporter(next: ErrorReporter) {
  reporter = next;
}

export function captureException(error: unknown, context: Record<string, unknown> = {}) {
  logger.error({ error, ...context, monitoringConfigured: Boolean(getEnv().SENTRY_DSN) }, "Captured application exception");
  if (reporter) void Promise.resolve(reporter(error, context)).catch((reporterError) => logger.error({ error: reporterError }, "External error reporter failed"));
}
