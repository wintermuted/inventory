import {
  acknowledgeSyncMutations,
  applyRemoteRecords,
  type SyncImportState,
} from '@inventory/data-access';
import {
  confirmGuestInventoryImport,
  getSyncMetadata,
  loadInventory,
  readSyncOutbox,
  setSyncImportState,
  useAccountInventoryPartition as activateAccountInventoryPartition,
  useGuestInventoryPartition as activateGuestInventoryPartition,
} from '@inventory/data-access';
import {
  MAXIMUM_PUSH_BATCH_SIZE,
  type LocalMutation,
  type PushRequest,
} from '@inventory/sync-contracts';

import {
  confirmGuestInventoryImportToAccount,
  previewGuestInventoryImport,
  registerAccountDevice,
  synchronizeInventory,
  type InventorySyncRuntimeClient,
} from './sync-runtime';

vi.mock('@inventory/data-access', () => ({
  acknowledgeSyncMutations: vi.fn(),
  applyRemoteRecords: vi.fn(),
  confirmGuestInventoryImport: vi.fn(),
  getSyncMetadata: vi.fn(),
  loadInventory: vi.fn(),
  readSyncOutbox: vi.fn(),
  setSyncImportState: vi.fn(),
  useAccountInventoryPartition: vi.fn(),
  useGuestInventoryPartition: vi.fn(),
}));

const mockedActivateAccountInventoryPartition = vi.mocked(
  activateAccountInventoryPartition
);
const mockedActivateGuestInventoryPartition = vi.mocked(
  activateGuestInventoryPartition
);
const mockedApplyRemoteRecords = vi.mocked(applyRemoteRecords);
const mockedConfirmGuestInventoryImport = vi.mocked(
  confirmGuestInventoryImport
);
const mockedGetSyncMetadata = vi.mocked(getSyncMetadata);
const mockedLoadInventory = vi.mocked(loadInventory);
const mockedReadSyncOutbox = vi.mocked(readSyncOutbox);
const mockedAcknowledgeSyncMutations = vi.mocked(acknowledgeSyncMutations);
const mockedSetSyncImportState = vi.mocked(setSyncImportState);

