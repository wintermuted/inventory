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
  readinessCheck?: () => Promise<void>;
  logRequest?: (event: InventoryHttpRequestLogEvent) => void;
}

interface RouteContext {
  identity: VerifiedIdentity;
  request: IncomingMessage;
  url: URL;
}

export interface InventoryHttpRequestLogEvent {
  requestId: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  errorCode?: SyncApiError['code'];
}

class HttpRouteError extends BackendApplicationError {
  constructor(
    message: string,
    readonly statusCode: 404 | 405,
    readonly allowedMethods: string[] = []
  ) {
    super('validation_failed', message);
  }
}

const DEFAULT_MAXIMUM_BODY_BYTES = 1024 * 1024;
const ROUTES = new Map<string, string[]>([
  ['/health', ['GET']],
  ['/ready', ['GET']],
  ['/v1/devices/register', ['POST']],
  ['/v1/sync/push', ['POST']],
  ['/v1/sync/pull', ['POST']],
  ['/v1/sync/status', ['GET']],
  ['/v1/imports', ['POST']],
  ['/v1/account/export', ['GET']],
  ['/v1/account', ['DELETE']],
]);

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
  requestId: string,
  extraHeaders: Record<string, string> = {}
): void {
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'x-request-id': requestId,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'cache-control': 'no-store',
    ...extraHeaders,
  });
  response.end(JSON.stringify(value));
}

function statusForError(error: BackendApplicationError): number {
  if (error instanceof HttpRouteError) {
    return error.statusCode;
  }
  const code = error.code;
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

function allowedMethodsFor(path: string): string[] | undefined {
  if (/^\/v1\/imports\/[^/]+\/confirm$/.test(path)) {
    return ['POST'];
  }
  if (/^\/v1\/imports\/[^/]+\/cancel$/.test(path)) {
    return ['POST'];
  }
  return ROUTES.get(path);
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

  const allowedMethods = allowedMethodsFor(path);
  if (allowedMethods) {
    throw new HttpRouteError(
      'The requested API route does not support this method.',
      405,
      allowedMethods
    );
  }
  throw new HttpRouteError('The requested API route does not exist.', 404);
}

export function createInventoryHttpServer(
  options: InventoryHttpHostOptions
): Server {
  const allowedOrigins = new Set(options.allowedOrigins ?? []);
  const maximumBodyBytes =
    options.maximumBodyBytes ?? DEFAULT_MAXIMUM_BODY_BYTES;
  const createRequestId = options.createRequestId ?? randomUUID;

  return createServer(async (request, response) => {
    const startedAt = performance.now();
    const requestId = createRequestId();
    const method = request.method ?? 'GET';
    const path = new URL(request.url ?? '/', 'http://localhost').pathname;
    let statusCode = 500;
    let errorCode: SyncApiError['code'] | undefined;
    const log = () => {
      options.logRequest?.({
        requestId,
        method,
        path,
        statusCode,
        durationMs: Math.round(performance.now() - startedAt),
        errorCode,
      });
    };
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
      statusCode = origin && allowedOrigins.has(origin) ? 204 : 403;
      response.writeHead(statusCode, {
        'x-request-id': requestId,
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
        'cache-control': 'no-store',
      });
      response.end();
      log();
      return;
    }

    const url = new URL(request.url ?? '/', 'http://localhost');
    if (request.method === 'GET' && url.pathname === '/health') {
      statusCode = 200;
      sendJson(response, 200, { status: 'ok' }, requestId);
      log();
      return;
    }
    if (request.method === 'GET' && url.pathname === '/ready') {
      try {
        await options.readinessCheck?.();
        statusCode = 200;
        sendJson(response, 200, { status: 'ok' }, requestId);
      } catch {
        statusCode = 503;
        errorCode = 'service_unavailable';
        sendJson(
          response,
          statusCode,
          {
            requestId,
            code: errorCode,
            message: 'The server is not ready.',
            retryable: true,
          } satisfies SyncApiError,
          requestId
        );
      }
      log();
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
      statusCode = 200;
      sendJson(response, 200, result, requestId);
    } catch (error) {
      const applicationError =
        error instanceof BackendApplicationError
          ? error
          : new BackendApplicationError(
              'internal_error',
              'The server could not complete the request.'
            );
      statusCode = statusForError(applicationError);
      errorCode = applicationError.code;
      const payload: SyncApiError = {
        requestId,
        code: applicationError.code,
        message: applicationError.message,
        retryable: isRetryable(applicationError.code),
        details: applicationError.details,
      };
      const extraHeaders: Record<string, string> | undefined =
        applicationError instanceof HttpRouteError &&
        applicationError.allowedMethods.length > 0
          ? { allow: applicationError.allowedMethods.join(', ') }
          : undefined;
      sendJson(response, statusCode, payload, requestId, extraHeaders);
    } finally {
      log();
    }
  });
}
