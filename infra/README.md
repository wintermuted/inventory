# Azure infrastructure

This folder contains the Azure Bicep deployment for the Inventory full stack.
It provisions one environment at a time:

- Azure Static Web Apps for the Vite frontend.
- Azure Container Apps for the production API container.
- An Azure Container Apps manual job for `npm run db:migrate`.
- Azure Container Registry for the API image.
- Azure Database for PostgreSQL Flexible Server for account-backed sync data.
- Log Analytics for Container Apps diagnostics.

The API still validates Microsoft Entra External ID tokens through the existing
OIDC settings in
[`server-config.ts`](../apps/inventory-api/src/lib/server-config.ts).

## Files

```text
infra/
  main.bicep
  resources.bicep
  modules/
  parameters/
    dev.bicepparam
    prod.bicepparam
```

`main.bicep` runs at subscription scope, creates the environment resource group,
and invokes `resources.bicep` inside that group.

## Prerequisites

1. Install Azure CLI and Bicep support:

   ```powershell
   az version
   az bicep version
   ```

2. Select the target subscription:

   ```powershell
   az account set --subscription <subscription-id>
   ```

3. Register required resource providers once per subscription:

   ```powershell
   az provider register --namespace Microsoft.App
   az provider register --namespace Microsoft.ContainerRegistry
   az provider register --namespace Microsoft.DBforPostgreSQL
   az provider register --namespace Microsoft.ManagedIdentity
   az provider register --namespace Microsoft.OperationalInsights
   az provider register --namespace Microsoft.Web
   ```

4. Create or identify a Microsoft Entra External ID tenant, app registration,
   API audience, JWKS URL, and scopes. The Bicep deployment consumes these as
   parameters but does not create tenant/user-flow resources.

5. Choose a PostgreSQL administrator password and store it outside the
   repository.

## Local validation

Build the root template and parameter files:

```powershell
az bicep build --file infra\main.bicep
az bicep build-params --file infra\parameters\dev.bicepparam
az bicep build-params --file infra\parameters\prod.bicepparam
```

The same source checks run in GitHub Actions through
[`azure-infra-ci.yml`](../.github/workflows/azure-infra-ci.yml). That workflow
does not need Azure credentials; it formats the deployment docs/configuration,
builds the Bicep templates and parameter files, verifies generated Bicep JSON is
not committed, and confirms the Static Web Apps config is packaged by the web
build.

The environment `location` controls the resource group, Container Apps,
Container Registry, managed identity, and Log Analytics workspace.
`staticWebAppLocation` and `postgresLocation` are separate because Azure
Static Web Apps and new PostgreSQL Flexible Server capacity are each
available only in selected regions, and the allowed regions can differ per
subscription and change over time. The checked-in dev and prod parameters use
`eastus2` for Static Web Apps and `centralus` for PostgreSQL. If a deployment
fails with `LocationNotAvailableForResourceType` or a Postgres `ParameterOutOfRange`
error on `Version`, run `az postgres flexible-server list-skus --location <region>`
or check the Static Web Apps documentation to find a supported region for
your subscription, then update the relevant parameter.

The API image is built locally with `docker build`/`docker push` rather than
`az acr build`. Some subscriptions (for example sponsorship or restricted
subscriptions) return `TasksOperationsNotAllowed` for ACR Tasks, which
`az acr build` relies on. Building and pushing with the Docker CLI avoids that
restriction while still authenticating through `az acr login`.

Run a what-if before creating resources:

```powershell
az deployment sub what-if `
  --name inventory-dev-what-if `
  --location eastus `
  --template-file infra\main.bicep `
  --parameters infra\parameters\dev.bicepparam `
  --parameters `
    postgresAdministratorPassword='<secret>' `
    identityIssuer='https://<tenant>.ciamlogin.com/<tenant-id>/v2.0' `
    identityAudience='api://<application-client-id>' `
    identityJwksUrl='https://<tenant>.ciamlogin.com/<tenant-id>/discovery/v2.0/keys'
