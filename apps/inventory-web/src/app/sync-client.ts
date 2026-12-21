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

/** An error response from the Inventory API. */
export class InventorySyncApiError extends Error {
  /**
   * Creates an error whose message is the API error's message.
   *
   * @param status - The HTTP status code of the response.
   * @param error - The error body the API returned.
   */
  constructor(
    readonly status: number,
    readonly error: SyncApiError
  ) {
    super(error.message);
    this.name = 'InventorySyncApiError';
  }
}

/**
 * Why a sync couldn't start or finish on this device:
 *
 * - `missing-api-url`: no Inventory API URL is set.
 * - `missing-access-token`: no access token is set.
 * - `account-not-connected`: no account partition is active.
 * - `partition-closed`: the account partition was closed during a sync.
 */
export type InventorySyncErrorCode =
  | 'missing-api-url'
  | 'missing-access-token'
  | 'account-not-connected'
  | 'partition-closed';

/**
 * A sync failure found on this device rather than reported by the API. The
 * message is English for developers; show a message for `code` instead.
 */
export class InventorySyncError extends Error {
  /**
   * Creates an error for a sync failure.
   *
   * @param code - Why the sync failed.
   * @param message - An English description for developers.
   */
  constructor(
    readonly code: InventorySyncErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'InventorySyncError';
  }
}

/** Settings for {@link InventorySyncClient}. */
export interface InventorySyncClientOptions {
  /** The Inventory API URL. Trailing slashes are removed. */
  baseUrl: string;
  /**
   * The bearer token sent with each request, or a function that returns it
   * before each request so the token can be refreshed.
   */
  accessToken: string | (() => Promise<string> | string);
  /** The `fetch` implementation to use. Defaults to the global `fetch`. */
  fetchFn?: typeof fetch;
}

/** A value sent as a JSON request body. */
type JsonBody = unknown;

/**
 * A client for the Inventory API's sync, import and account endpoints.
 *
 * Each method sends an authenticated JSON request. The returned promise
 * rejects with an `Error` if the access token is empty and with
 * {@link InventorySyncApiError} if the API responds with an error status.
 */
export class InventorySyncClient {
  private readonly baseUrl: string;
  private readonly accessToken: () => string | Promise<string>;
  private readonly fetchFn: typeof fetch;

  /**
   * Creates a client for an Inventory API.
   *
   * @throws `Error` if `options.baseUrl` is empty.
   */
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

  /**
   * Registers this device with the signed-in account, returning the account
   * ID and the device's pull cursor.
   */
  registerDevice(
    request: RegisterDeviceRequest
  ): Promise<RegisterDeviceResponse> {
    return this.request('POST', '/v1/devices/register', request);
  }

  /** Sends local changes to the account and returns their acknowledgements. */
  push(request: PushRequest): Promise<PushResponse> {
    return this.request('POST', '/v1/sync/push', request);
  }

  /** Returns the account's changes after a cursor, one page at a time. */
  pull(request: PullRequest): Promise<PullResponse> {
    return this.request('POST', '/v1/sync/pull', request);
  }

  /** Returns the account's sync status as seen by a device. */
  getStatus(deviceId: string): Promise<SyncStatusResponse> {
    return this.request(
      'GET',
      `/v1/sync/status?deviceId=${encodeURIComponent(deviceId)}`
    );
  }

  /**
   * Starts a guest data import and returns a preview of the local and cloud
   * record counts.
   */
  createImport(request: CreateImportRequest): Promise<ImportPreview> {
    return this.request('POST', '/v1/imports', request);
  }

  /** Confirms a previewed import and pushes its records to the account. */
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

  /** Cancels a previewed import and returns its new status. */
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

  /** Returns all of the signed-in account's data. */
  exportAccount(): Promise<AccountExportResponse> {
    return this.request('GET', '/v1/account/export');
  }

  /** Deletes the signed-in account and its data. */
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
