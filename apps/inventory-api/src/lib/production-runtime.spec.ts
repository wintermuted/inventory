import type { IncomingMessage, ServerResponse } from 'node:http';

import type {
  BackendStore,
  VerifiedIdentity,
} from '@inventory/backend-data-access';

import type { IdentityVerifier } from './inventory-api.js';
import { createProductionInventoryRuntime } from './production-runtime.js';
import type { ProductionInventoryServerConfig } from './server-config.js';

const productionConfig: ProductionInventoryServerConfig = {
  mode: 'production',
  host: '0.0.0.0',
  port: 3333,
  allowedOrigins: ['https://inventory.example'],
  maximumBodyBytes: 1024,
  logRequests: false,
  identity: {
    issuer: 'https://issuer.example',
    audience: 'inventory-api',
    jwksUrl: 'https://issuer.example/.well-known/jwks.json',
    requiredScopes: ['inventory.sync'],
    clockToleranceSeconds: 30,
  },
  databaseUrl: 'postgres://inventory',
};

class StubStore implements BackendStore {
  closed = false;
  readyChecks = 0;

  async close(): Promise<void> {
    this.closed = true;
  }

  async checkReady(): Promise<void> {
    this.readyChecks += 1;
  }

  async resolveAccount(): Promise<string> {
    return 'account-one';
  }

  async transact<T>(): Promise<T> {
    throw new Error('Not needed by production runtime construction tests.');
  }
}

class StubVerifier implements IdentityVerifier {
  async verify(): Promise<VerifiedIdentity> {
    return { issuer: 'https://issuer.example', subject: 'subject-one' };
  }
}

describe('production runtime composition', () => {
  it('constructs production API runtime from configured adapters', async () => {
    const store = new StubStore();
    const runtime = createProductionInventoryRuntime(productionConfig, {
      createStore: (databaseUrl) => {
        expect(databaseUrl).toBe('postgres://inventory');
        return store;
      },
      createIdentityVerifier: (identity) => {
        expect(identity).toEqual(productionConfig.identity);
        return new StubVerifier();
      },
    });

    expect(runtime.server).toBeDefined();
    await runtime.close();
    expect(store.closed).toBe(true);
  });

  it('uses production CORS settings on preflight responses', async () => {
    const runtime = createProductionInventoryRuntime(productionConfig, {
      createStore: () => new StubStore(),
      createIdentityVerifier: () => new StubVerifier(),
    });
    const request = {
      method: 'OPTIONS',
      url: '/v1/sync/status',
      headers: { origin: 'https://inventory.example' },
    } as IncomingMessage;
    const headers = new Map<string, string | number | readonly string[]>();
    const response = {
      setHeader: (name: string, value: string | number | readonly string[]) => {
        headers.set(name.toLowerCase(), value);
        return response;
      },
      writeHead: vi.fn(),
      end: vi.fn(),
    } as unknown as ServerResponse;

    runtime.server.emit('request', request, response);
    await new Promise((resolve) => setImmediate(resolve));

    expect(headers.get('access-control-allow-origin')).toBe(
      'https://inventory.example'
    );
    expect(response.writeHead).toHaveBeenCalledWith(
      204,
      expect.objectContaining({ 'x-content-type-options': 'nosniff' })
    );
    await runtime.close();
  });

  it('wires readiness checks to the production store', async () => {
    const store = new StubStore();
    const runtime = createProductionInventoryRuntime(productionConfig, {
      createStore: () => store,
      createIdentityVerifier: () => new StubVerifier(),
    });
    const request = {
      method: 'GET',
      url: '/ready',
      headers: {},
    } as IncomingMessage;
    const response = {
      setHeader: vi.fn(),
      writeHead: vi.fn(),
      end: vi.fn(),
    } as unknown as ServerResponse;

    runtime.server.emit('request', request, response);
    await new Promise((resolve) => setImmediate(resolve));

    expect(store.readyChecks).toBe(1);
    expect(response.writeHead).toHaveBeenCalledWith(
      200,
      expect.objectContaining({
        'content-type': 'application/json; charset=utf-8',
      })
    );
    await runtime.close();
  });
});
