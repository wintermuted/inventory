import { InMemoryBackendStore } from '@inventory/backend-data-access';
import {
  ACCOUNT_DELETION_CONFIRMATION,
  CURRENT_SYNC_SCHEMA_VERSION,
  type LocalMutation,
  type SyncEntityCounts,
  type SyncEntityPayloadMap,
} from '@inventory/sync-contracts';
import { InventoryApi } from './inventory-api.js';

const timestamp = '2026-08-29T12:00:00.000Z';
const identityOne = { issuer: 'https://issuer.example', subject: 'user-one' };
const identityTwo = { issuer: 'https://issuer.example', subject: 'user-two' };

const payloads = {
  ingredient: {
    id: 'ingredient-tomato',
    name: 'Tomato',
    normalizedName: 'tomato',
    category: 'Produce',
    location: 'Pantry',
    imageUrl: null,
    tags: [],
    measurementSystem: 'metric',
    quantityUnit: 'g',
    quantity: 500,
    remainingQuantity: 500,
    defrostTimeMinutes: null,
    notes: '',
    inKitchen: true,
    present: true,
    source: 'custom',
    updatedAt: timestamp,
  },
  tool: {
    id: 'tool-pan',
    name: 'Pan',
    normalizedName: 'pan',
    category: 'Cookware',
    location: 'Cupboard',
    imageUrl: null,
    capacityMeasurementSystem: null,
    capacityUnit: null,
    capacity: null,
    notes: '',
    owned: true,
    source: 'custom',
    updatedAt: timestamp,
  },
  recipe: {
    id: 'recipe-soup',
    title: 'Soup',
    category: 'Dinner',
    description: '',
    imageUrl: null,
    instructions: ['Cook'],
    servings: 2,
    prepTimeMinutes: 10,
    cookTimeMinutes: 20,
    estimatedCostPerServing: 3,
    favorite: false,
    bookIds: ['book-home'],
    requiredIngredientIds: ['ingredient-tomato'],
    optionalIngredientIds: [],
    ingredientQuantities: [
      {
        ingredientId: 'ingredient-tomato',
        quantity: 250,
        unit: 'g',
        estimatedCost: 2,
      },
    ],
    requiredToolIds: ['tool-pan'],
    tags: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  },
  recipeBook: {
    id: 'book-home',
    title: 'Home',
    normalizedTitle: 'home',
    description: '',
    coverImageUrl: null,
    category: 'Personal',
    tags: [],
    chapters: [
      {
        id: 'chapter-one',
        title: 'Chapter one',
        recipeIds: ['recipe-soup'],
        pageNumbers: { 'recipe-soup': 12 },
      },
    ],
    publication: null,
    source: 'custom',
    inCollection: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  },
} satisfies Pick<
  SyncEntityPayloadMap,
  'ingredient' | 'tool' | 'recipe' | 'recipeBook'
>;

function createApi(maximumPushBatchSize = 100): InventoryApi {
  let accountNumber = 1;
  let importNumber = 1;
  return new InventoryApi(
    new InMemoryBackendStore({
      createAccountId: () => `account-${accountNumber++}`,
    }),
    {
      clock: () => timestamp,
      createImportId: () => `import-${importNumber++}`,
      maximumPushBatchSize,
      maximumPullPageSize: 2,
    }
  );
}

function putMutation<T extends keyof typeof payloads>(
  entityType: T,
  clientSequence: number,
  deviceId = 'device-one',
  mutationId = `mutation-${deviceId}-${clientSequence.toString()}`,
  payload: SyncEntityPayloadMap[T] = payloads[
    entityType
  ] as SyncEntityPayloadMap[T]
): LocalMutation<T> {
  return {
    mutationId,
    deviceId,
    entityType,
    entityId: payload.id,
    operation: 'put',
    payload,
    clientSequence,
    schemaVersion: CURRENT_SYNC_SCHEMA_VERSION,
  } as LocalMutation<T>;
}

function deleteMutation(
  entityType: 'ingredient' | 'tool',
  entityId: string,
  clientSequence: number,
  deviceId = 'device-one'
): LocalMutation {
  return {
    mutationId: `mutation-${deviceId}-${clientSequence.toString()}`,
    deviceId,
    entityType,
    entityId,
    operation: 'delete',
    payload: null,
    clientSequence,
    schemaVersion: CURRENT_SYNC_SCHEMA_VERSION,
  };
}

async function register(
  api: InventoryApi,
  identity = identityOne,
  deviceId = 'device-one'
) {
  return api.registerDevice(identity, { deviceId });
}

function emptyCounts(): SyncEntityCounts {
  return {
    ingredient: 0,
    tool: 0,
    recipe: 0,
    recipeBook: 0,
    leftover: 0,
    location: 0,
    mealPlanEntry: 0,
    mealPlanCandidate: 0,
  };
}

