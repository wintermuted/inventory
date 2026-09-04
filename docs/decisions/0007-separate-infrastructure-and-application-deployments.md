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

Use three GitHub Actions workflows with a shared per-environment concurrency
group:

- **Infrastructure:** run Bicep `what-if` and at most one Bicep apply. Resolve
  and pass the currently deployed API image when the Container App exists; use
  the bootstrap image only when provisioning a new environment.
- **API:** build and push a commit-tagged image, update the migration
  job to that image, run migrations, update only the API Container App after
  migrations succeed, and verify `/ready`.
- **Web:** resolve the deployed API endpoint, build the web app, and publish
  only the Static Web Apps artifact. Publish through the official Static Web
  Apps action revision that supports declaring `main` as the production branch,
  reconcile the Azure resource's production branch before upload, then verify a
  commit marker from its deployed hostname before reporting success.

Keep infrastructure deployment manual. Automatically deploy the API or web app
after a push to `main` changes that app, one of its workspace package
dependencies, or shared root dependency/build configuration. Target dev by
default and allow a repository-level `AZURE_AUTO_DEPLOY_ENVIRONMENT` Actions
variable to select another configured environment. Keep manual dispatch with a
dev/prod environment choice for explicit promotion and recovery. That choice
selects the Azure resource group, not a Static Web Apps preview environment;
both resources' production slots deploy only from `main`.

## Consequences

- Routine API and web releases no longer submit the full Bicep resource graph.
- Infrastructure changes use one apply instead of two and preserve the active
  application image.
- A failed migration leaves the current API revision serving traffic because
  the API image is updated only after migration success.
- Web releases no longer require PostgreSQL credentials, Docker, or the
  Container Apps CLI extension.
- A rejected or stale Static Web Apps upload fails the workflow instead of
  leaving the previous UI live behind a successful release status.
- The infrastructure definition and web release workflow both keep the Static
  Web App's production branch set to `main`; this is required for resources
  provisioned without Azure's repository-connection wizard. The release uses a
  direct ARM property patch because `az staticwebapp update --branch` requires a
  repository URL even for deployment-token-managed resources.
- Changes shared by both deployables trigger two serialized workflow runs for
  the configured automatic environment.
- Path filters must stay aligned with each app's Nx dependency graph and Docker
  build inputs.
- Direct CLI image updates intentionally change runtime image properties that
  remain represented by Bicep. The next infrastructure run reads the active
  image and passes it back to Bicep to avoid configuration drift.
