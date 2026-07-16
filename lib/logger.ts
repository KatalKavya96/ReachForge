import pino from "pino";
import { getEnv } from "./env";

const redact = {
  paths: [
    "password",
    "passwordHash",
    "token",
    "accessToken",
    "refreshToken",
    "encryptedRefreshToken",
    "authorization",
    "headers.authorization",
    "req.headers.authorization",
    "cookie",
    "headers.cookie",
    "req.headers.cookie",
    "*.apiKey",
  ],
  censor: "[REDACTED]",
};

export const logger = pino({
  name: "reachforge",
  level: getEnv().LOG_LEVEL,
  redact,
  base: { service: "reachforge" },
  timestamp: pino.stdTimeFunctions.isoTime,
});
