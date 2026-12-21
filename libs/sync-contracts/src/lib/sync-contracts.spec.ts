import {
  CURRENT_SYNC_SCHEMA_VERSION,
  SYNC_ENTITY_TYPES,
  type LocalMutation,
  type SyncEntityCounts,
  type SyncEntityPayloadMap,
  validateLocalMutation,
  validateConfirmImportRequest,
  validateCreateImportRequest,
  validateDeleteAccountRequest,
  validatePullRequest,
  validatePullResponse,
  validatePushRequest,
  validateRegisterDeviceRequest,
  validateRemoteRecord,
  validateSyncEntityPayload,
} from '../index.js';

const now = '2026-08-27T04:00:00.000Z';

const payloads = {
  ingredient: {
    id: 'ingredient-tomato',
    name: 'Tomato',
    normalizedName: 'tomato',
    category: 'Produce',
    location: 'Pantry',
    imageUrl: null,
    tags: ['fresh'],
    measurementSystem: 'metric',
    quantityUnit: 'g',
    quantity: 500,
    remainingQuantity: 250,
    defrostTimeMinutes: null,
    notes: '',
    inKitchen: true,
    present: true,
    source: 'custom',
    updatedAt: now,
  },
  tool: {
    id: 'tool-pan',
    name: 'Pan',
    normalizedName: 'pan',
    category: 'Cookware',
    location: 'Cupboard',
    imageUrl: null,
    capacityMeasurementSystem: 'metric',
    capacityUnit: 'l',
    capacity: 2,
    notes: '',
    owned: true,
    source: 'custom',
    updatedAt: now,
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
    inCollection: true,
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
    tags: ['quick'],
    createdAt: now,
    updatedAt: now,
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
    publication: {
      author: 'Cook',
      publisher: 'Kitchen Press',
      year: 2026,
    },
    source: 'custom',
    inCollection: true,
    createdAt: now,
    updatedAt: now,
  },
  leftover: {
    id: 'leftover-soup',
    name: 'Soup',
    storage: 'fridge',
    imageUrl: null,
    quantity: 1,
    unit: 'portion',
    containerToolId: null,
    cookedOn: '2026-08-26',
    eatBy: '2026-08-29',
    defrostTimeMinutes: null,
    createdAt: now,
    updatedAt: now,
  },
  location: {
    id: 'location-pantry',
    name: 'Pantry',
    normalizedName: 'pantry',
    room: 'Kitchen',
    source: 'custom',
    createdAt: now,
    updatedAt: now,
  },
  mealPlanEntry: {
    id: 'meal-entry-soup',
    date: '2026-08-28',
    createdAt: now,
    itemType: 'recipe',
    itemId: 'recipe-soup',
    mealTime: 'dinner',
  },
  mealPlanCandidate: {
    id: 'meal-candidate-leftover',
    createdAt: now,
    itemType: 'leftover',
    itemId: 'leftover-soup',
    portionQuantity: 1,
  },
} satisfies SyncEntityPayloadMap;

function createPutMutation<T extends keyof SyncEntityPayloadMap>(
  entityType: T
): LocalMutation<T> {
  const payload = payloads[entityType];
  return {
    mutationId: `mutation-${entityType}`,
    deviceId: 'device-one',
    entityType,
    entityId: payload.id,
    operation: 'put',
    payload,
    clientSequence: SYNC_ENTITY_TYPES.indexOf(entityType) + 1,
    schemaVersion: CURRENT_SYNC_SCHEMA_VERSION,
  } as LocalMutation<T>;
}