describe('InventoryApi', () => {
  it('registers devices under identity-derived opaque accounts', async () => {
    const api = createApi();

    const first = await register(api);
    const resumed = await register(api);
    const other = await register(api, identityTwo);

    expect(first).toEqual({
      deviceId: 'device-one',
      accountId: 'account-1',
      cursor: null,
      schemaVersion: CURRENT_SYNC_SCHEMA_VERSION,
    });
    expect(resumed.accountId).toBe(first.accountId);
    expect(other.accountId).toBe('account-2');
  });

  it('accepts a final-state-valid batch and makes retries idempotent', async () => {
    const api = createApi();
    await register(api);
    const mutations = [
      putMutation('ingredient', 1),
      putMutation('tool', 2),
      putMutation('recipe', 3),
      putMutation('recipeBook', 4),
    ];

    const first = await api.push(identityOne, {
      deviceId: 'device-one',
      mutations,
    });
    const retry = await api.push(identityOne, {
      deviceId: 'device-one',
      mutations,
    });
    const { id, ...ingredientFields } = payloads.ingredient;
    const reorderedRetry = await api.push(identityOne, {
      deviceId: 'device-one',
      mutations: [
        putMutation('ingredient', 1, 'device-one', mutations[0].mutationId, {
          ...ingredientFields,
          id,
        }),
        ...mutations.slice(1),
      ],
    });

    expect(
      first.acknowledgements.map(
        ({ serverVersion }: { serverVersion: string }) => serverVersion
      )
    ).toEqual(['1', '2', '3', '4']);
    expect(retry).toEqual(first);
    expect(reorderedRetry).toEqual(first);
    await expect(api.exportAccount(identityOne)).resolves.toMatchObject({
      schemaVersion: CURRENT_SYNC_SCHEMA_VERSION,
      records: expect.arrayContaining([
        expect.objectContaining({ entityId: 'recipe-soup', deleted: false }),
        expect.objectContaining({ entityId: 'book-home', deleted: false }),
      ]),
    });
  });

  it('rolls back versions, records, and receipts when final references are invalid', async () => {
    const api = createApi();
    await register(api);

    await expect(
      api.push(identityOne, {
        deviceId: 'device-one',
        mutations: [putMutation('recipe', 1)],
      })
    ).rejects.toMatchObject({
      code: 'validation_failed',
    });

    expect(
      (await api.getStatus(identityOne, 'device-one')).latestServerVersion
    ).toBe('0');
    await expect(
      api.push(identityOne, {
        deviceId: 'device-one',
        mutations: [putMutation('ingredient', 1)],
      })
    ).resolves.toMatchObject({
      acknowledgements: [expect.objectContaining({ serverVersion: '1' })],
    });
  });

  it('orders conflicting writes by accepted server version', async () => {
    const api = createApi();
    await register(api);
    await register(api, identityOne, 'device-two');
    const first = await api.push(identityOne, {
      deviceId: 'device-one',
      mutations: [putMutation('ingredient', 1)],
    });
    const firstPull = await api.pull(identityOne, {
      deviceId: 'device-one',
      cursor: null,
    });
    const laterPayload = {
      ...payloads.ingredient,
      name: 'Later tomato',
      normalizedName: 'later tomato',
    };

    await api.push(identityOne, {
      deviceId: 'device-two',
      mutations: [
        putMutation('ingredient', 1, 'device-two', 'later', laterPayload),
      ],
    });
    const laterPull = await api.pull(identityOne, {
      deviceId: 'device-one',
      cursor: firstPull.nextCursor,
    });

    expect(first.acknowledgements[0].serverVersion).toBe('1');
    expect(laterPull.records).toEqual([
      expect.objectContaining({
        entityId: payloads.ingredient.id,
        serverVersion: '2',
        payload: expect.objectContaining({ name: 'Later tomato' }),
      }),
    ]);
  });

  it('paginates records and delivers tombstones', async () => {
    const api = createApi();
    await register(api);
    await register(api, identityOne, 'device-two');
    await api.push(identityOne, {
      deviceId: 'device-one',
      mutations: [putMutation('ingredient', 1), putMutation('tool', 2)],
    });

    const firstPage = await api.pull(identityOne, {
      deviceId: 'device-two',
      cursor: null,
      limit: 1,
    });
    const secondPage = await api.pull(identityOne, {
      deviceId: 'device-two',
      cursor: firstPage.nextCursor,
      limit: 1,
    });
    await api.push(identityOne, {
      deviceId: 'device-one',
      mutations: [deleteMutation('ingredient', payloads.ingredient.id, 3)],
    });
    const deletionPage = await api.pull(identityOne, {
      deviceId: 'device-two',
      cursor: secondPage.nextCursor,
    });

    expect(firstPage.hasMore).toBe(true);
    expect(secondPage.hasMore).toBe(false);
    expect(deletionPage.records).toEqual([
      expect.objectContaining({
        entityType: 'ingredient',
        deleted: true,
        payload: null,
        serverVersion: '3',
      }),
    ]);

    await register(api, identityOne, 'device-three');
    const highWaterPull = await api.pull(identityOne, {
      deviceId: 'device-three',
      cursor: deletionPage.nextCursor,
    });
    expect(highWaterPull.nextCursor).toBe(deletionPage.nextCursor);
    expect((await api.getStatus(identityOne, 'device-three')).cursor).toBe(
      deletionPage.nextCursor
    );
    await expect(
      api.pull(identityOne, {
        deviceId: 'device-three',
        cursor: 'v1:4',
      })
    ).rejects.toMatchObject({ code: 'validation_failed' });
  });

  it('isolates identical device and entity IDs between accounts', async () => {
    const api = createApi();
    await register(api, identityOne);
    await register(api, identityTwo);
    await api.push(identityOne, {
      deviceId: 'device-one',
      mutations: [putMutation('ingredient', 1)],
    });

    expect((await api.exportAccount(identityOne)).records).toHaveLength(1);
    expect((await api.exportAccount(identityTwo)).records).toHaveLength(0);
    expect((await api.getStatus(identityOne, 'device-one')).accountId).not.toBe(
      (await api.getStatus(identityTwo, 'device-one')).accountId
    );
  });

  it('previews and confirms imports idempotently', async () => {
    const api = createApi();
    await register(api);
    const localCounts = emptyCounts();
    localCounts.ingredient = 1;
    const preview = await api.createImport(identityOne, {
      deviceId: 'device-one',
      localCounts,
    });
    const request = {
      deviceId: 'device-one',
      mutations: [putMutation('ingredient', 1)],
    };

    const confirmed = await api.confirmImport(
      identityOne,
      preview.importId,
      request
    );
    const retried = await api.confirmImport(
      identityOne,
      preview.importId,
      request
    );

    expect(preview).toMatchObject({
      importId: 'import-1',
      status: 'pending-confirmation',
      localCounts,
      cloudCounts: emptyCounts(),
    });
    expect(retried).toEqual(confirmed);

    await expect(
      api.confirmImport(identityOne, preview.importId, {
        deviceId: 'device-one',
        mutations: [
          putMutation(
            'ingredient',
            1,
            'device-one',
            request.mutations[0].mutationId,
            { ...payloads.ingredient, name: 'Changed' }
          ),
        ],
      })
    ).rejects.toMatchObject({
      code: 'validation_failed',
    });
  });

  it('supports import cancellation without changing account data', async () => {
    const api = createApi();
    await register(api);
    const preview = await api.createImport(identityOne, {
      deviceId: 'device-one',
      localCounts: emptyCounts(),
    });

    await api.cancelImport(identityOne, preview.importId, 'device-one');

    await expect(
      api.confirmImport(identityOne, preview.importId, {
        deviceId: 'device-one',
        mutations: [],
      })
    ).rejects.toMatchObject({
      code: 'validation_failed',
    });
    expect((await api.exportAccount(identityOne)).records).toEqual([]);
  });

  it('applies the configured push batch limit to import confirmation', async () => {
    const api = createApi(1);
    await register(api);
    const preview = await api.createImport(identityOne, {
      deviceId: 'device-one',
      localCounts: emptyCounts(),
    });

    await expect(
      api.confirmImport(identityOne, preview.importId, {
        deviceId: 'device-one',
        mutations: [putMutation('ingredient', 1), putMutation('tool', 2)],
      })
    ).rejects.toMatchObject({ code: 'batch_too_large' });
  });

  it('requires explicit confirmation and blocks access after deletion begins', async () => {
    const api = createApi();
    await register(api);

    await expect(
      api.deleteAccount(identityOne, { confirmationToken: 'DELETE' })
    ).rejects.toMatchObject({
      code: 'validation_failed',
    });
    await expect(
      api.deleteAccount(identityOne, {
        confirmationToken: ACCOUNT_DELETION_CONFIRMATION,
      })
    ).resolves.toEqual({
      status: 'deletion-requested',
      requestedAt: timestamp,
    });
    await expect(api.exportAccount(identityOne)).rejects.toMatchObject({
      code: 'forbidden',
    });
  });

  it('rejects malformed input, oversized pages, and unregistered devices', async () => {
    const api = createApi();
    await register(api);

    await expect(
      api.push(identityOne, { deviceId: 'device-one', mutations: [{}] })
    ).rejects.toMatchObject({
      code: 'validation_failed',
    });
    await expect(
      api.pull(identityOne, {
        deviceId: 'device-one',
        cursor: null,
        limit: 3,
      })
    ).rejects.toMatchObject({
      code: 'batch_too_large',
    });
    await expect(
      api.pull(identityOne, {
        deviceId: 'device-unknown',
        cursor: null,
      })
    ).rejects.toMatchObject({
      code: 'forbidden',
    });
  });
});
