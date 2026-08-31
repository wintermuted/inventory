targetScope = 'subscription'

@description('Environment name used in resource names and tags.')
@allowed([
  'dev'
  'prod'
])
param environmentName string

@description('Azure region for the resource group and regional resources.')
param location string

@description('Short, lowercase prefix used in Azure resource names.')
param namePrefix string = 'inventory'

@description('Optional override for the resource group name.')
param resourceGroupName string = 'rg-${namePrefix}-${environmentName}'

@description('Container image to run for the API and migration job.')
param containerImage string = 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'

@description('Minimum API replicas.')
param apiMinReplicas int = environmentName == 'prod' ? 1 : 0

@description('Maximum API replicas.')
param apiMaxReplicas int = environmentName == 'prod' ? 3 : 1

@description('PostgreSQL administrator login name.')
param postgresAdministratorLogin string = 'inventoryadmin'

@secure()
@description('PostgreSQL administrator password. Pass from a secret store at deployment time.')
param postgresAdministratorPassword string = ''

@description('PostgreSQL compute SKU name.')
param postgresSkuName string = environmentName == 'prod' ? 'Standard_B2s' : 'Standard_B1ms'

@description('PostgreSQL compute tier.')
param postgresSkuTier string = 'Burstable'

@description('PostgreSQL storage size in GiB.')
param postgresStorageGb int = environmentName == 'prod' ? 64 : 32

@description('Azure region for PostgreSQL Flexible Server. Some subscriptions are restricted from provisioning new flexible servers in every region, so this can differ from the primary location.')
param postgresLocation string = location

@description('Azure Static Web Apps SKU.')
@allowed([
  'Free'
  'Standard'
])
param staticWebAppSkuName string = environmentName == 'prod' ? 'Standard' : 'Free'

@description('Azure Static Web Apps region. Static Web Apps is not available in every Azure region.')
param staticWebAppLocation string = 'eastus2'

@description('Expected OIDC issuer URL for Microsoft Entra External ID.')
param identityIssuer string = ''

@description('Expected OIDC audience for API access tokens.')
param identityAudience string = ''

@description('JWKS URL used to validate API bearer tokens.')
param identityJwksUrl string = ''

@description('Optional comma-separated scopes required by the API.')
param identityRequiredScopes string = ''

@description('Additional browser origins allowed by API CORS.')
param additionalAllowedOrigins array = []

@description('Tags applied to provisioned resources.')
param tags object = {}

resource environmentResourceGroup 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: resourceGroupName
  location: location
  tags: union(tags, {
    application: namePrefix
    environment: environmentName
  })
}

module resources 'resources.bicep' = {
  name: 'inventory-${environmentName}-resources'
  scope: environmentResourceGroup
  params: {
    environmentName: environmentName
    location: location
    namePrefix: namePrefix
    containerImage: containerImage
    apiMinReplicas: apiMinReplicas
    apiMaxReplicas: apiMaxReplicas
    postgresAdministratorLogin: postgresAdministratorLogin
    postgresAdministratorPassword: postgresAdministratorPassword
    postgresSkuName: postgresSkuName
    postgresSkuTier: postgresSkuTier
    postgresStorageGb: postgresStorageGb
    postgresLocation: postgresLocation
    staticWebAppSkuName: staticWebAppSkuName
    staticWebAppLocation: staticWebAppLocation
    identityIssuer: identityIssuer
    identityAudience: identityAudience
    identityJwksUrl: identityJwksUrl
    identityRequiredScopes: identityRequiredScopes
    additionalAllowedOrigins: additionalAllowedOrigins
    tags: union(tags, {
      application: namePrefix
      environment: environmentName
    })
  }
}

output resourceGroupName string = environmentResourceGroup.name
output containerRegistryName string = resources.outputs.containerRegistryName
output containerRegistryLoginServer string = resources.outputs.containerRegistryLoginServer
output containerAppName string = resources.outputs.containerAppName
output containerAppFqdn string = resources.outputs.containerAppFqdn
output migrationJobName string = resources.outputs.migrationJobName
output staticWebAppName string = resources.outputs.staticWebAppName
output staticWebAppDefaultHostname string = resources.outputs.staticWebAppDefaultHostname
