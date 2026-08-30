param name string
param location string
param environmentId string
param containerImage string
param registryLoginServer string
param registryIdentityResourceId string
param targetPort int
param minReplicas int
param maxReplicas int
param allowedOrigins string
@secure()
param databaseUrl string
param identityIssuer string
param identityAudience string
param identityJwksUrl string
param identityRequiredScopes string
param tags object = {}

resource app 'Microsoft.App/containerApps@2024-03-01' = {
  name: name
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${registryIdentityResourceId}': {}
    }
  }
  properties: {
    managedEnvironmentId: environmentId
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        allowInsecure: false
        targetPort: targetPort
        transport: 'auto'
      }
      registries: [
        {
          server: registryLoginServer
          identity: registryIdentityResourceId
        }
      ]
      secrets: [
        {
          name: 'database-url'
          value: databaseUrl
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'inventory-api'
          image: containerImage
          resources: {
            cpu: json('0.5')
            memory: '1Gi'
          }
          env: [
            {
              name: 'INVENTORY_API_MODE'
              value: 'production'
            }
            {
              name: 'INVENTORY_API_HOST'
              value: '0.0.0.0'
            }
            {
              name: 'INVENTORY_API_PORT'
              value: string(targetPort)
            }
            {
              name: 'INVENTORY_API_ALLOWED_ORIGINS'
              value: allowedOrigins
            }
            {
              name: 'INVENTORY_API_DATABASE_URL'
              secretRef: 'database-url'
            }
            {
              name: 'INVENTORY_API_IDENTITY_ISSUER'
              value: identityIssuer
            }
            {
              name: 'INVENTORY_API_IDENTITY_AUDIENCE'
              value: identityAudience
            }
            {
              name: 'INVENTORY_API_IDENTITY_JWKS_URL'
              value: identityJwksUrl
            }
            {
              name: 'INVENTORY_API_IDENTITY_REQUIRED_SCOPES'
              value: identityRequiredScopes
            }
            {
              name: 'INVENTORY_API_IDENTITY_CLOCK_TOLERANCE_SECS'
              value: '60'
            }
          ]
        }
      ]
      scale: {
        minReplicas: minReplicas
        maxReplicas: maxReplicas
        rules: [
          {
            name: 'http-concurrency'
            http: {
              metadata: {
                concurrentRequests: '25'
              }
            }
          }
        ]
      }
    }
  }
}

output id string = app.id
output name string = app.name
output fqdn string = app.properties.configuration.ingress.fqdn
