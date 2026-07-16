# Production activation checklist

ReachForge ships with `ENABLE_LIVE_SEND=false`. The browser cannot override this lock. Real delivery requires both the environment flag and every required persisted activation item to pass.

## Before deployment

- Deploy persistent web, worker, PostgreSQL, and Redis services.
- Set `NODE_ENV=production`, `DEMO_MODE=false`, and `FAKE_GMAIL=false`.
- Replace administrator defaults and configure independent encryption/session/unsubscribe secrets.
- Apply committed migrations and take a tested database backup.
- Configure log collection, external error reporting, worker/process alerts, queue alerts, and readiness alerts.

## Provider and domain verification

- Configure licensed Apollo access if provider search is used.
- Configure ZeroBounce and confirm failures are surfaced and pause sending.
- Configure the OpenAI server key and pin a tested Responses API model.
- Create Google OAuth credentials and connect each mailbox through ReachForge.
- Confirm the returned Gmail profile matches the intended sender.
- Confirm SPF, DKIM, DMARC, alignment, TLS, and any appropriate Postmaster monitoring.

## Functional validation

Keep `ENABLE_LIVE_SEND=false` while completing these checks:

1. Import a small internal test list and confirm workspace deduplication/source tracking.
2. Verify and research the test leads; inspect stored evidence and AI references.
3. Generate variants, apply one, edit it, approve it, and lock it.
4. Confirm visible and one-click unsubscribe headers/links.
5. Confirm an unsubscribe creates permanent suppression and prevents import/enrollment/send.
6. Confirm a reply is associated with the correct sender, lead, campaign, and thread and cancels all future steps.
7. Confirm sender health calculation and each automatic pause path.
8. Inspect retries, failed jobs, and audit events at `/admin/queues`.
9. Run `npm run dry-run`; it must report `ok: true` and `mode: forced-fake-gmail`.
10. Add only controlled internal addresses to `INTERNAL_TEST_RECIPIENTS` and use the internal test-send API/UI process for a real mailbox test.

## Persisted activation keys

An administrator records evidence for these keys through the protected activation API. All must be `passed=true`:

- `sender_authenticated`
- `domain_authentication_verified`
- `verification_operational`
- `unsubscribe_verified`
- `suppression_verified`
- `reply_sync_verified`
- `queue_monitoring_verified`
- `dry_run_completed`

Store a meaningful `detail` describing what was checked; changes are audited.

## Enabling live delivery

1. Pause all campaigns.
2. Confirm all persisted keys pass and `/api/ready` is healthy.
3. Set `ENABLE_LIVE_SEND=true` on both web and worker deployments.
4. Redeploy/restart both processes and confirm environment validation succeeds.
5. Launch one approved campaign with a conservative sender and campaign daily limit.
6. Review every first-touch message, reply association, unsubscribe, bounce, and queue outcome.
7. Increase limits gradually only when real sender reputation and response signals remain healthy.

To emergency-stop real delivery, set `ENABLE_LIVE_SEND=false`, restart web and worker, and pause campaigns/senders. Do not rely on a UI toggle alone.
