import {
  acknowledgeSyncMutations,
  applyRemoteRecords,
} from '@inventory/data-access';
import {
  confirmGuestInventoryImport,
  getSyncMetadata,
  loadInventory,
  readSyncOutbox,
  useAccountInventoryPartition as activateAccountInventoryPartition,
  useGuestInventoryPartition as activateGuestInventoryPartition,
} from '@inventory/data-access';
import {
  MAXIMUM_PUSH_BATCH_SIZE,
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

describe('sync runtime', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

  it('previews guest imports with local counts and returns to the guest partition', async () => {
    mockedLoadInventory.mockResolvedValue({
      ingredients: [{ id: 'ingredient-one' }],
      tools: [{ id: 'tool-one' }, { id: 'tool-two' }],
      recipes: [],
      recipeBooks: [],
      leftovers: [],
      locations: [{ id: 'location-one' }],
      mealPlanEntries: [],
      mealPlanCandidates: [],
    } as unknown as Awaited<ReturnType<typeof loadInventory>>);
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
          ingredient: 1,
          tool: 2,
          recipe: 0,
          recipeBook: 0,
          leftover: 0,
          location: 1,
          mealPlanEntry: 0,
          mealPlanCandidate: 0,
        },
        cloudCounts: {
          ingredient: 0,
          tool: 0,
          recipe: 0,
          recipeBook: 0,
          leftover: 0,
          location: 0,
          mealPlanEntry: 0,
          mealPlanCandidate: 0,
        },
      }),
      push: vi.fn(),
      pull: vi.fn(),
      confirmImport: vi.fn(),
      cancelImport: vi.fn(),
    };

    await expect(
      previewGuestInventoryImport(client, 'device-one', 'Web')
    ).resolves.toMatchObject({
      preview: { importId: 'import-one' },
    });

    expect(client.createImport).toHaveBeenCalledWith({
      deviceId: 'device-one',
      localCounts: expect.objectContaining({
        ingredient: 1,
        tool: 2,
        location: 1,
      }),
    });
    expect(mockedActivateGuestInventoryPartition).toHaveBeenCalled();
  });

  it('confirms guest imports through the backend and then pulls account changes', async () => {
    mockedLoadInventory.mockResolvedValue(snapshotWithLocations(1));
    mockedReadSyncOutbox
      .mockResolvedValueOnce([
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
      ])
      .mockResolvedValueOnce([]);
    mockedGetSyncMetadata
      .mockResolvedValueOnce({
        partitionKey: 'account:account-one',
        deviceId: 'device-one',
        pullCursor: 'cursor-after-import',
        nextClientSequence: 2,
        importState: 'complete',
        schemaVersion: 1,
      })
      .mockResolvedValueOnce({
        partitionKey: 'account:account-one',
        deviceId: 'device-one',
        pullCursor: 'cursor-after-import',
        nextClientSequence: 2,
        importState: 'complete',
        schemaVersion: 1,
      });
    const client: InventorySyncRuntimeClient = {
      registerDevice: vi.fn(),
      createImport: vi.fn(),
      confirmImport: vi.fn().mockResolvedValue({
        push: {
          acknowledgements: [
            {
              mutationId: 'mutation-one',
              entityType: 'location',
              entityId: 'location-one',
              serverVersion: '1',
            },
          ],
          cursor: 'cursor-after-import',
        },
      }),
      push: vi.fn(),
      pull: vi.fn().mockResolvedValue({
        records: [],
        nextCursor: 'cursor-after-pull',
        hasMore: false,
      }),
      cancelImport: vi.fn(),
    };

    await expect(
      confirmGuestInventoryImportToAccount(
        client,
        { accountId: 'account-one', deviceId: 'device-one', cursor: null },
        'import-one'
      )
    ).resolves.toMatchObject({ pushed: 0, cursor: 'cursor-after-pull' });

    expect(mockedConfirmGuestInventoryImport).toHaveBeenCalledWith(
      'account-one',
      'device-one'
    );
    expect(client.confirmImport).toHaveBeenCalledWith('import-one', {
      deviceId: 'device-one',
      mutations: expect.arrayContaining([
        expect.objectContaining({ mutationId: 'mutation-one' }),
      ]),
    });
    expect(mockedAcknowledgeSyncMutations).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ mutationId: 'mutation-one' }),
      ]),
      'cursor-after-import'
    );
    expect(mockedApplyRemoteRecords).toHaveBeenCalledWith(
      [],
      'cursor-after-pull'
    );
  });

  it('pushes a large import in batches the API accepts before resolving', async () => {
    const queued = locationMutations(250);
    mockedLoadInventory.mockResolvedValue(snapshotWithLocations(250));
    mockedReadSyncOutbox
      .mockResolvedValueOnce(queued.slice(0, 100))
      .mockResolvedValueOnce(queued.slice(100, 200))
      .mockResolvedValueOnce(queued.slice(200));
    mockedGetSyncMetadata.mockResolvedValue(accountMetadata);
    const acknowledge = ({ mutations }: PushRequest) =>
      Promise.resolve({
        acknowledgements: mutations.map(({ mutationId, entityId }) => ({
          mutationId,
          entityType: 'location' as const,
          entityId,
          serverVersion: '1',
        })),
        cursor: 'cursor-after-push',
      });
    const client: InventorySyncRuntimeClient = {
      registerDevice: vi.fn(),
      createImport: vi.fn(),
      confirmImport: vi.fn((_importId, request) =>
        acknowledge(request).then((push) => ({ push }))
      ),
      push: vi.fn(acknowledge),
      pull: vi.fn().mockResolvedValue({
        records: [],
        nextCursor: 'cursor-after-pull',
        hasMore: false,
      }),
      cancelImport: vi.fn(),
    };

    await expect(
      confirmGuestInventoryImportToAccount(
        client,
        { accountId: 'account-one', deviceId: 'device-one', cursor: null },
        'import-one'
      )
    ).resolves.toMatchObject({ pushed: 150 });

    expect(
      vi.mocked(client.confirmImport).mock.calls[0][1].mutations
    ).toHaveLength(100);
    expect(
      vi
        .mocked(client.push)
        .mock.calls.map(([{ mutations }]) => mutations.length)
    ).toEqual([100, 50]);
    expect(mockedReadSyncOutbox.mock.calls).toEqual([
      [MAXIMUM_PUSH_BATCH_SIZE],
      [MAXIMUM_PUSH_BATCH_SIZE],
      [MAXIMUM_PUSH_BATCH_SIZE],
    ]);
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

/** Returns a guest snapshot holding `count` locations and nothing else. */
function snapshotWithLocations(count: number) {
  return {
    ingredients: [],
    tools: [],
    recipes: [],
    recipeBooks: [],
    leftovers: [],
    locations: Array.from({ length: count }, (_, index) => ({
      id: `location-${index.toString()}`,
    })),
    mealPlanEntries: [],
    mealPlanCandidates: [],
  } as unknown as Awaited<ReturnType<typeof loadInventory>>;
}
