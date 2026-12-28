import {
  createRemoteJWKSet,
  errors,
  jwtVerify,
  type JWTVerifyGetKey,
  type JWTPayload,
} from 'jose';

import type { VerifiedIdentity } from '@inventory/backend-data-access';

import {
  BackendApplicationError,
  type IdentityVerifier,
} from './inventory-api.js';

/** Settings for {@link OidcIdentityVerifier}. */
export interface OidcIdentityVerifierOptions {
  /** The issuer that access tokens must come from. */
  issuer: string;
  /** The audience that access tokens must be issued for. */
  audience: string;
  /** The URL of the issuer's JSON Web Key Set. Ignored when `getKey` is set. */
  jwksUrl: string;
  /** The scopes every access token must have. Defaults to none. */
  requiredScopes?: string[];
  /** The allowed clock skew, in seconds. Defaults to `60`. */
  clockToleranceSeconds?: number;
  /**
   * Returns the key that verifies a token's signature. Defaults to fetching
   * keys from `jwksUrl`.
   */
  getKey?: JWTVerifyGetKey;
}

/**
 * Verifies OIDC bearer access tokens: their signature, issuer, audience,
 * expiry, subject and required scopes.
 */
export class OidcIdentityVerifier implements IdentityVerifier {
  private readonly issuer: string;
  private readonly audience: string;
  private readonly requiredScopes: string[];
  private readonly clockToleranceSeconds: number;
  private readonly getKey: JWTVerifyGetKey;

  /** Creates a verifier for one issuer and audience. */
  constructor(options: OidcIdentityVerifierOptions) {
    this.issuer = options.issuer;
    this.audience = options.audience;
    this.requiredScopes = options.requiredScopes ?? [];
    this.clockToleranceSeconds = options.clockToleranceSeconds ?? 60;
    this.getKey = reportUnavailableKeys(
      options.getKey ?? createRemoteJWKSet(new URL(options.jwksUrl))
    );
  }

  /**
   * Verifies an access token and returns the issuer and the token's subject.
   *
   * @throws `BackendApplicationError` with code `authentication_required` if
   *   the token is not valid, `forbidden` if it is valid but lacks a required
   *   scope, or `service_unavailable` if the signing keys can't be loaded.
   */
  async verify(credential: string): Promise<VerifiedIdentity> {
    let payload: JWTPayload;
    try {
      ({ payload } = await jwtVerify(credential, this.getKey, {
        issuer: this.issuer,
        audience: this.audience,
        clockTolerance: this.clockToleranceSeconds,
      }));
    } catch (error) {
      if (error instanceof SigningKeysUnavailableError) {
        throw new BackendApplicationError(
          'service_unavailable',
          'The identity provider signing keys could not be loaded.'
        );
      }
      throw invalidTokenError();
    }
    const subject = readSubject(payload);
    if (subject === undefined) {
      throw invalidTokenError();
    }
    if (!hasRequiredScopes(payload, this.requiredScopes)) {
      throw new BackendApplicationError(
        'forbidden',
        'The access token does not have the required scopes.'
      );
    }
    return { issuer: this.issuer, subject };
  }
}

/** An error for signing keys that could not be loaded from their source. */
class SigningKeysUnavailableError extends Error {}

/**
 * Wraps a key source so that a failure to load the keys, such as a network
 * error, a timeout or a bad response from the JWKS URL, throws
 * `SigningKeysUnavailableError`. Errors that mean the token names no usable
 * key pass through unchanged.
 */
function reportUnavailableKeys(getKey: JWTVerifyGetKey): JWTVerifyGetKey {
  return async (protectedHeader, token) => {
    try {
      return await getKey(protectedHeader, token);
    } catch (error) {
      if (
        error instanceof errors.JWKSNoMatchingKey ||
        error instanceof errors.JWKSMultipleMatchingKeys ||
        error instanceof errors.JOSENotSupported
      ) {
        throw error;
      }
      throw new SigningKeysUnavailableError(
        'The signing keys could not be loaded.',
        { cause: error }
      );
    }
  };
}

/** Returns the error for an access token that is not valid. */
function invalidTokenError(): BackendApplicationError {
  return new BackendApplicationError(
    'authentication_required',
    'A valid bearer access token is required.'
  );
}

/** Returns a token's subject, or `undefined` if it is missing or blank. */
function readSubject(payload: JWTPayload): string | undefined {
  return typeof payload.sub === 'string' && payload.sub.trim()
    ? payload.sub
    : undefined;
}

/** Returns whether a token has every required scope. */
function hasRequiredScopes(
  payload: JWTPayload,
  requiredScopes: string[]
): boolean {
  if (requiredScopes.length === 0) {
    return true;
  }
  const scopes = readScopes(payload);
  return requiredScopes.every((scope) => scopes.has(scope));
}

/**
 * Returns the scopes in a token's `scope` and `scp` claims, each of which
 * may be a space-separated string or an array of strings.
 */
function readScopes(payload: JWTPayload): Set<string> {
  const scopes = new Set<string>();
  for (const claimName of ['scope', 'scp']) {
    const claimValue = payload[claimName];
    if (typeof claimValue === 'string') {
      for (const scope of claimValue.split(/\s+/)) {
        if (scope) {
          scopes.add(scope);
        }
      }
    }
    if (Array.isArray(claimValue)) {
      for (const scope of claimValue) {
        if (typeof scope === 'string' && scope) {
          scopes.add(scope);
        }
      }
    }
  }
  return scopes;
}