```

## Deployment flow

The Bicep template accepts a `containerImage` parameter. For first deployment,
use the placeholder image default to create the Azure Container Registry. Then
build and push the real API image and redeploy with that image:

```powershell
az deployment sub create `
  --name inventory-dev-foundation `
  --location eastus `
  --template-file infra\main.bicep `
  --parameters infra\parameters\dev.bicepparam `
  --parameters `
    postgresAdministratorPassword='<secret>' `
    identityIssuer='https://<tenant>.ciamlogin.com/<tenant-id>/v2.0' `
    identityAudience='api://<application-client-id>' `
    identityJwksUrl='https://<tenant>.ciamlogin.com/<tenant-id>/discovery/v2.0/keys'

$outputs = az deployment sub show `
  --name inventory-dev-foundation `
  --query properties.outputs `
  --output json | ConvertFrom-Json

$acrName = $outputs.containerRegistryName.value
$loginServer = $outputs.containerRegistryLoginServer.value
$image = "$loginServer/inventory-api:local"

az acr build --registry $acrName --image inventory-api:local --file apps\inventory-api\Dockerfile .

az deployment sub create `
  --name inventory-dev-api `
  --location eastus `
  --template-file infra\main.bicep `
  --parameters infra\parameters\dev.bicepparam `
  --parameters `
    containerImage=$image `
    postgresAdministratorPassword='<secret>' `
    identityIssuer='https://<tenant>.ciamlogin.com/<tenant-id>/v2.0' `
    identityAudience='api://<application-client-id>' `
    identityJwksUrl='https://<tenant>.ciamlogin.com/<tenant-id>/discovery/v2.0/keys'
```

After the real image is deployed, run migrations through the Container Apps job:

```powershell
az containerapp job start `
  --name $outputs.migrationJobName.value `
  --resource-group $outputs.resourceGroupName.value
```

The checked-in
[Deploy Azure workflow template](./deploy-azure.workflow.yml) automates the same
sequence with GitHub Actions OIDC. To activate it, copy it to
`.github/workflows/deploy-azure.yml` from a Git credential that has GitHub's
`workflow` scope, then configure the environments below.

## GitHub Actions configuration

After activating the workflow, create GitHub environments named `azure-dev` and
`azure-prod`. Each environment needs these secrets:

| Secret                    | Purpose                                                             |
| ------------------------- | ------------------------------------------------------------------- |
| `AZURE_CLIENT_ID`         | App registration or managed identity client ID used by GitHub OIDC. |
| `AZURE_TENANT_ID`         | Azure tenant ID for OIDC login.                                     |
| `AZURE_SUBSCRIPTION_ID`   | Azure subscription ID.                                              |
| `POSTGRES_ADMIN_PASSWORD` | PostgreSQL administrator password.                                  |

Each environment also needs these variables:

| Variable                                 | Purpose                                          |
| ---------------------------------------- | ------------------------------------------------ |
| `AZURE_LOCATION`                         | Azure deployment location, for example `eastus`. |
| `INVENTORY_API_IDENTITY_ISSUER`          | Expected Entra External ID issuer.               |
| `INVENTORY_API_IDENTITY_AUDIENCE`        | Expected API audience.                           |
| `INVENTORY_API_IDENTITY_JWKS_URL`        | JWKS URL.                                        |
| `INVENTORY_API_IDENTITY_REQUIRED_SCOPES` | Optional comma-separated scopes.                 |

Use a federated credential on the Azure identity with subject filters for the
GitHub environments, such as:

```text
repo:wintermuted/inventory:environment:azure-dev
repo:wintermuted/inventory:environment:azure-prod
```

## Cost and operations notes

- Dev is configured for API scale-to-zero and a small burstable PostgreSQL SKU.
- Prod keeps one API replica warm and uses a larger burstable PostgreSQL SKU.
- PostgreSQL is the durable cost floor. Review the SKU and storage choices before
  enabling prod.
- Static Web Apps and Container Apps names include a deterministic suffix based
  on the resource group to avoid global-name collisions.
