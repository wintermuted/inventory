import { randomUUID } from 'node:crypto';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';

import type { VerifiedIdentity } from '@inventory/backend-data-access';
import type { SyncApiError } from '@inventory/sync-contracts';

import {
  BackendApplicationError,
  type IdentityVerifier,
  InventoryApi,
} from './inventory-api.js';

export interface InventoryHttpHostOptions {
  api: InventoryApi;
  identityVerifier: IdentityVerifier;
  allowedOrigins?: string[];
  maximumBodyBytes?: number;
  createRequestId?: () => string;
}

interface RouteContext {
  identity: VerifiedIdentity;
  request: IncomingMessage;
  url: URL;
}

const DEFAULT_MAXIMUM_BODY_BYTES = 1024 * 1024;

export class DevelopmentIdentityVerifier implements IdentityVerifier {
  async verify(credential: string): Promise<VerifiedIdentity> {
    const match = /^dev:([A-Za-z0-9._-]+)$/.exec(credential);
    if (!match) {
      throw new BackendApplicationError(
        'authentication_required',
        'Use a development bearer token in the form dev:<subject>.'
      );
    }
    return { issuer: 'inventory-development', subject: match[1] };
  }
}

function sendJson(
  response: ServerResponse,
  statusCode: number,
  value: unknown,
  requestId: string
): void {
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'x-request-id': requestId,
  });
  response.end(JSON.stringify(value));
}

function statusForError(code: SyncApiError['code']): number {
  switch (code) {
    case 'authentication_required':
      return 401;
    case 'forbidden':
      return 403;
    case 'batch_too_large':
      return 413;
    case 'rate_limited':
      return 429;
    case 'service_unavailable':
      return 503;
    case 'internal_error':
      return 500;
    case 'unsupported_schema_version':
    case 'validation_failed':
      return 400;
  }
}

function isRetryable(code: SyncApiError['code']): boolean {
  return (
    code === 'rate_limited' ||
    code === 'service_unavailable' ||
    code === 'internal_error'
  );
}

async function readJsonBody(
  request: IncomingMessage,
  maximumBodyBytes: number
): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > maximumBodyBytes) {
      throw new BackendApplicationError(
        'batch_too_large',
        `Request bodies may contain at most ${maximumBodyBytes.toString()} bytes.`
      );
    }
    chunks.push(buffer);
  }
  if (chunks.length === 0) {
    return {};
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    throw new BackendApplicationError(
      'validation_failed',
      'The request body must contain valid JSON.'
    );
  }
}

function bearerCredential(request: IncomingMessage): string {
  const authorization = request.headers.authorization;
  const match = authorization && /^Bearer (.+)$/.exec(authorization);
  if (!match) {
    throw new BackendApplicationError(
      'authentication_required',
      'A bearer access token is required.'
    );
  }
  return match[1];
}

async function routeRequest(
  context: RouteContext,
  api: InventoryApi,
  maximumBodyBytes: number
): Promise<unknown> {
  const { identity, request, url } = context;
  const method = request.method ?? 'GET';
  const path = url.pathname;

  if (method === 'POST' && path === '/v1/devices/register') {
    return api.registerDevice(
      identity,
      await readJsonBody(request, maximumBodyBytes)
    );
  }
  if (method === 'POST' && path === '/v1/sync/push') {
    return api.push(identity, await readJsonBody(request, maximumBodyBytes));
  }
  if (method === 'POST' && path === '/v1/sync/pull') {
    return api.pull(identity, await readJsonBody(request, maximumBodyBytes));
  }
  if (method === 'GET' && path === '/v1/sync/status') {
    return api.getStatus(identity, url.searchParams.get('deviceId') ?? '');
  }
  if (method === 'POST' && path === '/v1/imports') {
    return api.createImport(
      identity,
      await readJsonBody(request, maximumBodyBytes)
    );
  }

  const importMatch = /^\/v1\/imports\/([^/]+)\/(confirm|cancel)$/.exec(path);
  if (method === 'POST' && importMatch?.[2] === 'confirm') {
    return api.confirmImport(
      identity,
      decodeURIComponent(importMatch[1]),
      await readJsonBody(request, maximumBodyBytes)
    );
  }
  if (method === 'POST' && importMatch?.[2] === 'cancel') {
    const body = await readJsonBody(request, maximumBodyBytes);
    if (
      typeof body !== 'object' ||
      body === null ||
      !('deviceId' in body) ||
      typeof body.deviceId !== 'string'
    ) {
      throw new BackendApplicationError(
        'validation_failed',
        'deviceId must be a non-empty string.'
      );
    }
    await api.cancelImport(
      identity,
      decodeURIComponent(importMatch[1]),
      body.deviceId
    );
    return { status: 'cancelled' };
  }
  if (method === 'GET' && path === '/v1/account/export') {
    return api.exportAccount(identity);
  }
  if (method === 'DELETE' && path === '/v1/account') {
    return api.deleteAccount(
      identity,
      await readJsonBody(request, maximumBodyBytes)
    );
  }

  throw new BackendApplicationError(
    'validation_failed',
    'The requested API route does not exist.'
  );
}

export function createInventoryHttpServer(
  options: InventoryHttpHostOptions
): Server {
  const allowedOrigins = new Set(options.allowedOrigins ?? []);
  const maximumBodyBytes =
    options.maximumBodyBytes ?? DEFAULT_MAXIMUM_BODY_BYTES;
  const createRequestId = options.createRequestId ?? randomUUID;

  return createServer(async (request, response) => {
    const requestId = createRequestId();
    const origin = request.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      response.setHeader('access-control-allow-origin', origin);
      response.setHeader('vary', 'origin');
      response.setHeader(
        'access-control-allow-headers',
        'authorization, content-type'
      );
      response.setHeader(
        'access-control-allow-methods',
        'DELETE, GET, OPTIONS, POST'
      );
    }

    if (request.method === 'OPTIONS') {
      response.writeHead(origin && allowedOrigins.has(origin) ? 204 : 403, {
        'x-request-id': requestId,
      });
      response.end();
      return;
    }

    const url = new URL(request.url ?? '/', 'http://localhost');
    if (
      request.method === 'GET' &&
      (url.pathname === '/health' || url.pathname === '/ready')
    ) {
      sendJson(response, 200, { status: 'ok' }, requestId);
      return;
    }

    try {
      const identity = await options.identityVerifier.verify(
        bearerCredential(request)
      );
      const result = await routeRequest(
        { identity, request, url },
        options.api,
        maximumBodyBytes
      );
      sendJson(response, 200, result, requestId);
    } catch (error) {
      const applicationError =
        error instanceof BackendApplicationError
          ? error
          : new BackendApplicationError(
              'internal_error',
              'The server could not complete the request.'
            );
      const payload: SyncApiError = {
        requestId,
        code: applicationError.code,
        message: applicationError.message,
        retryable: isRetryable(applicationError.code),
        details: applicationError.details,
      };
      sendJson(
        response,
        statusForError(applicationError.code),
        payload,
        requestId
      );
    }
  });
}
