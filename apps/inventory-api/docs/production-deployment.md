# Production API deployment runbook

This runbook describes the provider-neutral steps for deploying the Inventory
API production runtime. It assumes the API is deployed as a Node.js process
behind TLS termination and that PostgreSQL is managed outside the application
process.

## Runtime contract

- Node.js version: 26, the line in `.nvmrc`; the container uses `node:26-alpine`.
- Start command: `npx vite-node apps/inventory-api/src/server.ts`.
- Migration command: `npm run db:migrate`.
- Container build command:
  `docker build -f apps\inventory-api\Dockerfile -t inventory-api:local .`.
- Health endpoint: `GET /health` reports process liveness only.
- Readiness endpoint: `GET /ready` checks whether the runtime can reach
  PostgreSQL and returns `503 service_unavailable` until dependencies are ready.
- Authenticated API routes under `/v1` require an OIDC bearer access token.

## Required configuration

Set these values in the deployment environment or secret store. Do not commit
real values to the repository.

| Variable                                      | Purpose                                                              |
| --------------------------------------------- | -------------------------------------------------------------------- |
| `INVENTORY_API_MODE`                          | Set to `production`; the container already sets it.                  |
| `INVENTORY_API_HOST`                          | Non-loopback bind address, such as `0.0.0.0`.                        |
| `INVENTORY_API_PORT`                          | Port the Node.js process listens on. Defaults to `3333`.             |
| `INVENTORY_API_ALLOWED_ORIGINS`               | Comma-separated browser origins allowed by CORS.                     |
| `INVENTORY_API_DATABASE_URL`                  | PostgreSQL connection string for application data.                   |
| `INVENTORY_API_IDENTITY_ISSUER`               | Expected OIDC issuer URL.                                            |
| `INVENTORY_API_IDENTITY_AUDIENCE`             | Expected access-token audience.                                      |
| `INVENTORY_API_IDENTITY_JWKS_URL`             | JWKS endpoint used to validate bearer token signatures.              |
| `INVENTORY_API_IDENTITY_REQUIRED_SCOPES`      | Optional comma-separated scopes required in `scope` or `scp` claims. |
| `INVENTORY_API_IDENTITY_CLOCK_TOLERANCE_SECS` | Optional token clock-skew tolerance, from 0 to 300 seconds.          |

## First deployment

1. Provision PostgreSQL and create the application database.
2. Store the production database URL and OIDC settings in the hosting platform's
   secret/configuration store.
3. Check out the release revision and install its locked dependencies with
   `npm ci`. If deploying as a container, build the image from the same revision:

   ```powershell
   docker build -f apps\inventory-api\Dockerfile -t inventory-api:local .
   ```

4. Run migrations once against the production database:

   ```powershell
   npm run db:migrate
   ```

5. Start the API process:

   ```powershell
   npx vite-node apps/inventory-api/src/server.ts
   ```

   Or start the container with production configuration supplied by the hosting
   environment:

   ```powershell
   docker run --rm -p 3333:3333 --env-file .env.production inventory-api:local
   ```

6. Verify liveness and readiness before directing browser traffic to the
   deployment:

   ```powershell
   curl https://api.example.invalid/health
   curl https://api.example.invalid/ready
   ```

7. Exercise an authenticated `/v1` route with a token from the configured OIDC
   provider.

For provider comparison, platform fit, and rough monthly cost estimates, see
the repository-level [deployment options](../../../docs/deployment-options.md)
page.

### Enable Cloud sync on a web deployment

Set `INVENTORY_API_ALLOWED_ORIGINS` on the API to the exact browser origin
(for example, `https://inventory.example`, with no path or trailing slash).
Set `VITE_INVENTORY_API_URL` to the API's HTTPS base URL when building the web
app. Builds without that setting, including the public site at
`https://inventory.jnyeholt.io/`, remain local-only.

## Rolling updates

1. Deploy the new artifact without changing browser traffic routing.
2. Run `npm run db:migrate` before the new runtime accepts requests.
3. Start the new API instance and wait for `GET /ready` to return `200`.
4. Shift traffic only after readiness succeeds.
5. Keep the previous version available until `/v1/sync/status` and operational
   telemetry show normal behavior.

## Rollback

- Runtime-only changes can roll back by routing traffic back to the previous
  artifact.
- Schema migrations are currently forward-only. If a migration is included in a
  deployment, validate the rollback path during review and prefer additive
  changes that remain compatible with the previous runtime.
- Do not delete PostgreSQL data as part of rollback.

## Operations checklist

- `/health` stays green while the process is alive.
- `/ready` is the gate for load balancers, orchestrators, and release traffic.
- Migration failures should block release instead of starting a partially
  upgraded runtime.
- Production auth failures return `authentication_required` without exposing raw
  token validation details.
- PostgreSQL connection failures surface through readiness and should trigger
  platform alerts.
