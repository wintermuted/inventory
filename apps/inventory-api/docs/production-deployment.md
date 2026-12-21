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
| `INVENTORY_API_PORT`                          | Port the Node.js process listens on.                                 |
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
3. Build and publish the repository artifact using the standard npm/Nx pipeline
   or the checked-in API Dockerfile:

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

### Azure Bicep deployment

The repository includes an Azure-specific Bicep implementation in
[`infra/`](../../../infra/) for the reference stack:

- Azure Static Web Apps for the frontend.
- Azure Container Apps for the API container.
- An Azure Container Apps manual job for `npm run db:migrate`.
- Azure Database for PostgreSQL Flexible Server for durable account data.
- Azure Container Registry for the API image.
- Log Analytics for Container Apps diagnostics.

Use [`infra/README.md`](../../../infra/README.md) for prerequisites, Entra
External ID setup notes, local `az deployment` commands, and the GitHub Actions
environment secrets and variables. Use the active infrastructure, API, and web
deployment workflows in [`.github/workflows/`](../../../.github/workflows/) to
reconcile Azure resources or release either application independently.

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
