# NutriFree backend

Fastify serves REST under `/v1`. Prisma stores application data in PostgreSQL 16. The server uses the shared engine for targets and plans. See [architecture and project instructions](../../AGENTS.md).

## Getting it running

Run these commands from the repository root on first setup. If either `.env` file already exists, edit it in place to preserve its settings.

```bash
pnpm install
docker compose up -d                   # Postgres 16 + Redis 7, from the repo root
cp apps/api/.env.example apps/api/.env # then fill in the three secrets
echo 'DATABASE_URL="postgresql://nutrifree:nutrifree@localhost:5432/nutrifree?schema=public"' > .env
pnpm db:migrate                        # applies the schema and pg_trgm
pnpm db:seed                           # loads the food table from @nutrifree/data
pnpm api:dev                           # :4000
```

Copy the environment example on first setup and set distinct signing secrets for shared environments. Keep credentials out of Git. The database scripts read `DATABASE_URL` from the repository-root `.env`. The API has its own `apps/api/.env`.

If Docker Compose is unavailable, start new local containers with Podman:

```bash
podman run -d --name nutrifree-postgres -e POSTGRES_USER=nutrifree \
  -e POSTGRES_PASSWORD=nutrifree -e POSTGRES_DB=nutrifree -p 5432:5432 \
  -v nutrifree-postgres:/var/lib/postgresql/data postgres:16-alpine
podman run -d --name nutrifree-redis -p 6379:6379 \
  -v nutrifree-redis:/data redis:7-alpine redis-server --appendonly yes
```

## API flow

- Identity and sessions live under `/v1/auth`. Guests can upgrade using the same user ID. Refresh tokens rotate per device. Cookie-authenticated writes require a CSRF token.
- `/v1/onboarding` and `/v1/profile` handle profile answers. `/v1/targets` computes and stores target history using the engine.
- `POST /v1/plans/generate` returns all three tiers by default and accepts `?tier=` for one. `POST /v1/plans/:id/swap` swaps a meal.
- `/v1/logs` and `/v1/weigh-ins` track intake and weight. `/v1/foods` provides catalog search and barcode lookup.
- `/v1/privacy` supports export, account deletion and consent records.

Find request schemas and handlers in [src/modules](src/modules). `/health` checks the process and `/ready` reports database readiness and the rate-limit store.

## Saved plan recovery

Set `RESEND_API_KEY` and `RECOVERY_EMAIL_FROM` (an address on a verified sending domain) to enable passwordless recovery. The API emails a single-use code that expires after 15 minutes. Confirmation opens a new cookie-based device session for the existing user. Set `RECOVERY_EMAIL_TEMPLATE_ID` to a published template ID or alias with the string variable `recovery_code`. Delivery uses the [Resend Send Email API](https://resend.com/docs/api-reference/emails/send-email).

## Tests

Create a separate `nutrifree_test` PostgreSQL database owned by the local app user. Set `TEST_DATABASE_URL` in `apps/api/.env` and run `pnpm api:test`. The suite resets and seeds the test database. It refuses to run if the test and development database URLs match. The workspace command `pnpm test` skips API tests when `TEST_DATABASE_URL` is unset.

## Deploy

Use [render.yaml](../../render.yaml) as the Render Blueprint and provision PostgreSQL with `pg_trgm` support, such as Neon. Set `DATABASE_URL` and the exact web `CORS_ORIGIN` in Render. The Blueprint generates the signing secrets. The Render container applies checked-in migrations before starting the API. For a new hosted database, run `pnpm db:seed` after the first successful deployment to load the food seed data. After deployment, check `/ready` for database status. Set `REDIS_URL` if multiple API instances need shared rate limits.
