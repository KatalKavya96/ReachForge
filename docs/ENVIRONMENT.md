# Environment variables

Copy `.env.example` to `.env` for local development. In production, inject values through the deployment platform's secret/configuration system.

## Runtime and infrastructure

| Variable | Required in production | Purpose |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` for deployed web and worker processes. |
| `APP_URL` | Yes | Public HTTPS origin, used for OAuth and unsubscribe links. |
| `DEMO_MODE` | Yes | Set `false` for production. |
| `LOG_LEVEL` | No | Pino level; normally `info`. |
| `SENTRY_DSN` | No | Reserved monitoring configuration exposed to the error-reporter integration point. |
| `DATABASE_URL` | Yes | PostgreSQL connection URL. |
| `REDIS_URL` | Yes | Redis connection URL usable by web and worker. |

## Administrator and workspace bootstrap

| Variable | Required | Purpose |
| --- | --- | --- |
| `ADMIN_EMAIL` | Yes for seed/setup | Initial internal administrator email; replace the local default. |
| `ADMIN_PASSWORD` | Yes for seed/setup | Initial administrator password, minimum 12 characters; use a unique secret. |
| `ADMIN_DISPLAY_NAME` | Yes for seed/setup | Administrator display name. |
| `WORKSPACE_NAME` | Yes for seed/setup | Initial workspace name. |
| `WORKSPACE_SLUG` | Yes for seed/setup | Lowercase URL-safe unique slug. |

The seed and `admin:create` hash the password. The plaintext value is never stored.

## Security

| Variable | Required in production | Purpose |
| --- | --- | --- |
| `ENCRYPTION_KEY` | Yes | 32-byte AES key as 64 hex characters or base64. |
| `SESSION_SECRET` | Yes | Independent high-entropy session HMAC secret, at least 32 characters. |
| `UNSUBSCRIBE_SIGNING_SECRET` | Yes | Independent high-entropy unsubscribe signing secret, at least 32 characters. |
| `SESSION_TTL_HOURS` | No | Persisted session lifetime, 1–168 hours. |
| `SESSION_COOKIE_NAME` | No | Secure session cookie name. |
| `TRUST_PROXY` | Deployment-specific | Enables trusted forwarded client IP handling behind a controlled proxy. |
| `LOGIN_RATE_LIMIT_MAX` | No | Login attempts per window. |
| `LOGIN_RATE_LIMIT_WINDOW_SECONDS` | No | Login rate-limit window. |
| `API_RATE_LIMIT_MAX` | No | Sensitive API calls per window. |
| `API_RATE_LIMIT_WINDOW_SECONDS` | No | Sensitive API rate-limit window. |

## Sending and Google Workspace

| Variable | Required for live sending | Purpose |
| --- | --- | --- |
| `ENABLE_LIVE_SEND` | Yes | Server-side master lock; keep `false` until activation is complete. |
| `INTERNAL_TEST_RECIPIENTS` | Recommended | Comma-separated allowlist for real internal test sends. |
| `GOOGLE_CLIENT_ID` | Yes | Google OAuth client ID. |
| `GOOGLE_CLIENT_SECRET` | Yes | Google OAuth client secret. |
| `GOOGLE_REDIRECT_URI` | Yes | Exact registered callback, normally `${APP_URL}/api/integrations/google/callback`. |
| `GOOGLE_OAUTH_SCOPES` | Yes | Gmail send/read-only and user email scopes used by the implementation. |
| `GMAIL_SYNC_INTERVAL_SECONDS` | No | Recurring reply-sync interval, minimum 30 seconds. |
| `GMAIL_POLL_LOOKBACK_DAYS` | No | Safe polling fallback lookback. |
| `FAKE_GMAIL` | Yes | Set `false` for real Gmail. |

## AI and providers

| Variable | Required | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | Required for production AI | Server-only key for structured research, outreach, reply classification, and reply drafting. |
| `OPENAI_MODEL` | No | Responses API model; pin a tested model for your deployment. |
| `OPENAI_PROMPT_VERSION` | No | Version stored with generated content and usage records. |
| `APOLLO_API_KEY` | Required to use Apollo | Licensed Apollo API key. |
| `APOLLO_BASE_URL` | No | Apollo API origin. |
| `ZEROBOUNCE_API_KEY` | Required for production verification | ZeroBounce API key. |
| `ZEROBOUNCE_BASE_URL` | No | ZeroBounce API origin. |
| `VERIFICATION_MAX_AGE_DAYS` | No | Maximum verification age before reenrollment requires verification. |

## Research controls

`RESEARCH_REQUEST_TIMEOUT_MS`, `RESEARCH_MAX_REDIRECTS`, `RESEARCH_MAX_RESPONSE_BYTES`, `RESEARCH_CACHE_TTL_HOURS`, and `RESEARCH_DOMAIN_THROTTLE_MS` bound public-page research. Keep these conservative; do not use them to bypass access controls or provider terms.

## Operations and tests

`BULL_BOARD_ENABLED` reserves the queue-monitoring feature flag; the built-in protected queue/audit page is available at `/admin/queues`. `PLAYWRIGHT_BASE_URL` sets the E2E origin.
