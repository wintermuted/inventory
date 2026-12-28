import { parseInventoryServerConfig } from './server-config.js';

describe('parseInventoryServerConfig', () => {
  it('supplies safe development defaults', () => {
    expect(parseInventoryServerConfig({})).toEqual({
      mode: 'development',
      host: 'localhost',
      port: 3333,
      allowedOrigins: ['http://localhost:4200'],
      maximumBodyBytes: 1024 * 1024,
      logRequests: false,
    });
  });

  it('parses explicit production settings', () => {
    expect(
      parseInventoryServerConfig({
        INVENTORY_API_MODE: 'production',
        INVENTORY_API_HOST: '0.0.0.0',
        INVENTORY_API_PORT: '8080',
        INVENTORY_API_ALLOWED_ORIGINS:
          'https://inventory.example, https://preview.example',
        INVENTORY_API_MAX_BODY_BYTES: '2048',
        INVENTORY_API_LOG_REQUESTS: 'true',
        INVENTORY_API_IDENTITY_ISSUER: 'https://issuer.example',
        INVENTORY_API_IDENTITY_AUDIENCE: 'inventory-api',
        INVENTORY_API_IDENTITY_JWKS_URL: 'https://issuer.example/jwks.json',
        INVENTORY_API_DATABASE_URL: 'postgres://inventory',
      })
    ).toEqual({
      mode: 'production',
      host: '0.0.0.0',
      port: 8080,
      allowedOrigins: ['https://inventory.example', 'https://preview.example'],
      maximumBodyBytes: 2048,
      logRequests: true,
      identity: {
        issuer: 'https://issuer.example',
        audience: 'inventory-api',
        jwksUrl: 'https://issuer.example/jwks.json',
        requiredScopes: [],
        clockToleranceSeconds: 60,
      },
      databaseUrl: 'postgres://inventory',
    });
  });

  it('parses optional production identity controls', () => {
    expect(
      parseInventoryServerConfig({
        INVENTORY_API_MODE: 'production',
        INVENTORY_API_HOST: '0.0.0.0',
        INVENTORY_API_ALLOWED_ORIGINS: 'https://inventory.example',
        INVENTORY_API_IDENTITY_ISSUER: 'https://issuer.example',
        INVENTORY_API_IDENTITY_AUDIENCE: 'inventory-api',
        INVENTORY_API_IDENTITY_JWKS_URL: 'https://issuer.example/jwks.json',
        INVENTORY_API_IDENTITY_REQUIRED_SCOPES: 'inventory.sync, offline',
        INVENTORY_API_IDENTITY_CLOCK_TOLERANCE_SECS: '15',
        INVENTORY_API_DATABASE_URL: 'postgres://inventory',
      })
    ).toMatchObject({
      identity: {
        requiredScopes: ['inventory.sync', 'offline'],
        clockToleranceSeconds: 15,
      },
    });
  });

  it('fails fast when production configuration is incomplete', () => {
    expect(() =>
      parseInventoryServerConfig({
        INVENTORY_API_MODE: 'production',
      })
    ).toThrow(
      /INVENTORY_API_HOST must bind beyond localhost in production\.\nINVENTORY_API_ALLOWED_ORIGINS is required/
    );
  });

  it('names the variable when a boolean setting is invalid', () => {
    expect(() =>
      parseInventoryServerConfig({ INVENTORY_API_LOG_REQUESTS: 'yes' })
    ).toThrow('INVENTORY_API_LOG_REQUESTS must be "true" or "false".');
  });

  it('rejects out-of-range identity clock tolerance', () => {
    expect(() =>
      parseInventoryServerConfig({
        INVENTORY_API_MODE: 'production',
        INVENTORY_API_HOST: '0.0.0.0',
        INVENTORY_API_ALLOWED_ORIGINS: 'https://inventory.example',
        INVENTORY_API_IDENTITY_ISSUER: 'https://issuer.example',
        INVENTORY_API_IDENTITY_AUDIENCE: 'inventory-api',
        INVENTORY_API_IDENTITY_JWKS_URL: 'https://issuer.example/jwks.json',
        INVENTORY_API_IDENTITY_CLOCK_TOLERANCE_SECS: '301',
        INVENTORY_API_DATABASE_URL: 'postgres://inventory',
      })
    ).toThrow(
      'INVENTORY_API_IDENTITY_CLOCK_TOLERANCE_SECS must be an integer from 0 to 300.'
    );
  });
});
