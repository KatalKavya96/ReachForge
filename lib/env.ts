import { z } from "zod";

const booleanFromString = (defaultValue = false) => z
  .enum(["true", "false"])
  .default(defaultValue ? "true" : "false")
  .transform((value) => value === "true");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  DEMO_MODE: booleanFromString(true),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  SENTRY_DSN: z.string().optional().default(""),
  DATABASE_URL: z.string().min(1).default("postgresql://reachforge:reachforge@localhost:5432/reachforge"),
  REDIS_URL: z.string().url().default("redis://localhost:6379"),
  ADMIN_EMAIL: z.string().email().default("admin@reachforge.local"),
  ADMIN_PASSWORD: z.string().min(12).default("change-me-to-a-long-unique-password"),
  ADMIN_DISPLAY_NAME: z.string().min(1).default("ReachForge Admin"),
  WORKSPACE_NAME: z.string().min(1).default("ReachForge"),
  WORKSPACE_SLUG: z.string().regex(/^[a-z0-9-]+$/).default("reachforge"),
  ENCRYPTION_KEY: z.string().default(""),
  SESSION_SECRET: z.string().default(""),
  UNSUBSCRIBE_SIGNING_SECRET: z.string().default(""),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(12),
  SESSION_COOKIE_NAME: z.string().min(1).default("reachforge_session"),
  TRUST_PROXY: booleanFromString(),
  ENABLE_LIVE_SEND: booleanFromString(),
  INTERNAL_TEST_RECIPIENTS: z.string().default(""),
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  GOOGLE_REDIRECT_URI: z.string().url().default("http://localhost:3000/api/integrations/google/callback"),
  GOOGLE_OAUTH_SCOPES: z.string().default("https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/userinfo.email"),
  GMAIL_SYNC_INTERVAL_SECONDS: z.coerce.number().int().min(30).default(60),
  GMAIL_POLL_LOOKBACK_DAYS: z.coerce.number().int().min(1).max(90).default(14),
  FAKE_GMAIL: booleanFromString(true),
  OPENAI_API_KEY: z.string().default(""),
  OPENAI_MODEL: z.string().default("gpt-5.6-terra"),
  OPENAI_PROMPT_VERSION: z.string().default("reachforge-v1"),
  APOLLO_API_KEY: z.string().default(""),
  APOLLO_BASE_URL: z.string().url().default("https://api.apollo.io/api/v1"),
  ZEROBOUNCE_API_KEY: z.string().default(""),
  ZEROBOUNCE_BASE_URL: z.string().url().default("https://api.zerobounce.net/v2"),
  VERIFICATION_MAX_AGE_DAYS: z.coerce.number().int().min(1).default(30),
  RESEARCH_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(8000),
  RESEARCH_MAX_REDIRECTS: z.coerce.number().int().min(0).max(5).default(3),
  RESEARCH_MAX_RESPONSE_BYTES: z.coerce.number().int().min(10000).max(5000000).default(1500000),
  RESEARCH_CACHE_TTL_HOURS: z.coerce.number().int().min(1).default(72),
  RESEARCH_DOMAIN_THROTTLE_MS: z.coerce.number().int().min(0).default(1500),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(8),
  LOGIN_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(60).default(900),
  API_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
  API_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(1).default(60),
  BULL_BOARD_ENABLED: booleanFromString(true),
  PLAYWRIGHT_BASE_URL: z.string().url().default("http://127.0.0.1:3000"),
});

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | undefined;

export function getEnv(): ServerEnv {
  if (!cached) cached = schema.parse(process.env);
  return cached;
}

export function resetEnvForTests() {
  cached = undefined;
}

function decodeEncryptionKey(value: string): Buffer | null {
  if (!value) return null;
  if (/^[a-f0-9]{64}$/i.test(value)) return Buffer.from(value, "hex");
  try {
    const decoded = Buffer.from(value, "base64");
    return decoded.length === 32 ? decoded : null;
  } catch {
    return null;
  }
}

export function getEncryptionKey(): Buffer {
  const key = decodeEncryptionKey(getEnv().ENCRYPTION_KEY);
  if (!key) throw new Error("ENCRYPTION_KEY must be a 64-character hex value or base64 encoding of exactly 32 bytes");
  return key;
}

export function validateRuntimeEnvironment(): ServerEnv {
  const env = getEnv();
  if (env.NODE_ENV === "production" && (process.env.DEMO_MODE === undefined || process.env.FAKE_GMAIL === undefined || process.env.ENABLE_LIVE_SEND === undefined)) {
    throw new Error("Production startup refused: DEMO_MODE, FAKE_GMAIL, and ENABLE_LIVE_SEND must be set explicitly");
  }
  const production = env.NODE_ENV === "production" && !env.DEMO_MODE;
  const insecureDefaults = [
    env.ADMIN_EMAIL === "admin@reachforge.local",
    env.ADMIN_PASSWORD === "change-me-to-a-long-unique-password",
    env.SESSION_SECRET.length < 32,
    env.UNSUBSCRIBE_SIGNING_SECRET.length < 32,
    !decodeEncryptionKey(env.ENCRYPTION_KEY),
  ];

  if (production && insecureDefaults.some(Boolean)) {
    throw new Error("Production startup refused: replace all default administrator credentials and configure strong security keys");
  }
  if (env.ENABLE_LIVE_SEND && (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET)) {
    throw new Error("Live sending requires Google OAuth credentials");
  }
  return env;
}
