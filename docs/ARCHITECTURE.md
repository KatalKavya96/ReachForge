# ReachForge architecture

## Runtime topology

ReachForge is deployed as four persistent services:

1. The Next.js web process serves authenticated pages and API routes.
2. The BullMQ worker consumes background and scheduled jobs.
3. PostgreSQL stores all business, security, provider, message, suppression, audit, and metrics records.
4. Redis stores queues, locks, delayed jobs, retries, and rate-limit counters.

The web and worker use the same application image version, environment contract, PostgreSQL database, and Redis instance. Deploy the worker as a long-running process; a request-only or Vercel-only topology is insufficient.

## Main modules

- `app/`: protected dashboard, login, public unsubscribe page, API routes, health/readiness, and protected operations page.
- `lib/auth.ts` and `lib/security/`: database sessions, secure cookies, CSRF, password hashing, request identity, AES-256-GCM provider-token encryption, and signed opaque unsubscribe tokens.
- `lib/providers/`: Apollo/manual/fake lead providers, ZeroBounce/fake verification providers, and Google/fake Gmail providers.
- `lib/services/`: campaign state, CSV ingestion, research/SSRF controls, evidence validation, AI drafting, verification, enrollment, scheduling, MIME, sending, reply processing, suppression, deliverability, analytics, and activation checks.
- `lib/queues.ts` and `worker/index.ts`: ten BullMQ queues, retries, recurring work, dead-letter marking, safety failure handling, and graceful shutdown.
- `prisma/`: schema, committed migration, and idempotent environment-controlled seed.

## Data and control flow

1. An administrator imports a CSV or uses a licensed lead provider.
2. Import rows are validated, deduplicated by normalized workspace email, checked against suppression, and committed in controlled batches.
3. Verification and research jobs persist provider results and evidence.
4. AI drafting uses strict structured output. Any referenced fact must match stored evidence before the draft is returned or applied.
5. A human edits, approves, and optionally locks sequence content.
6. Enrollment requires a current eligible verification and creates idempotent scheduled messages.
7. The worker sends only during configured local business windows and only after final transactional safety checks.
8. Gmail history synchronization, with polling fallback, associates replies with outbound messages and immediately stops future steps.
9. Public one-click unsubscribe creates permanent workspace suppression.
10. Metrics and deliverability jobs update campaign/sender analytics and pause unsafe senders.

## Idempotency and failure behavior

- Workspace email and campaign/lead uniqueness are database constraints.
- Each scheduled sequence step has a unique enrollment/step key and a unique delivery idempotency key.
- A persisted send record prevents automatic retransmission after a successful or uncertain provider attempt.
- BullMQ jobs retry five times with exponential backoff. Exhausted scheduled sends are marked `DEAD_LETTER`.
- Exhausted suppression processing pauses healthy senders in the workspace.
- Provider verification failures are recorded and pause automatic sending rather than being treated as successful verification.

## Trust boundaries

- Browser requests never receive provider keys, OAuth refresh tokens, prompt text, or encryption keys.
- All private pages and APIs require a persisted session; state-changing routes require CSRF validation.
- Google refresh tokens are encrypted before persistence.
- Research rejects credentials in URLs, non-HTTP protocols, private/internal IP ranges, local hostnames, excessive redirects, and oversized responses.
- Provider adapters are selected explicitly by environment. Production mode does not fall back to demo results.
