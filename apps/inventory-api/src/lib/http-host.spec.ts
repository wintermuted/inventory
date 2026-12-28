import type { AddressInfo } from 'node:net';

import { InMemoryBackendStore } from '@inventory/backend-data-access';

import {
  createInventoryHttpServer,
  DevelopmentIdentityVerifier,
  type InventoryHttpRequestLogEvent,
} from './http-host.js';
import { InventoryApi } from './inventory-api.js';

function createTestServer(
  options: { readinessCheck?: () => Promise<void> } = {}
) {
  const events: InventoryHttpRequestLogEvent[] = [];
  return createInventoryHttpServer({
    api: new InventoryApi(
      new InMemoryBackendStore({ createAccountId: () => 'account-one' })
    ),
    identityVerifier: new DevelopmentIdentityVerifier(),
    allowedOrigins: ['http://localhost:4200'],
    maximumBodyBytes: 1000,
    createRequestId: () => 'request-one',
    readinessCheck: options.readinessCheck,
    logRequest: (event) => events.push(event),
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

  it('reports dependency readiness failures without requiring authentication', async () => {
    const server = createTestServer({
      readinessCheck: () => Promise.reject(new Error('database unavailable')),
    });
    const baseUrl = await listen(server);

    try {
      const health = await fetch(new URL('/health', baseUrl));
      const ready = await fetch(new URL('/ready', baseUrl));

      expect(health.status).toBe(200);
      expect(ready.status).toBe(503);
      await expect(ready.json()).resolves.toMatchObject({
        requestId: 'request-one',
        code: 'service_unavailable',
        message: 'The server is not ready.',
        retryable: true,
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

  it('returns explicit route and method errors', async () => {
    const server = createTestServer();
    const baseUrl = await listen(server);
    const headers = { authorization: 'Bearer dev:cook-one' };

    try {
      const missing = await fetch(new URL('/v1/missing', baseUrl), {
        headers,
      });
      const wrongMethod = await fetch(
        new URL('/v1/devices/register', baseUrl),
        { headers }
      );

      expect(missing.status).toBe(404);
      await expect(missing.json()).resolves.toMatchObject({
        code: 'validation_failed',
        message: 'The requested API route does not exist.',
      });
      expect(wrongMethod.status).toBe(405);
      expect(wrongMethod.headers.get('allow')).toBe('POST');
      await expect(wrongMethod.json()).resolves.toMatchObject({
        code: 'validation_failed',
        message: 'The requested API route does not support this method.',
      });
    } finally {
      server.close();
    }
  });

  it('rejects a badly encoded import ID as an invalid request', async () => {
    const server = createTestServer();
    const baseUrl = await listen(server);
    const init = {
      method: 'POST',
      headers: {
        authorization: 'Bearer dev:cook-one',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ deviceId: 'device-one' }),
    };

    try {
      for (const action of ['cancel', 'confirm']) {
        const response = await fetch(
          new URL(`/v1/imports/%E0%A4%A/${action}`, baseUrl),
          init
        );

        expect(response.status).toBe(400);
        await expect(response.json()).resolves.toMatchObject({
          code: 'validation_failed',
          message: 'The import ID in the path is not validly percent-encoded.',
        });
      }
    } finally {
      server.close();
    }
  });

  it('rejects an empty device ID as an invalid request', async () => {
    const server = createTestServer();
    const baseUrl = await listen(server);
    const headers = {
      authorization: 'Bearer dev:cook-one',
      'content-type': 'application/json',
    };

    try {
      await fetch(new URL('/v1/devices/register', baseUrl), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          deviceId: 'device-one',
          displayName: 'Development browser',
        }),
      });
      const cancel = await fetch(
        new URL('/v1/imports/import-one/cancel', baseUrl),
        { method: 'POST', headers, body: JSON.stringify({ deviceId: '' }) }
      );
      const status = await fetch(new URL('/v1/sync/status', baseUrl), {
        headers,
      });

      for (const response of [cancel, status]) {
        expect(response.status).toBe(400);
        await expect(response.json()).resolves.toMatchObject({
          code: 'validation_failed',
          details: {
            errors: [{ code: 'non_empty_string_required', path: 'deviceId' }],
          },
        });
      }
    } finally {
      server.close();
    }
  });

  it('rejects oversized JSON bodies before routing', async () => {
    const server = createTestServer();
    const baseUrl = await listen(server);

    try {
      const response = await fetch(new URL('/v1/devices/register', baseUrl), {
        method: 'POST',
        headers: {
          authorization: 'Bearer dev:cook-one',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          deviceId: 'device-one',
          displayName: 'x'.repeat(1200),
        }),
      });

      expect(response.status).toBe(413);
      await expect(response.json()).resolves.toMatchObject({
        code: 'batch_too_large',
      });
    } finally {
      server.close();
    }
  });
});
