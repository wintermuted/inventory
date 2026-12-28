import 'fake-indexeddb/auto';

import type {
  CookingTool,
  Ingredient,
  KitchenLocation,
  LeftoverDraft,
  Recipe,
  RecipeDraft,
} from '@inventory/domain';
import type { LocalMutation, RemoteRecord } from '@inventory/sync-contracts';
import { deleteDB, openDB } from 'idb';
import {
  acknowledgeSyncMutations,
  addIngredient,
  addMealPlanCandidate,
  addMealPlanEntry,
  addRecipeToCollection,
  addTool,
  applyRemoteRecords,
  confirmGuestInventoryImport,
  deleteLeftover,
  deleteLocation,
  deleteRecipe,
  exportInventoryBackup,
  getActiveInventoryPartition,
  getSyncMetadata,
  InventoryBackupError,
  loadInventory,
  readInventoryBackup,
  readSyncOutbox,
  resetInventory,
  restoreInventoryBackup,
  saveLeftover,
  saveLocation,
  saveRecipe,
  saveRecipeBook,
  setIngredientPresent,
  setIngredientQuantity,
  setShoppingListItemQuantity,
  setSyncImportState,
  updateIngredient,
  updateRecipeBook,
  updateTool,
  useAccountInventoryPartition,
  useGuestInventoryPartition,
} from './data-access.js';

const migratedIngredient: Ingredient = {
  id: 'ingredient-existing',
  name: 'Existing ingredient',
  normalizedName: 'existing ingredient',
  category: 'Other',
  location: 'Pantry',
  imageUrl: null,
  tags: [],
  measurementSystem: 'metric',
  quantityUnit: 'g',
  quantity: 1,
  remainingQuantity: 1,
  defrostTimeMinutes: null,
  notes: '',
  inKitchen: true,
  present: true,
  source: 'custom',
  updatedAt: '2026-08-26T00:00:00.000Z',
};

async function createVersionEightGuestDatabase(): Promise<void> {
  const database = await openDB('wintermuted-inventory', 8, {
    upgrade(db) {
      const ingredients = db.createObjectStore('ingredients', {
        keyPath: 'id',
      });
      ingredients.createIndex('by-normalized-name', 'normalizedName', {
        unique: true,
      });
      const tools = db.createObjectStore('tools', { keyPath: 'id' });
      tools.createIndex('by-normalized-name', 'normalizedName', {
        unique: true,
      });
      const recipes = db.createObjectStore('recipes', { keyPath: 'id' });
      recipes.createIndex('by-updated-at', 'updatedAt');
      const recipeBooks = db.createObjectStore('recipeBooks', {
        keyPath: 'id',
      });
      recipeBooks.createIndex('by-normalized-title', 'normalizedTitle', {
        unique: true,
      });
      const leftovers = db.createObjectStore('leftovers', { keyPath: 'id' });
      leftovers.createIndex('by-updated-at', 'updatedAt');
      const locations = db.createObjectStore('locations', { keyPath: 'id' });
      locations.createIndex('by-normalized-name', 'normalizedName', {
        unique: true,
      });
      const mealPlanEntries = db.createObjectStore('mealPlanEntries', {
        keyPath: 'id',
      });
      mealPlanEntries.createIndex('by-date', 'date');
      db.createObjectStore('mealPlanCandidates', { keyPath: 'id' });
      db.createObjectStore('metadata', { keyPath: 'key' });
    },
  });
  await database.put('ingredients', migratedIngredient);
  await database.put('recipeBooks', {
    id: 'recipe-book-existing',
    title: 'Existing recipes',
    normalizedTitle: 'existing recipes',
    description: '',
    coverImageUrl: null,
    category: 'Personal',
    tags: [],
    chapters: [],
    publication: null,
    source: 'custom',
    inCollection: true,
    createdAt: '2026-08-26T00:00:00.000Z',
    updatedAt: '2026-08-26T00:00:00.000Z',
  });
  await database.put('recipes', {
    id: 'recipe-existing',
    title: 'Existing recipe',
    category: 'Dinner',
    description: '',
    imageUrl: null,
    instructions: ['Cook'],
    servings: 2,
    prepTimeMinutes: 10,
    cookTimeMinutes: 20,
    estimatedCostPerServing: 3,
    favorite: false,
    bookIds: ['recipe-book-existing'],
    requiredIngredientIds: [],
    optionalIngredientIds: [],
    ingredientQuantities: [],
    requiredToolIds: [],
    tags: [],
    createdAt: '2026-08-26T00:00:00.000Z',
    updatedAt: '2026-08-26T00:00:00.000Z',
  });
  await database.put('mealPlanEntries', {
    id: 'meal-plan-legacy',
    date: '2026-08-26',
    itemType: 'ingredient',
    itemId: migratedIngredient.id,
    createdAt: '2026-08-26T00:00:00.000Z',
  });
  await database.put('metadata', {
    key: 'starter-catalog-version',
    value: '34',
  });
  database.close();
}

async function useUniqueAccount(): Promise<string> {
  const accountId = `account-${crypto.randomUUID()}`;
  await useAccountInventoryPartition(accountId, 'device-test');
  return accountId;
}

