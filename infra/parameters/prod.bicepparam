using '../main.bicep'

param environmentName = 'prod'
param location = 'eastus'
param namePrefix = 'inventory'
param apiMinReplicas = 1
param apiMaxReplicas = 3
param postgresSkuName = 'Standard_B2s'
param postgresSkuTier = 'Burstable'
param postgresStorageGb = 64
param postgresLocation = 'centralus'
param staticWebAppSkuName = 'Standard'
param staticWebAppLocation = 'eastus2'
param additionalAllowedOrigins = []
param tags = {
  workload: 'inventory'
  environment: 'prod'
  managedBy: 'bicep'
}
