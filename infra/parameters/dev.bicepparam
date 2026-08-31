using '../main.bicep'

param environmentName = 'dev'
param location = 'eastus'
param namePrefix = 'inventory'
param apiMinReplicas = 0
param apiMaxReplicas = 1
param postgresSkuName = 'Standard_B1ms'
param postgresSkuTier = 'Burstable'
param postgresStorageGb = 32
param postgresLocation = 'centralus'
param staticWebAppSkuName = 'Free'
param staticWebAppLocation = 'eastus2'
param additionalAllowedOrigins = []
param tags = {
  workload: 'inventory'
  environment: 'dev'
  managedBy: 'bicep'
}