/** Records as version 11 stored them, with presets as English names. */
const versionElevenRecords = {
  ingredients: [
    {
      ...migratedIngredient,
      id: 'ingredient-milk',
      name: 'Milk',
      normalizedName: 'milk',
      category: 'Dairy',
      location: 'Fridge',
    },
    {
      ...migratedIngredient,
      id: 'ingredient-kimchi',
      name: 'Kimchi',
      normalizedName: 'kimchi',
      category: 'Ferments',
      location: 'fridge',
    },
    {
      ...migratedIngredient,
      id: 'ingredient-port',
      name: 'Port',
      normalizedName: 'port',
      category: 'dairy',
      location: 'Wine rack',
    },
  ] satisfies Ingredient[],
  tools: [
    {
      id: 'tool-jar',
      name: 'Jar',
      normalizedName: 'jar',
      category: 'containers',
      location: 'Cabinet',
      imageUrl: null,
      capacityMeasurementSystem: 'metric',
      capacityUnit: 'L',
      capacity: 1,
      notes: '',
      owned: true,
      source: 'custom',
      updatedAt: '2026-08-26T00:00:00.000Z',
    },
    {
      id: 'tool-smoker',
      name: 'Smoker',
      normalizedName: 'smoker',
      category: 'Outdoor',
      location: 'Garage shelf',
      imageUrl: null,
      capacityMeasurementSystem: null,
      capacityUnit: null,
      capacity: null,
      notes: '',
      owned: true,
      source: 'custom',
      updatedAt: '2026-08-26T00:00:00.000Z',
    },
  ] satisfies CookingTool[],
  recipes: ['Side dish', 'Dinner party'].map((category, index): Recipe => ({
    id: `recipe-version-eleven-${index}`,
    title: category,
    category,
    description: '',
    imageUrl: null,
    instructions: ['Cook'],
    servings: 2,
    prepTimeMinutes: 10,
    cookTimeMinutes: 20,
    estimatedCostPerServing: 3,
    favorite: false,
    inCollection: true,
    bookIds: [],
    requiredIngredientIds: [],
    optionalIngredientIds: [],
    ingredientQuantities: [],
    requiredToolIds: [],
    tags: [],
    createdAt: '2026-08-26T00:00:00.000Z',
    updatedAt: '2026-08-26T00:00:00.000Z',
  })),
  locations: [
    ['Fridge', 'Kitchen', 'starter'],
    ['Cabinet', 'Kitchen', 'starter'],
    ['Wine rack', 'Basement', 'custom'],
    ['Garage shelf', 'garage', 'custom'],
  ].map(([name, room, source]): KitchenLocation => ({
    id: `location-${name.toLowerCase().replace(' ', '-')}`,
    name,
    normalizedName: name.toLowerCase(),
    room,
    source: source as KitchenLocation['source'],
    createdAt: '2026-08-26T00:00:00.000Z',
    updatedAt: '2026-08-26T00:00:00.000Z',
  })),
};

/**
 * Replaces the guest database with one at version 11, the last version that
 * stored presets as English names, holding {@link versionElevenRecords} and
 * a current starter catalog, then reopens the guest inventory so it upgrades.
 */
async function reopenGuestFromVersionEleven(): Promise<void> {
  await useUniqueAccount();
  await deleteDB('wintermuted-inventory');
  const database = await openDB('wintermuted-inventory', 11, {
    upgrade(db) {
      for (const name of ['ingredients', 'tools', 'locations']) {
        db.createObjectStore(name, { keyPath: 'id' }).createIndex(
          'by-normalized-name',
          'normalizedName',
          { unique: true }
        );
      }
      db.createObjectStore('recipes', { keyPath: 'id' }).createIndex(
        'by-updated-at',
        'updatedAt'
      );
      db.createObjectStore('recipeBooks', { keyPath: 'id' }).createIndex(
        'by-normalized-title',
        'normalizedTitle',
        { unique: true }
      );
      db.createObjectStore('leftovers', { keyPath: 'id' }).createIndex(
        'by-updated-at',
        'updatedAt'
      );
      db.createObjectStore('mealPlanEntries', { keyPath: 'id' }).createIndex(
        'by-date',
        'date'
      );
      db.createObjectStore('mealPlanCandidates', { keyPath: 'id' });
      db.createObjectStore('metadata', { keyPath: 'key' });
      db.createObjectStore('syncOutbox', { keyPath: 'mutationId' }).createIndex(
        'by-client-sequence',
        'clientSequence',
        { unique: true }
      );
      db.createObjectStore('syncTombstones', { keyPath: 'key' }).createIndex(
        'by-entity',
        ['entityType', 'entityId'],
        { unique: true }
      );
      db.createObjectStore('syncMetadata', { keyPath: 'partitionKey' });
    },
  });
  for (const [store, records] of Object.entries(versionElevenRecords)) {
    for (const record of records) {
      await database.put(store, record);
    }
  }
  await database.put('metadata', {
    key: 'starter-catalog-version',
    value: '37',
  });
  await database.put('metadata', {
    key: 'leftover-repair-version',
    value: '1',
  });
  database.close();
  await useGuestInventoryPartition();
}

const legacyLeftover = {
  id: 'leftover-legacy',
  name: 'Legacy chili',
  storage: 'freezer',
  quantity: 2,
  unit: 'portion',
  createdAt: '2026-08-01T12:00:00.000Z',
  updatedAt: '2026-08-01T12:00:00.000Z',
};

/**
 * Replaces the guest database's leftovers and starter catalog version as an
 * older app left them, then reopens the guest inventory so seeding runs.
 */
async function reopenGuestWithStoredLeftovers(
  starterCatalogVersion: number,
  leftovers: object[]
): Promise<void> {
  await useUniqueAccount();
  const database = await openDB('wintermuted-inventory');
  await database.clear('leftovers');
  for (const leftover of leftovers) {
    await database.put('leftovers', leftover);
  }
  await database.put('metadata', {
    key: 'starter-catalog-version',
    value: String(starterCatalogVersion),
  });
  await database.delete('metadata', 'leftover-repair-version');
  database.close();
  await useGuestInventoryPartition();
}

/**
 * Returns the records a queued put refers to, as `entityType:entityId`, using
 * the relationships the API checks after each pushed batch.
 */
function referencesOf(mutation: LocalMutation): string[] {
  if (mutation.operation !== 'put') {
    return [];
  }
  switch (mutation.entityType) {
    case 'recipe': {
      const recipe = mutation.payload;
      return [
        ...[
          ...recipe.requiredIngredientIds,
          ...recipe.optionalIngredientIds,
          ...recipe.ingredientQuantities.map(
            ({ ingredientId }) => ingredientId
          ),
        ].map((id) => `ingredient:${id}`),
        ...recipe.requiredToolIds.map((id) => `tool:${id}`),
        ...recipe.bookIds.map((id) => `recipeBook:${id}`),
      ];
    }
    case 'recipeBook':
      return mutation.payload.chapters.flatMap((chapter) =>
        chapter.recipeIds.map((id) => `recipe:${id}`)
      );
    case 'leftover':
      return mutation.payload.containerToolId
        ? [`tool:${mutation.payload.containerToolId}`]
        : [];
    case 'mealPlanEntry':
    case 'mealPlanCandidate':
      return [`${mutation.payload.itemType}:${mutation.payload.itemId}`];
    default:
      return [];
  }
}

