import type {
  AccountExportResponse,
  ConfirmImportRequest,
  ConfirmImportResponse,
  CreateImportRequest,
  DeleteAccountRequest,
  DeleteAccountResponse,
  ImportPreview,
  PullRequest,
  PullResponse,
  PushRequest,
  PushResponse,
  RegisterDeviceRequest,
  RegisterDeviceResponse,
  SyncApiError,
  SyncStatusResponse,
} from '@inventory/sync-contracts';

export class InventorySyncApiError extends Error {
  constructor(readonly status: number, readonly error: SyncApiError) {
    super(error.message);
    this.name = 'InventorySyncApiError';
  }
}

export interface InventorySyncClientOptions {
  baseUrl: string;
  accessToken: string | (() => Promise<string> | string);
  fetchFn?: typeof fetch;
}

type JsonBody = unknown;

export class InventorySyncClient {
  private readonly baseUrl: string;
  private readonly accessToken: () => string | Promise<string>;
  private readonly fetchFn: typeof fetch;

  constructor(options: InventorySyncClientOptions) {
    const baseUrl = options.baseUrl.trim().replace(/\/+$/, '');
    if (!baseUrl) {
      throw new Error('Inventory API base URL is required.');
    }
    this.baseUrl = baseUrl;
    if (typeof options.accessToken === 'function') {
      this.accessToken = options.accessToken;
    } else {
      const accessToken = options.accessToken;
      this.accessToken = () => accessToken;
    }
    const fetchFn = options.fetchFn ?? globalThis.fetch;
    this.fetchFn = (input, init) => fetchFn(input, init);
  }

  registerDevice(
    request: RegisterDeviceRequest
  ): Promise<RegisterDeviceResponse> {
    return this.request('POST', '/v1/devices/register', request);
  }

  push(request: PushRequest): Promise<PushResponse> {
    return this.request('POST', '/v1/sync/push', request);
  }

  pull(request: PullRequest): Promise<PullResponse> {
    return this.request('POST', '/v1/sync/pull', request);
  }

  getStatus(deviceId: string): Promise<SyncStatusResponse> {
    return this.request(
      'GET',
      `/v1/sync/status?deviceId=${encodeURIComponent(deviceId)}`
    );
  }

  createImport(request: CreateImportRequest): Promise<ImportPreview> {
    return this.request('POST', '/v1/imports', request);
  }

  confirmImport(
    importId: string,
    request: ConfirmImportRequest
  ): Promise<ConfirmImportResponse> {
    return this.request(
      'POST',
      `/v1/imports/${encodeURIComponent(importId)}/confirm`,
      request
    );
  }

  cancelImport(
    importId: string,
    deviceId: string
  ): Promise<{ status: string }> {
    return this.request(
      'POST',
      `/v1/imports/${encodeURIComponent(importId)}/cancel`,
      { deviceId }
    );
  }

  exportAccount(): Promise<AccountExportResponse> {
    return this.request('GET', '/v1/account/export');
  }

  deleteAccount(request: DeleteAccountRequest): Promise<DeleteAccountResponse> {
    return this.request('DELETE', '/v1/account', request);
  }

  private async request<T>(
    method: string,
    path: string,
    body?: JsonBody
  ): Promise<T> {
    const token = await this.accessToken();
    if (!token.trim()) {
      throw new Error('Inventory API access token is required.');
    }
    const response = await this.fetchFn(`${this.baseUrl}${path}`, {
      method,
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = (await response.json()) as T | SyncApiError;
    if (!response.ok) {
      throw new InventorySyncApiError(response.status, payload as SyncApiError);
    }
    return payload as T;
  }
}
