# 0011: Retire the Azure deployment

- Status: Accepted
- Date: 2026-12-28
- Supersedes: [0006](0006-provision-azure-reference-stack-with-bicep.md), [0007](0007-separate-infrastructure-and-application-deployments.md)
- Superseded by: None

## Context

Inventory no longer needs its Azure deployment stack. The public web app
already runs on GitHub Pages without a sync backend. The Inventory API and
opt-in Cloud sync do not depend on Azure to run locally or on a self-managed
host.

## Decision

We will remove the Azure infrastructure, deployment workflows, and
host-specific configuration from the repository. GitHub Pages and PR previews
will continue to publish the web app. Cloudflare is the intended future web
host, but this decision does not implement that deployment or choose a host
for the API.

We will keep the provider-neutral Node API and its Dockerfile, PostgreSQL
tooling, and sync contracts. Cloud sync remains opt-in: the web build must set
an API base URL, and the production API still requires PostgreSQL and an OIDC
provider.

## Consequences

- The repository no longer provisions infrastructure or publishes API
  revisions. Operators who self-host the API manage releases and migrations
  using the [production runbook](../../apps/inventory-api/docs/production-deployment.md).
- Removing the files does not delete existing Azure resources, GitHub
  environments, or secrets. Those are retired separately.
- Moving the web app to Cloudflare is separate work. Until then, GitHub Pages
  continues to serve the local-only public build.