describe('data access contract', () => {
  afterEach(async () => {
    await useGuestInventoryPartition();
  });

  it('migrates version 8 guest data without changing stable IDs', async () => {
    await createVersionEightGuestDatabase();

    const snapshot = await loadInventory();
    const database = await openDB('wintermuted-inventory');

    expect(snapshot.ingredients).toContainEqual({
      ...migratedIngredient,
      category: 'preset:ingredientCategory.other',
      location: 'preset:location.pantry',
    });
    expect(database.version).toBe(12);
    expect(
      snapshot.recipes.find((recipe) => recipe.id === 'recipe-existing')
        ?.inCollection
    ).toBe(true);
    expect(snapshot.mealPlanEntries).toContainEqual({
      id: 'meal-plan-legacy',
      date: '2026-08-26',
      itemType: 'ingredient',
      itemId: migratedIngredient.id,
      purchaseQuantity: null,
      purchaseUnit: null,
      createdAt: '2026-08-26T00:00:00.000Z',
    });
    expect([...database.objectStoreNames]).toEqual(
      expect.arrayContaining(['syncOutbox', 'syncMetadata', 'syncTombstones'])
    );
    database.close();
  });

  it('loads version 11 presets as keys and keeps what the user typed', async () => {
    await reopenGuestFromVersionEleven();

    const snapshot = await loadInventory();
    const byId = <T extends { id: string }>(records: T[], id: string) =>
      records.find((record) => record.id === id);

    // Exact English names, and location names whatever their case, map to
    // keys; the records keep their IDs and updatedAt.
    expect(byId(snapshot.ingredients, 'ingredient-milk')).toEqual({
      ...versionElevenRecords.ingredients[0],
      category: 'preset:ingredientCategory.dairy',
      location: 'preset:location.fridge',
    });
    expect(byId(snapshot.ingredients, 'ingredient-kimchi')).toMatchObject({
      category: 'Ferments',
      location: 'preset:location.fridge',
    });
    // Text the user typed keeps its spelling, even a preset's name in
    // another case.
    expect(byId(snapshot.ingredients, 'ingredient-port')).toMatchObject({
      category: 'dairy',
      location: 'Wine rack',
    });
    // Containers decides whether a tool holds leftovers, and the app always
    // matched it in any case.
    expect(byId(snapshot.tools, 'tool-jar')).toMatchObject({
      category: 'preset:toolCategory.containers',
      location: 'preset:location.cabinet',
      capacity: 1,
    });
    expect(byId(snapshot.tools, 'tool-smoker')).toMatchObject({
      category: 'Outdoor',
      location: 'Garage shelf',
    });
    expect(snapshot.recipes.map(({ id, category }) => [id, category])).toEqual(
      expect.arrayContaining([
        ['recipe-version-eleven-0', 'preset:recipeCategory.sideDish'],
        ['recipe-version-eleven-1', 'Dinner party'],
      ])
    );
    expect(
      [...snapshot.locations]
        .sort((left, right) => (left.id < right.id ? -1 : 1))
        .map(({ id, name, normalizedName, room, updatedAt }) => [
          id,
          name,
          normalizedName,
          room,
          updatedAt,
        ])
    ).toEqual([
      [
        'location-cabinet',
        'preset:location.cabinet',
        'preset:location.cabinet',
        'preset:room.kitchen',
        '2026-08-26T00:00:00.000Z',
      ],
      [
        'location-fridge',
        'preset:location.fridge',
        'preset:location.fridge',
        'preset:room.kitchen',
        '2026-08-26T00:00:00.000Z',
      ],
      [
        'location-garage-shelf',
        'Garage shelf',
        'garage shelf',
        'garage',
        '2026-08-26T00:00:00.000Z',
      ],
      [
        'location-wine-rack',
        'Wine rack',
        'wine rack',
        'preset:room.basement',
        '2026-08-26T00:00:00.000Z',
      ],
    ]);

    // An English preset name typed later still means the preset.
    await expect(
      saveLocation({ name: 'FRIDGE', room: 'Kitchen' })
    ).rejects.toMatchObject({ code: 'locationNameTaken' });
    await addIngredient(
      'Cream',
      'Dairy',
      'fridge',
      null,
      [],
      'metric',
      'mL',
      1,
      1,
      null
    );
    expect(
      (await loadInventory()).ingredients.find(({ name }) => name === 'Cream')
    ).toMatchObject({
      category: 'preset:ingredientCategory.dairy',
      location: 'preset:location.fridge',
    });
  });

  it('provides preview images for every starter item shown in discovery', async () => {
    await resetInventory();
    const snapshot = await loadInventory();
    const collectedBookIds = new Set(
      snapshot.recipeBooks
        .filter((book) => book.inCollection)
        .map((book) => book.id)
    );
    const availableBookIds = new Set(
      snapshot.recipeBooks
        .filter((book) => book.source === 'library' && !book.inCollection)
        .map((book) => book.id)
    );
    const discoveryRecipes = snapshot.recipes.filter(
      (recipe) =>
        recipe.bookIds.some((bookId) => availableBookIds.has(bookId)) &&
        !(
          recipe.inCollection ??
          recipe.bookIds.some((bookId) => collectedBookIds.has(bookId))
        )
    );
    const discoveryIngredients = snapshot.ingredients.filter(
      (ingredient) => !ingredient.inKitchen
    );

    expect(discoveryRecipes.length).toBeGreaterThan(0);
    expect(discoveryIngredients.length).toBeGreaterThan(0);
    expect(
      discoveryRecipes
        .filter((recipe) => !recipe.imageUrl)
        .map((recipe) => recipe.title)
    ).toEqual([]);
    expect(
      discoveryIngredients
        .filter((ingredient) => !ingredient.imageUrl)
        .map((ingredient) => ingredient.name)
    ).toEqual([]);
  });

  it('adds one discovered recipe without collecting its cookbook siblings', async () => {
    await resetInventory();
    const before = await loadInventory();
    const discoveredRecipes = before.recipes.filter(
      (recipe) => recipe.inCollection === false
    );
    const recipe = discoveredRecipes.find((candidate) =>
      discoveredRecipes.some(
        (other) =>
          other.id !== candidate.id &&
          other.bookIds.some((bookId) => candidate.bookIds.includes(bookId))
      )
    );
    const sibling = recipe
      ? discoveredRecipes.find(
          (candidate) =>
            candidate.id !== recipe.id &&
            candidate.bookIds.some((bookId) => recipe.bookIds.includes(bookId))
        )
      : undefined;

    if (!recipe || !sibling) {
      throw new Error('Expected two discovery recipes from the same cookbook.');
    }
    await addRecipeToCollection(recipe.id);

    const after = await loadInventory();
    expect(
      after.recipes.find((candidate) => candidate.id === recipe.id)
        ?.inCollection
    ).toBe(true);
    expect(
      after.recipes.find((candidate) => candidate.id === sibling.id)
        ?.inCollection
    ).toBe(false);
  });

  it('persists purchase quantities for shopping list ingredients', async () => {
    await resetInventory();
    await addIngredient(
      'Purchase quantity test ingredient',
      'Dairy',
      'Fridge',
      null,
      [],
      'metric',
      'units',
      12,
      0,
      null
    );
    const ingredientId = (await loadInventory()).ingredients.find(
      ({ name }) => name === 'Purchase quantity test ingredient'
    )?.id;
    if (!ingredientId) {
      throw new Error('Expected the test ingredient to be created.');
    }

    await addMealPlanEntry('2026-08-26', 'ingredient', ingredientId);
    const entry = (await loadInventory()).mealPlanEntries.find(
      ({ itemType }) => itemType === 'ingredient'
    );
    if (!entry) {
      throw new Error('Expected the shopping list entry to be created.');
    }

    await setShoppingListItemQuantity(entry.id, 2, 'cartons');

    expect(
      (await loadInventory()).mealPlanEntries.find(({ id }) => id === entry.id)
    ).toMatchObject({
      purchaseQuantity: 2,
      purchaseUnit: 'cartons',
    });
  });

  it('keeps guest and account records in separate local partitions', async () => {
    await addIngredient(
      'Guest-only ingredient',
      'Other',
      'Pantry',
      null,
      [],
      'metric',
      'g',
      1,
      1,
      null
    );
    const guestSnapshot = await loadInventory();
    expect(await readSyncOutbox()).toEqual([]);
    const accountId = await useUniqueAccount();

    expect(getActiveInventoryPartition()).toEqual({
      kind: 'account',
      accountId,
    });
    expect(await loadInventory()).toEqual({
      ingredients: [],
      tools: [],
      recipes: [],
      recipeBooks: [],
      leftovers: [],
      locations: [],
      mealPlanEntries: [],
      mealPlanCandidates: [],
    });

    await useGuestInventoryPartition();
    expect(await loadInventory()).toEqual(guestSnapshot);
  });

  it('keeps the current partition when account device validation fails', async () => {
    const accountId = await useUniqueAccount();
    await useGuestInventoryPartition();

    await expect(
      useAccountInventoryPartition(accountId, 'different-device')
    ).rejects.toThrow('The account partition belongs to a different device.');

    expect(getActiveInventoryPartition()).toEqual({ kind: 'guest' });
  });

  it('commits account records and ordered outbox mutations atomically', async () => {
    const accountId = await useUniqueAccount();
    await addIngredient(
      'Cocoa',
      'Baking',
      'Pantry',
      null,
      [],
      'metric',
      'g',
      100,
      100,
      null
    );

    const [ingredient] = (await loadInventory()).ingredients;
    const outbox = await readSyncOutbox();
    const metadata = await getSyncMetadata();

    expect(ingredient.name).toBe('Cocoa');
    expect(outbox.map(({ entityType }) => entityType)).toEqual([
      'location',
      'ingredient',
    ]);
    expect(outbox.map(({ clientSequence }) => clientSequence)).toEqual([1, 2]);
    expect(metadata).toMatchObject({
      partitionKey: `account:${accountId}`,
      nextClientSequence: 3,
      pullCursor: null,
    });
  });

  it('imports guest records without changing IDs and makes retries idempotent', async () => {
    const guestSnapshot = await loadInventory();
    const accountId = `account-${crypto.randomUUID()}`;

    await confirmGuestInventoryImport(accountId, 'device-import');
    const importedSnapshot = await loadInventory();
    const firstOutbox = await readSyncOutbox(1_000);
    await confirmGuestInventoryImport(accountId, 'device-import');

    expect(importedSnapshot).toEqual(guestSnapshot);
    expect(firstOutbox).toHaveLength(
      Object.values(guestSnapshot).reduce(
        (total, records) => total + records.length,
        0
      ) +
        guestSnapshot.recipeBooks.filter((book) => book.chapters.length > 0)
          .length
    );
    expect(await readSyncOutbox(1_000)).toEqual(firstOutbox);
    expect(await getSyncMetadata()).toMatchObject({
      importState: 'confirmed',
      nextClientSequence: firstOutbox.length + 1,
    });

    await useGuestInventoryPartition();
    expect(await loadInventory()).toEqual(guestSnapshot);
  });

  it('queues an import so every prefix refers only to records before it', async () => {
    await resetInventory();
    const guestSnapshot = await loadInventory();

    await confirmGuestInventoryImport(
      `account-${crypto.randomUUID()}`,
      'device-import-order'
    );
    const queued = await readSyncOutbox(1_000);
    const sent = new Set<string>();
    const unresolved: string[] = [];
    for (const mutation of queued) {
      for (const reference of referencesOf(mutation)) {
        if (!sent.has(reference)) {
          unresolved.push(
            `${mutation.entityType}:${mutation.entityId} -> ${reference}`
          );
        }
      }
      sent.add(`${mutation.entityType}:${mutation.entityId}`);
    }

    expect(
      guestSnapshot.recipes.some((recipe) => recipe.bookIds.length > 0)
    ).toBe(true);
    expect(unresolved).toEqual([]);
    expect(await loadInventory()).toEqual(guestSnapshot);
  });

  it('imports only the guest records added since an earlier import', async () => {
    await resetInventory();
    const accountId = `account-${crypto.randomUUID()}`;
    await confirmGuestInventoryImport(accountId, 'device-repeat');
    const [starter] = (await loadInventory()).ingredients;
    await setIngredientPresent(starter.id, !starter.present);
    const changedStarter = (await loadInventory()).ingredients.find(
      ({ id }) => id === starter.id
    );
    await addTool(
      'Pickle crock',
      'Containers',
      'Pantry',
      null,
      'metric',
      'L',
      2
    );
    const accountCrock = (await loadInventory()).tools.find(
      ({ name }) => name === 'Pickle crock'
    );
    await useGuestInventoryPartition();
    await addTool(
      'Pickle crock',
      'Containers',
      'Pantry',
      null,
      'metric',
      'L',
      2
    );
    const guestCrock = (await loadInventory()).tools.find(
      ({ name }) => name === 'Pickle crock'
    );
    await saveLeftover({
      name: 'Sauerkraut',
      storage: 'fridge',
      imageUrl: null,
      quantity: 4,
      unit: 'portion',
      containerToolId: guestCrock?.id ?? null,
      cookedOn: '2026-08-01',
      eatBy: '2026-08-15',
      defrostTimeMinutes: null,
    });
    await addIngredient(
      'Juniper berries',
      'Spices',
      'Pantry',
      null,
      [],
      'metric',
      'g',
      20,
      20,
      null
    );
    await useAccountInventoryPartition(accountId, 'device-repeat');
    const queuedBefore = await readSyncOutbox(1_000);
    await useGuestInventoryPartition();

    await confirmGuestInventoryImport(accountId, 'device-repeat');

    const added = (await readSyncOutbox(1_000)).slice(queuedBefore.length);
    expect(
      added.map((mutation) =>
        mutation.operation === 'put'
          ? [mutation.entityType, mutation.payload]
          : mutation
      )
    ).toEqual([
      [
        'ingredient',
        expect.objectContaining({ name: 'Juniper berries' }) as unknown,
      ],
      [
        'leftover',
        expect.objectContaining({
          name: 'Sauerkraut',
          containerToolId: accountCrock?.id,
        }) as unknown,
      ],
    ]);
    const account = await loadInventory();
    expect(account.tools.filter(({ name }) => name === 'Pickle crock')).toEqual(
      [accountCrock]
    );
    expect(changedStarter?.present).toBe(!starter.present);
    expect(account.ingredients.find(({ id }) => id === starter.id)).toEqual(
      changedStarter
    );
    expect(await getSyncMetadata()).toMatchObject({ importState: 'confirmed' });

    await useGuestInventoryPartition();
    await resetInventory();
  });

  it('adds a recipe the account has to a new guest book that lists it', async () => {
    await resetInventory();
    const accountId = `account-${crypto.randomUUID()}`;
    await confirmGuestInventoryImport(accountId, 'device-new-book');
    const [starterRecipe] = (await loadInventory()).recipes;
    const queuedBefore = await readSyncOutbox(1_000);
    await useGuestInventoryPartition();
    const chapters = [
      {
        title: 'Fast favorites',
        recipeIds: [starterRecipe.id],
        pageNumbers: {},
      },
    ];
    const draft = {
      title: 'Weeknight Wins',
      description: 'Favorite recipes for busy weeknights.',
      coverImageUrl: 'https://example.com/weeknight-wins.png',
      category: 'Dinner',
      tags: [],
      chapters,
      publication: null,
    };
    await saveRecipeBook(draft);
    const guestBook = (await loadInventory()).recipeBooks.find(
      ({ title }) => title === 'Weeknight Wins'
    );

    await confirmGuestInventoryImport(accountId, 'device-new-book');

    const added = (await readSyncOutbox(1_000)).slice(queuedBefore.length);
    expect(added.map(({ entityType }) => entityType)).toEqual([
      'recipeBook',
      'recipe',
      'recipeBook',
    ]);
    const account = await loadInventory();
    expect(
      account.recipes.find(({ id }) => id === starterRecipe.id)?.bookIds
    ).toEqual([...starterRecipe.bookIds, guestBook?.id]);
    await expect(
      updateRecipeBook(guestBook?.id ?? '', {
        ...draft,
        chapters: guestBook?.chapters ?? [],
      })
    ).resolves.toBeUndefined();

    await useGuestInventoryPartition();
    await resetInventory();
  });

  it('refuses to import a guest record with the name of a different account record', async () => {
    await resetInventory();
    const accountId = `account-${crypto.randomUUID()}`;
    await confirmGuestInventoryImport(accountId, 'device-conflict');
    const [starter] = (await loadInventory()).ingredients;
    await updateIngredient(starter.id, { ...starter, name: 'Juniper berries' });
    const queuedBefore = await readSyncOutbox(1_000);
    await useGuestInventoryPartition();
    await addIngredient(
      'Juniper berries',
      'Spices',
      'Pantry',
      null,
      [],
      'metric',
      'g',
      20,
      20,
      null
    );

    await expect(
      confirmGuestInventoryImport(accountId, 'device-conflict')
    ).rejects.toThrow('Juniper berries');

    expect(await readSyncOutbox(1_000)).toEqual(queuedBefore);
    await useGuestInventoryPartition();
    await resetInventory();
  });

  it('rolls back the entity write when its outbox write fails', async () => {
    const accountId = await useUniqueAccount();
    await addIngredient(
      'Cocoa',
      'Baking',
      'Pantry',
      null,
      [],
      'metric',
      'g',
      100,
      100,
      null
    );
    const [ingredient] = (await loadInventory()).ingredients;
    const database = await openDB(
      `wintermuted-inventory-account-${encodeURIComponent(accountId)}`
    );
    const metadata = await database.get('syncMetadata', `account:${accountId}`);
    await database.put('syncMetadata', {
      ...metadata,
      nextClientSequence: 1,
    });

    await expect(setIngredientPresent(ingredient.id, false)).rejects.toThrow();
    expect((await loadInventory()).ingredients[0].present).toBe(true);
    expect(await readSyncOutbox()).toHaveLength(2);
    database.close();
  });

  it('keeps availability synchronized with tracked quantity', async () => {
    await useUniqueAccount();
    await addIngredient(
      'Eggs',
      'Dairy',
      'Fridge',
      null,
      [],
      'metric',
      'units',
      12,
      0,
      null
    );
    let [ingredient] = (await loadInventory()).ingredients;
    expect(ingredient.present).toBe(false);

    await setIngredientQuantity(ingredient.id, 'metric', 'units', 12, 6);
    [ingredient] = (await loadInventory()).ingredients;
    expect(ingredient.present).toBe(true);

    await setIngredientPresent(ingredient.id, false);
    [ingredient] = (await loadInventory()).ingredients;
    expect(ingredient.present).toBe(false);
    expect(ingredient.remainingQuantity).toBe(0);

    await setIngredientPresent(ingredient.id, true);
    [ingredient] = (await loadInventory()).ingredients;
    expect(ingredient.present).toBe(true);
    expect(ingredient.remainingQuantity).toBe(12);
  });

  it('retains delete tombstones until the matching mutation is acknowledged', async () => {
    const accountId = await useUniqueAccount();
    const location: KitchenLocation = {
      id: 'location-remote',
      name: 'Cellar',
      normalizedName: 'cellar',
      room: 'Basement',
      source: 'custom',
      createdAt: '2026-08-26T00:00:00.000Z',
      updatedAt: '2026-08-26T00:00:00.000Z',
    };
    const remoteRecord: RemoteRecord<'location'> = {
      entityType: 'location',
      entityId: location.id,
      payload: location,
      deleted: false,
      serverVersion: '1',
      serverUpdatedAt: '2026-08-26T00:00:00.000Z',
      schemaVersion: 1,
    };
    await applyRemoteRecords([remoteRecord], 'cursor-1');
    await deleteLocation(location.id);
    const [deletion] = await readSyncOutbox();
    const database = await openDB(
      `wintermuted-inventory-account-${encodeURIComponent(accountId)}`
    );

    expect(await database.count('syncTombstones')).toBe(1);
    await acknowledgeSyncMutations(
      [
        {
          mutationId: deletion.mutationId,
          entityType: deletion.entityType,
          entityId: deletion.entityId,
          serverVersion: '2',
        },
      ],
      'cursor-2'
    );

    expect(await readSyncOutbox()).toEqual([]);
    expect(await database.count('syncTombstones')).toBe(0);
    expect(await getSyncMetadata()).toMatchObject({ pullCursor: 'cursor-2' });
    database.close();
  });

  it('applies a remote page and advances its cursor together', async () => {
    await useUniqueAccount();
    const location: KitchenLocation = {
      id: 'location-remote-page',
      name: 'Garage',
      normalizedName: 'garage',
      room: 'Garage',
      source: 'custom',
      createdAt: '2026-08-26T00:00:00.000Z',
      updatedAt: '2026-08-26T00:00:00.000Z',
    };

    await applyRemoteRecords(
      [
        {
          entityType: 'location',
          entityId: location.id,
          payload: location,
          deleted: false,
          serverVersion: '5',
          serverUpdatedAt: '2026-08-26T00:00:00.000Z',
          schemaVersion: 1,
        },
      ],
      'cursor-5'
    );
    await setSyncImportState('complete');

    // An older client sends presets as English names, stored as their keys.
    expect((await loadInventory()).locations).toEqual([
      { ...location, room: 'preset:room.garage' },
    ]);
    expect(await readSyncOutbox()).toEqual([]);
    expect(await getSyncMetadata()).toMatchObject({
      pullCursor: 'cursor-5',
      importState: 'complete',
    });
  });

  it('keeps the accepted import ID through later metadata writes', async () => {
    await useUniqueAccount();
    await setSyncImportState('complete', 'import-accepted');

    await setSyncImportState('complete');
    await saveLocation({ name: 'Cellar', room: 'Basement' });
    const [queued] = await readSyncOutbox();
    await acknowledgeSyncMutations(
      [
        {
          mutationId: queued.mutationId,
          entityType: queued.entityType,
          entityId: queued.entityId,
          serverVersion: '1',
        },
      ],
      'cursor-1'
    );
    await applyRemoteRecords([], 'cursor-2');

    expect(await getSyncMetadata()).toMatchObject({
      pullCursor: 'cursor-2',
      acceptedImportId: 'import-accepted',
    });
  });

  it('keeps client sequences unique when a write overlaps the import state', async () => {
    await useUniqueAccount();

    await Promise.all([
      saveLocation({ name: 'Cellar', room: 'Basement' }),
      ...Array.from({ length: 20 }, () =>
        setSyncImportState('complete', 'import-overlap')
      ),
    ]);

    expect(await readSyncOutbox()).toHaveLength(1);
    expect(await getSyncMetadata()).toMatchObject({
      nextClientSequence: 2,
      acceptedImportId: 'import-overlap',
    });
  });

  it('refuses to update a recipe or leftover that was deleted', async () => {
    await useUniqueAccount();
    const recipeDraft: RecipeDraft = {
      title: 'Toast',
      category: 'Breakfast',
      description: '',
      imageUrl: null,
      instructions: ['Toast the bread.'],
      servings: 1,
      prepTimeMinutes: 1,
      cookTimeMinutes: 2,
      estimatedCostPerServing: 1,
      bookIds: [],
      requiredIngredientIds: [],
      optionalIngredientIds: [],
      ingredientQuantities: [],
      requiredToolIds: [],
      tags: [],
    };
    const leftoverDraft: LeftoverDraft = {
      name: 'Soup',
      storage: 'fridge',
      imageUrl: null,
      quantity: 2,
      unit: 'portion',
      containerToolId: null,
      cookedOn: '2026-08-01',
      eatBy: '2026-08-05',
      defrostTimeMinutes: null,
    };
    await saveRecipe(recipeDraft);
    await saveLeftover(leftoverDraft);
    const {
      recipes: [recipe],
      leftovers: [leftover],
    } = await loadInventory();
    await deleteRecipe(recipe.id);
    await deleteLeftover(leftover.id);
    const queued = await readSyncOutbox(1_000);

    await expect(saveRecipe(recipeDraft, recipe.id)).rejects.toMatchObject({
      code: 'recipeNotFound',
    });
    await expect(
      saveLeftover(leftoverDraft, leftover.id)
    ).rejects.toMatchObject({ code: 'leftoverNotFound' });

    expect(await loadInventory()).toMatchObject({ recipes: [], leftovers: [] });
    expect(await readSyncOutbox(1_000)).toEqual(queued);
  });

  it('creates a new location only when the add or update is saved', async () => {
    await useUniqueAccount();
    await addIngredient(
      'Peas',
      'Produce',
      'Pantry',
      null,
      [],
      'metric',
      'g',
      100,
      100,
      null
    );
    await addTool('Skillet', 'Cookware', 'Pantry', null);
    const before = await loadInventory();
    const [ingredient] = before.ingredients;
    const [tool] = before.tools;
    const queued = await readSyncOutbox(1_000);
    const badImageUrl = 'ftp://example.com/image.png';

    await expect(
      addIngredient(
        'Ice cream',
        'Dairy',
        'Freezer',
        null,
        [],
        'metric',
        'mL',
        500,
        500,
        null
      )
    ).rejects.toMatchObject({ code: 'defrostTimeInvalid' });
    await expect(
      addIngredient(
        'Kale',
        'Produce',
        'Crisper drawer',
        badImageUrl,
        [],
        'metric',
        'g',
        200,
        200,
        null
      )
    ).rejects.toMatchObject({ code: 'imageUrlProtocol' });
    await expect(
      updateIngredient(ingredient.id, {
        ...ingredient,
        location: 'Cold room',
        imageUrl: badImageUrl,
      })
    ).rejects.toMatchObject({ code: 'imageUrlProtocol' });
    await expect(
      addTool('Wok', 'Cookware', 'Garage shelf', badImageUrl)
    ).rejects.toMatchObject({ code: 'imageUrlProtocol' });
    await expect(
      updateTool(tool.id, { ...tool, location: 'Shed', imageUrl: badImageUrl })
    ).rejects.toMatchObject({ code: 'imageUrlProtocol' });

    expect(await loadInventory()).toEqual(before);
    expect(await readSyncOutbox(1_000)).toEqual(queued);

    await addIngredient(
      'Kale',
      'Produce',
      'Crisper drawer',
      null,
      [],
      'metric',
      'g',
      200,
      200,
      null
    );
    const added = (await readSyncOutbox(1_000)).slice(queued.length);
    expect(added.map(({ entityType }) => entityType)).toEqual([
      'location',
      'ingredient',
    ]);
    expect((await loadInventory()).locations).toContainEqual(
      expect.objectContaining({ name: 'Crisper drawer' })
    );
  });
});

