import i18n from '../i18n/config';
import { InventorySyncApiError, InventorySyncClient } from './sync-client';
import { syncErrorMessage } from './sync-error-message';

const t = i18n.t.bind(i18n);

describe('InventorySyncClient', () => {
  it('sends authenticated JSON requests to the configured API', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          deviceId: 'device-one',
          accountId: 'account-one',
          cursor: null,
          schemaVersion: 1,
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      )
    );
    const client = new InventorySyncClient({
      baseUrl: 'https://api.example.test/',
      accessToken: 'token-one',
      fetchFn,
    });

    await expect(
      client.registerDevice({ deviceId: 'device-one', displayName: 'Web' })
    ).resolves.toMatchObject({
      accountId: 'account-one',
      deviceId: 'device-one',
    });

    expect(fetchFn).toHaveBeenCalledWith(
      'https://api.example.test/v1/devices/register',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          authorization: 'Bearer token-one',
          'content-type': 'application/json',
        }),
        body: JSON.stringify({ deviceId: 'device-one', displayName: 'Web' }),
      })
    );
  });

  it('surfaces API error payloads without hiding the status code', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          requestId: 'request-one',
          code: 'authentication_required',
          message: 'A bearer access token is required.',
          retryable: false,
        }),
        {
          status: 401,
          headers: { 'content-type': 'application/json' },
        }
      )
    );
    const client = new InventorySyncClient({
      baseUrl: 'https://api.example.test',
      accessToken: () => 'expired-token',
      fetchFn,
    });

    await expect(client.getStatus('device-one')).rejects.toMatchObject({
      status: 401,
      error: {
        code: 'authentication_required',
        message: 'A bearer access token is required.',
        requestId: 'request-one',
        retryable: false,
      },
    } satisfies Partial<InventorySyncApiError>);
  });

  it('turns a non-JSON error page into an API error with a known code', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('<html><body>Bad gateway</body></html>', {
        status: 502,
        headers: { 'content-type': 'text/html', 'x-request-id': 'proxy-1' },
      })
    );
    const client = new InventorySyncClient({
      baseUrl: 'https://api.example.test',
      accessToken: 'token-one',
      fetchFn,
    });

    const caught = await client.getStatus('device-one').catch((e) => e);

    expect(caught).toBeInstanceOf(InventorySyncApiError);
    expect(caught).toMatchObject({
      status: 502,
      error: {
        code: 'service_unavailable',
        requestId: 'proxy-1',
        retryable: true,
      },
    });
    expect(syncErrorMessage(t, caught, 'sync')).toBe(
      t('app.sync.errors.service_unavailable')
    );
  });

  it('rejects a successful response that is not JSON', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('<html></html>', { status: 200 }));
    const client = new InventorySyncClient({
      baseUrl: 'https://api.example.test',
      accessToken: 'token-one',
      fetchFn,
    });

    await expect(client.getStatus('device-one')).rejects.toMatchObject({
      status: 200,
      error: { code: 'service_unavailable' },
    });
  });
});
