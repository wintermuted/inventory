import { acknowledgeSyncMutations } from '@inventory/data-access';
import {
  getSyncMetadata,
  readSyncOutbox,
  useAccountInventoryPartition as activateAccountInventoryPartition,
} from '@inventory/data-access';

import {
  registerAccountDevice,
  synchronizeInventory,
  type InventorySyncRuntimeClient,
} from './sync-runtime';

vi.mock('@inventory/data-access', () => ({
  acknowledgeSyncMutations: vi.fn(),
  applyRemoteRecords: vi.fn(),
  getSyncMetadata: vi.fn(),
  readSyncOutbox: vi.fn(),
  useAccountInventoryPartition: vi.fn(),
}));

const mockedActivateAccountInventoryPartition = vi.mocked(
  activateAccountInventoryPartition
);
const mockedGetSyncMetadata = vi.mocked(getSyncMetadata);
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
    } as unknown as InventorySyncRuntimeClient;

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
});
