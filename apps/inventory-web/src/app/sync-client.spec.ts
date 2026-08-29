import { InventorySyncApiError, InventorySyncClient } from './sync-client';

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
});
