import { validateRuntimeEnvironment } from "./lib/env";
import { logger } from "./lib/logger";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      validateRuntimeEnvironment();
      logger.info("Web runtime environment validation passed");
    } catch (error) {
      logger.fatal({ error }, "Web runtime environment validation failed");
      throw error;
    }
  }
}