describe('starter catalog leftover repair', () => {
  it('keeps the date and container repairs and backfills the image below version 12', async () => {
    await reopenGuestWithStoredLeftovers(11, [legacyLeftover]);

    const leftover = (await loadInventory()).leftovers.find(
      ({ id }) => id === legacyLeftover.id
    );

    expect(leftover).toEqual({
      ...legacyLeftover,
      imageUrl: null,
      containerToolId: null,
      cookedOn: '2026-08-01',
      eatBy: '2026-10-30',
      defrostTimeMinutes: null,
    });
  });

  it('backfills the image at version 12', async () => {
    const complete = {
      ...legacyLeftover,
      containerToolId: null,
      cookedOn: '2026-08-01',
      eatBy: '2026-10-30',
      defrostTimeMinutes: 480,
    };
    await reopenGuestWithStoredLeftovers(12, [complete]);

    const leftover = (await loadInventory()).leftovers.find(
      ({ id }) => id === legacyLeftover.id
    );

    expect(leftover?.imageUrl).toBeNull();
    expect(leftover).toEqual({ ...complete, imageUrl: null });
  });

  it('repairs leftovers once at the current version and keeps complete ones', async () => {
    const complete = {
      ...legacyLeftover,
      id: 'leftover-complete',
      imageUrl: 'https://example.test/chili.jpg',
      containerToolId: null,
      cookedOn: '2026-08-02',
      eatBy: '2026-08-06',
      defrostTimeMinutes: null,
    };
    await reopenGuestWithStoredLeftovers(37, [legacyLeftover, complete]);

    const leftovers = (await loadInventory()).leftovers;
    const database = await openDB('wintermuted-inventory');
    const repairVersion = await database.get(
      'metadata',
      'leftover-repair-version'
    );
    database.close();

    expect(leftovers.find(({ id }) => id === legacyLeftover.id)).toMatchObject({
      imageUrl: null,
      cookedOn: '2026-08-01',
      eatBy: '2026-10-30',
    });
    expect(leftovers.find(({ id }) => id === complete.id)).toEqual(complete);
    expect(repairVersion).toEqual({
      key: 'leftover-repair-version',
      value: '1',
    });
  });
});

