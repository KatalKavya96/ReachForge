import IORedis from "ioredis";
import { getEnv } from "./env";
import { logger } from "./logger";

const globalForRedis = globalThis as unknown as { redis?: IORedis };

export function getRedis() {
  if (!globalForRedis.redis) {
    const redis = new IORedis(getEnv().REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: true,
    });
    redis.on("error", (error) => logger.error({ error }, "Redis connection error"));
    globalForRedis.redis = redis;
  }
  return globalForRedis.redis;
}

export async function ensureRedisConnected() {
  const redis = getRedis();
  if (redis.status === "wait") await redis.connect();
  return redis;
}

export async function redisHealthCheck() {
  const redis = await ensureRedisConnected();
  return (await redis.ping()) === "PONG";
}

export async function closeRedis() {
  const redis = globalForRedis.redis;
  if (redis && redis.status !== "end") await redis.quit();
}