describe('sync runtime', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('registers the returned account partition before local writes sync', async () => {
    const client = {
      registerDevice: vi.fn().mockResolvedValue({
        accountId: 'account-one',
        deviceId: 'device-one',
        cursor: null,
        schemaVersion: 1,
      }),
      push: vi.fn(),
      pull: vi.fn(),
      createImport: vi.fn(),
      confirmImport: vi.fn(),
      cancelImport: vi.fn(),
    } satisfies InventorySyncRuntimeClient;

    await expect(
      registerAccountDevice(client, 'device-one', 'Web')
    ).resolves.toMatchObject({
      accountId: 'account-one',
      deviceId: 'device-one',
    });

    expect(client.registerDevice).toHaveBeenCalledWith({
      deviceId: 'device-one',
      displayName: 'Web',
    });
    expect(mockedActivateAccountInventoryPartition).toHaveBeenCalledWith(
      'account-one',
      'device-one'
    );
  });

  it('pushes local mutations before pulling remote pages', async () => {
    mockedGetSyncMetadata
      .mockResolvedValueOnce({
        partitionKey: 'account:account-one',
        deviceId: 'device-one',
        pullCursor: null,
        nextClientSequence: 2,
        importState: 'not-started',
        schemaVersion: 1,
      })
      .mockResolvedValueOnce({
        partitionKey: 'account:account-one',
        deviceId: 'device-one',
        pullCursor: 'cursor-after-push',
        nextClientSequence: 2,
        importState: 'not-started',
        schemaVersion: 1,
      });
    mockedReadSyncOutbox.mockResolvedValue([
      {
        mutationId: 'mutation-one',
        deviceId: 'device-one',
        entityType: 'location',
        entityId: 'location-one',
        operation: 'delete',
        payload: null,
        clientSequence: 1,
        schemaVersion: 1,
      },
    ]);
    const client: InventorySyncRuntimeClient = {
      registerDevice: vi.fn(),
      push: vi.fn().mockResolvedValue({
        acknowledgements: [
          {
            mutationId: 'mutation-one',
            entityType: 'location',
            entityId: 'location-one',
            serverVersion: '2',
          },
        ],
        cursor: 'cursor-after-push',
      }),
      pull: vi.fn().mockResolvedValue({
        records: [],
        nextCursor: 'cursor-after-pull',
        hasMore: false,
      }),
      createImport: vi.fn(),
      confirmImport: vi.fn(),
      cancelImport: vi.fn(),
    };

    await expect(synchronizeInventory(client)).resolves.toEqual({
      pushed: 1,
      pulled: 0,
      cursor: 'cursor-after-pull',
      hasMore: false,
    });

    expect(client.push).toHaveBeenCalledWith({
      deviceId: 'device-one',
      mutations: expect.arrayContaining([
        expect.objectContaining({ mutationId: 'mutation-one' }),
      ]),
    });
    expect(mockedAcknowledgeSyncMutations).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ mutationId: 'mutation-one' }),
      ]),
      'cursor-after-push'
    );
    expect(client.pull).toHaveBeenCalledWith({
      deviceId: 'device-one',
      cursor: 'cursor-after-push',
      limit: 500,
    });
  });

  it('previews only the guest records the synced account lacks', async () => {
    mockedLoadInventory
      .mockResolvedValueOnce({
        ingredients: [{ id: 'ingredient-one', normalizedName: 'salt' }],
        tools: [
          { id: 'tool-one', normalizedName: 'whisk' },
          { id: 'tool-two', normalizedName: 'wok' },
        ],
        recipes: [],
        recipeBooks: [],
        leftovers: [],
        locations: [{ id: 'location-one', normalizedName: 'pantry' }],
        mealPlanEntries: [],
        mealPlanCandidates: [],
      } as unknown as Awaited<ReturnType<typeof loadInventory>>)
      .mockResolvedValueOnce({
        ingredients: [{ id: 'ingredient-one', normalizedName: 'salt' }],
        tools: [{ id: 'tool-account', normalizedName: 'wok' }],
        recipes: [],
        recipeBooks: [],
        leftovers: [],
        locations: [],
        mealPlanEntries: [],
        mealPlanCandidates: [],
      } as unknown as Awaited<ReturnType<typeof loadInventory>>);
    mockedGetSyncMetadata.mockResolvedValue(accountMetadata);
    mockedReadSyncOutbox.mockResolvedValue([]);
    const client: InventorySyncRuntimeClient = {
      registerDevice: vi.fn().mockResolvedValue({
        accountId: 'account-one',
        deviceId: 'device-one',
        cursor: null,
        schemaVersion: 1,
      }),
      createImport: vi.fn().mockResolvedValue({
        importId: 'import-one',
        status: 'pending-confirmation',
        localCounts: {
          ingredient: 0,
          tool: 1,
          recipe: 0,
          recipeBook: 0,
          leftover: 0,
          location: 1,
          mealPlanEntry: 0,
          mealPlanCandidate: 0,
        },
        cloudCounts: {
          ingredient: 1,
          tool: 1,
          recipe: 0,
          recipeBook: 0,
          leftover: 0,
          location: 0,
          mealPlanEntry: 0,
          mealPlanCandidate: 0,
        },
      }),
      push: vi.fn(),
      pull: vi.fn().mockResolvedValue({
        records: [],
        nextCursor: 'cursor-after-pull',
        hasMore: false,
      }),
      confirmImport: vi.fn(),
      cancelImport: vi.fn(),
    };

    await expect(
      previewGuestInventoryImport(client, 'device-one', 'Web')
    ).resolves.toMatchObject({
      preview: { importId: 'import-one' },
      existingCounts: expect.objectContaining({
        ingredient: 1,
        tool: 1,
        location: 0,
      }) as unknown,
    });

    expect(client.createImport).toHaveBeenCalledWith({
      deviceId: 'device-one',
      localCounts: expect.objectContaining({
        ingredient: 0,
        tool: 1,
        location: 1,
      }) as unknown,
    });
    expect(vi.mocked(client.pull).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(client.createImport).mock.invocationCallOrder[0]
    );
    expect(
      mockedActivateGuestInventoryPartition.mock.invocationCallOrder[0]
    ).toBeLessThan(mockedLoadInventory.mock.invocationCallOrder[0]);
    expect(mockedActivateGuestInventoryPartition).toHaveBeenCalledTimes(2);
  });

  it('starts no import when the account already has every guest record', async () => {
    const snapshot = {
      ingredients: [{ id: 'ingredient-one', normalizedName: 'salt' }],
      tools: [],
      recipes: [],
      recipeBooks: [],
      leftovers: [],
      locations: [],
      mealPlanEntries: [],
      mealPlanCandidates: [],
    } as unknown as Awaited<ReturnType<typeof loadInventory>>;
    mockedLoadInventory.mockResolvedValue(snapshot);
    mockedGetSyncMetadata.mockResolvedValue(accountMetadata);
    mockedReadSyncOutbox.mockResolvedValue([]);
    const client = createImportingClient();
    vi.mocked(client.registerDevice).mockResolvedValue({
      accountId: 'account-one',
      deviceId: 'device-one',
      cursor: null,
      schemaVersion: 1,
    });

    await expect(
      previewGuestInventoryImport(client, 'device-one')
    ).resolves.toMatchObject({
      preview: null,
      existingCounts: expect.objectContaining({ ingredient: 1 }) as unknown,
    });

    expect(client.createImport).not.toHaveBeenCalled();
    expect(mockedActivateGuestInventoryPartition).toHaveBeenCalledTimes(2);
  });

  it('starts no import when a guest record has the name of a different account record', async () => {
    const snapshot = (ingredients: unknown[]) =>
      ({
        ingredients,
        tools: [],
        recipes: [],
        recipeBooks: [],
        leftovers: [],
        locations: [],
        mealPlanEntries: [],
        mealPlanCandidates: [],
      }) as unknown as Awaited<ReturnType<typeof loadInventory>>;
    // An earlier import copied salt, and the account then renamed it Pepper.
    const account = snapshot([
      { id: 'salt', name: 'Pepper', normalizedName: 'pepper' },
    ]);
    mockedLoadInventory
      .mockResolvedValueOnce(
        snapshot([
          { id: 'salt', name: 'Salt', normalizedName: 'salt' },
          { id: 'pepper', name: 'Pepper', normalizedName: 'pepper' },
        ])
      )
      .mockResolvedValue(account);
    mockedGetSyncMetadata.mockResolvedValue(accountMetadata);
    mockedReadSyncOutbox.mockResolvedValue([]);
    const client = createImportingClient();
    vi.mocked(client.registerDevice).mockResolvedValue({
      accountId: 'account-one',
      deviceId: 'device-one',
      cursor: null,
      schemaVersion: 1,
    });

    await expect(
      previewGuestInventoryImport(client, 'device-one')
    ).resolves.toMatchObject({
      preview: null,
      conflicts: [
        {
          entityType: 'ingredient',
          guestId: 'pepper',
          accountId: 'salt',
          name: 'Pepper',
        },
      ],
    });

    expect(client.createImport).not.toHaveBeenCalled();
    expect(mockedActivateGuestInventoryPartition).toHaveBeenCalledTimes(2);
  });

  it('confirms guest imports through the backend and then pulls account changes', async () => {
    const partition = useFakeAccountPartition(locationMutations(1));
    const client = createImportingClient();

    await expect(
      confirmGuestInventoryImportToAccount(client, session, 'import-one')
    ).resolves.toMatchObject({ pushed: 0, cursor: 'cursor-after-pull' });

    expect(mockedConfirmGuestInventoryImport).toHaveBeenCalledWith(
      'account-one',
      'device-one'
    );
    expect(client.confirmImport).toHaveBeenCalledWith('import-one', {
      deviceId: 'device-one',
      mutations: [expect.objectContaining({ mutationId: 'mutation-0' })],
    });
    expect(mockedAcknowledgeSyncMutations).toHaveBeenCalledWith(
      [expect.objectContaining({ mutationId: 'mutation-0' })],
      'cursor-after-confirm'
    );
    expect(client.push).not.toHaveBeenCalled();
    expect(partition.importState).toBe('complete');
    expect(partition.acceptedImportId).toBe('import-one');
    expect(mockedApplyRemoteRecords).toHaveBeenCalledWith(
      [],
      'cursor-after-pull'
    );
  });

  it('pushes a large import in batches the API accepts before resolving', async () => {
    const partition = useFakeAccountPartition(locationMutations(250));
    const client = createImportingClient();

    await expect(
      confirmGuestInventoryImportToAccount(client, session, 'import-one')
    ).resolves.toMatchObject({ pushed: 150 });

    expect(
      vi.mocked(client.confirmImport).mock.calls[0][1].mutations
    ).toHaveLength(MAXIMUM_PUSH_BATCH_SIZE);
    expect(
      vi
        .mocked(client.push)
        .mock.calls.map(([{ mutations }]) => mutations.length)
    ).toEqual([100, 50]);
    expect(partition.outbox).toEqual([]);
  });

  it('resumes a confirmed import with ordinary pushes after a push fails', async () => {
    const partition = useFakeAccountPartition(locationMutations(250));
    const client = createImportingClient();
    vi.mocked(client.push).mockRejectedValueOnce(new Error('offline'));

    await expect(
      confirmGuestInventoryImportToAccount(client, session, 'import-one')
    ).rejects.toThrow('offline');
    expect(partition.importState).toBe('complete');
    expect(partition.outbox).toHaveLength(150);

    await expect(
      confirmGuestInventoryImportToAccount(client, session, 'import-one')
    ).resolves.toMatchObject({ pushed: 150 });

    expect(client.confirmImport).toHaveBeenCalledTimes(1);
    expect(
      vi
        .mocked(client.push)
        .mock.calls.map(([{ mutations }]) => mutations[0].clientSequence)
    ).toEqual([101, 101, 201]);
    expect(partition.outbox).toEqual([]);
  });

  it('confirms a second import after the first one completed', async () => {
    const partition = useFakeAccountPartition(locationMutations(1));
    const client = createImportingClient();

    await confirmGuestInventoryImportToAccount(client, session, 'import-one');
    await confirmGuestInventoryImportToAccount(client, session, 'import-two');

    expect(vi.mocked(client.confirmImport).mock.calls).toEqual([
      [
        'import-one',
        expect.objectContaining({ mutations: [expect.anything()] }),
      ],
      ['import-two', { deviceId: 'device-one', mutations: [] }],
    ]);
    expect(partition.acceptedImportId).toBe('import-two');
  });

  it('confirms a second import with changes the first one left queued', async () => {
    const partition = useFakeAccountPartition(locationMutations(250));
    const client = createImportingClient();
    vi.mocked(client.push).mockRejectedValueOnce(new Error('offline'));
    await expect(
      confirmGuestInventoryImportToAccount(client, session, 'import-one')
    ).rejects.toThrow('offline');

    await expect(
      confirmGuestInventoryImportToAccount(client, session, 'import-two')
    ).resolves.toMatchObject({ pushed: 50 });

    expect(
      vi
        .mocked(client.confirmImport)
        .mock.calls.map(([importId, { mutations }]) => [
          importId,
          mutations[0].clientSequence,
        ])
    ).toEqual([
      ['import-one', 1],
      ['import-two', 101],
    ]);
    expect(partition.outbox).toEqual([]);
  });

  it('reconfirms only the accepted batch if the confirmation was not recorded', async () => {
    const partition = useFakeAccountPartition(locationMutations(150));
    const client = createImportingClient();
    mockedSetSyncImportState.mockRejectedValueOnce(new Error('closed'));

    await expect(
      confirmGuestInventoryImportToAccount(client, session, 'import-one')
    ).rejects.toThrow('closed');
    expect(partition.outbox).toHaveLength(150);

    await expect(
      confirmGuestInventoryImportToAccount(client, session, 'import-one')
    ).resolves.toMatchObject({ pushed: 50 });

    expect(
      vi
        .mocked(client.confirmImport)
        .mock.calls.map(([, { mutations }]) => mutations[0].clientSequence)
    ).toEqual([1, 1]);
    expect(partition.importState).toBe('complete');
    expect(partition.outbox).toEqual([]);
  });

  it('stops pushing after the batch limit and leaves the rest queued', async () => {
    mockedGetSyncMetadata.mockResolvedValue(accountMetadata);
    mockedReadSyncOutbox.mockResolvedValue(locationMutations(100));
    const client: InventorySyncRuntimeClient = {
      registerDevice: vi.fn(),
      createImport: vi.fn(),
      confirmImport: vi.fn(),
      push: vi.fn().mockResolvedValue({
        acknowledgements: [],
        cursor: 'cursor-after-push',
      }),
      pull: vi.fn().mockResolvedValue({
        records: [],
        nextCursor: 'cursor-after-pull',
        hasMore: false,
      }),
      cancelImport: vi.fn(),
    };

    await expect(
      synchronizeInventory(client, { maxPushBatches: 3 })
    ).resolves.toMatchObject({ pushed: 300 });
    expect(client.push).toHaveBeenCalledTimes(3);
  });
});

