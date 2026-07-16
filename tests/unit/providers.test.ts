import { afterEach, describe, expect, it, vi } from "vitest";
import { ApolloLeadProvider } from "@/lib/providers/lead";
import { FakeVerificationProvider, ZeroBounceVerificationProvider } from "@/lib/providers/verification";
import { validatePublicUrl } from "@/lib/services/research";

afterEach(() => vi.unstubAllGlobals());

describe("provider adapters", () => {
  it("reports an unconfigured Apollo adapter as unhealthy", async () => {
    const provider = new ApolloLeadProvider("", "https://api.apollo.example");
    await expect(provider.searchCompanies({ query: "Example" })).rejects.toThrow("Apollo is not configured");
    await expect(provider.healthCheck()).resolves.toMatchObject({ ok: false });
  });

  it("does not treat Apollo HTTP failures as successful results", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("unavailable", { status: 503 })));
    const provider = new ApolloLeadProvider("test-key", "https://api.apollo.example");
    await expect(provider.searchCompanies({ query: "Example" })).rejects.toThrow("status 503");
  });

  it("maps deterministic and ZeroBounce verification states", async () => {
    const fake = new FakeVerificationProvider();
    await expect(fake.verifyBatch(["person@example.com", "invalid@example.com", "info@example.com", "catchall@example.com"])).resolves.toEqual(expect.arrayContaining([
      expect.objectContaining({ status: "DELIVERABLE" }),
      expect.objectContaining({ status: "UNDELIVERABLE" }),
      expect.objectContaining({ status: "RISKY" }),
      expect.objectContaining({ status: "CATCH_ALL" }),
    ]));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "valid", sub_status: "" }), { status: 200, headers: { "Content-Type": "application/json" } })));
    await expect(new ZeroBounceVerificationProvider("test-key", "https://verify.example/v2").verifyOne("person@example.com")).resolves.toMatchObject({ status: "DELIVERABLE" });
  });
});

describe("research SSRF controls", () => {
  it("blocks loopback and credential-bearing URLs", async () => {
    await expect(validatePublicUrl("http://127.0.0.1/internal")).rejects.toThrow(/Private|internal/);
    await expect(validatePublicUrl("https://user:password@example.com/private")).rejects.toThrow(/credentials/);
  });
});
