# Operations runbook

## Daily checks

- Confirm `/api/health` returns 200 and `/api/ready` reports environment, database, and Redis as ready.
- Confirm web and worker release versions match.
- Review structured JSON logs for provider, authentication, suppression, and dead-letter errors.
- Review `/admin/queues` for growing waiting/delayed/failed counts and inspect recent audit activity.
- Review sender pause reasons, reply-sync freshness, bounce/complaint signals, and capacity.
- Confirm suppression and unsubscribe events continue to be processed.

## Queue behavior

Jobs retry five times with exponential backoff. Completed and failed histories are bounded by age/count. Exhausted send jobs are marked `DEAD_LETTER` in PostgreSQL. Never blindly replay a failed send when provider state is uncertain; confirm Gmail and the persisted provider/message IDs first.

Suggested alerts:

- Readiness failures for more than five minutes.
- Worker process absent or restarting.
- Failed/dead-letter jobs above zero for scheduled sending or suppression.
- Queue age or delayed depth increasing continuously.
- Reply synchronization older than the workspace threshold.
- Any authentication failure, complaint, suppression failure, or provider uncertainty event.
- Hard-bounce rate at or near the configured pause threshold.

## Error monitoring integration

`lib/monitoring.ts` is the server-side integration point. It always writes a structured redacted error and supports registering an external reporter with `registerErrorReporter`. Initialize the selected monitoring SDK during web instrumentation and worker startup, then register its capture callback. `SENTRY_DSN` is reserved in the environment contract; no secret is sent to the browser.

## Sender incident response

1. Keep or set the sender to `PAUSED`; queued follow-ups are cancelled automatically for safety pauses.
2. Read the persisted pause reason and recent deliverability events.
3. For OAuth failures, reconnect the mailbox and confirm the Gmail profile.
4. For sync staleness, restore the worker/Redis/provider path before resuming.
5. For bounce or complaint signals, investigate list source, verification freshness, targeting, and message quality. Do not simply raise thresholds.
6. Reverify affected leads and run an internal dry-run.
7. Resume at a lower daily limit only after the root cause is understood.

## Provider outage

- Verification outage: automatic verification fails, usage/errors are persisted, and healthy senders in the workspace pause. Do not mark addresses deliverable manually without an approved process.
- Gmail uncertainty: the send record remains failed/uncertain and the sender pauses. Check Gmail before any manual retry.
- Suppression failure: the worker creates a suppression failure event and pauses healthy senders.
- OpenAI outage: production requests return an error; demo/test mode can use the local evidence-safe template. Production never silently substitutes fake provider data.

## Volume ramp

Start with internal recipients, then one low-volume campaign and human review of every first touch. Increase per-sender and campaign limits gradually only when authentication, verification, bounce, complaint, reply-sync, unsubscribe, and positive-reply signals are healthy. A Google account limit does not establish safe outreach capacity, and ReachForge should not be represented as proven for 500+ daily leads without real-world evidence.