describe('sync entity payload validation', () => {
  it.each(SYNC_ENTITY_TYPES)(
    'round-trips and validates a %s payload',
    (entityType) => {
      const payload = JSON.parse(
        JSON.stringify(payloads[entityType])
      ) as unknown;

      expect(validateSyncEntityPayload(entityType, payload)).toEqual({
        valid: true,
        value: payload,
      });
    }
  );

  it('validates paired shopping-list purchase quantities', () => {
    const entry = {
      id: 'meal-entry-eggs',
      date: '2026-08-28',
      createdAt: now,
      itemType: 'ingredient',
      itemId: 'ingredient-eggs',
      purchaseQuantity: 2,
      purchaseUnit: 'cartons',
    };

    expect(validateSyncEntityPayload('mealPlanEntry', entry)).toEqual({
      valid: true,
      value: entry,
    });
    expect(
      validateSyncEntityPayload('mealPlanEntry', {
        ...entry,
        purchaseUnit: null,
      })
    ).toEqual({
      valid: false,
      errors: [
        { code: 'invalid_payload', path: '', expected: 'mealPlanEntry' },
      ],
    });
    expect(
      validateSyncEntityPayload('mealPlanEntry', {
        ...entry,
        purchaseUnit: '   ',
      })
    ).toEqual({
      valid: false,
      errors: [
        { code: 'invalid_payload', path: '', expected: 'mealPlanEntry' },
      ],
    });
  });

  it.each(SYNC_ENTITY_TYPES)(
    'rejects a structurally invalid %s payload',
    (entityType) => {
      const payload = { ...payloads[entityType], id: '' };

      expect(validateSyncEntityPayload(entityType, payload)).toEqual({
        valid: false,
        errors: [{ code: 'invalid_payload', path: '', expected: entityType }],
      });
    }
  );
});

describe('local mutation validation', () => {
  it.each(SYNC_ENTITY_TYPES)('validates a %s put mutation', (entityType) => {
    const mutation = createPutMutation(entityType);

    expect(validateLocalMutation(mutation)).toEqual({
      valid: true,
      value: mutation,
    });
  });

  it.each(SYNC_ENTITY_TYPES)('validates a %s delete mutation', (entityType) => {
    const mutation: LocalMutation = {
      mutationId: `delete-${entityType}`,
      deviceId: 'device-one',
      entityType,
      entityId: payloads[entityType].id,
      operation: 'delete',
      payload: null,
      clientSequence: SYNC_ENTITY_TYPES.indexOf(entityType) + 1,
      schemaVersion: CURRENT_SYNC_SCHEMA_VERSION,
    };

    expect(validateLocalMutation(mutation)).toEqual({
      valid: true,
      value: mutation,
    });
  });

  it('rejects unsupported schema versions and mismatched IDs', () => {
    const mutation = {
      ...createPutMutation('ingredient'),
      entityId: 'ingredient-other',
      schemaVersion: CURRENT_SYNC_SCHEMA_VERSION + 1,
    };

    expect(validateLocalMutation(mutation)).toEqual({
      valid: false,
      errors: [
        {
          code: 'unsupported_schema_version',
          path: 'schemaVersion',
          expected: CURRENT_SYNC_SCHEMA_VERSION,
        },
        { code: 'entity_id_mismatch', path: 'entityId' },
      ],
    });
  });

  it('rejects a non-null delete payload', () => {
    const mutation = {
      ...createPutMutation('ingredient'),
      operation: 'delete',
    };

    expect(validateLocalMutation(mutation)).toEqual({
      valid: false,
      errors: [{ code: 'null_payload_required', path: 'payload' }],
    });
  });
});

