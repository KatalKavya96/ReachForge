import { getEnv } from "../env";

export type VerificationState = "DELIVERABLE" | "UNDELIVERABLE" | "RISKY" | "UNKNOWN" | "CATCH_ALL";
export type VerificationOutput = { email: string; status: VerificationState; riskReason?: string; raw?: unknown };

export interface EmailVerificationProvider {
  name: string;
  verifyOne(email: string): Promise<VerificationOutput>;
  verifyBatch(emails: string[]): Promise<VerificationOutput[]>;
  healthCheck(): Promise<{ ok: boolean; detail?: string }>;
}

export class FakeVerificationProvider implements EmailVerificationProvider {
  name = "fake";
  async verifyOne(email: string): Promise<VerificationOutput> {
    const value = email.toLowerCase();
    if (value.includes("undeliverable") || value.includes("invalid")) return { email, status: "UNDELIVERABLE", riskReason: "deterministic-test-address" };
    if (value.includes("catchall") || value.includes("catch-all")) return { email, status: "CATCH_ALL", riskReason: "deterministic-test-domain" };
    if (value.includes("risky") || value.startsWith("info@")) return { email, status: "RISKY", riskReason: "role-address" };
    if (value.includes("unknown")) return { email, status: "UNKNOWN", riskReason: "deterministic-provider-unknown" };
    return { email, status: "DELIVERABLE", raw: { deterministic: true } };
  }
  verifyBatch(emails: string[]) { return Promise.all(emails.map((email) => this.verifyOne(email))); }
  async healthCheck() { return { ok: true }; }
}

export class ZeroBounceVerificationProvider implements EmailVerificationProvider {
  name = "zerobounce";
  constructor(private apiKey = getEnv().ZEROBOUNCE_API_KEY, private baseUrl = getEnv().ZEROBOUNCE_BASE_URL) {}
  async verifyOne(email: string): Promise<VerificationOutput> {
    if (!this.apiKey) throw new Error("ZeroBounce is not configured");
    const url = new URL(`${this.baseUrl}/validate`);
    url.searchParams.set("api_key", this.apiKey);
    url.searchParams.set("email", email);
    const response = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error(`ZeroBounce request failed with status ${response.status}`);
    const raw = await response.json() as { status?: string; sub_status?: string };
    const statusMap: Record<string, VerificationState> = { valid: "DELIVERABLE", invalid: "UNDELIVERABLE", catch_all: "CATCH_ALL", spamtrap: "RISKY", abuse: "RISKY", do_not_mail: "RISKY", unknown: "UNKNOWN" };
    return { email, status: statusMap[raw.status ?? ""] ?? "UNKNOWN", riskReason: raw.sub_status || raw.status, raw };
  }
  verifyBatch(emails: string[]) { return Promise.all(emails.map((email) => this.verifyOne(email))); }
  async healthCheck() {
    try {
      if (!this.apiKey) return { ok: false, detail: "ZeroBounce is not configured" };
      const url = new URL(`${this.baseUrl}/getcredits`); url.searchParams.set("api_key", this.apiKey);
      const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
      return { ok: response.ok, detail: response.ok ? undefined : `Status ${response.status}` };
    } catch (error) { return { ok: false, detail: error instanceof Error ? error.message : "Health check failed" }; }
  }
}

export function getVerificationProvider(name?: string): EmailVerificationProvider {
  const env = getEnv();
  if (name === "zerobounce" || (!name && !env.DEMO_MODE)) return new ZeroBounceVerificationProvider();
  return new FakeVerificationProvider();
}