describe('inventory backup', () => {
  afterEach(async () => {
    await useGuestInventoryPartition();
  });

  /** Starts a fresh guest inventory with a record of each kind the user adds. */
  async function addUserRecords(): Promise<void> {
    await resetInventory();
    await addIngredient(
      'Runner beans',
      'Beans I grew',
      'Garden shed',
      null,
      ['saved'],
      'metric',
      'g',
      400,
      250,
      null
    );
    await saveLocation({ name: 'Cellar', room: 'Basement' });
    await addTool('Bean pot', 'Cookware', 'Garden shed', null);
    await addTool('Bean tub', 'Containers', 'Cellar', null, 'metric', 'L', 2);
    const added = await loadInventory();
    const beans = added.ingredients.find(({ name }) => name === 'Runner beans');
    const pot = added.tools.find(({ name }) => name === 'Bean pot');
    const tub = added.tools.find(({ name }) => name === 'Bean tub');
    await saveRecipe({
      title: 'Runner bean stew',
      category: 'Dinner',
      description: 'From the garden.',
      imageUrl: null,
      instructions: ['Simmer the beans.'],
      servings: 2,
      prepTimeMinutes: 10,
      cookTimeMinutes: 40,
      estimatedCostPerServing: 2,
      bookIds: [],
      requiredIngredientIds: [beans?.id ?? ''],
      optionalIngredientIds: [],
      ingredientQuantities: [
        {
          ingredientId: beans?.id ?? '',
          quantity: 200,
          unit: 'g',
          estimatedCost: 1,
        },
      ],
      requiredToolIds: [pot?.id ?? ''],
      tags: ['garden'],
    });
    await saveLeftover({
      name: 'Bean stew',
      storage: 'fridge',
      imageUrl: null,
      quantity: 2,
      unit: 'portion',
      containerToolId: tub?.id ?? null,
      cookedOn: '2027-01-02',
      eatBy: '2027-01-05',
      defrostTimeMinutes: null,
    });
    const { recipes, leftovers } = await loadInventory();
    const stew = recipes.find(({ title }) => title === 'Runner bean stew');
    const leftover = leftovers.find(({ name }) => name === 'Bean stew');
    await addMealPlanEntry('2027-01-04', 'recipe', stew?.id ?? '', 'dinner');
    await addMealPlanCandidate('leftover', leftover?.id ?? '');
  }

  /** Returns the error `read` threw, or `undefined` if it didn't throw. */
  function refusalOf(read: () => unknown): unknown {
    try {
      read();
    } catch (error) {
      return error;
    }
    return undefined;
  }

  it('restores the same data after the browser storage is cleared', async () => {
    await addUserRecords();
    const before = await loadInventory();
    const backup = await exportInventoryBackup();
    const file = JSON.stringify(backup);

    expect(backup).toMatchObject({ app: 'inventory', schemaVersion: 1 });
    expect(new Date(backup.exportedAt).toISOString()).toBe(backup.exportedAt);
    expect(Object.keys(backup.data).sort()).toEqual([
      'ingredients',
      'leftovers',
      'locations',
      'mealPlanCandidates',
      'mealPlanEntries',
      'metadata',
      'recipeBooks',
      'recipes',
      'tools',
    ]);

    // Switching to an account closes the guest database, so it can be deleted.
    await useUniqueAccount();
    await deleteDB('wintermuted-inventory');
    await useGuestInventoryPartition();
    expect(await loadInventory()).not.toEqual(before);

    await restoreInventoryBackup(readInventoryBackup(file));

    expect(await loadInventory()).toEqual(before);
    expect((await exportInventoryBackup()).data).toEqual(backup.data);
  });

  it('backs up and restores the guest inventory while an account is active', async () => {
    await addUserRecords();
    const guest = await loadInventory();
    const backup = await exportInventoryBackup();
    await useUniqueAccount();
    await addTool('Account pan', 'Cookware', 'Pantry', null);

    const fromAccount = await exportInventoryBackup();
    expect(getActiveInventoryPartition()).toEqual({ kind: 'guest' });
    expect(fromAccount.data).toEqual(backup.data);

    await resetInventory();
    await useUniqueAccount();
    await restoreInventoryBackup(backup);
    expect(getActiveInventoryPartition()).toEqual({ kind: 'guest' });
    expect(await loadInventory()).toEqual(guest);
  });

  it('refuses a malformed file, another app’s file and a newer format without changing anything', async () => {
    await addUserRecords();
    const before = await loadInventory();
    const backup = await exportInventoryBackup();
    const [ingredient, other] = backup.data.ingredients;
    const [leftover] = backup.data.leftovers;
    const [entry] = backup.data.mealPlanEntries;
    const [candidate] = backup.data.mealPlanCandidates;
    const recipe = backup.data.recipes.find(
      ({ title }) => title === 'Runner bean stew'
    );
    const withData = (data: Record<string, unknown>) =>
      JSON.stringify({ ...backup, data: { ...backup.data, ...data } });
    const cases: Array<[string, string]> = [
      ['not a backup', 'malformed'],
      ['[]', 'malformed'],
      [JSON.stringify({ ...backup, app: 7 }), 'malformed'],
      [JSON.stringify({ ...backup, schemaVersion: '1' }), 'malformed'],
      [JSON.stringify({ ...backup, exportedAt: 'yesterday' }), 'malformed'],
      [JSON.stringify({ ...backup, data: [] }), 'malformed'],
      [JSON.stringify({ ...backup, app: 'sub-killer' }), 'otherApp'],
      [JSON.stringify({ ...backup, schemaVersion: 2 }), 'newerSchema'],
      [withData({ tools: undefined }), 'invalidRecords'],
      [
        withData({ ingredients: [{ ...ingredient, name: 7 }] }),
        'invalidRecords',
      ],
      [withData({ ingredients: [ingredient, ingredient] }), 'invalidRecords'],
      // The leftovers and meal plan pages format these dates, which throws
      // for a date that isn't real.
      [
        withData({ leftovers: [{ ...leftover, cookedOn: 'not-a-date' }] }),
        'invalidRecords',
      ],
      [
        withData({ leftovers: [{ ...leftover, eatBy: '2027-02-30' }] }),
        'invalidRecords',
      ],
      [
        withData({ mealPlanEntries: [{ ...entry, date: '01/04/2027' }] }),
        'invalidRecords',
      ],
      // Each reference must belong to a record in the backup.
      [
        withData({ mealPlanEntries: [{ ...entry, itemId: 'recipe-gone' }] }),
        'invalidRecords',
      ],
      [
        withData({
          mealPlanCandidates: [{ ...candidate, itemId: 'leftover-gone' }],
        }),
        'invalidRecords',
      ],
      [
        withData({
          recipes: backup.data.recipes.map((record) =>
            record.id === recipe?.id
              ? { ...record, requiredToolIds: ['tool-gone'] }
              : record
          ),
        }),
        'invalidRecords',
      ],
      [
        withData({
          leftovers: [{ ...leftover, containerToolId: 'tool-gone' }],
        }),
        'invalidRecords',
      ],
      [
        withData({
          ingredients: [
            ingredient,
            { ...other, normalizedName: ingredient.normalizedName },
          ],
        }),
        'invalidRecords',
      ],
      [
        withData({
          metadata: backup.data.metadata.filter(
            ({ key }) => key !== 'starter-catalog-version'
          ),
        }),
        'invalidRecords',
      ],
      // Too large to convert to a number exactly, so the seeder would refuse
      // it after the restore had replaced everything.
      ...['starter-catalog-version', 'leftover-repair-version'].map(
        (versionKey): [string, string] => [
          withData({
            metadata: [
              ...backup.data.metadata.filter(({ key }) => key !== versionKey),
              { key: versionKey, value: '9'.repeat(309) },
            ],
          }),
          'invalidRecords',
        ]
      ),
    ];

    const refusals = cases.map(([text]) =>
      refusalOf(() => readInventoryBackup(text))
    );
    expect(
      refusals.every((error) => error instanceof InventoryBackupError)
    ).toBe(true);
    expect(
      refusals.map((error) => (error as InventoryBackupError).problem)
    ).toEqual(cases.map(([, problem]) => problem));
    expect(refusals[6]).toMatchObject({ app: 'sub-killer' });
    for (const [text] of cases.slice(1)) {
      await expect(
        restoreInventoryBackup(JSON.parse(text))
      ).rejects.toBeInstanceOf(InventoryBackupError);
    }

    expect(await loadInventory()).toEqual(before);
    expect((await exportInventoryBackup()).data).toEqual(backup.data);
  });

  it('keeps the starter catalog where the backup left it and stores English presets as keys', async () => {
    await addUserRecords();
    const backup = await exportInventoryBackup();
    const used = new Set([
      ...backup.data.recipes.flatMap(({ requiredToolIds }) => requiredToolIds),
      ...backup.data.leftovers.map(({ containerToolId }) => containerToolId),
    ]);
    const starter = backup.data.tools.find(
      ({ id, source }) => source === 'starter' && !used.has(id)
    );
    expect(starter).toBeDefined();
    const beans = backup.data.ingredients.find(
      ({ name }) => name === 'Runner beans'
    );
    const tools = backup.data.tools.filter(({ id }) => id !== starter?.id);
    const ingredients = backup.data.ingredients.map((record) =>
      record.id === beans?.id ? { ...record, location: 'Pantry' } : record
    );
    const names = async () =>
      (await loadInventory()).tools.map(({ name }) => name);

    const restored = readInventoryBackup(
      JSON.stringify({
        ...backup,
        data: { ...backup.data, ingredients, tools },
      })
    );
    expect(
      restored.data.ingredients.find(({ id }) => id === beans?.id)
    ).toMatchObject({
      category: 'Beans I grew',
      location: 'preset:location.pantry',
    });
    await restoreInventoryBackup(restored);
    expect(await names()).not.toContain(starter?.name);

    await restoreInventoryBackup({
      ...restored,
      data: {
        ...restored.data,
        metadata: restored.data.metadata.map((setting) =>
          setting.key === 'starter-catalog-version'
            ? { ...setting, value: '36' }
            : setting
        ),
      },
    });
    expect(await names()).toContain(starter?.name);
  });
});