const accountMetadata = {
  partitionKey: 'account:account-one',
  deviceId: 'device-one',
  pullCursor: 'cursor-after-import',
  nextClientSequence: 1,
  importState: 'complete',
  schemaVersion: 1,
} as const;

/** Returns `count` queued location deletes in client sequence order. */
function locationMutations(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    mutationId: `mutation-${index.toString()}`,
    deviceId: 'device-one',
    entityType: 'location' as const,
    entityId: `location-${index.toString()}`,
    operation: 'delete' as const,
    payload: null,
    clientSequence: index + 1,
    schemaVersion: 1,
  }));
}

const session = {
  accountId: 'account-one',
  deviceId: 'device-one',
  cursor: null,
};

/**
 * Backs the data-access mocks with an account partition whose outbox holds
 * `queued`, and returns its state for assertions.
 */
function useFakeAccountPartition(queued: LocalMutation[]) {
  const partition = {
    outbox: [...queued],
    importState: 'confirmed' as SyncImportState,
    acceptedImportId: undefined as string | undefined,
  };
  const nextClientSequence = (queued.at(-1)?.clientSequence ?? 0) + 1;
  mockedGetSyncMetadata.mockImplementation(() =>
    Promise.resolve({
      ...accountMetadata,
      nextClientSequence,
      importState: partition.importState,
      acceptedImportId: partition.acceptedImportId,
    })
  );
  mockedReadSyncOutbox.mockImplementation((limit = 100) =>
    Promise.resolve(partition.outbox.slice(0, limit))
  );
  mockedAcknowledgeSyncMutations.mockImplementation((acknowledgements) => {
    const acknowledged = new Set(
      acknowledgements.map(({ mutationId }) => mutationId)
    );
    partition.outbox = partition.outbox.filter(
      ({ mutationId }) => !acknowledged.has(mutationId)
    );
    return Promise.resolve();
  });
  mockedSetSyncImportState.mockImplementation(
    (importState, acceptedImportId) => {
      partition.importState = importState;
      partition.acceptedImportId =
        acceptedImportId ?? partition.acceptedImportId;
      return Promise.resolve();
    }
  );
  return partition;
}

