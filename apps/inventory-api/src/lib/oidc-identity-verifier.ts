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

export interface OidcIdentityVerifierOptions {
  issuer: string;
  audience: string;
  jwksUrl: string;
  requiredScopes?: string[];
  clockToleranceSeconds?: number;
  getKey?: JWTVerifyGetKey;
}

export class OidcIdentityVerifier implements IdentityVerifier {
  private readonly issuer: string;
  private readonly audience: string;
  private readonly requiredScopes: string[];
  private readonly clockToleranceSeconds: number;
  private readonly getKey: JWTVerifyGetKey;

  constructor(options: OidcIdentityVerifierOptions) {
    this.issuer = options.issuer;
    this.audience = options.audience;
    this.requiredScopes = options.requiredScopes ?? [];
    this.clockToleranceSeconds = options.clockToleranceSeconds ?? 60;
    this.getKey =
      options.getKey ?? createRemoteJWKSet(new URL(options.jwksUrl));
  }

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

function readSubject(payload: JWTPayload): string {
  if (typeof payload.sub !== 'string' || !payload.sub.trim()) {
    throw new Error('OIDC access tokens must include a subject.');
  }
  return payload.sub;
}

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
