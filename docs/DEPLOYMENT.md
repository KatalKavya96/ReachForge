# Deployment, migrations, rollback, and backups

## Recommended topology

Deploy the same release as two long-running application services:

- Web: `Dockerfile`, port 3000, command `npm start`.
- Worker: `Dockerfile.worker`, command `npm run worker`.

Attach both to managed PostgreSQL and Redis. Terminate TLS at a trusted load balancer or ingress, set `APP_URL` to the public HTTPS origin, and send `SIGTERM` during deploys so the worker can close jobs and connections gracefully.

## Build

```bash
docker build -t reachforge-web:RELEASE .
docker build -f Dockerfile.worker -t reachforge-worker:RELEASE .
```

Run the web and worker with the same release tag and environment contract. Do not put the worker on an autoscaling request-only platform that suspends idle processes.

## Migration procedure

1. Take a verified PostgreSQL backup.
2. Build and test the release in CI.
3. Run migrations once as a release job:

   ```bash
   npm run db:migrate
   ```

4. Deploy the web process.
5. Deploy the worker process.
6. Check `/api/health`, `/api/ready`, worker startup logs, and `/admin/queues`.
7. Keep `ENABLE_LIVE_SEND=false` during first deployment and validation.

Migrations are committed under `prisma/migrations`. Never run `prisma migrate dev` against production.

## Rollback procedure

Prefer a forward fix because application and schema rollbacks can be incompatible. If an application release is faulty but the migration is backward compatible, redeploy the prior web and worker images. If the migration is destructive or incompatible:

1. Set `ENABLE_LIVE_SEND=false` and pause campaigns.
2. Stop the worker to prevent new writes.
3. Put the web service in maintenance mode or stop it.
4. Restore the pre-deploy PostgreSQL backup into a new database/cluster.
5. Point both services at the restored database and the compatible release image.
6. Verify readiness, suppressions, sender state, and queue state before resuming.

Do not manually edit Prisma's migration history or attempt an untested reverse SQL migration during an incident.

## PostgreSQL backup and restore

Example custom-format backup:

```bash
pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" --file reachforge-$(date +%Y%m%d-%H%M%S).dump
```

Test restoration regularly into an isolated database:

```bash
pg_restore --clean --if-exists --no-owner --no-acl --dbname "$RESTORE_DATABASE_URL" reachforge-TIMESTAMP.dump
```

Use encrypted object storage, retention policies, and access controls appropriate for business contact and message data. Managed continuous backups and point-in-time recovery are strongly recommended.

## Redis recovery

PostgreSQL is the system of record. Redis persistence reduces queue loss, but a restored Redis snapshot may contain stale locks or jobs. After a Redis incident, keep live sending locked, inspect PostgreSQL scheduled/sent records and `/admin/queues`, then requeue only records whose idempotency state proves they were not delivered.
