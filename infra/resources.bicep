targetScope = 'resourceGroup'

@description('Environment name used in resource names and tags.')
param environmentName string

@description('Azure region for regional resources.')
param location string = resourceGroup().location

@description('Short, lowercase prefix used in Azure resource names.')
param namePrefix string

@description('Container image to run for the API and migration job.')
param containerImage string

@description('Minimum API replicas.')
param apiMinReplicas int

@description('Maximum API replicas.')
param apiMaxReplicas int

@description('PostgreSQL administrator login name.')
param postgresAdministratorLogin string

@secure()
@description('PostgreSQL administrator password.')
param postgresAdministratorPassword string

@description('PostgreSQL compute SKU name.')
param postgresSkuName string

@description('PostgreSQL compute tier.')
param postgresSkuTier string

@description('PostgreSQL storage size in GiB.')
param postgresStorageGb int

@description('Azure region for PostgreSQL Flexible Server.')
param postgresLocation string

@description('Azure Static Web Apps SKU.')
param staticWebAppSkuName string

@description('Azure Static Web Apps region.')
param staticWebAppLocation string

@description('Expected OIDC issuer URL for Microsoft Entra External ID.')
param identityIssuer string

@description('Expected OIDC audience for API access tokens.')
param identityAudience string

@description('JWKS URL used to validate API bearer tokens.')
param identityJwksUrl string

@description('Optional comma-separated scopes required by the API.')
param identityRequiredScopes string

@description('Additional browser origins allowed by API CORS.')
param additionalAllowedOrigins array

@description('Tags applied to provisioned resources.')
param tags object = {}

var uniqueSuffix = uniqueString(resourceGroup().id)
var compactPrefix = replace(toLower(namePrefix), '-', '')
var containerRegistryName = take('${compactPrefix}${environmentName}${uniqueSuffix}', 50)
var logAnalyticsName = 'log-${namePrefix}-${environmentName}-${uniqueSuffix}'
var managedEnvironmentName = 'cae-${namePrefix}-${environmentName}-${uniqueSuffix}'
var apiName = 'ca-${namePrefix}-api-${environmentName}'
var migrationJobName = 'caj-${namePrefix}-migrate-${environmentName}'
var postgresServerName = take('psql-${namePrefix}-${environmentName}-${uniqueSuffix}', 63)
var databaseName = 'inventory'
var staticWebAppName = 'stapp-${namePrefix}-${environmentName}-${uniqueSuffix}'
var pullIdentityName = 'id-${namePrefix}-aca-pull-${environmentName}'

module logAnalytics 'modules/log-analytics.bicep' = {
  name: 'log-analytics'
  params: {
    name: logAnalyticsName
    location: location
    tags: tags
  }
}

module containerRegistry 'modules/container-registry.bicep' = {
  name: 'container-registry'
  params: {
    name: containerRegistryName
    location: location
    tags: tags
  }
}

resource pullIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: pullIdentityName
  location: location
  tags: tags
}

resource registry 'Microsoft.ContainerRegistry/registries@2023-07-01' existing = {
  name: containerRegistryName
}

resource acrPullAssignment 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(registry.id, pullIdentity.id, 'AcrPull')
  scope: registry
  properties: {
    principalId: pullIdentity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId(
      'Microsoft.Authorization/roleDefinitions',
      '7f951dda-4ed3-4680-a7ca-43fe172d538d'
    )
  }
  dependsOn: [
    containerRegistry
  ]
}

module appEnvironment 'modules/container-apps-environment.bicep' = {
  name: 'container-apps-environment'
  params: {
    name: managedEnvironmentName
    location: location
    logAnalyticsCustomerId: logAnalytics.outputs.customerId
    logAnalyticsSharedKey: logAnalytics.outputs.primarySharedKey
    tags: tags
  }
}

module postgres 'modules/postgres-flexible-server.bicep' = {
  name: 'postgres-flexible-server'
  params: {
    serverName: postgresServerName
    databaseName: databaseName
    location: postgresLocation
    administratorLogin: postgresAdministratorLogin
    administratorPassword: postgresAdministratorPassword
    skuName: postgresSkuName
    skuTier: postgresSkuTier
    storageGb: postgresStorageGb
    tags: tags
  }
}

module staticWebApp 'modules/static-web-app.bicep' = {
  name: 'static-web-app'
  params: {
    name: staticWebAppName
    location: staticWebAppLocation
    repositoryUrl: 'https://github.com/wintermuted/inventory'
    skuName: staticWebAppSkuName
    tags: tags
  }
}

var staticWebAppOrigin = 'https://${staticWebApp.outputs.defaultHostname}'
var allowedOrigins = join(
  union(additionalAllowedOrigins, [
    staticWebAppOrigin
  ]),
  ','
)
var databaseUrl = 'postgresql://${postgresAdministratorLogin}:${postgresAdministratorPassword}@${postgres.outputs.fqdn}:5432/${databaseName}?sslmode=require'

module api 'modules/container-app-api.bicep' = {
  name: 'container-app-api'
  params: {
    name: apiName
    location: location
    environmentId: appEnvironment.outputs.id
    containerImage: containerImage
    registryLoginServer: containerRegistry.outputs.loginServer
    registryIdentityResourceId: pullIdentity.id
    targetPort: 3333
    minReplicas: apiMinReplicas
    maxReplicas: apiMaxReplicas
    allowedOrigins: allowedOrigins
    databaseUrl: databaseUrl
    identityIssuer: identityIssuer
    identityAudience: identityAudience
    identityJwksUrl: identityJwksUrl
    identityRequiredScopes: identityRequiredScopes
    tags: tags
  }
  dependsOn: [
    acrPullAssignment
  ]
}

module migrationJob 'modules/container-app-migration-job.bicep' = {
  name: 'container-app-migration-job'
  params: {
    name: migrationJobName
    location: location
    environmentId: appEnvironment.outputs.id
    containerImage: containerImage
    registryLoginServer: containerRegistry.outputs.loginServer
    registryIdentityResourceId: pullIdentity.id
    databaseUrl: databaseUrl
    tags: tags
  }
  dependsOn: [
    acrPullAssignment
  ]
}

output containerRegistryName string = containerRegistry.outputs.name
output containerRegistryLoginServer string = containerRegistry.outputs.loginServer
output containerAppName string = api.outputs.name
output containerAppFqdn string = api.outputs.fqdn
output migrationJobName string = migrationJob.outputs.name
output staticWebAppName string = staticWebApp.outputs.name
output staticWebAppDefaultHostname string = staticWebApp.outputs.defaultHostname
