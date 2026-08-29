export type InventoryServerMode = 'development' | 'production';

interface BaseInventoryServerConfig {
  mode: InventoryServerMode;
  host: string;
  port: number;
  allowedOrigins: string[];
  maximumBodyBytes: number;
  logRequests: boolean;
}

export interface DevelopmentInventoryServerConfig
  extends BaseInventoryServerConfig {
  mode: 'development';
}

export interface ProductionInventoryServerConfig
  extends BaseInventoryServerConfig {
  mode: 'production';
  identity: {
    issuer: string;
    audience: string;
    jwksUrl: string;
    requiredScopes: string[];
    clockToleranceSeconds: number;
  };
  databaseUrl: string;
}

export type InventoryServerConfig =
  | DevelopmentInventoryServerConfig
  | ProductionInventoryServerConfig;

const DEFAULT_BODY_BYTES = 1024 * 1024;
const DEFAULT_DEV_ORIGINS = ['http://localhost:4200'];
const DEFAULT_CLOCK_TOLERANCE_SECONDS = 60;
const MAXIMUM_CLOCK_TOLERANCE_SECONDS = 300;

function readMode(value: string | undefined): InventoryServerMode {
  if (value === undefined || value === '' || value === 'development') {
    return 'development';
  }
  if (value === 'production') {
    return 'production';
  }
  throw new Error(
    'INVENTORY_API_MODE must be either "development" or "production".'
  );
}

function readPort(value: string | undefined): number {
  const port = Number(value ?? '3333');
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
    throw new Error('INVENTORY_API_PORT must be an integer from 1 to 65535.');
  }
  return port;
}

function readPositiveInteger(
  value: string | undefined,
  name: string,
  defaultValue: number
): number {
  const parsed = Number(value ?? defaultValue.toString());
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive safe integer.`);
  }
  return parsed;
}

function readBoolean(
  value: string | undefined,
  defaultValue: boolean
): boolean {
  if (value === undefined || value === '') {
    return defaultValue;
  }
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  throw new Error('Boolean configuration values must be "true" or "false".');
}

function readOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function readList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function readBoundedInteger(
  value: string | undefined,
  name: string,
  defaultValue: number,
  maximumValue: number
): number {
  const parsed = Number(value ?? defaultValue.toString());
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maximumValue) {
    throw new Error(
      `${name} must be an integer from 0 to ${maximumValue.toString()}.`
    );
  }
  return parsed;
}

function requireValue(
  env: NodeJS.ProcessEnv,
  name: string,
  errors: string[]
): string {
  const value = env[name]?.trim();
  if (!value) {
    errors.push(`${name} is required in production mode.`);
    return '';
  }
  return value;
}

export function parseInventoryServerConfig(
  env: NodeJS.ProcessEnv = process.env
): InventoryServerConfig {
  const mode = readMode(env['INVENTORY_API_MODE']);
  const host = env['INVENTORY_API_HOST']?.trim() || 'localhost';
  const port = readPort(env['INVENTORY_API_PORT']);
  const maximumBodyBytes = readPositiveInteger(
    env['INVENTORY_API_MAX_BODY_BYTES'],
    'INVENTORY_API_MAX_BODY_BYTES',
    DEFAULT_BODY_BYTES
  );
  const logRequests = readBoolean(
    env['INVENTORY_API_LOG_REQUESTS'],
    mode === 'production'
  );
  const allowedOrigins =
    readOrigins(env['INVENTORY_API_ALLOWED_ORIGINS']).length > 0
      ? readOrigins(env['INVENTORY_API_ALLOWED_ORIGINS'])
      : mode === 'development'
      ? DEFAULT_DEV_ORIGINS
      : [];

  if (mode === 'development') {
    return {
      mode,
      host,
      port,
      allowedOrigins,
      maximumBodyBytes,
      logRequests,
    };
  }

  const errors: string[] = [];
  if (host === 'localhost' || host === '127.0.0.1') {
    errors.push('INVENTORY_API_HOST must bind beyond localhost in production.');
  }
  if (allowedOrigins.length === 0) {
    errors.push(
      'INVENTORY_API_ALLOWED_ORIGINS is required in production mode.'
    );
  }

  const identity = {
    issuer: requireValue(env, 'INVENTORY_API_IDENTITY_ISSUER', errors),
    audience: requireValue(env, 'INVENTORY_API_IDENTITY_AUDIENCE', errors),
    jwksUrl: requireValue(env, 'INVENTORY_API_IDENTITY_JWKS_URL', errors),
    requiredScopes: readList(env['INVENTORY_API_IDENTITY_REQUIRED_SCOPES']),
    clockToleranceSeconds: readBoundedInteger(
      env['INVENTORY_API_IDENTITY_CLOCK_TOLERANCE_SECS'],
      'INVENTORY_API_IDENTITY_CLOCK_TOLERANCE_SECS',
      DEFAULT_CLOCK_TOLERANCE_SECONDS,
      MAXIMUM_CLOCK_TOLERANCE_SECONDS
    ),
  };
  const databaseUrl = requireValue(env, 'INVENTORY_API_DATABASE_URL', errors);

  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }

  return {
    mode,
    host,
    port,
    allowedOrigins,
    maximumBodyBytes,
    logRequests,
    identity,
    databaseUrl,
  };
}
