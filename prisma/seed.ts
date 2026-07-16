import { db } from "../lib/db";
import { getEnv } from "../lib/env";
import { hashPassword } from "../lib/security/password";

const env = getEnv();
const passwordHash = await hashPassword(env.ADMIN_PASSWORD);

const workspace = await db.workspace.upsert({
  where: { slug: env.WORKSPACE_SLUG },
  update: { name: env.WORKSPACE_NAME },
  create: { slug: env.WORKSPACE_SLUG, name: env.WORKSPACE_NAME },
});

await db.workspaceSettings.upsert({
  where: { workspaceId: workspace.id },
  update: { verificationMaxAgeDays: env.VERIFICATION_MAX_AGE_DAYS },
  create: { workspaceId: workspace.id, verificationMaxAgeDays: env.VERIFICATION_MAX_AGE_DAYS },
});

const admin = await db.user.upsert({
  where: { email: env.ADMIN_EMAIL.toLowerCase() },
  update: { passwordHash, displayName: env.ADMIN_DISPLAY_NAME, role: "ADMIN", active: true },
  create: { email: env.ADMIN_EMAIL.toLowerCase(), passwordHash, displayName: env.ADMIN_DISPLAY_NAME, role: "ADMIN" },
});

await db.workspaceUser.upsert({
  where: { workspaceId_userId: { workspaceId: workspace.id, userId: admin.id } },
  update: { role: "ADMIN" },
  create: { workspaceId: workspace.id, userId: admin.id, role: "ADMIN" },
});

const checklist = [
  "sender_authenticated",
  "domain_authentication_verified",
  "verification_operational",
  "unsubscribe_verified",
  "suppression_verified",
  "reply_sync_verified",
  "queue_monitoring_verified",
  "dry_run_completed",
];
await Promise.all(checklist.map((key) => db.activationChecklistItem.upsert({
  where: { workspaceId_key: { workspaceId: workspace.id, key } },
  update: env.DEMO_MODE ? { passed: false, detail: null, checkedAt: null } : {},
  create: { workspaceId: workspace.id, key },
})));

