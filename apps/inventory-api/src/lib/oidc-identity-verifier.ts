import {
  createRemoteJWKSet,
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
    this.getKey =
      options.getKey ?? createRemoteJWKSet(new URL(options.jwksUrl));
  }

  /**
   * Verifies an access token and returns the issuer and the token's subject.
   *
   * @throws `BackendApplicationError` with code `authentication_required` if
   *   the token is not valid for any reason.
   */
  async verify(credential: string): Promise<VerifiedIdentity> {
    try {
      const { payload } = await jwtVerify(credential, this.getKey, {
        issuer: this.issuer,
        audience: this.audience,
        clockTolerance: this.clockToleranceSeconds,
      });
      const subject = readSubject(payload);
      assertRequiredScopes(payload, this.requiredScopes);
      return { issuer: this.issuer, subject };
    } catch {
      throw new BackendApplicationError(
        'authentication_required',
        'A valid bearer access token is required.'
      );
    }
  }
}

/**
 * Returns a token's subject.
 *
 * @throws `Error` if the subject is missing or blank.
 */
function readSubject(payload: JWTPayload): string {
  if (typeof payload.sub !== 'string' || !payload.sub.trim()) {
    throw new Error('OIDC access tokens must include a subject.');
  }
  return payload.sub;
}

/**
 * Checks that a token has every required scope.
 *
 * @throws `Error` if any required scope is missing.
 */
function assertRequiredScopes(
  payload: JWTPayload,
  requiredScopes: string[]
): void {
  if (requiredScopes.length === 0) {
    return;
  }

  const scopes = readScopes(payload);
  const missingScopes = requiredScopes.filter((scope) => !scopes.has(scope));
  if (missingScopes.length > 0) {
    throw new Error('OIDC access token is missing required scopes.');
  }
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
