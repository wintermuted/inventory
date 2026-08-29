import {
  InMemoryBackendStore,
  createEmptySyncEntityCounts,
} from './backend-data-access.js';

describe('InMemoryBackendStore', () => {
  it('maps external identities to isolated opaque accounts', async () => {
    let nextAccount = 1;
    const store = new InMemoryBackendStore({
      createAccountId: () => `account-${nextAccount++}`,
    });

    await expect(
      store.resolveAccount({ issuer: 'issuer', subject: 'one' })
    ).resolves.toBe('account-1');
    await expect(
      store.resolveAccount({ issuer: 'issuer', subject: 'one' })
    ).resolves.toBe('account-1');
    await expect(
      store.resolveAccount({ issuer: 'issuer', subject: 'two' })
    ).resolves.toBe('account-2');
  });

  it('rolls back failed transactions', async () => {
    const store = new InMemoryBackendStore({
      createAccountId: () => 'account-one',
    });
    const accountId = await store.resolveAccount({
      issuer: 'issuer',
      subject: 'subject',
    });

    await expect(
      store.transact(accountId, (transaction) => {
        transaction.putDevice({
          deviceId: 'device-one',
          displayName: null,
          lastAcceptedClientSequence: 0,
          lastPulledVersion: '0',
          lastSeenAt: '2026-08-29T00:00:00.000Z',
          retiredAt: null,
        });
        throw new Error('rollback');
      })
    ).rejects.toThrow('rollback');

    await expect(
      store.transact(accountId, (transaction) =>
        transaction.getDevice('device-one')
      )
    ).resolves.toBeUndefined();
  });

  it('serializes version allocation across concurrent transactions', async () => {
    const store = new InMemoryBackendStore({
      createAccountId: () => 'account-one',
    });
    const accountId = await store.resolveAccount({
      issuer: 'issuer',
      subject: 'subject',
    });

    const versions = await Promise.all([
      store.transact(accountId, (transaction) =>
        transaction.allocateServerVersion()
      ),
      store.transact(accountId, (transaction) =>
        transaction.allocateServerVersion()
      ),
    ]);

    expect(versions).toEqual(['1', '2']);
  });

  it('creates complete zero-valued count maps', () => {
    expect(createEmptySyncEntityCounts()).toEqual({
      ingredient: 0,
      tool: 0,
      recipe: 0,
      recipeBook: 0,
      leftover: 0,
      location: 0,
      mealPlanEntry: 0,
      mealPlanCandidate: 0,
    });
  });
});