if (env.DEMO_MODE) {
  const senderSeeds = [
    ["demo_sender_kavya", "kavya@reach.example", "Kavya", "HEALTHY", 35, 96],
    ["demo_sender_growth", "growth@reach.example", "Growth desk", "HEALTHY", 35, 94],
    ["demo_sender_partnerships", "partnerships@reach.example", "Partnerships", "CONNECTING", 20, 89],
    ["demo_sender_studio", "hello@reach.example", "Studio", "PAUSED", 25, 72],
  ] as const;
  for (const [id, email, displayName, status, dailyLimit, healthScore] of senderSeeds) {
    await db.senderAccount.upsert({
      where: { id },
      update: { email, displayName, status, dailyLimit, healthScore },
      create: { id, workspaceId: workspace.id, email, displayName, status, dailyLimit, healthScore },
    });
  }

  const campaignSeeds = [
    { id: "demo_campaign_website", name: "India · Website refresh", segment: "D2C & hospitality", offer: "Free homepage teardown", region: "India", service: "Web experience", status: "LIVE", dailyLimit: 50, senderId: "demo_sender_kavya" },
    { id: "demo_campaign_automation", name: "Operations automation", segment: "Service businesses", offer: "Workflow opportunity map", region: "India", service: "Custom software", status: "LIVE", dailyLimit: 45, senderId: "demo_sender_growth" },
    { id: "demo_campaign_ai", name: "AI support agent", segment: "SaaS & e-commerce", offer: "AI support readiness audit", region: "India", service: "AI agent", status: "DRAFT", dailyLimit: 35, senderId: "demo_sender_partnerships" },
    { id: "demo_campaign_mvp", name: "Startup MVP studio", segment: "Seed-stage founders", offer: "Technical scope in 48 hours", region: "Global", service: "MVP development", status: "PAUSED", dailyLimit: 25, senderId: "demo_sender_studio" },
  ] as const;
  for (const campaign of campaignSeeds) {
    await db.campaign.upsert({
      where: { id: campaign.id },
      update: campaign,
      create: { ...campaign, workspaceId: workspace.id, timezone: "Asia/Kolkata", audience: { create: { filters: { industries: [campaign.segment], regions: [campaign.region] } } } },
    });
  }

  const sequenceCopy = [
    { position: 1, delayDays: 0, subject: "A small idea for {{company}}", body: "Hi {{first_name}},\n\nI noticed {{research_signal}}. We help {{segment}} teams {{desired_outcome}}. I mapped one specific improvement for {{company}}.\n\nWorth sharing?\n\nBest,\nKavya" },
    { position: 2, delayDays: 3, subject: "Re: idea for {{company}}", body: "Hi {{first_name}},\n\nOne useful addition: {{value_add}}. If {{desired_outcome}} is relevant, I can send the short breakdown here.\n\nBest,\nKavya" },
    { position: 3, delayDays: 7, subject: "One practical option", body: "Hi {{first_name}},\n\nA focused first step would be {{recommended_service}}. I can outline the scope and trade-offs in one page.\n\nUseful?\n\nBest,\nKavya" },
    { position: 4, delayDays: 12, subject: "Close the loop?", body: "Hi {{first_name}},\n\nI will close the loop here. If {{desired_outcome}} becomes relevant later, I am happy to share the idea.\n\nBest,\nKavya" },
  ];
  for (const step of sequenceCopy) {
    const id = `demo_step_website_${step.position}`;
    await db.sequenceStep.upsert({
      where: { id },
      update: { ...step, approvalStatus: "LOCKED", approvedAt: new Date(), lockedAt: new Date(), promptVersion: "demo-v1", modelVersion: "local-template" },
      create: { id, campaignId: "demo_campaign_website", ...step, approvalStatus: "LOCKED", approvedAt: new Date(), lockedAt: new Date(), promptVersion: "demo-v1", modelVersion: "local-template" },
    });
  }

  const leadSeeds = [
    { id: "demo_lead_aarav", firstName: "Aarav", lastName: "Mehta", company: "Northstar Stays", title: "Founder", email: "aarav@northstar.example", country: "India", region: "South Asia", fitScore: 94, status: "READY", signal: "Booking flow loses mobile users", bestService: "Web experience" },
    { id: "demo_lead_diya", firstName: "Diya", lastName: "Kapoor", company: "Veda Organics", title: "Growth Head", email: "diya@veda.example", country: "India", region: "South Asia", fitScore: 91, status: "RESEARCHING", signal: "Recently expanded product catalogue", bestService: "E-commerce" },
    { id: "demo_lead_rohan", firstName: "Rohan", lastName: "Iyer", company: "KiteLedger", title: "Co-founder", email: "rohan@kiteledger.example", country: "India", region: "South Asia", fitScore: 89, status: "CONTACTED", signal: "Hiring first product engineer", bestService: "MVP development" },
    { id: "demo_lead_ananya", firstName: "Ananya", lastName: "Bose", company: "Hearth & Hue", title: "Director", email: "ananya@hearth.example", country: "India", region: "South Asia", fitScore: 86, status: "REPLIED", signal: "Manual WhatsApp lead qualification", bestService: "AI agent" },
    { id: "demo_lead_kabir", firstName: "Kabir", lastName: "Singh", company: "UrbanNest PG", title: "Owner", email: "kabir@urbannest.example", country: "India", region: "South Asia", fitScore: 84, status: "READY", signal: "Managing three locations manually", bestService: "Custom software" },
  ] as const;
  for (const lead of leadSeeds) {
    await db.lead.upsert({
      where: { id: lead.id },
      update: { ...lead, normalizedEmail: lead.email.toLowerCase() },
      create: { ...lead, normalizedEmail: lead.email.toLowerCase(), workspaceId: workspace.id, website: `https://${lead.company.toLowerCase().replace(/[^a-z0-9]+/g, "")}.example`, tags: ["demo"] },
    });
    await db.leadSource.upsert({
      where: { id: `source_${lead.id}` },
      update: {},
      create: { id: `source_${lead.id}`, leadId: lead.id, provider: "demo", sourceUrl: "https://example.com/demo-source", metadata: { licensed: true } },
    });
    if (lead.status !== "RESEARCHING") {
      await db.verificationResult.upsert({
        where: { id: `verification_${lead.id}` },
        update: { status: "DELIVERABLE", verifiedAt: new Date() },
        create: { id: `verification_${lead.id}`, leadId: lead.id, provider: "fake", status: "DELIVERABLE", verifiedAt: new Date(), rawResponse: { demo: true } },
      });
      await db.leadResearchResult.upsert({
        where: { id: `research_${lead.id}` },
        update: { status: "COMPLETE", researchedAt: new Date() },
        create: {
          id: `research_${lead.id}`,
          leadId: lead.id,
          status: "COMPLETE",
          rawEvidence: [{ url: "https://example.com/demo-source", snippet: lead.signal }],
          sourceUrls: ["https://example.com/demo-source"],
          structuredResearch: { description: `${lead.company} representative demo profile`, evidence: [lead.signal] },
          confidenceScore: 0.9,
          fitScore: lead.fitScore,
          recommendedService: lead.bestService,
          recommendationReason: lead.signal,
          researchedAt: new Date(),
        },
      });
    }
  }

  await db.campaignEnrollment.upsert({
    where: { campaignId_leadId: { campaignId: "demo_campaign_website", leadId: "demo_lead_ananya" } },
    update: { status: "STOPPED", stoppedAt: new Date(), stopReason: "reply" },
    create: { id: "demo_enrollment_ananya", campaignId: "demo_campaign_website", leadId: "demo_lead_ananya", status: "STOPPED", stoppedAt: new Date(), stopReason: "reply" },
  });

  const sent = await db.sentMessage.upsert({
    where: { id: "demo_sent_ananya" },
    update: {},
    create: {
      id: "demo_sent_ananya",
      campaignId: "demo_campaign_website",
      enrollmentId: "demo_enrollment_ananya",
      leadId: "demo_lead_ananya",
      senderId: "demo_sender_kavya",
      sequenceStepId: "demo_step_website_1",
      status: "SENT",
      subject: "A small idea for Hearth & Hue",
      body: "Hi Ananya, I noticed Hearth & Hue appears to handle product enquiries primarily through WhatsApp. We help teams qualify repetitive enquiries while keeping high-intent conversations human. Worth sharing?",
      providerMessageId: "fake-outbound-ananya",
      providerThreadId: "fake-thread-ananya",
      rfcMessageId: "<fake-outbound-ananya@reachforge.local>",
      sentAt: new Date(Date.now() - 60 * 60 * 1000),
    },
  });

  await db.reply.upsert({
    where: { providerMessageId: "fake-reply-ananya" },
    update: {},
    create: {
      id: "demo_reply_ananya",
      workspaceId: workspace.id,
      campaignId: "demo_campaign_website",
      leadId: "demo_lead_ananya",
      senderId: "demo_sender_kavya",
      sentMessageId: sent.id,
      providerMessageId: "fake-reply-ananya",
      providerThreadId: "fake-thread-ananya",
      fromEmail: "ananya@hearth.example",
      toEmail: "kavya@reach.example",
      subject: "Re: A small idea for Hearth & Hue",
      body: "Yes, this is relevant. Can it work with our existing WhatsApp number, and can a person take over whenever needed?",
      receivedAt: new Date(Date.now() - 10 * 60 * 1000),
      classification: "INTERESTED",
      classificationConfidence: 0.98,
      classificationSource: "rules",
      aiSummary: "Interested in WhatsApp lead qualification and human handoff behavior.",
    },
  });

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const metrics = [
    ["demo_campaign_website", 438, 316, 34, 13, 5],
    ["demo_campaign_automation", 320, 154, 21, 9, 4],
    ["demo_campaign_ai", 186, 0, 0, 0, 0],
    ["demo_campaign_mvp", 214, 77, 8, 3, 1],
  ] as const;
  for (const [campaignId, leadsImported, messagesSent, replies, positiveReplies, meetings] of metrics) {
    await db.dailyCampaignMetric.upsert({
      where: { campaignId_date: { campaignId, date: today } },
      update: { leadsImported, leadsQualified: Math.floor(leadsImported * 0.82), leadsVerified: Math.floor(leadsImported * 0.8), messagesSent, replies, positiveReplies, meetings },
      create: { campaignId, date: today, leadsImported, leadsQualified: Math.floor(leadsImported * 0.82), leadsVerified: Math.floor(leadsImported * 0.8), messagesSent, replies, positiveReplies, meetings },
    });
  }
}

process.stdout.write(`Seed complete for ${workspace.slug}${env.DEMO_MODE ? " with isolated demo data" : ""}\n`);
await db.$disconnect();
