import type { AddressInfo } from 'node:net';

import { InMemoryBackendStore } from '@inventory/backend-data-access';

import {
  createInventoryHttpServer,
  DevelopmentIdentityVerifier,
} from './http-host.js';
import { InventoryApi } from './inventory-api.js';

function createTestServer() {
  return createInventoryHttpServer({
    api: new InventoryApi(
      new InMemoryBackendStore({ createAccountId: () => 'account-one' })
    ),
    identityVerifier: new DevelopmentIdentityVerifier(),
    allowedOrigins: ['http://localhost:4200'],
    createRequestId: () => 'request-one',
  });
}

async function listen(
  server: ReturnType<typeof createTestServer>
): Promise<URL> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address() as AddressInfo;
  return new URL(`http://127.0.0.1:${address.port.toString()}`);
}

describe('inventory HTTP host', () => {
  it('serves unauthenticated health and readiness checks', async () => {
    const server = createTestServer();
    const baseUrl = await listen(server);

    try {
      await expect(fetch(new URL('/health', baseUrl))).resolves.toMatchObject({
        status: 200,
      });
      await expect(fetch(new URL('/ready', baseUrl))).resolves.toMatchObject({
        status: 200,
      });
    } finally {
      server.close();
    }
  });

  it('requires a development bearer identity for account routes', async () => {
    const server = createTestServer();
    const baseUrl = await listen(server);

    try {
      const response = await fetch(new URL('/v1/account/export', baseUrl));

      expect(response.status).toBe(401);
      expect(response.headers.get('x-request-id')).toBe('request-one');
      await expect(response.json()).resolves.toMatchObject({
        requestId: 'request-one',
        code: 'authentication_required',
        retryable: false,
      });
    } finally {
      server.close();
    }
  });

  it('routes device registration and status for the verified identity', async () => {
    const server = createTestServer();
    const baseUrl = await listen(server);
    const headers = {
      authorization: 'Bearer dev:cook-one',
      'content-type': 'application/json',
      origin: 'http://localhost:4200',
    };

    try {
      const registration = await fetch(
        new URL('/v1/devices/register', baseUrl),
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            deviceId: 'device-one',
            displayName: 'Development browser',
          }),
        }
      );
      const status = await fetch(
        new URL('/v1/sync/status?deviceId=device-one', baseUrl),
        { headers }
      );

      expect(registration.status).toBe(200);
      expect(registration.headers.get('access-control-allow-origin')).toBe(
        'http://localhost:4200'
      );
      await expect(registration.json()).resolves.toMatchObject({
        accountId: 'account-one',
        deviceId: 'device-one',
      });
      await expect(status.json()).resolves.toMatchObject({
        accountId: 'account-one',
        deviceId: 'device-one',
        latestServerVersion: '0',
      });
    } finally {
      server.close();
    }
  });
});
