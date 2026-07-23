# ReachForge

ReachForge is a standalone internal outbound-sales platform for controlled B2B lead ingestion, verification, evidence-backed company research, human-approved email sequences, Google Workspace delivery, reply synchronization, permanent suppression, sender safety, and campaign analytics.

The existing responsive dashboard is backed by PostgreSQL. Redis and BullMQ run imports, verification, research, drafting, enrollment, scheduled sending, Gmail synchronization, metrics, suppression, and deliverability checks in a separate persistent worker. Live sending is locked by default and cannot be enabled from the browser.

## Local setup

Requirements: Node.js 22+, Docker with Compose, and npm.

```bash
cp .env.example .env
docker compose up -d postgres redis
npm install
npm run setup
npm run dev
```

In a second terminal:

```bash
npm run worker
```

Open `http://localhost:3000` to view the public ReachForge product site. Choose **Get started** or **Sign in** to authenticate, then continue into the protected workspace at `/app` with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`. The default configuration uses `DEMO_MODE=true` and faithful fake adapters; it does not contact paid providers or Gmail.

Generate development or production secrets independently:

```bash
openssl rand -hex 32
openssl rand -base64 48
openssl rand -base64 48
```

Use the 64-character hex output for `ENCRYPTION_KEY`; use the two independent base64 values for `SESSION_SECRET` and `UNSUBSCRIBE_SIGNING_SECRET`.

## Core commands

```bash
npm run setup          # generate Prisma client, deploy migrations, seed the configured administrator/demo workspace
npm run dev            # Next.js web process
npm run worker         # persistent BullMQ worker
npm run db:migrate     # deploy committed migrations
npm run db:seed        # idempotent environment-controlled seed
npm run admin:create   # explicitly create/update the configured administrator
npm run lint
npm run typecheck
npm run test
npm run test:e2e
npm run build
npm run db:validate
npm run check
npm run dry-run        # isolated, forced-fake full outbound/reply/unsubscribe flow
```

`make setup`, `make dev`, `make worker`, `make test`, and `make check` are convenience aliases. `make setup` also starts PostgreSQL and Redis.

## Operating modes

- `DEMO_MODE=true`: seeds representative data in the configured demo workspace and selects fake lead/verification adapters. Demo data is stored in PostgreSQL, not hardcoded in production pages.
- `FAKE_GMAIL=true`: selects the faithful Gmail adapter for local and automated tests.
- `DEMO_MODE=false` and `FAKE_GMAIL=false`: provider configuration must be real. Missing provider credentials fail requests; the application never silently returns fake production results.
- `ENABLE_LIVE_SEND=false`: keeps all real scheduled delivery locked. A dry-run always forces the fake Gmail adapter regardless of this setting.

Production startup refuses insecure administrator defaults or missing/invalid security keys when `NODE_ENV=production` and `DEMO_MODE=false`.

## Architecture and operations

- [Architecture](docs/ARCHITECTURE.md)
- [Environment variables](docs/ENVIRONMENT.md)
- [Deployment, migrations, rollback, and backups](docs/DEPLOYMENT.md)
- [Operations and incident response](docs/OPERATIONS.md)
- [Production activation checklist](docs/PRODUCTION_CHECKLIST.md)
- [Data retention](docs/DATA_RETENTION.md)

Health endpoints are public and intentionally contain no secrets:

- `GET /api/health`: web process liveness
- `GET /api/ready`: environment, PostgreSQL, and Redis readiness

Administrators can inspect queue depth and the latest workspace audit events at `/admin/queues`.

## Safety boundaries

ReachForge sends individual messages only—never BCC blasts. Every scheduled send rechecks campaign state, sender state, suppression, reply state, verification freshness, message idempotency, capacity, and the local sending window transactionally. Replies, unsubscribes, hard bounces, manual stops, campaign pauses, sender pauses, and suppression cancel future work.

Do not enable live sending until real verification, OAuth, unsubscribe, suppression, reply sync, queue monitoring, and domain authentication have been tested with internal recipients. Increase volume gradually based on real delivery and reply quality; account limits alone are not evidence that high-volume outreach is safe.
