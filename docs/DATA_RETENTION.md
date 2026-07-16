# Data retention and deletion

ReachForge stores business contact data, public research evidence, email content, provider identifiers, OAuth credentials, security sessions, suppressions, audits, and aggregate metrics. Define and document a lawful business purpose and region-appropriate retention schedule before production use.

Recommended starting policy, subject to legal and business review:

- Sessions: delete expired/revoked sessions after 30 days.
- Import preview rows and failed import payloads: 30 days after completion.
- Research content cache: application expiry is normally 72 hours; purge expired rows regularly.
- Provider usage and operational logs: 90–180 days, with secrets and message bodies excluded from logs.
- Raw research evidence and lead records: retain only while the outreach purpose remains active, then delete or anonymize according to policy.
- Sent messages and replies: retain only as long as required for business follow-up, compliance, dispute handling, and audit obligations.
- Audit logs and aggregate metrics: 12–24 months when justified.
- Database backups: 30–90 days, encrypted, access-controlled, and included in deletion/expiry procedures.
- Suppressions and unsubscribe records: retain the minimum normalized email/token evidence needed to honor the opt-out permanently. Do not delete these merely because the related campaign or lead is deleted.

Deletion workflows must preserve suppression before removing lead/campaign content. A workspace export or deletion process should include active leads, sources, research, messages, replies, notes, provider usage, deliverability events, audits, metrics, unsubscribes, and suppressions.

Do not add open-tracking pixels by default. If tracking is introduced later, make it opt-in, disclose it, document retention, and review regional requirements.