describe('batch and remote record validation', () => {
  it('validates device registration and bounded pull requests', () => {
    const registration = {
      deviceId: 'device-one',
      displayName: 'Kitchen tablet',
    };
    const pull = {
      deviceId: 'device-one',
      cursor: 'cursor-40',
      limit: 100,
    };

    expect(validateRegisterDeviceRequest(registration)).toEqual({
      valid: true,
      value: registration,
    });
    expect(validatePullRequest(pull)).toEqual({
      valid: true,
      value: pull,
    });
  });

  describe('account lifecycle request validation', () => {
    const localCounts = Object.fromEntries(
      SYNC_ENTITY_TYPES.map((entityType) => [entityType, 0])
    ) as unknown as SyncEntityCounts;

    it('validates import preview and confirmation requests', () => {
      const createRequest = {
        deviceId: 'device-one',
        localCounts,
      };
      const confirmRequest = {
        deviceId: 'device-one',
        mutations: [createPutMutation('ingredient')],
      };

      expect(validateCreateImportRequest(createRequest)).toEqual({
        valid: true,
        value: createRequest,
      });
      expect(validateConfirmImportRequest(confirmRequest)).toEqual({
        valid: true,
        value: confirmRequest,
      });
    });

    it('rejects incomplete entity counts and invalid import mutations', () => {
      expect(
        validateCreateImportRequest({
          deviceId: '',
          localCounts: { ...localCounts, ingredient: -1 },
        })
      ).toEqual({
        valid: false,
        errors: [
          { code: 'non_empty_string_required', path: 'deviceId' },
          {
            code: 'non_negative_integer_required',
            path: 'localCounts.ingredient',
          },
        ],
      });
      expect(
        validateConfirmImportRequest({
          deviceId: 'device-two',
          mutations: [createPutMutation('ingredient')],
        })
      ).toEqual({
        valid: false,
        errors: [{ code: 'device_id_mismatch', path: 'mutations[0].deviceId' }],
      });
    });

    it('requires a non-empty account deletion confirmation token', () => {
      const request = { confirmationToken: 'DELETE MY INVENTORY' };

      expect(validateDeleteAccountRequest(request)).toEqual({
        valid: true,
        value: request,
      });
      expect(validateDeleteAccountRequest({ confirmationToken: '' })).toEqual({
        valid: false,
        errors: [
          { code: 'non_empty_string_required', path: 'confirmationToken' },
        ],
      });
    });
  });

  it('rejects invalid registration and pull request values', () => {
    expect(
      validateRegisterDeviceRequest({ deviceId: '', displayName: '' })
    ).toEqual({
      valid: false,
      errors: [
        { code: 'non_empty_string_required', path: 'deviceId' },
        { code: 'non_empty_string_required', path: 'displayName' },
      ],
    });
    expect(
      validatePullRequest({ deviceId: 'device-one', cursor: 42, limit: 0 })
    ).toEqual({
      valid: false,
      errors: [
        { code: 'string_or_null_required', path: 'cursor' },
        { code: 'positive_integer_required', path: 'limit' },
      ],
    });
  });

  it('validates a push batch whose mutations belong to the request device', () => {
    const request = {
      deviceId: 'device-one',
      mutations: SYNC_ENTITY_TYPES.map(createPutMutation),
    };

    expect(validatePushRequest(request)).toEqual({
      valid: true,
      value: request,
    });
  });

  it('rejects a mutation from a different device', () => {
    const request = {
      deviceId: 'device-two',
      mutations: [createPutMutation('recipe')],
    };

    expect(validatePushRequest(request)).toEqual({
      valid: false,
      errors: [{ code: 'device_id_mismatch', path: 'mutations[0].deviceId' }],
    });
  });

  it('validates live records and tombstones in a paginated pull response', () => {
    const response = {
      records: [
        {
          entityType: 'recipe',
          entityId: payloads.recipe.id,
          payload: payloads.recipe,
          deleted: false,
          serverVersion: '41',
          serverUpdatedAt: now,
          schemaVersion: CURRENT_SYNC_SCHEMA_VERSION,
        },
        {
          entityType: 'leftover',
          entityId: payloads.leftover.id,
          payload: null,
          deleted: true,
          serverVersion: '42',
          serverUpdatedAt: now,
          schemaVersion: CURRENT_SYNC_SCHEMA_VERSION,
        },
      ],
      nextCursor: 'cursor-42',
      hasMore: true,
    };

    expect(validatePullResponse(response)).toEqual({
      valid: true,
      value: response,
    });
  });

  it('rejects malformed tombstones and non-monotonic version values', () => {
    const record = {
      entityType: 'ingredient',
      entityId: payloads.ingredient.id,
      payload: payloads.ingredient,
      deleted: true,
      serverVersion: '0',
      serverUpdatedAt: now,
      schemaVersion: CURRENT_SYNC_SCHEMA_VERSION,
    };

    expect(validateRemoteRecord(record)).toEqual({
      valid: false,
      errors: [
        { code: 'positive_integer_string_required', path: 'serverVersion' },
        { code: 'null_payload_required', path: 'payload' },
      ],
    });
  });
});
