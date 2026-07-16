# ReachForge

A standalone outbound operations platform for researching qualified companies, creating relevant campaigns, managing personalized sequences, protecting sender reputation, and turning replies into meetings.

## What is included

- Polished responsive outbound dashboard
- Campaign, lead, sequence, inbox, sender, analytics, and settings workspaces
- CSV lead import and validation in the browser
- AI email drafting endpoint with a safe local fallback
- Live-send safety lock
- Sender health and suppression controls
- India-first and global campaign segmentation
- Provider-ready API structure

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

## Quality checks

```bash
npm run typecheck
npm run lint
npm run build
```

## Safety model

Live sending is disabled by default. Do not enable it until:

1. Sender identities are authenticated through Google OAuth.
2. SPF, DKIM, DMARC, unsubscribe, and suppression handling are verified.
3. Leads have a documented business relevance and lawful outreach basis.
4. Bounce monitoring and automatic campaign pausing are connected.
5. A persistent queue and encrypted credential store are configured.

The `/api/send` endpoint returns a dry-run preview until these requirements are implemented and `ENABLE_LIVE_SEND=true`.

## Recommended production services

- PostgreSQL for persistence
- Redis + BullMQ for scheduled jobs
- Google Workspace/Gmail API for authenticated sender accounts
- A licensed B2B data provider for lead discovery
- An email verification provider
- OpenAI API for research synthesis and copy generation

The included UI uses representative demo data so the complete workflow can be reviewed before credentials are added.

The production PostgreSQL model is defined in `prisma/schema.prisma`, and the activation requirements are documented in `docs/PRODUCTION_CHECKLIST.md`.
