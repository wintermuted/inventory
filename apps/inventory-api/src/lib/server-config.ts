/**
 * How the Inventory API server runs.
 *
 * - `development`: local use through `server.dev.ts`, with relaxed
 *   defaults and no required identity provider or database settings.
 * - `production`: requires an OIDC identity provider and a database.
 */
export type InventoryServerMode = 'development' | 'production';

/** The settings shared by every server mode. */
interface BaseInventoryServerConfig {
  /** How the server runs. */
  mode: InventoryServerMode;
  /** The host name or address to listen on. */
  host: string;
  /** The TCP port to listen on, from `1` to `65535`. */
  port: number;
  /** The browser origins allowed to call the API through CORS. */
  allowedOrigins: string[];
  /** The largest request body accepted, in bytes. */
  maximumBodyBytes: number;
  /** Whether to log each request. */
  logRequests: boolean;
}

/** Server settings for local development. */
export interface DevelopmentInventoryServerConfig
  extends BaseInventoryServerConfig {
  /** Always `development`. */
  mode: 'development';
}

/** Server settings for production. */
export interface ProductionInventoryServerConfig
  extends BaseInventoryServerConfig {
  /** Always `production`. */
  mode: 'production';
  /**
   * How access tokens are verified: the expected issuer and audience, the
   * JWKS URL with the signing keys, the scopes every token must have, and
   * the allowed clock skew in seconds.
   */
  identity: {
    issuer: string;
    audience: string;
    jwksUrl: string;
    requiredScopes: string[];
    clockToleranceSeconds: number;
  };
  /** The PostgreSQL connection string. */
  databaseUrl: string;
}

/** The Inventory API server settings, for either mode. */
export type InventoryServerConfig =
  | DevelopmentInventoryServerConfig
  | ProductionInventoryServerConfig;

const DEFAULT_BODY_BYTES = 1024 * 1024;
const DEFAULT_DEV_ORIGINS = ['http://localhost:4200'];
const DEFAULT_CLOCK_TOLERANCE_SECONDS = 60;
const MAXIMUM_CLOCK_TOLERANCE_SECONDS = 300;

/**
 * Returns the server mode, which defaults to `development` when the value
 * is missing or empty.
 *
 * @throws `Error` if the value is not `development` or `production`.
 */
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

/**
 * Returns the port number, which defaults to `3333` when the value is
 * missing.
 *
 * @throws `Error` if the value is not an integer from `1` to `65535`.
 */
function readPort(value: string | undefined): number {
  const port = Number(value ?? '3333');
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
    throw new Error('INVENTORY_API_PORT must be an integer from 1 to 65535.');
  }
  return port;
}

/**
 * Parses a positive integer setting.
 *
 * @param value - The environment variable's value.
 * @param name - The environment variable's name, used in the error message.
 * @param defaultValue - The value used when `value` is missing.
 * @throws `Error` if the value is not a positive safe integer.
 */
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

/**
 * Parses a `true` or `false` setting, returning `defaultValue` when the value
 * is missing or empty.
 *
 * @throws `Error` if the value is anything else.
 */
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

/** Returns the non-empty, trimmed origins in a comma-separated list. */
function readOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/** Returns the non-empty, trimmed items in a comma-separated list. */
function readList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Parses an integer setting that must be from `0` to a maximum.
 *
 * @param value - The environment variable's value.
 * @param name - The environment variable's name, used in the error message.
 * @param defaultValue - The value used when `value` is missing.
 * @param maximumValue - The highest allowed value, inclusive.
 * @throws `Error` if the value is not an integer in range.
 */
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

/**
 * Returns a required environment variable's trimmed value. When it is
 * missing or blank, adds an error to `errors` and returns an empty string.
 */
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

/**
 * Reads the server settings from `INVENTORY_API_*` environment variables.
 *
 * Development mode listens on `localhost:3333` and allows
 * `http://localhost:4200` by default. Production mode requires a host beyond
 * localhost, allowed origins, identity provider settings and a database URL.
 *
 * @param env - The environment to read. Defaults to `process.env`.
 * @throws `Error` if a value is invalid. In production mode, the message
 *   lists every missing or invalid setting, one per line.
 */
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
