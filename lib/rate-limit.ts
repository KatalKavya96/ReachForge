import { ensureRedisConnected } from "./redis";
import { logger } from "./logger";

const memory = new Map<string, { count: number; expiresAt: number }>();

export async function checkRateLimit(key: string, limit: number, windowSeconds: number) {
  try {
    const redis = await ensureRedisConnected();
    const redisKey = `rate:${key}`;
    const count = await redis.incr(redisKey);
    if (count === 1) await redis.expire(redisKey, windowSeconds);
    return { allowed: count <= limit, remaining: Math.max(0, limit - count) };
  } catch (error) {
    logger.warn({ error, key }, "Redis rate limiter unavailable; using process-local limiter");
    const now = Date.now();
    const current = memory.get(key);
    const bucket = !current || current.expiresAt <= now ? { count: 0, expiresAt: now + windowSeconds * 1000 } : current;
    bucket.count += 1;
    memory.set(key, bucket);
    return { allowed: bucket.count <= limit, remaining: Math.max(0, limit - bucket.count) };
  }
}
