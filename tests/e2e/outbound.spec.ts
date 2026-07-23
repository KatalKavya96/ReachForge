import { expect, test, type Page } from "@playwright/test";
import { db } from "../../lib/db";

test.afterEach(async () => {
  await db.activationChecklistItem.updateMany({
    where: { detail: "E2E fake-adapter verification" },
    data: { passed: false, detail: null, checkedAt: null },
  });
});

async function csrf(page: Page) {
  return (await page.context().cookies()).find((cookie) => cookie.name === "reachforge_csrf")?.value ?? "";
}

async function post<T>(page: Page, path: string, data: unknown): Promise<T> {
  const response = await page.request.post(path, { data, headers: { "x-csrf-token": await csrf(page) } });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json() as Promise<T>;
}

async function patch<T>(page: Page, path: string, data: unknown): Promise<T> {
  const response = await page.request.patch(path, { data, headers: { "x-csrf-token": await csrf(page) } });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json() as Promise<T>;
}

test("administrator completes a controlled dry-run campaign and unsubscribe flow", async ({ page }) => {
  const suffix = Date.now().toString(36);
  const email = `e2e-${suffix}@example.com`;
  const campaignName = `E2E controlled flow ${suffix}`;

  await page.goto("/login");
  await page.getByLabel("Email").fill(process.env.ADMIN_EMAIL || "admin@reachforge.local");
  await page.getByLabel("Password").fill(process.env.ADMIN_PASSWORD || "local-development-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("ReachForge", { exact: true }).first()).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({ name: `e2e-${suffix}.csv`, mimeType: "text/csv", buffer: Buffer.from(`name,company,email,title,country\nE2E Lead,E2E Company ${suffix},${email},Founder,India`) });
  await expect(page.getByText("Review import")).toBeVisible();
  await page.getByRole("button", { name: "Import valid rows" }).click();
  await expect.poll(async () => Boolean(await db.lead.findFirst({ where: { normalizedEmail: email } })), { timeout: 20_000 }).toBe(true);
  const lead = await db.lead.findFirstOrThrow({ where: { normalizedEmail: email } });

  await page.getByRole("button", { name: /New campaign/ }).first().click();
  await page.getByLabel("Campaign name").fill(campaignName);
  await page.getByLabel("Audience segment").fill("Test-qualified service businesses");
  await page.getByLabel("Offer").fill("A short workflow map");
  await page.getByLabel("Desired outcome").fill("reduce manual qualification work");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect.poll(async () => Boolean(await db.campaign.findFirst({ where: { name: campaignName } }))).toBe(true);
  const campaign = await db.campaign.findFirstOrThrow({ where: { name: campaignName } });

  const sender = await post<{ id: string }>(page, "/api/senders/fake", { email: `sender-${suffix}@example.com`, displayName: "E2E Sender", dailyLimit: 20 });
  await patch(page, `/api/campaigns/${campaign.id}`, { senderId: sender.id, timezone: "UTC", businessDays: [1, 2, 3, 4, 5, 6, 7], businessStartMinute: 0, businessEndMinute: 1440 });
  const step1 = await post<{ id: string }>(page, `/api/campaigns/${campaign.id}/sequence`, { position: 1, delayDays: 0, subject: "A practical idea for {{company}}", body: "Hi {{first_name}}, would reducing manual work be useful?" });
  await patch(page, `/api/campaigns/${campaign.id}/sequence/${step1.id}`, { approvalStatus: "APPROVED" });
  const step2 = await post<{ id: string }>(page, `/api/campaigns/${campaign.id}/sequence`, { position: 2, delayDays: 2, subject: "Re: {{company}}", body: "One additional practical thought for {{company}}." });
  await patch(page, `/api/campaigns/${campaign.id}/sequence/${step2.id}`, { approvalStatus: "APPROVED" });

  await post(page, "/api/leads/actions", { action: "verify", leadIds: [lead.id] });
  await post(page, "/api/leads/actions", { action: "research", leadIds: [lead.id] });
  await expect.poll(async () => Boolean(await db.verificationResult.findFirst({ where: { leadId: lead.id, status: "DELIVERABLE" } })), { timeout: 20_000 }).toBe(true);
  await expect.poll(async () => Boolean(await db.leadResearchResult.findFirst({ where: { leadId: lead.id, status: "COMPLETE" } })), { timeout: 20_000 }).toBe(true);
  const draft = await post<{ subject: string; firstEmail: string }>(page, "/api/ai/draft", { leadId: lead.id, campaignId: campaign.id });
  expect(draft.subject).toContain("E2E Company");
  expect(draft.firstEmail).toContain("Hi E2E");

  await post(page, "/api/leads/actions", { action: "enroll", leadIds: [lead.id], campaignId: campaign.id });
  await expect.poll(async () => Boolean(await db.campaignEnrollment.findFirst({ where: { leadId: lead.id, campaignId: campaign.id } })), { timeout: 20_000 }).toBe(true);
  for (const key of ["sender_authenticated", "domain_authentication_verified", "verification_operational", "unsubscribe_verified", "suppression_verified", "reply_sync_verified", "queue_monitoring_verified", "dry_run_completed"]) await patch(page, "/api/activation", { key, passed: true, detail: "E2E fake-adapter verification" });
  await post(page, `/api/campaigns/${campaign.id}/status`, { status: "REVIEW" });
  await post(page, `/api/campaigns/${campaign.id}/status`, { status: "LIVE" });

  const enrollment = await db.campaignEnrollment.findFirstOrThrow({ where: { leadId: lead.id, campaignId: campaign.id } });
  const scheduled = await db.scheduledMessage.findFirstOrThrow({ where: { enrollmentId: enrollment.id, status: "PENDING" } });
  await db.scheduledMessage.update({ where: { id: scheduled.id }, data: { scheduledFor: new Date() } });
  await post(page, "/api/send", { scheduledMessageId: scheduled.id, dryRun: true });
  await expect.poll(async () => (await db.scheduledMessage.findUnique({ where: { id: scheduled.id } }))?.status, { timeout: 20_000 }).toBe("SENT");
  const sent = await db.sentMessage.findUniqueOrThrow({ where: { scheduledMessageId: scheduled.id } });

  await post(page, `/api/senders/${sender.id}/fake-reply`, { from: email, subject: `Re: ${sent.subject}`, body: "Interested. Can we book a call next week?", threadId: sent.providerThreadId });
  await expect.poll(async () => (await db.campaignEnrollment.findUnique({ where: { id: enrollment.id } }))?.status).toBe("STOPPED");
  expect(await db.scheduledMessage.count({ where: { enrollmentId: enrollment.id, status: "PENDING" } })).toBe(0);

  await page.goto("/app");
  await page.getByRole("button", { name: /Unified inbox/ }).click();
  await expect(page.getByText(`E2E Company ${suffix}`, { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: /Analytics/ }).click();
  await expect(page.getByText(campaignName, { exact: true })).toBeVisible();

  const unsubscribeUrl = sent.body.match(/https?:\/\/\S+\/unsubscribe\/\S+/)?.[0];
  expect(unsubscribeUrl).toBeTruthy();
  await page.goto(unsubscribeUrl!);
  await page.getByRole("button", { name: "Unsubscribe" }).click();
  await expect(page.getByRole("heading", { name: "You’re unsubscribed" })).toBeVisible();
  expect(await db.suppression.count({ where: { workspaceId: lead.workspaceId, normalizedEmail: email } })).toBe(1);

  await db.campaign.delete({ where: { id: campaign.id } });
  await db.suppression.deleteMany({ where: { workspaceId: lead.workspaceId, normalizedEmail: email } });
  await db.unsubscribe.deleteMany({ where: { workspaceId: lead.workspaceId, normalizedEmail: email } });
  await db.importBatch.deleteMany({ where: { workspaceId: lead.workspaceId, filename: `e2e-${suffix}.csv` } });
  await db.lead.delete({ where: { id: lead.id } });
  await db.senderAccount.delete({ where: { id: sender.id } });
});
