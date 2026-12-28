import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type JWK,
} from 'jose';

import { BackendApplicationError } from './inventory-api.js';
import { OidcIdentityVerifier } from './oidc-identity-verifier.js';

const ISSUER = 'https://issuer.example';
const AUDIENCE = 'inventory-api';
const JWKS_URL = 'https://issuer.example/.well-known/jwks.json';

interface TestKeys {
  privateKey: Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
  publicJwk: JWK;
}

async function createTestKeys(): Promise<TestKeys> {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const publicJwk = await exportJWK(publicKey);
  publicJwk.kid = 'test-key';
  publicJwk.alg = 'RS256';
  return { privateKey, publicJwk };
}

async function signToken(
  keys: TestKeys,
  claims: Record<string, unknown> = {}
): Promise<string> {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setSubject('subject-one')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(keys.privateKey);
}

function createVerifier(keys: TestKeys, requiredScopes: string[] = []) {
  return new OidcIdentityVerifier({
    issuer: ISSUER,
    audience: AUDIENCE,
    jwksUrl: JWKS_URL,
    requiredScopes,
    clockToleranceSeconds: 0,
    getKey: createLocalJWKSet({ keys: [keys.publicJwk] }),
  });
}

describe('OidcIdentityVerifier', () => {
  it('returns the verified issuer and subject for a valid access token', async () => {
    const keys = await createTestKeys();
    const verifier = createVerifier(keys);

    await expect(verifier.verify(await signToken(keys))).resolves.toEqual({
      issuer: ISSUER,
      subject: 'subject-one',
    });
  });

  it('rejects tokens signed by an unknown key', async () => {
    const trustedKeys = await createTestKeys();
    const untrustedKeys = await createTestKeys();
    const verifier = createVerifier(trustedKeys);

    await expect(
      verifier.verify(await signToken(untrustedKeys))
    ).rejects.toBeInstanceOf(BackendApplicationError);
  });

  it('rejects issuer and audience mismatches', async () => {
    const keys = await createTestKeys();
    const verifier = new OidcIdentityVerifier({
      issuer: 'https://other-issuer.example',
      audience: AUDIENCE,
      jwksUrl: JWKS_URL,
      clockToleranceSeconds: 0,
      getKey: createLocalJWKSet({ keys: [keys.publicJwk] }),
    });

    await expect(verifier.verify(await signToken(keys))).rejects.toMatchObject({
      code: 'authentication_required',
    });
  });

  it('rejects expired tokens', async () => {
    const keys = await createTestKeys();
    const verifier = createVerifier(keys);
    const token = await new SignJWT()
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setSubject('subject-one')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 300)
      .sign(keys.privateKey);

    await expect(verifier.verify(token)).rejects.toMatchObject({
      code: 'authentication_required',
    });
  });

  it('rejects tokens without a stable subject', async () => {
    const keys = await createTestKeys();
    const verifier = createVerifier(keys);
    const token = new SignJWT()
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(keys.privateKey);

    await expect(verifier.verify(await token)).rejects.toMatchObject({
      code: 'authentication_required',
    });
  });

  it('requires configured scopes from scope or scp claims', async () => {
    const keys = await createTestKeys();
    const verifier = createVerifier(keys, ['inventory.sync']);

    await expect(
      verifier.verify(await signToken(keys, { scope: 'inventory.sync email' }))
    ).resolves.toMatchObject({ subject: 'subject-one' });
    await expect(
      verifier.verify(await signToken(keys, { scp: ['inventory.sync'] }))
    ).resolves.toMatchObject({ subject: 'subject-one' });
    await expect(verifier.verify(await signToken(keys))).rejects.toMatchObject({
      code: 'forbidden',
    });
  });

  it('reports a JWKS URL that answers with an error as unavailable, not as a bad token', async () => {
    const keys = await createTestKeys();
    const jwksServer = createServer((_request, response) => {
      response.writeHead(500).end();
    });
    await new Promise<void>((resolve) =>
      jwksServer.listen(0, '127.0.0.1', resolve)
    );
    const { port } = jwksServer.address() as AddressInfo;
    const verifier = new OidcIdentityVerifier({
      issuer: ISSUER,
      audience: AUDIENCE,
      jwksUrl: `http://127.0.0.1:${port.toString()}/jwks.json`,
    });

    try {
      await expect(
        verifier.verify(await signToken(keys))
      ).rejects.toMatchObject({ code: 'service_unavailable' });
    } finally {
      jwksServer.close();
    }
  });

  it('reports signing keys that cannot be fetched as unavailable, not as a bad token', async () => {
    const keys = await createTestKeys();
    const verifier = new OidcIdentityVerifier({
      issuer: ISSUER,
      audience: AUDIENCE,
      jwksUrl: JWKS_URL,
      getKey: () => Promise.reject(new TypeError('fetch failed')),
    });

    await expect(verifier.verify(await signToken(keys))).rejects.toMatchObject({
      code: 'service_unavailable',
    });
  });

  it('rejects a token whose key is not in the key set', async () => {
    const keys = await createTestKeys();
    const verifier = createVerifier(keys);
    const token = await new SignJWT()
      .setProtectedHeader({ alg: 'RS256', kid: 'retired-key' })
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setSubject('subject-one')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(keys.privateKey);

    await expect(verifier.verify(token)).rejects.toMatchObject({
      code: 'authentication_required',
    });
  });
});