/**
 * Returns an API client that acknowledges every push and, like the API,
 * accepts a confirmation of a completed import only if it repeats mutations
 * that were already confirmed.
 */
function createImportingClient(): InventorySyncRuntimeClient {
  const accepted = new Set<string>();
  const completed = new Set<string>();
  const acknowledge = ({ mutations }: PushRequest, cursor: string) =>
    Promise.resolve({
      acknowledgements: mutations.map(({ mutationId, entityId }) => ({
        mutationId,
        entityType: 'location' as const,
        entityId,
        serverVersion: '1',
      })),
      cursor,
    });
  return {
    registerDevice: vi.fn(),
    createImport: vi.fn(),
    confirmImport: vi.fn((importId: string, request: PushRequest) => {
      if (
        completed.has(importId) &&
        !request.mutations.every(({ mutationId }) => accepted.has(mutationId))
      ) {
        return Promise.reject(
          new Error(
            'The completed import does not contain the supplied mutation.'
          )
        );
      }
      completed.add(importId);
      request.mutations.forEach(({ mutationId }) => accepted.add(mutationId));
      return acknowledge(request, 'cursor-after-confirm').then((push) => ({
        push,
      }));
    }),
    push: vi.fn((request: PushRequest) =>
      acknowledge(request, 'cursor-after-push')
    ),
    pull: vi.fn().mockResolvedValue({
      records: [],
      nextCursor: 'cursor-after-pull',
      hasMore: false,
    }),
    cancelImport: vi.fn(),
  };
}
