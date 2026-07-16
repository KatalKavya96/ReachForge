# Production activation checklist

ReachForge ships with live sending locked. Complete every item below before activating real campaigns.

## Infrastructure

- Provision PostgreSQL and set `DATABASE_URL`.
- Provision Redis and a persistent background worker.
- Store Google refresh tokens encrypted at rest.
- Configure authentication for the administration dashboard.
- Add structured logs, error monitoring, and queue alerts.
- Back up leads, suppressions, campaigns, and messages.

## Google Workspace

- Connect every mailbox through OAuth; never store mailbox passwords.
- Confirm SPF, DKIM, and DMARC for each sending domain.
- Confirm From-domain alignment and TLS delivery.
- Register domains with Google Postmaster Tools where eligible.
- Start with conservative capacity and increase only when reputation signals remain healthy.

## Lead controls

- Record the business source and source URL for every lead.
- Use corporate business contacts relevant to the service being offered.
- Verify every address before enrollment.
- Deduplicate leads across the entire workspace.
- Check the suppression list immediately before every scheduled send.
- Maintain region-specific eligibility rules for international outreach.

## Message controls

- Use accurate sender identity and non-deceptive subjects.
- Do not fabricate research, relationships, results, or urgency.
- Include an appropriate opt-out in every outreach sequence.
- Stop all future steps immediately when a person replies or opts out.
- Keep a human approval gate until campaign quality is proven.

## Automatic pauses

Pause a sender and its active enrollments when:

- Authentication fails.
- Bounce rate crosses the configured threshold.
- Complaint or reputation signals deteriorate.
- Reply synchronization is delayed.
- Suppression processing is unavailable.
- Provider errors make delivery state uncertain.

## Activation

Only after the checklist passes:

1. Run a dry-run campaign against internal test inboxes.
2. Verify threading, replies, unsubscribe, suppression, and automatic stopping.
3. Enable one low-volume production campaign.
4. Review every first-touch message.
5. Increase volume based on delivery and positive-reply quality.
