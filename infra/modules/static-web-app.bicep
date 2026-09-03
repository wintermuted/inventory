param name string
param location string
param productionBranch string = 'main'
@allowed([
  'Free'
  'Standard'
])
param skuName string
param tags object = {}

resource staticWebApp 'Microsoft.Web/staticSites@2023-12-01' = {
  name: name
  location: location
  tags: tags
  sku: {
    name: skuName
    tier: skuName
  }
  properties: {
    branch: productionBranch
    stagingEnvironmentPolicy: skuName == 'Standard' ? 'Enabled' : 'Disabled'
    allowConfigFileUpdates: true
  }
}

output id string = staticWebApp.id
output name string = staticWebApp.name
output defaultHostname string = staticWebApp.properties.defaultHostname
