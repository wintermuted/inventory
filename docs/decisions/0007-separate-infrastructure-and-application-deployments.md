# 0007: Separate infrastructure and application deployments

- Status: Accepted
- Date: 2026-09-02

## Context

The original Azure workflow used the Bicep stack both to bootstrap resources and
to publish application revisions. Every release ran a full `what-if`, applied
the complete subscription deployment, built the API image, and then applied the
complete deployment again with that image before migrating the database and
publishing the web app.

Recent successful runs spent more than six minutes in the two full Bicep
applies. The first apply also supplied the template's hello-world bootstrap
image, temporarily replacing the active API and migration images before the
second apply restored the release image. Infrastructure, API images, database
migrations, and web artifacts have different change frequencies and rollback
needs.

## Decision

Use three manually dispatched GitHub Actions workflows with a shared
per-environment concurrency group:

- **Infrastructure:** run Bicep `what-if` and at most one Bicep apply. Resolve
  and pass the currently deployed API image when the Container App exists; use
  the bootstrap image only when provisioning a new environment.
- **API:** build and push a commit-tagged image, update the migration
  job to that image, run migrations, update only the API Container App after
  migrations succeed, and verify `/ready`.
- **Web:** resolve the deployed API endpoint, build the web app, and publish
  only the Static Web Apps artifact.

Keep these workflows manual initially. This preserves the existing promotion
control for dev and prod while allowing each independently deployable
application to be refreshed without reconciling durable infrastructure.

## Consequences

- Routine API and web releases no longer submit the full Bicep resource graph.
- Infrastructure changes use one apply instead of two and preserve the active
  application image.
- A failed migration leaves the current API revision serving traffic because
  the API image is updated only after migration success.
- Web releases no longer require PostgreSQL credentials, Docker, or the
  Container Apps CLI extension.
- Operators must choose the workflow matching the changed deployable. Changes
  that affect both API and web require two serialized workflow runs.
- Direct CLI image updates intentionally change runtime image properties that
  remain represented by Bicep. The next infrastructure run reads the active
  image and passes it back to Bicep to avoid configuration drift.
