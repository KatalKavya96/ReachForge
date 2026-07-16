import { beforeEach, describe, expect, it } from "vitest";
import { canTransition } from "@/lib/services/campaigns";
import { parseCsv, previewCsv } from "@/lib/services/csv-import";
import { emailDraftSchema, validateDraftEvidence } from "@/lib/services/ai";
import { buildMimeMessage } from "@/lib/services/mime";
import { classifyReply } from "@/lib/services/replies";
import { assertEvidenceSupport } from "@/lib/services/research";
import { isInsideSendingWindow, nextBusinessTime } from "@/lib/services/scheduling";
import { verificationEligible, verificationIsFresh } from "@/lib/services/verification";
import { createSignedOpaqueToken, decryptSecret, encryptSecret, verifySignedOpaqueToken } from "@/lib/security/crypto";
import { resetEnvForTests } from "@/lib/env";

describe("CSV ingestion", () => {
  it("parses quoted commas and infers columns", () => {
    const content = 'name,company,email,title\n"Aarav Mehta","Northstar, Stays",aarav@example.com,Founder';
    const parsed = parseCsv(content);
    expect(parsed.rows[0].company).toBe("Northstar, Stays");
    const preview = previewCsv(content);
    expect(preview.totals.accepted).toBe(1);
    expect(preview.rows[0].normalized?.company).toBe("Northstar, Stays");
  });

  it("detects duplicate emails in a file", () => {
    const preview = previewCsv("name,company,email\nA,One,a@example.com\nB,Two,A@example.com");
    expect(preview.totals.duplicates).toBe(1);
    expect(preview.rows[1].accepted).toBe(false);
  });
});

describe("campaign and verification rules", () => {
  it("allows only declared campaign transitions", () => {
    expect(canTransition("DRAFT", "REVIEW")).toBe(true);
    expect(canTransition("DRAFT", "LIVE")).toBe(false);
    expect(canTransition("ARCHIVED", "LIVE")).toBe(false);
  });

  it("enforces verification status and age", () => {
    expect(verificationEligible("DELIVERABLE", { allowRisky: false, allowCatchAll: false })).toBe(true);
    expect(verificationEligible("RISKY", { allowRisky: false, allowCatchAll: false })).toBe(false);
    expect(verificationEligible("CATCH_ALL", { allowRisky: false, allowCatchAll: true })).toBe(true);
    expect(verificationIsFresh({ verifiedAt: new Date() }, 30)).toBe(true);
    expect(verificationIsFresh({ verifiedAt: new Date(Date.now() - 31 * 86_400_000) }, 30)).toBe(false);
  });
});

describe("evidence enforcement", () => {
  const evidence = [{ id: "e1", url: "https://example.com", snippet: "The company opened a Bengaluru office in 2026." }];
  it("accepts exact stored evidence references", () => {
    const result = assertEvidenceSupport({ description: "Company", industry: null, location: null, productsOrServices: [], visibleProblems: [], signals: [{ text: "Expansion", evidenceId: "e1" }], recommendedService: "Automation", suggestedOutcome: "Scale operations", recommendationReason: "Expansion", confidenceScore: 0.9, fitScore: 85, claims: [{ text: "Opened an office", evidenceId: "e1", quote: "opened a Bengaluru office" }] }, evidence);
    expect(result.fitScore).toBe(85);
  });

  it("rejects unsupported research and email facts", () => {
    expect(() => assertEvidenceSupport({ description: "Company", industry: null, location: null, productsOrServices: [], visibleProblems: [], signals: [], recommendedService: "Automation", suggestedOutcome: "Scale", recommendationReason: "Reason", confidenceScore: 0.9, fitScore: 85, claims: [{ text: "Raised funding", evidenceId: "e1", quote: "raised $10m" }] }, evidence)).toThrow(/not supported/);
    const draft = emailDraftSchema.parse({ subject: "Idea", firstEmail: "Hello", followUps: [], personalizationExplanation: "", researchReferences: ["e1"], factsUsed: [{ evidenceId: "e1", quote: "raised $10m" }], qualityWarnings: [] });
    expect(() => validateDraftEvidence(draft, evidence)).toThrow(/unsupported/);
  });
});

describe("scheduling and reply stopping signals", () => {
  it("moves weekend schedules into a configured business day", () => {
    const result = nextBusinessTime({ after: new Date("2026-07-19T04:00:00Z"), timezone: "Asia/Kolkata", businessDays: [1, 2, 3, 4, 5], startMinute: 540, endMinute: 600 });
    expect(result.toISOString()).toBe("2026-07-20T03:30:00.000Z");
    expect(isInsideSendingWindow(new Date("2026-07-20T04:00:00Z"), { timezone: "Asia/Kolkata", businessDays: [1, 2, 3, 4, 5], businessStartMinute: 540, businessEndMinute: 600 })).toBe(true);
  });

  it("classifies deterministic stop replies before AI", () => {
    expect(classifyReply("Re: hello", "Please unsubscribe me").classification).toBe("UNSUBSCRIBE");
    expect(classifyReply("Automatic reply", "I am out of office").classification).toBe("OUT_OF_OFFICE");
    expect(classifyReply("Re: hello", "Interested, can we book a call?").classification).toBe("INTERESTED");
  });
});

describe("security and MIME", () => {
  beforeEach(() => resetEnvForTests());
  it("encrypts secrets with authenticated encryption", () => {
    const encrypted = encryptSecret("refresh-token-value");
    expect(encrypted).not.toContain("refresh-token-value");
    expect(decryptSecret(encrypted)).toBe("refresh-token-value");
    expect(() => decryptSecret(`${encrypted.slice(0, -1)}x`)).toThrow();
  });

  it("validates signed opaque tokens", () => {
    const token = createSignedOpaqueToken();
    expect(verifySignedOpaqueToken(token)).toBe(token);
    expect(() => verifySignedOpaqueToken(`${token}broken`)).toThrow();
  });

  it("builds individual threaded MIME with one-click unsubscribe", () => {
    const raw = buildMimeMessage({ fromEmail: "sender@example.com", displayName: "Sender", to: "lead@example.com", subject: "Hello", body: "Plain text", messageId: "<id@example.com>", inReplyTo: "<prior@example.com>", references: "<prior@example.com>", unsubscribeUrl: "https://app.example.com/unsubscribe/token", idempotencyKey: "send:1" });
    const mime = Buffer.from(raw, "base64url").toString("utf8");
    expect(mime).toContain("To: lead@example.com");
    expect(mime).toContain("List-Unsubscribe-Post: List-Unsubscribe=One-Click");
    expect(mime).toContain("In-Reply-To: <prior@example.com>");
    expect(mime).not.toContain("Bcc:");
  });
});
