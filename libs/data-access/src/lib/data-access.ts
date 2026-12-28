import {
  CookingTool,
  Ingredient,
  InventorySnapshot,
  IngredientUpdateDraft,
  InventoryError,
  KitchenLocation,
  KitchenLocationDraft,
  Leftover,
  LeftoverDraft,
  MealPlanCandidate,
  MealPlanEntry,
  MealTime,
  MeasurementSystem,
  Recipe,
  RecipeBook,
  RecipeBookDraft,
  RecipeDraft,
  PresetField,
  ToolUpdateDraft,
  canonicalPresetValue,
  createId,
  isContainerCategory,
  isFreezerLocation,
  normalizeName,
  planGuestImport,
  presetValue,
  sortByName,
  storageLocation,
  validateRecipeBookDraft,
  validateRecipeDraft,
} from '@inventory/domain';
import {
  CURRENT_SYNC_SCHEMA_VERSION,
  LocalMutation,
  MutationAcknowledgement,
  RemoteRecord,
  SyncEntityPayloadMap,
  SyncEntityType,
  validateRemoteRecord,
  validateSyncEntityPayload,
} from '@inventory/sync-contracts';
import {
  DBSchema,
  IDBPDatabase,
  IDBPObjectStore,
  IDBPTransaction,
  StoreNames,
  openDB,
} from 'idb';

/**
 * The inventory that repository operations read and write.
 *
 * - `guest`: the signed-out inventory, seeded with the starter catalog.
 * - `account`: one account's inventory, whose writes are queued for sync.
 *
 * Each partition is stored in its own IndexedDB database.
 */
export type InventoryPartition =
  | { kind: 'guest' }
  | { kind: 'account'; accountId: string };

/**
 * How far importing the guest inventory into an account has progressed.
 *
 * - `not-started`: no import has been attempted.
 * - `previewing`: an import preview is being reviewed.
 * - `confirmed`: the guest records are queued in the account's sync outbox.
 * - `complete`: the API accepted an import, named by
 *   {@link SyncMetadata.acceptedImportId}. Imported records still queued are
 *   sent by ordinary pushes.
 */
export type SyncImportState =
  | 'not-started'
  | 'previewing'
  | 'confirmed'
  | 'complete';

/** The sync state of an account partition, stored in IndexedDB. */
export interface SyncMetadata {
  /** The partition the state belongs to, such as `account:<accountId>`. */
  partitionKey: string;
  /** The ID of the device that owns the partition and its queued mutations. */
  deviceId: string;
  /** The cursor to resume pulling remote records from, or `null` if none. */
  pullCursor: string | null;
  /** The client sequence number for the next queued mutation, from `1`. */
  nextClientSequence: number;
  /** How far importing the guest inventory into the account has progressed. */
  importState: SyncImportState;
  /**
   * The ID of the last import the API accepted. Missing until an import is
   * accepted.
   */
  acceptedImportId?: string;
  /** The sync schema version the partition was initialized with. */
  schemaVersion: number;
}

/**
 * A record of a local delete that the server has not acknowledged yet.
 *
 * It is removed when the delete is acknowledged, or when the entity is written
 * again locally or by a remote record.
 */
export interface SyncTombstone {
  /** The store key, in the form `<entityType>:<entityId>`. */
  key: string;
  /** The kind of entity that was deleted. */
  entityType: SyncEntityType;
  /** The stable ID of the deleted entity. */
  entityId: string;
  /** The ID of the queued delete mutation. */
  mutationId: string;
  /** When the entity was deleted, as an ISO 8601 timestamp. */
  deletedAt: string;
}

/**
 * The IndexedDB schema: one object store per record type, plus stores for
 * metadata and sync state.
 *
 * Schema versions, applied in order by {@link getDatabase}:
 *
 * - `1`: adds the `ingredients`, `tools`, `recipes` and `metadata` stores.
 * - `2`: adds the `leftovers` store.
 * - `3`: adds the `locations` store.
 * - `4`: adds the `mealPlanEntries` store.
 * - `5`: adds the `recipeBooks` store.
 * - `6`: sets `mealTime` to `dinner` on planned meals that lack one.
 * - `7`: adds the `mealPlanCandidates` store.
 * - `8`: backfills `portionQuantity` on planned and candidate leftovers.
 * - `9`: adds the `syncOutbox`, `syncTombstones` and `syncMetadata` stores.
 * - `10`: backfills the purchase quantity and unit on shopping list items.
 * - `11`: backfills `inCollection` on recipes.
 * - `12`: stores preset categories, rooms and location names as keys, such as
 *   `preset:location.fridge`, instead of English names.
 */
interface InventoryDatabase extends DBSchema {
  /** Ingredients, unique by normalized name. */
  ingredients: {
    key: string;
    value: Ingredient;
    indexes: { 'by-normalized-name': string };
  };
  /** Cooking tools, unique by normalized name. */
  tools: {
    key: string;
    value: CookingTool;
    indexes: { 'by-normalized-name': string };
  };
  /** Recipes, indexed by when they were last updated. */
  recipes: {
    key: string;
    value: Recipe;
    indexes: { 'by-updated-at': string };
  };
  /** Recipe books, unique by normalized title. */
  recipeBooks: {
    key: string;
    value: RecipeBook;
    indexes: { 'by-normalized-title': string };
  };
  /** Leftovers, indexed by when they were last updated. */
  leftovers: {
    key: string;
    value: Leftover;
    indexes: { 'by-updated-at': string };
  };
  /** Kitchen locations, unique by normalized name. */
  locations: {
    key: string;
    value: KitchenLocation;
    indexes: { 'by-normalized-name': string };
  };
  /** Planned meals and shopping list items, indexed by date. */
  mealPlanEntries: {
    key: string;
    value: MealPlanEntry;
    indexes: { 'by-date': string };
  };
  /** Recipes and leftovers waiting to be scheduled in the meal plan. */
  mealPlanCandidates: {
    key: string;
    value: MealPlanCandidate;
  };
  /** Key-value settings, such as the seeded starter catalog version. */
  metadata: {
    key: string;
    value: { key: string; value: string };
  };
  /** Local mutations waiting to be pushed, unique by client sequence. */
  syncOutbox: {
    key: string;
    value: LocalMutation & { queuedAt: string };
    indexes: { 'by-client-sequence': number };
  };
  /** The sync state of each account partition, keyed by partition key. */
  syncMetadata: {
    key: string;
    value: SyncMetadata;
  };
  /** Unacknowledged local deletes, unique by entity type and ID. */
  syncTombstones: {
    key: string;
    value: SyncTombstone;
    indexes: { 'by-entity': [SyncEntityType, string] };
  };
}

const DATABASE_NAME = 'wintermuted-inventory';
const DATABASE_VERSION = 12;
const STARTER_CATALOG_VERSION = 37;
const LEFTOVER_REPAIR_VERSION = 1;
let databasePromise: Promise<IDBPDatabase<InventoryDatabase>> | undefined;
let activePartition: InventoryPartition = { kind: 'guest' };

const synchronizedStoreNames = [
  'ingredients',
  'tools',
  'recipes',
  'recipeBooks',
  'leftovers',
  'locations',
  'mealPlanEntries',
  'mealPlanCandidates',
] as const;

const syncTransactionStoreNames = [
  ...synchronizedStoreNames,
  'syncOutbox',
  'syncMetadata',
  'syncTombstones',
] as const;

/** The name of an IndexedDB object store that sync transactions write. */
type SyncTransactionStoreName = (typeof syncTransactionStoreNames)[number];
/** A read-write transaction over the record stores and the sync stores. */
type SyncTransaction = IDBPTransaction<
  InventoryDatabase,
  ArrayLike<SyncTransactionStoreName>,
  'readwrite'
>;

/**
 * A local write to apply to one record: a `put` with the full record, or a
 * `delete` with a `null` payload.
 *
 * In an account partition it is also queued as a {@link LocalMutation}.
 */
type PendingLocalMutation = {
  [K in SyncEntityType]:
    | {
        entityType: K;
        entityId: string;
        operation: 'put';
        payload: SyncEntityPayloadMap[K];
      }
    | {
        entityType: K;
        entityId: string;
        operation: 'delete';
        payload: null;
      };
}[SyncEntityType];

/**
 * Returns a cropped 800 by 600 pixel preview URL for an Unsplash photo.
 *
 * @param photoPath - The photo's path on Unsplash, such as `photo-123`. Paths
 *   starting with `premium_` are served from `plus.unsplash.com`.
 */
function unsplashPreviewImage(photoPath: string): string {
  const host = photoPath.startsWith('premium_')
    ? 'plus.unsplash.com'
    : 'images.unsplash.com';
  return `https://${host}/${photoPath}?auto=format&fit=crop&w=800&h=600&q=80`;
}

const supersededStarterImageUrls = new Set([
  unsplashPreviewImage('premium_photo-1726862874540-531140b04f62'),
  unsplashPreviewImage('photo-1587735243615-c03f25aaff15'),
]);

/**
 * The ingredients in the starter catalog. Default previews use freely
 * licensed images hosted by Wikimedia Commons and Unsplash.
 */
const starterIngredients: Array<
  Pick<Ingredient, 'name' | 'category' | 'imageUrl'>
> = [
  {
    name: 'Butter',
    category: 'Dairy',
    imageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Butter_and_Knive.jpg?width=800',
  },
  {
    name: 'Eggs',
    category: 'Dairy',
    imageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Egg-3506222_1920.jpg?width=800',
  },
  {
    name: 'Flour',
    category: 'Baking',
    imageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Wheat_flour_01.jpg?width=800',
  },
  {
    name: 'Garlic',
    category: 'Produce',
    imageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Garlic_%28Allium_sativum%29.jpg?width=800',
  },
  {
    name: 'Milk',
    category: 'Dairy',
    imageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Glass_of_milk_on_tablecloth.jpg?width=800',
  },
  {
    name: 'Bell pepper',
    category: 'Produce',
    imageUrl: unsplashPreviewImage('premium_photo-1724849347630-a7d35a7fb08a'),
  },
  {
    name: 'Beef broth',
    category: 'Pantry',
    imageUrl: unsplashPreviewImage('premium_photo-1723676421151-6581c33afc55'),
  },
  {
    name: 'Beef chuck',
    category: 'Protein',
    imageUrl: unsplashPreviewImage('premium_photo-1726138640100-37e644d59628'),
  },
  {
    name: 'Black beans',
    category: 'Pantry',
    imageUrl: unsplashPreviewImage('premium_photo-1671130295242-582789bd9861'),
  },
  {
    name: 'Carrots',
    category: 'Produce',
    imageUrl: unsplashPreviewImage('premium_photo-1724849305142-498abc1f7b89'),
  },
  {
    name: 'Chicken breast',
    category: 'Protein',
    imageUrl: unsplashPreviewImage('photo-1604503468506-a8da13d82791'),
  },
  {
    name: 'Cilantro',
    category: 'Produce',
    imageUrl: unsplashPreviewImage('premium_photo-1674666544747-c6b7a4f07ef3'),
  },
  {
    name: 'Corn tortillas',
    category: 'Pantry',
    imageUrl: unsplashPreviewImage('premium_photo-1678051141689-1f7a7861b3b4'),
  },
  {
    name: 'Dried chiles',
    category: 'Spices',
    imageUrl: unsplashPreviewImage('premium_photo-1675864033932-058885f9bfc2'),
  },
  {
    name: 'Frozen peas',
    category: 'Frozen',
    imageUrl: unsplashPreviewImage('premium_photo-1663844169236-ff32474d1dc8'),
  },
  {
    name: 'Lime',
    category: 'Produce',
    imageUrl: unsplashPreviewImage('premium_photo-1675237625086-995637f2b112'),
  },
  {
    name: 'Peanuts',
    category: 'Pantry',
    imageUrl: unsplashPreviewImage('premium_photo-1726072356924-e29e8999df09'),
  },
  {
    name: 'Pork shoulder',
    category: 'Protein',
    imageUrl: unsplashPreviewImage('photo-1544025162-d76694265947'),
  },
  {
    name: 'Rice vinegar',
    category: 'Pantry',
    imageUrl: unsplashPreviewImage('premium_photo-1705404738215-3428300767a2'),
  },
  {
    name: 'Sesame oil',
    category: 'Pantry',
    imageUrl: unsplashPreviewImage('premium_photo-1706800175527-cfb4ef0a8685'),
  },
  {
    name: 'Soy sauce',
    category: 'Pantry',
    imageUrl: unsplashPreviewImage('premium_photo-1723874570807-570c56b41e4e'),
  },
  {
    name: 'Yeast',
    category: 'Baking',
    imageUrl: unsplashPreviewImage('premium_photo-1671377660174-e43996bfdf03'),
  },
  {
    name: 'Olive oil',
    category: 'Pantry',
    imageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Bottle_of_olive_oil.jpg?width=800',
  },
  {
    name: 'Onion',
    category: 'Produce',
    imageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Onion_spy.jpg?width=800',
  },
  {
    name: 'Pepper',
    category: 'Spices',
    imageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Tellicherry_Black_Peppercorns.jpg?width=800',
  },
  {
    name: 'Rice',
    category: 'Pantry',
    imageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Rice_In_A_Bowl.jpg?width=800',
  },
  {
    name: 'Salt',
    category: 'Spices',
    imageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Salt-crystals.jpg?width=800',
  },
  {
    name: 'Sugar',
    category: 'Baking',
    imageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Sugar-485057.jpg?width=800',
  },
];

const starterKitchenIngredientNames = new Set(
  [
    'Butter',
    'Eggs',
    'Flour',
    'Garlic',
    'Olive oil',
    'Onion',
    'Pepper',
    'Rice',
    'Salt',
    'Sugar',
  ].map(normalizeName)
);

/**
 * Returns the default location for an ingredient category as stored: the
 * Freezer, Fridge or Pantry preset. The starter categories Frozen
 * and Protein are English starter data, not presets.
 */
function defaultIngredientLocation(category: string): string {
  if (category === 'Frozen') {
    return presetValue('location', 'freezer');
  }
  return category === presetValue('ingredientCategory', 'dairy') ||
    category === presetValue('ingredientCategory', 'produce') ||
    category === 'Protein'
    ? presetValue('location', 'fridge')
    : presetValue('location', 'pantry');
}

/**
 * Returns the default location for a tool category as stored: the
 * Counter, Drawer or Cabinet preset.
 */
function defaultToolLocation(category: string): string {
  if (category === presetValue('toolCategory', 'appliances')) {
    return presetValue('location', 'counter');
  }
  if (category === presetValue('toolCategory', 'utensils')) {
    return presetValue('location', 'drawer');
  }
  return presetValue('location', 'cabinet');
}

/**
 * Returns the category to store for a category from a form or the starter
 * catalog: the Other preset when it is blank, and the preset's key when it
 * is a preset's English name. See {@link canonicalPresetValue}.
 */
function storedCategory(
  field: 'ingredientCategory' | 'toolCategory' | 'recipeCategory',
  category: string
): string {
  const trimmed = category.trim();
  return trimmed
    ? canonicalPresetValue(field, trimmed)
    : presetValue(field, 'other');
}

/**
 * The fields of each kind of record that can hold a preset, with the preset
 * field each one takes its values from.
 */
const presetFieldsByEntity: Partial<
  Record<SyncEntityType, Readonly<Record<string, PresetField>>>
> = {
  ingredient: { category: 'ingredientCategory', location: 'location' },
  tool: { category: 'toolCategory', location: 'location' },
  recipe: { category: 'recipeCategory' },
  location: { name: 'location', room: 'room' },
};

/**
 * Returns a record whose preset fields hold keys, such as
 * `preset:location.fridge`, instead of the English names that records saved
 * before database version 12, and changes from older clients, hold. See
 * {@link canonicalPresetValue}. Text the user typed, and fields an old record
 * doesn't have yet, are kept. A location's normalized name follows its name.
 *
 * @param entityType - The kind of record.
 * @param record - The record as stored or received.
 * @returns A copy with keys, or `record` itself when nothing changes.
 */
function withPresetKeys<T>(entityType: SyncEntityType, record: T): T {
  const fields = presetFieldsByEntity[entityType];
  if (!fields) {
    return record;
  }
  const values = record as Record<string, unknown>;
  let updated: Record<string, unknown> | undefined;
  for (const [property, field] of Object.entries(fields)) {
    const value = values[property];
    if (typeof value !== 'string') {
      continue;
    }
    const key = canonicalPresetValue(field, value);
    if (key !== value) {
      updated ??= { ...values };
      updated[property] = key;
    }
  }
  if (
    updated &&
    entityType === 'location' &&
    typeof updated['name'] === 'string'
  ) {
    updated['normalizedName'] = normalizeName(updated['name']);
  }
  return (updated ?? record) as T;
}

const starterTools: Array<Pick<CookingTool, 'name' | 'category'>> = [
  { name: "Chef's knife", category: 'Preparation' },
  { name: 'Cutting board', category: 'Preparation' },
  { name: 'Dutch oven', category: 'Cookware' },
  { name: 'Frying pan', category: 'Cookware' },
  { name: 'Mixing bowl', category: 'Preparation' },
  { name: 'Oven', category: 'Appliances' },
  { name: 'Saucepan', category: 'Cookware' },
  { name: 'Slow cooker', category: 'Appliances' },
  { name: 'Spatula', category: 'Utensils' },
  { name: 'Whisk', category: 'Utensils' },
  { name: 'Wok', category: 'Cookware' },
  { name: 'Food storage container', category: 'Containers' },
];
const starterLocationNames = (
  ['cabinet', 'counter', 'drawer', 'freezer', 'fridge', 'pantry'] as const
).map((id) => presetValue('location', id));

const starterLeftovers: Array<
  Pick<Leftover, 'id' | 'name' | 'storage' | 'quantity' | 'unit'>
> = [
  {
    id: 'leftover-starter-garlic-butter-rice',
    name: 'Garlic Butter Rice',
    storage: 'fridge',
    quantity: 2,
    unit: 'servings',
  },
  {
    id: 'leftover-starter-vegetable-soup',
    name: 'Vegetable Soup',
    storage: 'freezer',
    quantity: 3,
    unit: 'servings',
  },
  {
    id: 'leftover-starter-butter-cookies',
    name: 'Easy Butter Cookies',
    storage: 'freezer',
    quantity: 6,
    unit: 'portions',
  },
];

/**
 * A recipe in the starter catalog. Ingredients and tools are referred to by
 * name and resolved to the IDs of the seeded records when it is seeded.
 */
interface StarterRecipe {
  /** The stable recipe ID, kept when the recipe is seeded. */
  id: Recipe['id'];
  /** The recipe title. */
  title: string;
  /** The recipe category, such as `Side dish`. */
  category: string;
  /** A short description of the dish. */
  description: string;
  /** The preview image URL. When left out, the recipe has no image. */
  imageUrl?: string;
  /** The cooking steps, in order. */
  instructions: string[];
  /** The number of servings the recipe makes. */
  servings: number;
  /** The preparation time, in minutes. */
  prepTimeMinutes: number;
  /** The cooking time, in minutes. */
  cookTimeMinutes: number;
  /**
   * The estimated cost of one serving. Seeding splits the recipe's total cost
   * evenly across its ingredient quantities.
   */
  estimatedCostPerServing: number;
  /** The names of the ingredients the recipe can't be made without. */
  requiredIngredients: string[];
  /** The names of ingredients that don't block the recipe. */
  optionalIngredients: string[];
  /** The amount of each ingredient, by ingredient name. */
  ingredientQuantities: Array<{
    ingredient: string;
    quantity: number;
    unit: string;
  }>;
  /** The names of the tools the recipe needs. */
  requiredTools: string[];
  /** The recipe tags. */
  tags: string[];
}

const starterRecipes: StarterRecipe[] = [
  {
    id: 'recipe-starter-garlic-butter-rice',
    title: 'Garlic Butter Rice',
    category: 'Side dish',
    description: 'Savory rice cooked with garlic and finished with butter.',
    imageUrl: unsplashPreviewImage('premium_photo-1675814316651-3ce3c6409922'),
    instructions: [
      'Melt half the butter in a saucepan over medium heat.',
      'Cook the minced garlic until fragrant, about 30 seconds.',
      'Stir in the rice, salt, and water according to the rice package directions.',
      'Cover and cook until the rice is tender, then fluff with the remaining butter.',
    ],
    servings: 4,
    prepTimeMinutes: 10,
    cookTimeMinutes: 30,
    estimatedCostPerServing: 1.25,
    requiredIngredients: ['Butter', 'Garlic', 'Rice', 'Salt'],
    optionalIngredients: ['Onion', 'Pepper'],
    ingredientQuantities: [
      { ingredient: 'Butter', quantity: 2, unit: 'tbsp' },
      { ingredient: 'Garlic', quantity: 2, unit: 'cloves' },
      { ingredient: 'Rice', quantity: 1, unit: 'cup' },
      { ingredient: 'Salt', quantity: 0.5, unit: 'tsp' },
      { ingredient: 'Onion', quantity: 0.5, unit: 'item' },
      { ingredient: 'Pepper', quantity: 0.25, unit: 'tsp' },
    ],
    requiredTools: ["Chef's knife", 'Cutting board', 'Saucepan'],
    tags: ['quick', 'side'],
  },
  {
    id: 'recipe-starter-fried-eggs',
    title: 'Butter-Fried Eggs',
    category: 'Breakfast',
    description: 'Simple fried eggs with crisp edges and buttery flavor.',
    imageUrl: unsplashPreviewImage('premium_photo-1676106621595-74d78ff8b184'),
    instructions: [
      'Melt the butter in a frying pan over medium heat.',
      'Crack in the eggs and cook until the whites are set.',
      'Season to taste and serve immediately.',
    ],
    servings: 1,
    prepTimeMinutes: 5,
    cookTimeMinutes: 10,
    estimatedCostPerServing: 1.75,
    requiredIngredients: ['Butter', 'Eggs'],
    optionalIngredients: ['Pepper', 'Salt'],
    ingredientQuantities: [
      { ingredient: 'Butter', quantity: 1, unit: 'tbsp' },
      { ingredient: 'Eggs', quantity: 2, unit: 'items' },
      { ingredient: 'Pepper', quantity: 0.25, unit: 'tsp' },
      { ingredient: 'Salt', quantity: 0.25, unit: 'tsp' },
    ],
    requiredTools: ['Frying pan', 'Spatula'],
    tags: ['breakfast', 'quick'],
  },
  {
    id: 'recipe-starter-butter-cookies',
    title: 'Easy Butter Cookies',
    category: 'Dessert',
    description: 'Tender pantry cookies made from butter, flour, and sugar.',
    imageUrl: unsplashPreviewImage('premium_photo-1677661619416-1b07fe8348a5'),
    instructions: [
      'Heat the oven to 350°F.',
      'Cream the butter and sugar in a mixing bowl.',
      'Mix in the flour until a soft dough forms.',
      'Shape into small rounds and bake until the edges are lightly golden, 10 to 12 minutes.',
    ],
    servings: 8,
    prepTimeMinutes: 15,
    cookTimeMinutes: 25,
    estimatedCostPerServing: 0.9,
    requiredIngredients: ['Butter', 'Flour', 'Sugar'],
    optionalIngredients: ['Salt'],
    ingredientQuantities: [
      { ingredient: 'Butter', quantity: 1, unit: 'cup' },
      { ingredient: 'Flour', quantity: 2, unit: 'cups' },
      { ingredient: 'Sugar', quantity: 0.75, unit: 'cup' },
      { ingredient: 'Salt', quantity: 0.25, unit: 'tsp' },
    ],
    requiredTools: ['Mixing bowl', 'Oven'],
    tags: ['baking', 'dessert'],
  },
  {
    id: 'recipe-starter-pantry-pancakes',
    title: 'Pantry Pancakes',
    category: 'Brunch',
    description:
      'Simple pancakes that exercise both ingredient and tool readiness.',
    imageUrl: unsplashPreviewImage('premium_photo-1663854478296-dd00b6257021'),
    instructions: [
      'Whisk the flour, eggs, sugar, salt, and water in a mixing bowl.',
      'Heat a frying pan over medium heat.',
      'Cook each pancake until bubbles form, then flip and finish the second side.',
    ],
    servings: 4,
    prepTimeMinutes: 10,
    cookTimeMinutes: 20,
    estimatedCostPerServing: 1.1,
    requiredIngredients: ['Flour', 'Eggs', 'Sugar', 'Salt'],
    optionalIngredients: ['Butter'],
    ingredientQuantities: [
      { ingredient: 'Flour', quantity: 1.5, unit: 'cups' },
      { ingredient: 'Eggs', quantity: 2, unit: 'items' },
      { ingredient: 'Sugar', quantity: 2, unit: 'tbsp' },
      { ingredient: 'Salt', quantity: 0.25, unit: 'tsp' },
      { ingredient: 'Butter', quantity: 1, unit: 'tbsp' },
    ],
    requiredTools: ['Mixing bowl', 'Frying pan', 'Spatula'],
    tags: ['test case', 'brunch'],
  },
  {
    id: 'recipe-starter-golden-onion-rice',
    title: 'Golden Onion Rice',
    category: 'Main dish',
    description:
      'A pantry meal for testing several missing ingredients and tools.',
    imageUrl: unsplashPreviewImage('photo-1512058564366-18510be2db19'),
    instructions: [
      'Dice the onion on a cutting board.',
      'Cook the onion in olive oil until golden.',
      'Add the rice, salt, and water, then simmer until tender.',
    ],
    servings: 4,
    prepTimeMinutes: 10,
    cookTimeMinutes: 35,
    estimatedCostPerServing: 1.6,
    requiredIngredients: ['Onion', 'Olive oil', 'Rice', 'Salt'],
    optionalIngredients: ['Pepper'],
    ingredientQuantities: [
      { ingredient: 'Onion', quantity: 1, unit: 'item' },
      { ingredient: 'Olive oil', quantity: 2, unit: 'tbsp' },
      { ingredient: 'Rice', quantity: 1, unit: 'cup' },
      { ingredient: 'Salt', quantity: 0.5, unit: 'tsp' },
      { ingredient: 'Pepper', quantity: 0.25, unit: 'tsp' },
    ],
    requiredTools: ["Chef's knife", 'Cutting board', 'Saucepan'],
    tags: ['test case', 'pantry'],
  },
  {
    id: 'recipe-starter-roasted-garlic',
    title: 'Roasted Garlic',
    category: 'Appetizer',
    description:
      'A small recipe for testing a short shopping list and one missing tool.',
    imageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Garlic_%28Allium_sativum%29.jpg?width=800',
    instructions: [
      'Coat the garlic with olive oil and salt.',
      'Roast until soft and golden.',
    ],
    servings: 2,
    prepTimeMinutes: 5,
    cookTimeMinutes: 45,
    estimatedCostPerServing: 1.4,
    requiredIngredients: ['Garlic', 'Olive oil', 'Salt'],
    optionalIngredients: ['Pepper'],
    ingredientQuantities: [
      { ingredient: 'Garlic', quantity: 1, unit: 'head' },
      { ingredient: 'Olive oil', quantity: 1, unit: 'tbsp' },
      { ingredient: 'Salt', quantity: 0.25, unit: 'tsp' },
      { ingredient: 'Pepper', quantity: 0.25, unit: 'tsp' },
    ],
    requiredTools: ['Oven'],
    tags: ['test case', 'appetizer'],
  },
  {
    id: 'recipe-starter-fluffy-milk-pancakes',
    title: 'Fluffy Milk Pancakes',
    category: 'Brunch',
    description:
      'A readiness test recipe with a newly seeded ingredient and tool.',
    imageUrl: unsplashPreviewImage('premium_photo-1672846027109-e2c91500afef'),
    instructions: [
      'Whisk the flour, milk, eggs, sugar, and salt in a mixing bowl.',
      'Cook portions in a frying pan until golden on both sides.',
    ],
    servings: 4,
    prepTimeMinutes: 10,
    cookTimeMinutes: 20,
    estimatedCostPerServing: 1.5,
    requiredIngredients: ['Flour', 'Milk', 'Eggs', 'Sugar', 'Salt'],
    optionalIngredients: ['Butter'],
    ingredientQuantities: [
      { ingredient: 'Flour', quantity: 1.5, unit: 'cups' },
      { ingredient: 'Milk', quantity: 1.25, unit: 'cups' },
      { ingredient: 'Eggs', quantity: 2, unit: 'items' },
      { ingredient: 'Sugar', quantity: 2, unit: 'tbsp' },
      { ingredient: 'Salt', quantity: 0.25, unit: 'tsp' },
      { ingredient: 'Butter', quantity: 1, unit: 'tbsp' },
    ],
    requiredTools: ['Mixing bowl', 'Whisk', 'Frying pan', 'Spatula'],
    tags: ['test case', 'brunch'],
  },
  {
    id: 'recipe-starter-vegetable-fried-rice',
    title: 'Chinese Vegetable Fried Rice',
    category: 'Chinese',
    description:
      'A weeknight fried rice recipe with pantry sauces and frozen vegetables.',
    instructions: [
      'Stir-fry the onion, garlic, and frozen peas in sesame oil.',
      'Add the eggs and scramble until just set.',
      'Add the rice and soy sauce, then toss over high heat until hot.',
    ],
    servings: 4,
    prepTimeMinutes: 15,
    cookTimeMinutes: 25,
    estimatedCostPerServing: 2.25,
    requiredIngredients: [
      'Rice',
      'Eggs',
      'Frozen peas',
      'Soy sauce',
      'Sesame oil',
      'Onion',
      'Garlic',
    ],
    optionalIngredients: ['Pepper'],
    ingredientQuantities: [
      { ingredient: 'Rice', quantity: 3, unit: 'cups cooked' },
      { ingredient: 'Eggs', quantity: 2, unit: 'items' },
      { ingredient: 'Frozen peas', quantity: 1, unit: 'cup' },
      { ingredient: 'Soy sauce', quantity: 3, unit: 'tbsp' },
      { ingredient: 'Sesame oil', quantity: 1, unit: 'tbsp' },
      { ingredient: 'Onion', quantity: 0.5, unit: 'item' },
      { ingredient: 'Garlic', quantity: 2, unit: 'cloves' },
      { ingredient: 'Pepper', quantity: 0.25, unit: 'tsp' },
    ],
    requiredTools: ['Wok', 'Spatula'],
    tags: ['chinese', 'test case'],
  },
  {
    id: 'recipe-starter-kung-pao-chicken',
    title: 'Kung Pao Chicken',
    category: 'Chinese',
    description:
      'A savory, tangy chicken stir-fry with peanuts and dried chiles.',
    instructions: [
      'Stir together the soy sauce and rice vinegar.',
      'Stir-fry the chicken in the wok until nearly cooked.',
      'Add the sauce, peanuts, and dried chiles, then cook until glossy.',
    ],
    servings: 4,
    prepTimeMinutes: 20,
    cookTimeMinutes: 30,
    estimatedCostPerServing: 3.75,
    requiredIngredients: [
      'Chicken breast',
      'Peanuts',
      'Soy sauce',
      'Rice vinegar',
      'Dried chiles',
      'Garlic',
    ],
    optionalIngredients: ['Onion'],
    ingredientQuantities: [
      { ingredient: 'Chicken breast', quantity: 1, unit: 'lb' },
      { ingredient: 'Peanuts', quantity: 0.5, unit: 'cup' },
      { ingredient: 'Soy sauce', quantity: 3, unit: 'tbsp' },
      { ingredient: 'Rice vinegar', quantity: 2, unit: 'tbsp' },
      { ingredient: 'Dried chiles', quantity: 6, unit: 'items' },
      { ingredient: 'Garlic', quantity: 2, unit: 'cloves' },
      { ingredient: 'Onion', quantity: 0.5, unit: 'item' },
    ],
    requiredTools: ['Wok', "Chef's knife", 'Cutting board', 'Spatula'],
    tags: ['chinese', 'test case'],
  },
  {
    id: 'recipe-starter-scallion-egg-rice',
    title: 'Scallion-Style Egg Rice',
    category: 'Chinese',
    description:
      'A fast egg rice seasoned with soy sauce, sesame oil, and onion.',
    instructions: [
      'Scramble the eggs in sesame oil until softly set.',
      'Add the onion and rice, then stir-fry until hot.',
      'Season with soy sauce and pepper before serving.',
    ],
    servings: 2,
    prepTimeMinutes: 10,
    cookTimeMinutes: 15,
    estimatedCostPerServing: 1.85,
    requiredIngredients: ['Rice', 'Eggs', 'Onion', 'Soy sauce', 'Sesame oil'],
    optionalIngredients: ['Pepper'],
    ingredientQuantities: [
      { ingredient: 'Rice', quantity: 2, unit: 'cups cooked' },
      { ingredient: 'Eggs', quantity: 2, unit: 'items' },
      { ingredient: 'Onion', quantity: 0.25, unit: 'item' },
      { ingredient: 'Soy sauce', quantity: 1.5, unit: 'tbsp' },
      { ingredient: 'Sesame oil', quantity: 1, unit: 'tsp' },
      { ingredient: 'Pepper', quantity: 0.25, unit: 'tsp' },
    ],
    requiredTools: ['Wok', 'Spatula'],
    tags: ['chinese', 'rice', 'quick'],
  },
  {
    id: 'recipe-starter-soy-garlic-chicken',
    title: 'Soy Garlic Chicken',
    category: 'Chinese',
    description:
      'Tender chicken glazed with soy sauce, garlic, rice vinegar, and sugar.',
    instructions: [
      'Slice the chicken into bite-size pieces.',
      'Stir-fry the chicken and garlic until browned.',
      'Add soy sauce, rice vinegar, and sugar, then reduce to a glossy glaze.',
    ],
    servings: 4,
    prepTimeMinutes: 15,
    cookTimeMinutes: 25,
    estimatedCostPerServing: 3.4,
    requiredIngredients: [
      'Chicken breast',
      'Soy sauce',
      'Garlic',
      'Rice vinegar',
      'Sugar',
    ],
    optionalIngredients: ['Dried chiles'],
    ingredientQuantities: [
      { ingredient: 'Chicken breast', quantity: 1.25, unit: 'lb' },
      { ingredient: 'Soy sauce', quantity: 3, unit: 'tbsp' },
      { ingredient: 'Garlic', quantity: 3, unit: 'cloves' },
      { ingredient: 'Rice vinegar', quantity: 1, unit: 'tbsp' },
      { ingredient: 'Sugar', quantity: 1, unit: 'tbsp' },
      { ingredient: 'Dried chiles', quantity: 3, unit: 'items' },
    ],
    requiredTools: ['Wok', "Chef's knife", 'Cutting board', 'Spatula'],
    tags: ['chinese', 'chicken', 'weeknight'],
  },
  {
    id: 'recipe-starter-peanut-chicken-stir-fry',
    title: 'Peanut Chicken Stir-Fry',
    category: 'Chinese',
    description:
      'A savory chicken and bell pepper stir-fry finished with peanuts.',
    instructions: [
      'Slice the chicken, bell pepper, and onion.',
      'Stir-fry the chicken until nearly cooked.',
      'Add the vegetables, soy sauce, and peanuts and cook until crisp-tender.',
    ],
    servings: 4,
    prepTimeMinutes: 20,
    cookTimeMinutes: 30,
    estimatedCostPerServing: 3.65,
    requiredIngredients: [
      'Chicken breast',
      'Bell pepper',
      'Onion',
      'Peanuts',
      'Soy sauce',
    ],
    optionalIngredients: ['Dried chiles'],
    ingredientQuantities: [
      { ingredient: 'Chicken breast', quantity: 1, unit: 'lb' },
      { ingredient: 'Bell pepper', quantity: 1, unit: 'item' },
      { ingredient: 'Onion', quantity: 0.5, unit: 'item' },
      { ingredient: 'Peanuts', quantity: 0.5, unit: 'cup' },
      { ingredient: 'Soy sauce', quantity: 2, unit: 'tbsp' },
      { ingredient: 'Dried chiles', quantity: 4, unit: 'items' },
    ],
    requiredTools: ['Wok', "Chef's knife", 'Cutting board', 'Spatula'],
    tags: ['chinese', 'chicken', 'stir-fry'],
  },
  {
    id: 'recipe-starter-sweet-sour-peppers',
    title: 'Sweet and Sour Peppers',
    category: 'Chinese',
    description:
      'Colorful peppers and onion tossed in a bright sweet-and-sour glaze.',
    instructions: [
      'Slice the bell pepper and onion.',
      'Stir-fry the vegetables until crisp-tender.',
      'Add rice vinegar, sugar, soy sauce, and garlic and toss until glazed.',
    ],
    servings: 3,
    prepTimeMinutes: 15,
    cookTimeMinutes: 20,
    estimatedCostPerServing: 2.1,
    requiredIngredients: [
      'Bell pepper',
      'Onion',
      'Rice vinegar',
      'Sugar',
      'Soy sauce',
      'Garlic',
    ],
    optionalIngredients: ['Dried chiles'],
    ingredientQuantities: [
      { ingredient: 'Bell pepper', quantity: 2, unit: 'items' },
      { ingredient: 'Onion', quantity: 0.5, unit: 'item' },
      { ingredient: 'Rice vinegar', quantity: 2, unit: 'tbsp' },
      { ingredient: 'Sugar', quantity: 1.5, unit: 'tbsp' },
      { ingredient: 'Soy sauce', quantity: 1, unit: 'tbsp' },
      { ingredient: 'Garlic', quantity: 2, unit: 'cloves' },
      { ingredient: 'Dried chiles', quantity: 2, unit: 'items' },
    ],
    requiredTools: ['Wok', "Chef's knife", 'Cutting board', 'Spatula'],
    tags: ['chinese', 'vegetarian', 'stir-fry'],
  },
  {
    id: 'recipe-starter-black-bean-tacos',
    title: 'Mexican Black Bean Tacos',
    category: 'Mexican',
    description:
      'Quick corn tortilla tacos filled with seasoned black beans and herbs.',
    instructions: [
      'Warm the black beans with onion and salt.',
      'Warm the corn tortillas in a frying pan.',
      'Fill the tortillas and finish with lime and cilantro.',
    ],
    servings: 4,
    prepTimeMinutes: 15,
    cookTimeMinutes: 20,
    estimatedCostPerServing: 1.8,
    requiredIngredients: [
      'Corn tortillas',
      'Black beans',
      'Lime',
      'Cilantro',
      'Onion',
      'Salt',
    ],
    optionalIngredients: ['Pepper'],
    ingredientQuantities: [
      { ingredient: 'Corn tortillas', quantity: 8, unit: 'items' },
      { ingredient: 'Black beans', quantity: 2, unit: 'cups' },
      { ingredient: 'Lime', quantity: 1, unit: 'item' },
      { ingredient: 'Cilantro', quantity: 0.5, unit: 'cup' },
      { ingredient: 'Onion', quantity: 0.5, unit: 'item' },
      { ingredient: 'Salt', quantity: 0.5, unit: 'tsp' },
      { ingredient: 'Pepper', quantity: 0.25, unit: 'tsp' },
    ],
    requiredTools: ['Frying pan'],
    tags: ['mexican', 'test case'],
  },
  {
    id: 'recipe-starter-chicken-fajitas',
    title: 'Mexican Chicken Fajitas',
    category: 'Mexican',
    description:
      'Sizzling chicken, peppers, and onions served in warm corn tortillas.',
    instructions: [
      'Slice the chicken, bell pepper, and onion.',
      'Cook everything in a hot frying pan until browned and tender.',
      'Season with lime and serve in warm corn tortillas.',
    ],
    servings: 4,
    prepTimeMinutes: 20,
    cookTimeMinutes: 30,
    estimatedCostPerServing: 3.25,
    requiredIngredients: [
      'Chicken breast',
      'Bell pepper',
      'Onion',
      'Lime',
      'Corn tortillas',
      'Olive oil',
      'Salt',
    ],
    optionalIngredients: ['Pepper', 'Cilantro'],
    ingredientQuantities: [
      { ingredient: 'Chicken breast', quantity: 1, unit: 'lb' },
      { ingredient: 'Bell pepper', quantity: 2, unit: 'items' },
      { ingredient: 'Onion', quantity: 1, unit: 'item' },
      { ingredient: 'Lime', quantity: 1, unit: 'item' },
      { ingredient: 'Corn tortillas', quantity: 8, unit: 'items' },
      { ingredient: 'Olive oil', quantity: 2, unit: 'tbsp' },
      { ingredient: 'Salt', quantity: 0.5, unit: 'tsp' },
      { ingredient: 'Pepper', quantity: 0.25, unit: 'tsp' },
      { ingredient: 'Cilantro', quantity: 0.25, unit: 'cup' },
    ],
    requiredTools: ["Chef's knife", 'Cutting board', 'Frying pan'],
    tags: ['mexican', 'test case'],
  },
  {
    id: 'recipe-starter-overnight-no-knead-bread',
    title: 'Overnight No-Knead Bread',
    category: 'Bread',
    description:
      'A crusty loaf with an overnight rise and a hands-off Dutch oven bake.',
    instructions: [
      'Stir the flour, yeast, and salt together with water in a mixing bowl.',
      'Cover and let the dough rise at room temperature overnight.',
      'Shape the dough and let it rest while the Dutch oven preheats.',
      'Bake covered, then uncover and bake until deeply golden.',
    ],
    servings: 8,
    prepTimeMinutes: 720,
    cookTimeMinutes: 45,
    estimatedCostPerServing: 0.65,
    requiredIngredients: ['Flour', 'Yeast', 'Salt'],
    optionalIngredients: ['Olive oil'],
    ingredientQuantities: [
      { ingredient: 'Flour', quantity: 3, unit: 'cups' },
      { ingredient: 'Yeast', quantity: 0.25, unit: 'tsp' },
      { ingredient: 'Salt', quantity: 1.5, unit: 'tsp' },
      { ingredient: 'Olive oil', quantity: 1, unit: 'tbsp' },
    ],
    requiredTools: ['Mixing bowl', 'Dutch oven', 'Oven'],
    tags: ['bread', 'overnight', 'make ahead'],
  },
  {
    id: 'recipe-starter-slow-cooker-pulled-pork',
    title: 'Slow Cooker Pulled Pork',
    category: 'Main dish',
    description:
      'Tender pork shoulder cooked low and slow with onion and garlic.',
    instructions: [
      'Season the pork shoulder with salt and pepper.',
      'Slice the onion and garlic, then arrange them in the slow cooker.',
      'Set the pork on top and cook on low until fork-tender.',
      'Shred the pork and toss it with the cooking juices.',
    ],
    servings: 8,
    prepTimeMinutes: 30,
    cookTimeMinutes: 480,
    estimatedCostPerServing: 3.5,
    requiredIngredients: ['Pork shoulder', 'Onion', 'Garlic', 'Salt'],
    optionalIngredients: ['Pepper', 'Sugar'],
    ingredientQuantities: [
      { ingredient: 'Pork shoulder', quantity: 4, unit: 'lb' },
      { ingredient: 'Onion', quantity: 1, unit: 'item' },
      { ingredient: 'Garlic', quantity: 4, unit: 'cloves' },
      { ingredient: 'Salt', quantity: 2, unit: 'tsp' },
      { ingredient: 'Pepper', quantity: 1, unit: 'tsp' },
      { ingredient: 'Sugar', quantity: 1, unit: 'tbsp' },
    ],
    requiredTools: ["Chef's knife", 'Cutting board', 'Slow cooker'],
    tags: ['slow cooker', 'make ahead', 'main dish'],
  },
  {
    id: 'recipe-starter-braised-beef-and-carrots',
    title: 'Braised Beef and Carrots',
    category: 'Main dish',
    description:
      'Beef chuck and carrots slowly braised with aromatics until tender.',
    instructions: [
      'Cut the beef and carrots into large pieces and dice the onion.',
      'Brown the beef in olive oil in a Dutch oven.',
      'Add the vegetables, garlic, and beef broth.',
      'Cover and braise in the oven until the beef is fork-tender.',
    ],
    servings: 6,
    prepTimeMinutes: 30,
    cookTimeMinutes: 210,
    estimatedCostPerServing: 4.75,
    requiredIngredients: [
      'Beef chuck',
      'Carrots',
      'Onion',
      'Garlic',
      'Beef broth',
      'Olive oil',
      'Salt',
    ],
    optionalIngredients: ['Pepper'],
    ingredientQuantities: [
      { ingredient: 'Beef chuck', quantity: 3, unit: 'lb' },
      { ingredient: 'Carrots', quantity: 4, unit: 'items' },
      { ingredient: 'Onion', quantity: 1, unit: 'item' },
      { ingredient: 'Garlic', quantity: 4, unit: 'cloves' },
      { ingredient: 'Beef broth', quantity: 3, unit: 'cups' },
      { ingredient: 'Olive oil', quantity: 2, unit: 'tbsp' },
      { ingredient: 'Salt', quantity: 1.5, unit: 'tsp' },
      { ingredient: 'Pepper', quantity: 0.5, unit: 'tsp' },
    ],
    requiredTools: ["Chef's knife", 'Cutting board', 'Dutch oven', 'Oven'],
    tags: ['braise', 'make ahead', 'main dish'],
  },
];

const starterRecipeBooks: Array<
  Pick<
    RecipeBook,
    | 'id'
    | 'title'
    | 'description'
    | 'coverImageUrl'
    | 'category'
    | 'tags'
    | 'chapters'
    | 'publication'
    | 'inCollection'
  > & {
    recipeIds: string[];
  }
> = [
  {
    id: 'recipe-book-library-breakfast',
    title: 'Breakfast & Brunch',
    description: 'Easy breakfasts, pancakes, and morning favorites.',
    coverImageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Egg-3506222_1920.jpg?width=800',
    category: 'Breakfast',
    tags: ['breakfast', 'brunch', 'family'],
    chapters: [
      {
        id: 'chapter-breakfast-eggs',
        title: 'Eggs',
        recipeIds: ['recipe-starter-fried-eggs'],
        pageNumbers: { 'recipe-starter-fried-eggs': 12 },
      },
      {
        id: 'chapter-breakfast-pancakes',
        title: 'Pancakes',
        recipeIds: [
          'recipe-starter-pantry-pancakes',
          'recipe-starter-fluffy-milk-pancakes',
        ],
        pageNumbers: {
          'recipe-starter-pantry-pancakes': 24,
          'recipe-starter-fluffy-milk-pancakes': 28,
        },
      },
    ],
    publication: {
      author: 'Inventory Test Kitchen',
      publisher: 'Wintermuted Digital',
      year: 2025,
    },
    inCollection: false,
    recipeIds: [
      'recipe-starter-fried-eggs',
      'recipe-starter-pantry-pancakes',
      'recipe-starter-fluffy-milk-pancakes',
    ],
  },
  {
    id: 'recipe-book-library-chinese',
    title: 'Chinese Favorites',
    description:
      'Approachable stir-fries and rice dishes for weeknight cooking.',
    coverImageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Rice_In_A_Bowl.jpg?width=800',
    category: 'Chinese',
    tags: ['chinese', 'weeknight', 'stir-fry'],
    chapters: [
      {
        id: 'chapter-chinese-rice',
        title: 'Rice and noodles',
        recipeIds: [
          'recipe-starter-scallion-egg-rice',
          'recipe-starter-vegetable-fried-rice',
        ],
        pageNumbers: {
          'recipe-starter-scallion-egg-rice': 34,
          'recipe-starter-vegetable-fried-rice': 42,
        },
      },
      {
        id: 'chapter-chinese-chicken',
        title: 'Chicken favorites',
        recipeIds: [
          'recipe-starter-soy-garlic-chicken',
          'recipe-starter-kung-pao-chicken',
          'recipe-starter-peanut-chicken-stir-fry',
        ],
        pageNumbers: {
          'recipe-starter-soy-garlic-chicken': 50,
          'recipe-starter-kung-pao-chicken': 58,
          'recipe-starter-peanut-chicken-stir-fry': 64,
        },
      },
      {
        id: 'chapter-chinese-vegetables',
        title: 'Vegetable dishes',
        recipeIds: ['recipe-starter-sweet-sour-peppers'],
        pageNumbers: {
          'recipe-starter-sweet-sour-peppers': 82,
        },
      },
    ],
    publication: {
      author: 'Inventory Test Kitchen',
      publisher: 'Wintermuted Digital',
      year: 2025,
    },
    inCollection: true,
    recipeIds: [
      'recipe-starter-vegetable-fried-rice',
      'recipe-starter-kung-pao-chicken',
      'recipe-starter-scallion-egg-rice',
      'recipe-starter-soy-garlic-chicken',
      'recipe-starter-peanut-chicken-stir-fry',
      'recipe-starter-sweet-sour-peppers',
    ],
  },
  {
    id: 'recipe-book-library-mexican',
    title: 'Mexican Favorites',
    description: 'Tacos and fajitas built for a shared table.',
    coverImageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Onion_spy.jpg?width=800',
    category: 'Mexican',
    tags: ['mexican', 'family-style', 'weeknight'],
    chapters: [
      {
        id: 'chapter-mexican-mains',
        title: 'Mains',
        recipeIds: [
          'recipe-starter-black-bean-tacos',
          'recipe-starter-chicken-fajitas',
        ],
        pageNumbers: {
          'recipe-starter-black-bean-tacos': 34,
          'recipe-starter-chicken-fajitas': 48,
        },
      },
    ],
    publication: {
      author: 'Inventory Test Kitchen',
      publisher: 'Wintermuted Digital',
      year: 2025,
    },
    inCollection: true,
    recipeIds: [
      'recipe-starter-black-bean-tacos',
      'recipe-starter-chicken-fajitas',
    ],
  },
  {
    id: 'recipe-book-library-pantry',
    title: 'Pantry Comforts',
    description: 'Dependable dishes made from everyday pantry staples.',
    coverImageUrl:
      'https://commons.wikimedia.org/wiki/Special:FilePath/Wheat_flour_01.jpg?width=800',
    category: 'Comfort food',
    tags: ['pantry', 'comfort food', 'budget'],
    chapters: [
      {
        id: 'chapter-pantry-savory',
        title: 'Savory staples',
        recipeIds: [
          'recipe-starter-garlic-butter-rice',
          'recipe-starter-golden-onion-rice',
          'recipe-starter-roasted-garlic',
        ],
        pageNumbers: {
          'recipe-starter-garlic-butter-rice': 16,
          'recipe-starter-golden-onion-rice': 22,
          'recipe-starter-roasted-garlic': 30,
        },
      },
      {
        id: 'chapter-pantry-baking',
        title: 'Baking',
        recipeIds: ['recipe-starter-butter-cookies'],
        pageNumbers: { 'recipe-starter-butter-cookies': 46 },
      },
    ],
    publication: {
      author: 'Inventory Test Kitchen',
      publisher: 'Wintermuted Digital',
      year: 2025,
    },
    inCollection: false,
    recipeIds: [
      'recipe-starter-garlic-butter-rice',
      'recipe-starter-butter-cookies',
      'recipe-starter-golden-onion-rice',
      'recipe-starter-roasted-garlic',
    ],
  },
];

/** Returns the IDs of the starter recipe books that include a recipe. */
function starterBookIdsForRecipe(recipeId: string): string[] {
  return starterRecipeBooks
    .filter((book) => book.recipeIds.includes(recipeId))
    .map((book) => book.id);
}

/**
 * Returns whether a starter recipe belongs to a starter book that starts in
 * the user's collection.
 */
function starterRecipeIsInCollection(recipeId: string): boolean {
  return starterRecipeBooks.some(
    (book) => book.inCollection && book.recipeIds.includes(recipeId)
  );
}

/** Returns the current time as an ISO 8601 timestamp. */
function now(): string {
  return new Date().toISOString();
}

/**
 * Adds a number of days to a calendar date, in local time.
 *
 * @param date - The date, in `YYYY-MM-DD` format.
 * @param days - The number of days to add. Negative values go back in time.
 * @returns The resulting date, in `YYYY-MM-DD` format.
 */
function addDaysToDate(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const result = new Date(year, month - 1, day + days);
  return [
    result.getFullYear(),
    String(result.getMonth() + 1).padStart(2, '0'),
    String(result.getDate()).padStart(2, '0'),
  ].join('-');
}

/**
 * Returns the IndexedDB database for the active partition, opening it on first
 * use and caching it until the partition changes.
 *
 * Opening runs any pending schema upgrades (see {@link InventoryDatabase}).
 * For the guest partition, every call also seeds or updates the starter
 * catalog when its stored version is behind.
 */
async function getDatabase(): Promise<IDBPDatabase<InventoryDatabase>> {
  databasePromise ??= openDB<InventoryDatabase>(
    getDatabaseName(),
    DATABASE_VERSION,
    {
      async upgrade(database, oldVersion, _newVersion, transaction) {
        if (oldVersion < 1) {
          const ingredients = database.createObjectStore('ingredients', {
            keyPath: 'id',
          });
          ingredients.createIndex('by-normalized-name', 'normalizedName', {
            unique: true,
          });

          const tools = database.createObjectStore('tools', { keyPath: 'id' });
          tools.createIndex('by-normalized-name', 'normalizedName', {
            unique: true,
          });

          const recipes = database.createObjectStore('recipes', {
            keyPath: 'id',
          });
          recipes.createIndex('by-updated-at', 'updatedAt');
          database.createObjectStore('metadata', { keyPath: 'key' });
        }
        if (oldVersion < 2) {
          const leftovers = database.createObjectStore('leftovers', {
            keyPath: 'id',
          });
          leftovers.createIndex('by-updated-at', 'updatedAt');
        }
        if (oldVersion < 3) {
          const locations = database.createObjectStore('locations', {
            keyPath: 'id',
          });
          locations.createIndex('by-normalized-name', 'normalizedName', {
            unique: true,
          });
        }
        if (oldVersion < 4) {
          const mealPlanEntries = database.createObjectStore(
            'mealPlanEntries',
            {
              keyPath: 'id',
            }
          );
          mealPlanEntries.createIndex('by-date', 'date');
        }
        if (oldVersion < 5) {
          const recipeBooks = database.createObjectStore('recipeBooks', {
            keyPath: 'id',
          });
          recipeBooks.createIndex('by-normalized-title', 'normalizedTitle', {
            unique: true,
          });
        }
        if (oldVersion >= 4 && oldVersion < 6) {
          const mealPlanEntries = transaction.objectStore('mealPlanEntries');
          let cursor = await mealPlanEntries.openCursor();
          while (cursor) {
            const entry = cursor.value;
            if (
              entry.itemType !== 'ingredient' &&
              (!('mealTime' in entry) || !entry.mealTime)
            ) {
              await cursor.update({
                ...entry,
                mealTime: 'dinner',
              } as MealPlanEntry);
            }
            cursor = await cursor.continue();
          }
        }
        if (oldVersion < 7) {
          database.createObjectStore('mealPlanCandidates', {
            keyPath: 'id',
          });
        }
        if (oldVersion < 8) {
          const mealPlanEntries = transaction.objectStore('mealPlanEntries');
          let entryCursor = await mealPlanEntries.openCursor();
          while (entryCursor) {
            const entry = entryCursor.value as unknown as {
              itemType: string;
              itemId: string;
              portionQuantity?: number;
            };
            if (
              entry.itemType === 'leftover' &&
              !('portionQuantity' in entry)
            ) {
              const leftover = await transaction
                .objectStore('leftovers')
                .get(entry.itemId);
              await entryCursor.update({
                ...entry,
                portionQuantity: leftover?.quantity ?? 1,
              } as MealPlanEntry);
            }
            entryCursor = await entryCursor.continue();
          }

          const candidates = transaction.objectStore('mealPlanCandidates');
          let candidateCursor = await candidates.openCursor();
          while (candidateCursor) {
            const candidate = candidateCursor.value as unknown as {
              itemType: string;
              portionQuantity?: number | null;
            };
            if (
              candidate.itemType === 'leftover' &&
              !('portionQuantity' in candidate)
            ) {
              await candidateCursor.update({
                ...candidate,
                portionQuantity: null,
              } as MealPlanCandidate);
            }
            candidateCursor = await candidateCursor.continue();
          }
        }
        if (oldVersion < 9) {
          const syncOutbox = database.createObjectStore('syncOutbox', {
            keyPath: 'mutationId',
          });
          syncOutbox.createIndex('by-client-sequence', 'clientSequence', {
            unique: true,
          });
          const syncTombstones = database.createObjectStore('syncTombstones', {
            keyPath: 'key',
          });
          syncTombstones.createIndex('by-entity', ['entityType', 'entityId'], {
            unique: true,
          });
          database.createObjectStore('syncMetadata', {
            keyPath: 'partitionKey',
          });
        }
        if (oldVersion >= 4 && oldVersion < 10) {
          const mealPlanEntries = transaction.objectStore('mealPlanEntries');
          let cursor = await mealPlanEntries.openCursor();
          while (cursor) {
            const entry = cursor.value;
            if (entry.itemType === 'ingredient') {
              await cursor.update({
                ...entry,
                purchaseQuantity: entry.purchaseQuantity ?? null,
                purchaseUnit: entry.purchaseUnit ?? null,
              });
            }
            cursor = await cursor.continue();
          }
        }
        if (oldVersion >= 5 && oldVersion < 11) {
          const collectedBookIds = new Set(
            (await transaction.objectStore('recipeBooks').getAll())
              .filter((book) => book.inCollection)
              .map((book) => book.id)
          );
          const recipes = transaction.objectStore('recipes');
          let cursor = await recipes.openCursor();
          while (cursor) {
            const recipe = cursor.value;
            if (recipe.inCollection === undefined) {
              await cursor.update({
                ...recipe,
                inCollection:
                  recipe.bookIds.length === 0 ||
                  recipe.bookIds.some((bookId) => collectedBookIds.has(bookId)),
              });
            }
            cursor = await cursor.continue();
          }
        }
        if (oldVersion >= 1 && oldVersion < 12) {
          // Version 12 stores presets as keys rather than English names. The
          // rewritten records keep their updatedAt and aren't queued for sync.
          await storePresetKeys(
            transaction.objectStore('ingredients'),
            'ingredient'
          );
          await storePresetKeys(transaction.objectStore('tools'), 'tool');
          await storePresetKeys(transaction.objectStore('recipes'), 'recipe');
          if (oldVersion >= 3) {
            await storePresetKeys(
              transaction.objectStore('locations'),
              'location'
            );
          }
        }
      },
    }
  );

  const database = await databasePromise;
  if (activePartition.kind === 'guest') {
    await seedStarterCatalog(database);
  }
  return database;
}

/**
 * Rewrites the records in a store so that their presets hold keys rather than
 * English names, during a version upgrade. See {@link withPresetKeys}.
 *
 * @param store - The store, in the upgrade transaction.
 * @param entityType - The kind of record the store holds.
 */
async function storePresetKeys<
  TxStores extends ArrayLike<StoreNames<InventoryDatabase>>,
  Name extends 'ingredients' | 'tools' | 'recipes' | 'locations',
>(
  store: IDBPObjectStore<InventoryDatabase, TxStores, Name, 'versionchange'>,
  entityType: 'ingredient' | 'tool' | 'recipe' | 'location'
): Promise<void> {
  let cursor = await store.openCursor();
  while (cursor) {
    const updated = withPresetKeys(entityType, cursor.value);
    if (updated !== cursor.value) {
      await cursor.update(updated);
    }
    cursor = await cursor.continue();
  }
}

/**
 * Returns the key that identifies a partition's sync metadata: `guest` or
 * `account:<accountId>`. Defaults to the active partition.
 */
function getPartitionKey(partition = activePartition): string {
  return partition.kind === 'guest'
    ? 'guest'
    : `account:${partition.accountId}`;
}

/**
 * Returns the IndexedDB database name for a partition. Defaults to the active
 * partition. Each account gets its own database, separate from the guest one.
 */
function getDatabaseName(partition = activePartition): string {
  return partition.kind === 'guest'
    ? DATABASE_NAME
    : `${DATABASE_NAME}-account-${encodeURIComponent(partition.accountId)}`;
}

/** Returns the {@link SyncTombstone} key for an entity. */
function tombstoneKey(entityType: SyncEntityType, entityId: string): string {
  return `${entityType}:${entityId}`;
}

/**
 * Aborts a transaction, waits for it to settle, then throws an error.
 *
 * @throws `Error` always: the `error` passed in.
 */
async function abortTransaction(
  transaction: { abort(): void; done: Promise<unknown> },
  error: Error
): Promise<never> {
  transaction.abort();
  await transaction.done.catch(() => undefined);
  throw error;
}

/**
 * Writes or deletes the record a mutation targets, in an open transaction.
 * Doesn't queue the mutation or touch tombstones.
 */
function applyMutationToTransaction(
  transaction: SyncTransaction,
  mutation: PendingLocalMutation
): Promise<IDBValidKey | void> {
  switch (mutation.entityType) {
    case 'ingredient':
      return mutation.operation === 'put'
        ? transaction.objectStore('ingredients').put(mutation.payload)
        : transaction.objectStore('ingredients').delete(mutation.entityId);
    case 'tool':
      return mutation.operation === 'put'
        ? transaction.objectStore('tools').put(mutation.payload)
        : transaction.objectStore('tools').delete(mutation.entityId);
    case 'recipe':
      return mutation.operation === 'put'
        ? transaction.objectStore('recipes').put(mutation.payload)
        : transaction.objectStore('recipes').delete(mutation.entityId);
    case 'recipeBook':
      return mutation.operation === 'put'
        ? transaction.objectStore('recipeBooks').put(mutation.payload)
        : transaction.objectStore('recipeBooks').delete(mutation.entityId);
    case 'leftover':
      return mutation.operation === 'put'
        ? transaction.objectStore('leftovers').put(mutation.payload)
        : transaction.objectStore('leftovers').delete(mutation.entityId);
    case 'location':
      return mutation.operation === 'put'
        ? transaction.objectStore('locations').put(mutation.payload)
        : transaction.objectStore('locations').delete(mutation.entityId);
    case 'mealPlanEntry':
      return mutation.operation === 'put'
        ? transaction.objectStore('mealPlanEntries').put(mutation.payload)
        : transaction.objectStore('mealPlanEntries').delete(mutation.entityId);
    case 'mealPlanCandidate':
      return mutation.operation === 'put'
        ? transaction.objectStore('mealPlanCandidates').put(mutation.payload)
        : transaction
            .objectStore('mealPlanCandidates')
            .delete(mutation.entityId);
  }
}

/**
 * Applies local mutations to IndexedDB in a single transaction.
 *
 * A `put` clears any tombstone for the record. In an account partition, each
 * mutation is also queued in the sync outbox with the next client sequence
 * number, and each delete records a tombstone. If anything fails, the whole
 * transaction is rolled back. Does nothing when `mutations` is empty.
 *
 * @param database - The open database for the active partition.
 * @param mutations - The mutations to apply, in order.
 * @param importState - The import state to store in the account's sync
 *   metadata. Defaults to leaving it unchanged.
 * @throws `Error` if the active account partition has no sync metadata.
 */
async function commitLocalMutations(
  database: IDBPDatabase<InventoryDatabase>,
  mutations: PendingLocalMutation[],
  importState?: SyncImportState
): Promise<void> {
  if (mutations.length === 0) {
    return;
  }
  const transaction = database.transaction(
    syncTransactionStoreNames,
    'readwrite'
  );
  try {
    const timestamp = now();
    const metadata =
      activePartition.kind === 'account'
        ? await transaction.objectStore('syncMetadata').get(getPartitionKey())
        : undefined;
    if (activePartition.kind === 'account' && !metadata) {
      throw new Error('The active account partition is not initialized.');
    }

    let nextClientSequence = metadata?.nextClientSequence ?? 1;
    for (const mutation of mutations) {
      await applyMutationToTransaction(transaction, mutation);
      const key = tombstoneKey(mutation.entityType, mutation.entityId);
      if (mutation.operation === 'put') {
        await transaction.objectStore('syncTombstones').delete(key);
      }
      if (!metadata) {
        continue;
      }
      const localMutation: LocalMutation = {
        ...mutation,
        mutationId: `mutation-${crypto.randomUUID()}`,
        deviceId: metadata.deviceId,
        clientSequence: nextClientSequence,
        schemaVersion: CURRENT_SYNC_SCHEMA_VERSION,
      } as LocalMutation;
      await transaction.objectStore('syncOutbox').add({
        ...localMutation,
        queuedAt: timestamp,
      });
      if (mutation.operation === 'delete') {
        await transaction.objectStore('syncTombstones').put({
          key,
          entityType: mutation.entityType,
          entityId: mutation.entityId,
          mutationId: localMutation.mutationId,
          deletedAt: timestamp,
        });
      }
      nextClientSequence += 1;
    }
    if (metadata) {
      await transaction.objectStore('syncMetadata').put({
        ...metadata,
        nextClientSequence,
        importState: importState ?? metadata.importState,
      });
    }
    await transaction.done;
  } catch (caught) {
    if (!transaction.error) {
      transaction.abort();
    }
    await transaction.done.catch(() => undefined);
    throw caught;
  }
}

/** Closes the cached database, if one is open, so the next use reopens it. */
async function closeActiveDatabase(): Promise<void> {
  if (!databasePromise) {
    return;
  }
  const database = await databasePromise;
  database.close();
  databasePromise = undefined;
}

/** Returns a copy of the partition that repository operations use. */
export function getActiveInventoryPartition(): InventoryPartition {
  return { ...activePartition };
}

/**
 * Switches repository operations to the guest inventory, closing the account
 * database and seeding the guest starter catalog if needed. Does nothing if
 * the guest inventory is already active.
 */
export async function useGuestInventoryPartition(): Promise<void> {
  if (activePartition.kind === 'guest') {
    return;
  }
  await closeActiveDatabase();
  activePartition = { kind: 'guest' };
  await getDatabase();
}

/**
 * Switches repository operations to an account's inventory and claims it for
 * a device.
 *
 * Creates the account's sync metadata in IndexedDB the first time a partition
 * is used. If the partition belongs to another device, switches back to the
 * previous partition before throwing.
 *
 * @param accountId - The account ID. Surrounding whitespace is ignored.
 * @param deviceId - The ID of this device. Surrounding whitespace is ignored.
 * @throws `Error` if `accountId` or `deviceId` is blank.
 * @throws `Error` if the partition belongs to a different device.
 */
export async function useAccountInventoryPartition(
  accountId: string,
  deviceId: string
): Promise<void> {
  const normalizedAccountId = accountId.trim();
  const normalizedDeviceId = deviceId.trim();
  if (!normalizedAccountId) {
    throw new Error('Account ID is required.');
  }
  if (!normalizedDeviceId) {
    throw new Error('Device ID is required.');
  }
  const previousPartition = activePartition;
  const changedPartition =
    activePartition.kind !== 'account' ||
    activePartition.accountId !== normalizedAccountId;
  if (changedPartition) {
    await closeActiveDatabase();
    activePartition = { kind: 'account', accountId: normalizedAccountId };
  }
  const database = await getDatabase();
  const partitionKey = getPartitionKey();
  const existing = await database.get('syncMetadata', partitionKey);
  if (existing && existing.deviceId !== normalizedDeviceId) {
    if (changedPartition) {
      database.close();
      databasePromise = undefined;
      activePartition = previousPartition;
      await getDatabase();
    }
    throw new Error('The account partition belongs to a different device.');
  }
  if (!existing) {
    await database.add('syncMetadata', {
      partitionKey,
      deviceId: normalizedDeviceId,
      pullCursor: null,
      nextClientSequence: 1,
      importState: 'not-started',
      schemaVersion: CURRENT_SYNC_SCHEMA_VERSION,
    });
  }
}

/**
 * Returns the active partition's sync metadata, or `null` if it has none, as
 * for the guest inventory.
 */
export async function getSyncMetadata(): Promise<SyncMetadata | null> {
  const database = await getDatabase();
  return (await database.get('syncMetadata', getPartitionKey())) ?? null;
}

/**
 * Stores the guest import state for the active account partition.
 *
 * @param importState - The state to store.
 * @param acceptedImportId - The ID of the import the API accepted. Defaults
 *   to leaving the stored ID unchanged.
 * @throws `Error` if the guest inventory is active.
 * @throws `Error` if the account partition has no sync metadata.
 */
export async function setSyncImportState(
  importState: SyncImportState,
  acceptedImportId?: string
): Promise<void> {
  if (activePartition.kind !== 'account') {
    throw new Error('Guest inventory does not have cloud import state.');
  }
  const database = await getDatabase();
  const transaction = database.transaction('syncMetadata', 'readwrite');
  const metadata = await transaction.store.get(getPartitionKey());
  if (!metadata) {
    throw new Error('The active account partition is not initialized.');
  }
  await transaction.store.put({
    ...metadata,
    importState,
    ...(acceptedImportId === undefined ? {} : { acceptedImportId }),
  });
  await transaction.done;
}

/**
 * Copies the guest records an account doesn't have into the account's
 * inventory and queues them for upload, then leaves the account partition
 * active.
 *
 * {@link planGuestImport} decides which records to copy, so records the
 * account already has, by ID or by name, are never duplicated or overwritten,
 * and a later import copies only the guest records added since. A recipe the
 * account has that a copied recipe book lists is added to that book. The
 * records are queued so that every prefix of the queue refers only to records
 * earlier in it or already in the account, because the API checks references
 * after each pushed batch: ingredients, tools and locations first, then
 * recipe books without their chapters, copied recipes, the account's recipes
 * added to those books, the books again with their chapters, leftovers and
 * meal plans. If anything is queued, the import state becomes `confirmed`.
 * Calling it again queues nothing new, so retries are safe.
 *
 * @throws `Error` if another account's partition is active.
 * @throws `Error` from {@link useAccountInventoryPartition} if the account
 *   partition can't be claimed for `deviceId`.
 * @throws `Error` if a guest record has the name of a different account
 *   record, a conflict from {@link planGuestImport}. Nothing is queued.
 */
export async function confirmGuestInventoryImport(
  accountId: string,
  deviceId: string
): Promise<void> {
  if (activePartition.kind === 'account') {
    if (activePartition.accountId !== accountId.trim()) {
      throw new Error(
        'Switch to guest inventory before confirming its import.'
      );
    }
    await useGuestInventoryPartition();
  }
  const guestSnapshot = await loadInventory();
  await useAccountInventoryPartition(accountId, deviceId);
  const { copy, update, conflicts } = planGuestImport(
    guestSnapshot,
    await loadInventory()
  );
  if (conflicts.length > 0) {
    throw new Error(
      `Rename the guest records that have the name of a different account record before importing: ${conflicts
        .map(({ name }) => name)
        .join(', ')}.`
    );
  }
  const timestamp = now();
  const put = <K extends SyncEntityType>(
    entityType: K,
    record: SyncEntityPayloadMap[K]
  ): PendingLocalMutation =>
    ({
      entityType,
      entityId: record.id,
      operation: 'put',
      payload: record,
    }) as PendingLocalMutation;
  const mutations: PendingLocalMutation[] = [
    ...copy.ingredients.map((record) => put('ingredient', record)),
    ...copy.tools.map((record) => put('tool', record)),
    ...copy.locations.map((record) => put('location', record)),
    ...copy.recipeBooks.map((record) =>
      put('recipeBook', { ...record, chapters: [] })
    ),
    ...copy.recipes.map((record) => put('recipe', record)),
    ...update.recipes.map((record) =>
      put('recipe', { ...record, updatedAt: timestamp })
    ),
    ...copy.recipeBooks
      .filter((record) => record.chapters.length > 0)
      .map((record) => put('recipeBook', record)),
    ...copy.leftovers.map((record) => put('leftover', record)),
    ...copy.mealPlanEntries.map((record) => put('mealPlanEntry', record)),
    ...copy.mealPlanCandidates.map((record) =>
      put('mealPlanCandidate', record)
    ),
  ];
  const database = await getDatabase();
  await commitLocalMutations(database, mutations, 'confirmed');
}

/**
 * Returns the oldest queued local mutations, in client sequence order,
 * without removing them from the sync outbox.
 *
 * @param limit - The most mutations to return. Defaults to `100`.
 * @throws `Error` if `limit` is not a positive integer.
 */
export async function readSyncOutbox(limit = 100): Promise<LocalMutation[]> {
  if (!Number.isSafeInteger(limit) || limit <= 0) {
    throw new Error('Outbox limit must be a positive integer.');
  }
  const database = await getDatabase();
  const transaction = database.transaction('syncOutbox', 'readonly');
  const index = transaction
    .objectStore('syncOutbox')
    .index('by-client-sequence');
  const mutations: LocalMutation[] = [];
  let cursor = await index.openCursor();
  while (cursor && mutations.length < limit) {
    const { queuedAt, ...mutation } = cursor.value;
    void queuedAt;
    mutations.push(mutation);
    cursor = await cursor.continue();
  }
  await transaction.done;
  return mutations;
}

/**
 * Removes mutations the server accepted from the sync outbox and stores the
 * new pull cursor, in one IndexedDB transaction.
 *
 * Acknowledgements for mutations that are no longer queued are skipped. An
 * acknowledged delete also clears its tombstone, unless a later delete of the
 * same entity replaced it.
 *
 * @param acknowledgements - The server's acknowledgements of pushed mutations.
 * @param pullCursor - The cursor to store for the next pull, or `null`.
 * @throws `Error` if the guest inventory is active.
 * @throws `Error` if the account partition has no sync metadata.
 * @throws `Error` if an acknowledgement's entity doesn't match the queued
 *   mutation. Nothing is changed.
 */
export async function acknowledgeSyncMutations(
  acknowledgements: MutationAcknowledgement[],
  pullCursor: string | null
): Promise<void> {
  if (activePartition.kind !== 'account') {
    throw new Error('Guest inventory does not have cloud mutations.');
  }
  const database = await getDatabase();
  const transaction = database.transaction(
    ['syncOutbox', 'syncMetadata', 'syncTombstones'],
    'readwrite'
  );
  const metadata = await transaction
    .objectStore('syncMetadata')
    .get(getPartitionKey());
  if (!metadata) {
    return abortTransaction(
      transaction,
      new Error('The active account partition is not initialized.')
    );
  }
  for (const acknowledgement of acknowledgements) {
    const mutation = await transaction
      .objectStore('syncOutbox')
      .get(acknowledgement.mutationId);
    if (!mutation) {
      continue;
    }
    if (
      mutation.entityType !== acknowledgement.entityType ||
      mutation.entityId !== acknowledgement.entityId
    ) {
      await abortTransaction(
        transaction,
        new Error('Mutation acknowledgement does not match the outbox.')
      );
    }
    await transaction
      .objectStore('syncOutbox')
      .delete(acknowledgement.mutationId);
    if (mutation.operation === 'delete') {
      const key = tombstoneKey(mutation.entityType, mutation.entityId);
      const tombstone = await transaction
        .objectStore('syncTombstones')
        .get(key);
      if (tombstone?.mutationId === mutation.mutationId) {
        await transaction.objectStore('syncTombstones').delete(key);
      }
    }
  }
  await transaction.objectStore('syncMetadata').put({
    ...metadata,
    pullCursor,
  });
  await transaction.done;
}

/**
 * Writes records pulled from the server into the account's IndexedDB stores
 * and stores the new pull cursor, in one transaction.
 *
 * Remote records replace local ones, deleted records are removed, and any
 * tombstones for them are cleared. Presets that an older client sent as
 * English names are stored as keys. The writes are not queued for upload.
 *
 * @param records - The remote records, in the order to apply them.
 * @param pullCursor - The cursor to store for the next pull, or `null`.
 * @throws `Error` if the guest inventory is active.
 * @throws `Error` if any record is invalid. Nothing is changed.
 * @throws `Error` if the account partition has no sync metadata.
 */
export async function applyRemoteRecords(
  records: RemoteRecord[],
  pullCursor: string | null
): Promise<void> {
  if (activePartition.kind !== 'account') {
    throw new Error('Remote records cannot be applied to guest inventory.');
  }
  for (const record of records) {
    const validation = validateRemoteRecord(record);
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }
  }
  const database = await getDatabase();
  const transaction = database.transaction(
    syncTransactionStoreNames,
    'readwrite'
  );
  const metadata = await transaction
    .objectStore('syncMetadata')
    .get(getPartitionKey());
  if (!metadata) {
    return abortTransaction(
      transaction,
      new Error('The active account partition is not initialized.')
    );
  }
  for (const record of records) {
    const mutation: PendingLocalMutation = record.deleted
      ? {
          entityType: record.entityType,
          entityId: record.entityId,
          operation: 'delete',
          payload: null,
        }
      : ({
          entityType: record.entityType,
          entityId: record.entityId,
          operation: 'put',
          payload: withPresetKeys(record.entityType, record.payload),
        } as PendingLocalMutation);
    await applyMutationToTransaction(transaction, mutation);
    await transaction
      .objectStore('syncTombstones')
      .delete(tombstoneKey(record.entityType, record.entityId));
  }
  await transaction.objectStore('syncMetadata').put({
    ...metadata,
    pullCursor,
  });
  await transaction.done;
}

/**
 * Seeds the starter catalog into IndexedDB and repairs older records, unless
 * the stored starter catalog version is already current, then fills in missing
 * leftover fields if that repair hasn't run.
 *
 * Adds missing starter ingredients, tools, locations, leftovers, recipes and
 * recipe books, matched by normalized name or stable ID, and backfills fields
 * added since older catalog versions. Existing user data is kept. Writes
 * bypass the sync outbox.
 *
 * @throws `Error` if the stored starter catalog version is not a non-negative
 *   integer.
 * @throws `Error` if a starter recipe refers to an ingredient or tool that
 *   isn't in the database.
 */
async function seedStarterCatalog(
  database: IDBPDatabase<InventoryDatabase>
): Promise<void> {
  const versionRecord = await database.get(
    'metadata',
    'starter-catalog-version'
  );
  const version = versionRecord ? Number(versionRecord.value) : 0;
  if (!Number.isInteger(version) || version < 0) {
    throw new Error('The starter catalog version is invalid.');
  }
  if (version >= STARTER_CATALOG_VERSION) {
    await repairLeftovers(database);
    return;
  }

  if (version < 1) {
    const transaction = database.transaction(
      ['ingredients', 'tools', 'metadata'],
      'readwrite'
    );
    const updatedAt = now();

    await Promise.all([
      ...starterIngredients.map(
        ({ name, category: starterCategory, imageUrl }) => {
          const category = storedCategory(
            'ingredientCategory',
            starterCategory
          );
          return transaction.objectStore('ingredients').put({
            id: createId('ingredient'),
            name,
            normalizedName: normalizeName(name),
            category,
            location: defaultIngredientLocation(category),
            imageUrl,
            tags: [],
            measurementSystem: 'metric',
            quantityUnit: 'g',
            quantity: null,
            remainingQuantity: null,
            defrostTimeMinutes: null,
            notes: '',
            inKitchen: starterKitchenIngredientNames.has(normalizeName(name)),
            present: false,
            source: 'starter',
            updatedAt,
          });
        }
      ),
      ...starterTools.map(({ name, category: starterCategory }) => {
        const category = storedCategory('toolCategory', starterCategory);
        const isContainer = isContainerCategory(category);
        return transaction.objectStore('tools').put({
          id: createId('tool'),
          name,
          normalizedName: normalizeName(name),
          category,
          location: defaultToolLocation(category),
          imageUrl: null,
          capacityMeasurementSystem: isContainer ? 'metric' : null,
          capacityUnit: isContainer ? 'L' : null,
          capacity: isContainer ? 1 : null,
          notes: '',
          owned: false,
          source: 'starter',
          updatedAt,
        });
      }),
      transaction
        .objectStore('metadata')
        .put({ key: 'starter-catalog-version', value: '1' }),
    ]);

    await transaction.done;
  }

  if (version < STARTER_CATALOG_VERSION) {
    const transaction = database.transaction(
      ['ingredients', 'tools'],
      'readwrite'
    );
    const ingredients = transaction.objectStore('ingredients');
    const tools = transaction.objectStore('tools');
    for (const ingredient of starterIngredients) {
      if (
        await ingredients
          .index('by-normalized-name')
          .get(normalizeName(ingredient.name))
      ) {
        continue;
      }
      const category = storedCategory(
        'ingredientCategory',
        ingredient.category
      );
      await ingredients.add({
        id: createId('ingredient'),
        name: ingredient.name,
        normalizedName: normalizeName(ingredient.name),
        category,
        location: defaultIngredientLocation(category),
        imageUrl: ingredient.imageUrl,
        tags: [],
        measurementSystem: 'metric',
        quantityUnit: ingredient.name === 'Milk' ? 'mL' : 'g',
        quantity: null,
        remainingQuantity: null,
        defrostTimeMinutes: null,
        notes: '',
        inKitchen: starterKitchenIngredientNames.has(
          normalizeName(ingredient.name)
        ),
        present: false,
        source: 'starter',
        updatedAt: now(),
      });
    }
    for (const tool of starterTools) {
      if (
        await tools.index('by-normalized-name').get(normalizeName(tool.name))
      ) {
        continue;
      }
      const category = storedCategory('toolCategory', tool.category);
      await tools.add({
        id: createId('tool'),
        name: tool.name,
        normalizedName: normalizeName(tool.name),
        category,
        location: defaultToolLocation(category),
        imageUrl: null,
        capacityMeasurementSystem: null,
        capacityUnit: null,
        capacity: null,
        notes: '',
        owned: false,
        source: 'starter',
        updatedAt: now(),
      });
    }
    await transaction.done;
  }

  const transaction = database.transaction(
    [
      'ingredients',
      'tools',
      'recipes',
      'recipeBooks',
      'leftovers',
      'locations',
      'metadata',
    ],
    'readwrite'
  );
  const ingredientRecords = await transaction
    .objectStore('ingredients')
    .getAll();
  const toolRecords = await transaction.objectStore('tools').getAll();
  const leftoverRecords = await transaction.objectStore('leftovers').getAll();
  const locationRecords = await transaction.objectStore('locations').getAll();
  const recipeRecords = await transaction.objectStore('recipes').getAll();
  const recipeBookRecords = await transaction
    .objectStore('recipeBooks')
    .getAll();
  const ingredientIds = new Map(
    ingredientRecords.map((ingredient) => [
      ingredient.normalizedName,
      ingredient.id,
    ])
  );
  const toolIds = new Map(
    toolRecords.map((tool) => [tool.normalizedName, tool.id])
  );
  const resolveIds = (
    names: string[],
    ids: Map<string, string>,
    kind: 'ingredient' | 'tool'
  ): string[] =>
    names.map((name) => {
      const id = ids.get(normalizeName(name));
      if (!id) {
        throw new Error(`Starter recipe ${kind} "${name}" was not found.`);
      }
      return id;
    });
  const timestamp = now();
  const existingLocationNames = new Set(
    locationRecords.map((location) => location.normalizedName)
  );

  for (const ingredient of ingredientRecords) {
    const shouldUpdateStarterImage =
      ingredient.source === 'starter' &&
      (!ingredient.imageUrl ||
        supersededStarterImageUrls.has(ingredient.imageUrl));
    const starterImageUrl =
      version < 37 && shouldUpdateStarterImage
        ? (starterIngredients.find(
            ({ name }) => normalizeName(name) === ingredient.normalizedName
          )?.imageUrl ?? null)
        : (ingredient.imageUrl ?? null);
    if (
      !Array.isArray(ingredient.tags) ||
      !ingredient.location ||
      ingredient.imageUrl === undefined ||
      starterImageUrl !== (ingredient.imageUrl ?? null) ||
      !ingredient.measurementSystem ||
      !ingredient.quantityUnit ||
      typeof ingredient.inKitchen !== 'boolean' ||
      ingredient.defrostTimeMinutes === undefined
    ) {
      await transaction.objectStore('ingredients').put({
        ...ingredient,
        location:
          ingredient.location || defaultIngredientLocation(ingredient.category),
        imageUrl: starterImageUrl,
        tags: Array.isArray(ingredient.tags) ? ingredient.tags : [],
        measurementSystem: ingredient.measurementSystem || 'metric',
        quantityUnit: ingredient.quantityUnit || 'g',
        quantity:
          typeof ingredient.quantity === 'number' ? ingredient.quantity : null,
        remainingQuantity:
          typeof ingredient.remainingQuantity === 'number'
            ? ingredient.remainingQuantity
            : null,
        defrostTimeMinutes: ingredient.defrostTimeMinutes ?? null,
        inKitchen:
          typeof ingredient.inKitchen === 'boolean'
            ? ingredient.inKitchen
            : ingredient.source === 'custom' ||
              ingredient.present ||
              starterKitchenIngredientNames.has(ingredient.normalizedName),
      });
    }
  }
  for (const tool of toolRecords) {
    if (
      !tool.location ||
      tool.imageUrl === undefined ||
      tool.capacityMeasurementSystem === undefined ||
      tool.capacityUnit === undefined ||
      tool.capacity === undefined
    ) {
      await transaction.objectStore('tools').put({
        ...tool,
        location: tool.location || defaultToolLocation(tool.category),
        imageUrl: tool.imageUrl ?? null,
        capacityMeasurementSystem: tool.capacityMeasurementSystem ?? null,
        capacityUnit: tool.capacityUnit ?? null,
        capacity: tool.capacity ?? null,
      });
    }
  }
  const assignedLocationNames = [
    ...ingredientRecords.map(
      (ingredient) =>
        ingredient.location || defaultIngredientLocation(ingredient.category)
    ),
    ...toolRecords.map(
      (tool) => tool.location || defaultToolLocation(tool.category)
    ),
  ];
  for (const locationName of [
    ...new Set([...starterLocationNames, ...assignedLocationNames]),
  ]) {
    const name = locationName.trim();
    const normalizedName = normalizeName(name);
    if (!normalizedName || existingLocationNames.has(normalizedName)) {
      continue;
    }
    await transaction.objectStore('locations').add({
      id: createId('location'),
      name,
      normalizedName,
      room: presetValue(
        'room',
        starterLocationNames.includes(name) ? 'kitchen' : 'unclassified'
      ),
      source: starterLocationNames.includes(name) ? 'starter' : 'custom',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    existingLocationNames.add(normalizedName);
  }
  for (const leftover of leftoverRecords) {
    const repaired = repairLeftover(leftover, timestamp);
    if (repaired) {
      await transaction.objectStore('leftovers').put(repaired);
    }
  }
  if (version < 12) {
    const existingLeftoverIds = new Set(
      leftoverRecords.map((leftover) => leftover.id)
    );
    for (const leftover of starterLeftovers) {
      if (existingLeftoverIds.has(leftover.id)) {
        continue;
      }
      await transaction.objectStore('leftovers').add({
        ...leftover,
        containerToolId: null,
        imageUrl: null,
        cookedOn: timestamp.slice(0, 10),
        eatBy: addDaysToDate(
          timestamp.slice(0, 10),
          leftover.storage === 'freezer' ? 90 : 4
        ),
        defrostTimeMinutes: leftover.storage === 'freezer' ? 480 : null,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }
  }
  for (const recipe of recipeRecords) {
    const starterRecipe = starterRecipes.find(
      (candidate) => candidate.id === recipe.id
    );
    const starterImageUrl =
      version < 37 && starterRecipe?.imageUrl && !recipe.imageUrl
        ? starterRecipe.imageUrl
        : (recipe.imageUrl ?? null);
    const ingredientCount = Math.max(
      recipe.ingredientQuantities?.length ?? 0,
      1
    );
    const ingredientCostFallback =
      Math.round(
        ((Number.isFinite(recipe.estimatedCostPerServing) &&
        recipe.estimatedCostPerServing > 0
          ? recipe.estimatedCostPerServing
          : 2.5) *
          (Number.isInteger(recipe.servings) && recipe.servings > 0
            ? recipe.servings
            : 2) *
          100) /
          ingredientCount
      ) / 100;
    if (
      !recipe.category ||
      !Number.isInteger(recipe.servings) ||
      !Number.isInteger(recipe.prepTimeMinutes) ||
      !Number.isInteger(recipe.cookTimeMinutes) ||
      !Number.isFinite(recipe.estimatedCostPerServing) ||
      recipe.estimatedCostPerServing <= 0 ||
      typeof recipe.favorite !== 'boolean' ||
      !Array.isArray(recipe.bookIds) ||
      !Array.isArray(recipe.ingredientQuantities) ||
      recipe.ingredientQuantities.some(
        (amount) =>
          !Number.isFinite(amount.estimatedCost) || amount.estimatedCost < 0
      ) ||
      recipe.imageUrl === undefined ||
      starterImageUrl !== (recipe.imageUrl ?? null)
    ) {
      const selectedIngredientIds = [
        ...recipe.requiredIngredientIds,
        ...recipe.optionalIngredientIds,
      ];
      await transaction.objectStore('recipes').put({
        ...recipe,
        category:
          recipe.category ||
          storedCategory('recipeCategory', starterRecipe?.category ?? ''),
        imageUrl: starterImageUrl,
        favorite: recipe.favorite === true,
        bookIds: Array.isArray(recipe.bookIds)
          ? recipe.bookIds
          : starterBookIdsForRecipe(recipe.id),
        servings:
          Number.isInteger(recipe.servings) && recipe.servings > 0
            ? recipe.servings
            : (starterRecipe?.servings ?? 2),
        prepTimeMinutes:
          Number.isInteger(recipe.prepTimeMinutes) && recipe.prepTimeMinutes > 0
            ? recipe.prepTimeMinutes
            : (starterRecipe?.prepTimeMinutes ?? 10),
        cookTimeMinutes:
          Number.isInteger(recipe.cookTimeMinutes) && recipe.cookTimeMinutes > 0
            ? recipe.cookTimeMinutes
            : (starterRecipe?.cookTimeMinutes ?? 30),
        estimatedCostPerServing:
          Number.isFinite(recipe.estimatedCostPerServing) &&
          recipe.estimatedCostPerServing > 0
            ? recipe.estimatedCostPerServing
            : (starterRecipe?.estimatedCostPerServing ?? 2.5),
        ingredientQuantities: Array.isArray(recipe.ingredientQuantities)
          ? recipe.ingredientQuantities.map((amount) => ({
              ...amount,
              estimatedCost:
                Number.isFinite(amount.estimatedCost) &&
                amount.estimatedCost >= 0
                  ? amount.estimatedCost
                  : ingredientCostFallback,
            }))
          : starterRecipe
            ? starterRecipe.ingredientQuantities.map((amount) => ({
                ingredientId: resolveIds(
                  [amount.ingredient],
                  ingredientIds,
                  'ingredient'
                )[0],
                quantity: amount.quantity,
                unit: amount.unit,
                estimatedCost:
                  Math.round(
                    (starterRecipe.estimatedCostPerServing *
                      starterRecipe.servings *
                      100) /
                      starterRecipe.ingredientQuantities.length
                  ) / 100,
              }))
            : selectedIngredientIds.map((ingredientId) => ({
                ingredientId,
                quantity: 1,
                unit: 'item',
                estimatedCost: ingredientCostFallback,
              })),
      });
    }
  }
  if (
    !toolRecords.some(
      (tool) => tool.normalizedName === normalizeName('Food storage container')
    )
  ) {
    await transaction.objectStore('tools').add({
      id: createId('tool'),
      name: 'Food storage container',
      normalizedName: normalizeName('Food storage container'),
      category: presetValue('toolCategory', 'containers'),
      location: defaultToolLocation(presetValue('toolCategory', 'containers')),
      imageUrl: null,
      capacityMeasurementSystem: 'metric',
      capacityUnit: 'L',
      capacity: 1,
      notes: '',
      owned: false,
      source: 'starter',
      updatedAt: timestamp,
    });
  }

  for (const recipe of starterRecipes) {
    if (await transaction.objectStore('recipes').get(recipe.id)) {
      continue;
    }
    await transaction.objectStore('recipes').add({
      id: recipe.id,
      title: recipe.title,
      category: storedCategory('recipeCategory', recipe.category),
      description: recipe.description,
      imageUrl: recipe.imageUrl ?? null,
      instructions: recipe.instructions,
      servings: recipe.servings,
      prepTimeMinutes: recipe.prepTimeMinutes,
      cookTimeMinutes: recipe.cookTimeMinutes,
      estimatedCostPerServing: recipe.estimatedCostPerServing,
      favorite: false,
      inCollection: starterRecipeIsInCollection(recipe.id),
      bookIds: starterBookIdsForRecipe(recipe.id),
      requiredIngredientIds: resolveIds(
        recipe.requiredIngredients,
        ingredientIds,
        'ingredient'
      ),
      optionalIngredientIds: resolveIds(
        recipe.optionalIngredients,
        ingredientIds,
        'ingredient'
      ),
      ingredientQuantities: recipe.ingredientQuantities.map((amount) => ({
        ingredientId: resolveIds(
          [amount.ingredient],
          ingredientIds,
          'ingredient'
        )[0],
        quantity: amount.quantity,
        unit: amount.unit,
        estimatedCost:
          Math.round(
            (recipe.estimatedCostPerServing * recipe.servings * 100) /
              recipe.ingredientQuantities.length
          ) / 100,
      })),
      requiredToolIds: resolveIds(recipe.requiredTools, toolIds, 'tool'),
      tags: recipe.tags,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }
  for (const book of starterRecipeBooks) {
    const existingBook = recipeBookRecords.find(
      (candidate) => candidate.id === book.id
    );
    if (existingBook) {
      if (
        (book.inCollection && !existingBook.inCollection) ||
        !existingBook.coverImageUrl ||
        !existingBook.category ||
        !Array.isArray(existingBook.tags) ||
        !Array.isArray(existingBook.chapters) ||
        existingBook.chapters.some((chapter) => !chapter.pageNumbers) ||
        book.chapters.some(
          (chapter) =>
            !existingBook.chapters.some(
              (existingChapter) => existingChapter.id === chapter.id
            )
        ) ||
        !existingBook.publication
      ) {
        await transaction.objectStore('recipeBooks').put({
          ...existingBook,
          coverImageUrl: existingBook.coverImageUrl || book.coverImageUrl,
          category: existingBook.category || book.category,
          tags: Array.isArray(existingBook.tags)
            ? existingBook.tags
            : book.tags,
          chapters: book.chapters,
          publication: existingBook.publication ?? book.publication,
          inCollection: existingBook.inCollection || book.inCollection,
          updatedAt: timestamp,
        });
      }
      continue;
    }
    await transaction.objectStore('recipeBooks').add({
      id: book.id,
      title: book.title,
      normalizedTitle: normalizeName(book.title),
      description: book.description,
      coverImageUrl: book.coverImageUrl,
      category: book.category,
      tags: book.tags,
      chapters: book.chapters,
      publication: book.publication,
      source: 'library',
      inCollection: book.inCollection,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }
  for (const book of recipeBookRecords.filter(
    ({ id }) => !starterRecipeBooks.some((starter) => starter.id === id)
  )) {
    if (
      !book.category ||
      !Array.isArray(book.tags) ||
      !Array.isArray(book.chapters) ||
      book.publication === undefined
    ) {
      await transaction.objectStore('recipeBooks').put({
        ...book,
        category: book.category || 'Other',
        tags: Array.isArray(book.tags) ? book.tags : [],
        chapters: Array.isArray(book.chapters)
          ? book.chapters.map((chapter) => ({
              ...chapter,
              pageNumbers: chapter.pageNumbers ?? {},
            }))
          : [],
        publication: book.publication ?? null,
        updatedAt: timestamp,
      });
    }
  }
  await transaction.objectStore('metadata').put({
    key: 'starter-catalog-version',
    value: String(STARTER_CATALOG_VERSION),
  });
  await transaction.done;
  await repairLeftovers(database);
}

/**
 * Returns a copy of a stored leftover with missing fields filled in, or
 * `undefined` when nothing is missing.
 *
 * A missing cooked date falls back to the creation date, then to the date of
 * `timestamp`; a missing eat-by date is 90 days after cooking in the freezer
 * and 4 days otherwise.
 *
 * @param leftover - The stored leftover, which may predate some fields.
 * @param timestamp - The current time, as an ISO 8601 timestamp.
 */
function repairLeftover(
  leftover: Leftover,
  timestamp: string
): Leftover | undefined {
  if (
    leftover.containerToolId !== undefined &&
    leftover.imageUrl !== undefined &&
    leftover.cookedOn &&
    leftover.eatBy &&
    leftover.defrostTimeMinutes !== undefined
  ) {
    return undefined;
  }
  const cookedOn =
    leftover.cookedOn ||
    leftover.createdAt?.slice(0, 10) ||
    timestamp.slice(0, 10);
  return {
    ...leftover,
    containerToolId: leftover.containerToolId ?? null,
    imageUrl: leftover.imageUrl ?? null,
    cookedOn,
    eatBy:
      leftover.eatBy ||
      addDaysToDate(cookedOn, leftover.storage === 'freezer' ? 90 : 4),
    defrostTimeMinutes: leftover.defrostTimeMinutes ?? null,
  };
}

/**
 * Fills in missing leftover fields once per database, recorded as
 * `leftover-repair-version` in the metadata store.
 *
 * Starter catalog versions 13 to 37 could store leftovers with no image URL,
 * or write back copies that lost their repaired dates and container, and a
 * database at the current starter catalog version doesn't seed again. Unlike a
 * starter catalog version bump, this doesn't restore starter records the user
 * deleted. Writes bypass the sync outbox.
 */
async function repairLeftovers(
  database: IDBPDatabase<InventoryDatabase>
): Promise<void> {
  const transaction = database.transaction(
    ['leftovers', 'metadata'],
    'readwrite'
  );
  const metadata = transaction.objectStore('metadata');
  const record = await metadata.get('leftover-repair-version');
  if (Number(record?.value ?? 0) >= LEFTOVER_REPAIR_VERSION) {
    await transaction.done;
    return;
  }
  const timestamp = now();
  for (const leftover of await transaction.objectStore('leftovers').getAll()) {
    const repaired = repairLeftover(leftover, timestamp);
    if (repaired) {
      await transaction.objectStore('leftovers').put(repaired);
    }
  }
  await metadata.put({
    key: 'leftover-repair-version',
    value: String(LEFTOVER_REPAIR_VERSION),
  });
  await transaction.done;
}

/**
 * Orders two strings by code point, so the order doesn't depend on any
 * language. Used for ISO dates and timestamps, and as the stable order of the
 * names and titles `loadInventory` returns.
 */
function compareCodePoints(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Loads every record in the active partition.
 *
 * Ingredients, tools and locations are sorted by name, recipes and books by
 * title, leftovers by name, planned meals by date then creation time, and
 * candidates by creation time. Names and titles are in code-point order, which
 * doesn't depend on a language; the UI re-sorts them for the reader.
 */
export async function loadInventory(): Promise<InventorySnapshot> {
  const database = await getDatabase();
  const [
    ingredients,
    tools,
    recipes,
    recipeBooks,
    leftovers,
    locations,
    mealPlanEntries,
    mealPlanCandidates,
  ] = await Promise.all([
    database.getAll('ingredients'),
    database.getAll('tools'),
    database.getAll('recipes'),
    database.getAll('recipeBooks'),
    database.getAll('leftovers'),
    database.getAll('locations'),
    database.getAll('mealPlanEntries'),
    database.getAll('mealPlanCandidates'),
  ]);

  return {
    ingredients: sortByName(ingredients, compareCodePoints),
    tools: sortByName(tools, compareCodePoints),
    recipes: [...recipes].sort((left, right) =>
      compareCodePoints(left.title, right.title)
    ),
    recipeBooks: [...recipeBooks].sort((left, right) =>
      compareCodePoints(left.title, right.title)
    ),
    leftovers: sortByName(leftovers, compareCodePoints),
    locations: sortByName(locations, compareCodePoints),
    mealPlanEntries: [...mealPlanEntries].sort(
      (left, right) =>
        compareCodePoints(left.date, right.date) ||
        compareCodePoints(left.createdAt, right.createdAt)
    ),
    mealPlanCandidates: [...mealPlanCandidates].sort((left, right) =>
      compareCodePoints(left.createdAt, right.createdAt)
    ),
  };
}

/** The English names of the date fields, for developer error messages. */
const dateFieldLabels = {
  mealPlanDateInvalid: 'Meal plan date',
  cookedOnInvalid: 'Cooked date',
  eatByInvalid: 'Eat-by date',
} as const;

/**
 * Checks that a date is a real calendar date in `YYYY-MM-DD` format.
 *
 * @param date - The date to check.
 * @param code - The error code for the field. Defaults to
 *   `mealPlanDateInvalid`.
 * @throws `InventoryError` if `date` is not in `YYYY-MM-DD` format, or is not
 *   a real date, such as `2024-02-30`.
 */
function validateDateOnly(
  date: string,
  code: keyof typeof dateFieldLabels = 'mealPlanDateInvalid'
): void {
  const label = dateFieldLabels[code];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new InventoryError(code, `${label} must use YYYY-MM-DD format.`);
  }
  const parsedDate = new Date(`${date}T00:00:00`);
  const [year, month, day] = date.split('-').map(Number);
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.getFullYear() !== year ||
    parsedDate.getMonth() + 1 !== month ||
    parsedDate.getDate() !== day
  ) {
    throw new InventoryError(code, `${label} is invalid.`);
  }
}

/**
 * Returns a leftover portion count after checking that it is positive.
 *
 * @throws `InventoryError` if `portionQuantity` is missing, not finite, or not above
 *   zero.
 */
function validatePortionQuantity(portionQuantity: number | undefined): number {
  if (
    portionQuantity === undefined ||
    !Number.isFinite(portionQuantity) ||
    portionQuantity <= 0
  ) {
    throw new InventoryError(
      'leftoverPortionsInvalid',
      'Leftover portions must be greater than zero.'
    );
  }
  return portionQuantity;
}

/**
 * Checks that a leftover has enough unallocated portions for a new
 * allocation, counting portions already in planned meals and candidates.
 *
 * @param database - The open database for the active partition.
 * @param leftover - The leftover, with the quantity to check against.
 * @param portionQuantity - The portions to allocate. Pass `0` to check that
 *   existing allocations still fit.
 * @param excludedCandidateId - A candidate whose allocation isn't counted,
 *   such as the one being scheduled. Defaults to counting every candidate.
 * @throws `InventoryError` if the allocation would exceed the leftover's quantity.
 */
async function validateLeftoverAllocation(
  database: IDBPDatabase<InventoryDatabase>,
  leftover: Pick<Leftover, 'id' | 'quantity' | 'unit'>,
  portionQuantity: number,
  excludedCandidateId?: string
): Promise<void> {
  const [entries, candidates] = await Promise.all([
    database.getAll('mealPlanEntries'),
    database.getAll('mealPlanCandidates'),
  ]);
  const allocatedQuantity =
    entries.reduce(
      (total, entry) =>
        entry.itemType === 'leftover' && entry.itemId === leftover.id
          ? total + entry.portionQuantity
          : total,
      0
    ) +
    candidates.reduce(
      (total, candidate) =>
        candidate.id !== excludedCandidateId &&
        candidate.itemType === 'leftover' &&
        candidate.itemId === leftover.id
          ? total + (candidate.portionQuantity ?? 0)
          : total,
      0
    );
  if (allocatedQuantity + portionQuantity > leftover.quantity) {
    const remaining = Math.max(leftover.quantity - allocatedQuantity, 0);
    throw new InventoryError(
      'leftoverPortionsUnavailable',
      `Only ${remaining} ${leftover.unit} remain unallocated.`,
      { count: remaining }
    );
  }
}

/**
 * Adds a recipe or leftover to the meal plan, or an ingredient to the
 * shopping list, and saves it to IndexedDB.
 *
 * @param date - The date, in `YYYY-MM-DD` format.
 * @param itemType - The kind of item to add.
 * @param itemId - The ID of the recipe, leftover or ingredient.
 * @param mealTime - The meal to plan it for. Defaults to `dinner`. Ignored
 *   for ingredients.
 * @param portionQuantity - The leftover portions to allocate. Required for
 *   leftovers and ignored otherwise.
 * @throws `InventoryError` if `date` is not a valid `YYYY-MM-DD` date.
 * @throws `InventoryError` if the item doesn't exist.
 * @throws `InventoryError` if a leftover's `portionQuantity` is missing or not
 *   positive, or more than its unallocated portions.
 */
export async function addMealPlanEntry(
  date: string,
  itemType: MealPlanEntry['itemType'],
  itemId: string,
  mealTime: MealTime = 'dinner',
  portionQuantity?: number
): Promise<void> {
  validateDateOnly(date);
  const database = await getDatabase();
  const item =
    itemType === 'recipe'
      ? await database.get('recipes', itemId)
      : itemType === 'leftover'
        ? await database.get('leftovers', itemId)
        : await database.get('ingredients', itemId);
  if (!item) {
    throw itemType === 'recipe'
      ? new InventoryError('recipeNotFound', 'Recipe not found.')
      : itemType === 'leftover'
        ? new InventoryError('leftoverNotFound', 'Leftover not found.')
        : new InventoryError('ingredientNotFound', 'Ingredient not found.');
  }
  const id = createId('meal-plan');
  const createdAt = now();
  if (itemType === 'ingredient') {
    const entry: MealPlanEntry = {
      id,
      date,
      itemType,
      itemId,
      purchaseQuantity: null,
      purchaseUnit: null,
      createdAt,
    };
    await commitLocalMutations(database, [
      {
        entityType: 'mealPlanEntry',
        entityId: entry.id,
        operation: 'put',
        payload: entry,
      },
    ]);
    return;
  }
  if (itemType === 'leftover') {
    const validatedPortionQuantity = validatePortionQuantity(portionQuantity);
    await validateLeftoverAllocation(
      database,
      item as Leftover,
      validatedPortionQuantity
    );
    const entry: MealPlanEntry = {
      id,
      date,
      itemType,
      itemId,
      mealTime,
      portionQuantity: validatedPortionQuantity,
      createdAt,
    };
    await commitLocalMutations(database, [
      {
        entityType: 'mealPlanEntry',
        entityId: entry.id,
        operation: 'put',
        payload: entry,
      },
    ]);
    return;
  }
  const entry: MealPlanEntry = {
    id,
    date,
    itemType,
    itemId,
    mealTime,
    createdAt,
  };
  await commitLocalMutations(database, [
    {
      entityType: 'mealPlanEntry',
      entityId: entry.id,
      operation: 'put',
      payload: entry,
    },
  ]);
}

/**
 * Sets how much of a shopping list ingredient to buy, and saves it to
 * IndexedDB.
 *
 * @param id - The ID of the shopping list entry.
 * @param purchaseQuantity - The amount to buy, or `null` to clear it.
 * @param purchaseUnit - The unit of `purchaseQuantity`, or `null` to clear
 *   it. Surrounding whitespace is trimmed and a blank unit counts as `null`.
 * @throws `InventoryError` if the entry doesn't exist or isn't a shopping list item.
 * @throws `InventoryError` if `purchaseQuantity` is not a positive number.
 * @throws `InventoryError` if only one of the quantity and unit is set.
 */
export async function setShoppingListItemQuantity(
  id: string,
  purchaseQuantity: number | null,
  purchaseUnit: string | null
): Promise<void> {
  const database = await getDatabase();
  const entry = await database.get('mealPlanEntries', id);
  if (!entry || entry.itemType !== 'ingredient') {
    throw new InventoryError(
      'ingredientNotFound',
      'Shopping list ingredient not found.'
    );
  }
  if (
    purchaseQuantity !== null &&
    (!Number.isFinite(purchaseQuantity) || purchaseQuantity <= 0)
  ) {
    throw new InventoryError(
      'purchaseQuantityInvalid',
      'Purchase quantity must be greater than zero.'
    );
  }
  const normalizedUnit = purchaseUnit?.trim() || null;
  if (
    (purchaseQuantity === null && normalizedUnit !== null) ||
    (purchaseQuantity !== null && normalizedUnit === null)
  ) {
    throw new InventoryError(
      'purchaseUnitMismatch',
      'Purchase quantity and unit must be provided together.'
    );
  }
  const updatedEntry: MealPlanEntry = {
    ...entry,
    purchaseQuantity,
    purchaseUnit: normalizedUnit,
  };
  await commitLocalMutations(database, [
    {
      entityType: 'mealPlanEntry',
      entityId: id,
      operation: 'put',
      payload: updatedEntry,
    },
  ]);
}

/**
 * Deletes a planned meal or shopping list item from IndexedDB. Deleting an
 * entry that doesn't exist does nothing.
 */
export async function deleteMealPlanEntry(id: string): Promise<void> {
  const database = await getDatabase();
  await commitLocalMutations(database, [
    {
      entityType: 'mealPlanEntry',
      entityId: id,
      operation: 'delete',
      payload: null,
    },
  ]);
}

/**
 * Moves a planned meal to another date and meal time, and saves it to
 * IndexedDB.
 *
 * @param id - The ID of the planned meal.
 * @param date - The new date, in `YYYY-MM-DD` format.
 * @param mealTime - The new meal time.
 * @throws `InventoryError` if `date` is not a valid `YYYY-MM-DD` date.
 * @throws `InventoryError` if the planned meal doesn't exist or is a shopping list
 *   item.
 */
export async function moveMealPlanEntry(
  id: string,
  date: string,
  mealTime: MealTime
): Promise<void> {
  validateDateOnly(date);
  const database = await getDatabase();
  const entry = await database.get('mealPlanEntries', id);
  if (!entry || entry.itemType === 'ingredient') {
    throw new InventoryError(
      'mealPlanEntryNotFound',
      'Planned meal not found.'
    );
  }
  const updatedEntry = { ...entry, date, mealTime };
  await commitLocalMutations(database, [
    {
      entityType: 'mealPlanEntry',
      entityId: id,
      operation: 'put',
      payload: updatedEntry,
    },
  ]);
}

/**
 * Adds a recipe or leftover to the unscheduled meal plan candidates, and
 * saves it to IndexedDB. Leftover candidates start with no portions
 * allocated.
 *
 * @throws `InventoryError` if the recipe or leftover doesn't exist.
 */
export async function addMealPlanCandidate(
  itemType: MealPlanCandidate['itemType'],
  itemId: string
): Promise<void> {
  const database = await getDatabase();
  const item =
    itemType === 'recipe'
      ? await database.get('recipes', itemId)
      : await database.get('leftovers', itemId);
  if (!item) {
    throw itemType === 'recipe'
      ? new InventoryError('recipeNotFound', 'Recipe not found.')
      : new InventoryError('leftoverNotFound', 'Leftover not found.');
  }
  const candidateId = createId('meal-plan');
  const createdAt = now();
  const candidate: MealPlanCandidate =
    itemType === 'leftover'
      ? {
          id: candidateId,
          itemType,
          itemId,
          portionQuantity: null,
          createdAt,
        }
      : {
          id: candidateId,
          itemType,
          itemId,
          createdAt,
        };
  await commitLocalMutations(database, [
    {
      entityType: 'mealPlanCandidate',
      entityId: candidate.id,
      operation: 'put',
      payload: candidate,
    },
  ]);
}

/**
 * Turns a meal plan candidate into a planned meal, keeping its ID, in one
 * IndexedDB transaction.
 *
 * @param id - The ID of the candidate.
 * @param date - The date, in `YYYY-MM-DD` format.
 * @param mealTime - The meal to plan it for.
 * @param portionQuantity - The leftover portions to allocate. Required for
 *   leftovers and ignored for recipes.
 * @throws `InventoryError` if `date` is not a valid `YYYY-MM-DD` date.
 * @throws `InventoryError` if the candidate or its leftover doesn't exist.
 * @throws `InventoryError` if a leftover's `portionQuantity` is missing or not
 *   positive, or more than its unallocated portions.
 */
export async function scheduleMealPlanCandidate(
  id: string,
  date: string,
  mealTime: MealTime,
  portionQuantity?: number
): Promise<void> {
  validateDateOnly(date);
  const database = await getDatabase();
  const candidate = await database.get('mealPlanCandidates', id);
  if (!candidate) {
    throw new InventoryError(
      'mealPlanCandidateNotFound',
      'Meal plan candidate not found.'
    );
  }
  const scheduledEntry: MealPlanEntry =
    candidate.itemType === 'leftover'
      ? {
          ...candidate,
          date,
          mealTime,
          portionQuantity: validatePortionQuantity(portionQuantity),
        }
      : {
          ...candidate,
          date,
          mealTime,
        };
  if (candidate.itemType === 'leftover') {
    const leftover = await database.get('leftovers', candidate.itemId);
    if (!leftover) {
      throw new InventoryError('leftoverNotFound', 'Leftover not found.');
    }
    await validateLeftoverAllocation(
      database,
      leftover,
      scheduledEntry.itemType === 'leftover'
        ? scheduledEntry.portionQuantity
        : 0,
      candidate.id
    );
  }
  await commitLocalMutations(database, [
    {
      entityType: 'mealPlanEntry',
      entityId: scheduledEntry.id,
      operation: 'put',
      payload: scheduledEntry,
    },
    {
      entityType: 'mealPlanCandidate',
      entityId: id,
      operation: 'delete',
      payload: null,
    },
  ]);
}

/**
 * Turns a planned meal back into an unscheduled candidate, keeping its ID and
 * any leftover portions, in one IndexedDB transaction.
 *
 * @throws `InventoryError` if the planned meal doesn't exist or is a shopping list
 *   item.
 */
export async function moveMealPlanEntryToCandidates(id: string): Promise<void> {
  const database = await getDatabase();
  const entry = await database.get('mealPlanEntries', id);
  if (!entry || entry.itemType === 'ingredient') {
    throw new InventoryError(
      'mealPlanEntryNotFound',
      'Planned meal not found.'
    );
  }
  const candidate: MealPlanCandidate =
    entry.itemType === 'leftover'
      ? {
          id: entry.id,
          itemType: entry.itemType,
          itemId: entry.itemId,
          portionQuantity: entry.portionQuantity,
          createdAt: entry.createdAt,
        }
      : {
          id: entry.id,
          itemType: entry.itemType,
          itemId: entry.itemId,
          createdAt: entry.createdAt,
        };
  await commitLocalMutations(database, [
    {
      entityType: 'mealPlanCandidate',
      entityId: candidate.id,
      operation: 'put',
      payload: candidate,
    },
    {
      entityType: 'mealPlanEntry',
      entityId: id,
      operation: 'delete',
      payload: null,
    },
  ]);
}

/**
 * Deletes a meal plan candidate from IndexedDB. Deleting a candidate that
 * doesn't exist does nothing.
 */
export async function deleteMealPlanCandidate(id: string): Promise<void> {
  const database = await getDatabase();
  await commitLocalMutations(database, [
    {
      entityType: 'mealPlanCandidate',
      entityId: id,
      operation: 'delete',
      payload: null,
    },
  ]);
}

/**
 * Frees every portion of a leftover allocated in the meal plan, in one
 * IndexedDB transaction.
 *
 * Deletes the leftover's planned meals and clears the portions of its
 * candidates, which stay in the candidate list.
 *
 * @throws `InventoryError` if the leftover doesn't exist.
 */
export async function resetLeftoverMealPlanAllocations(
  leftoverId: string
): Promise<void> {
  const database = await getDatabase();
  const leftover = await database.get('leftovers', leftoverId);
  if (!leftover) {
    throw new InventoryError('leftoverNotFound', 'Leftover not found.');
  }
  const [entries, candidates] = await Promise.all([
    database.getAll('mealPlanEntries'),
    database.getAll('mealPlanCandidates'),
  ]);
  const mutations: PendingLocalMutation[] = entries
    .filter(
      (entry) => entry.itemType === 'leftover' && entry.itemId === leftoverId
    )
    .map((entry) => ({
      entityType: 'mealPlanEntry',
      entityId: entry.id,
      operation: 'delete',
      payload: null,
    }));
  for (const candidate of candidates) {
    if (
      candidate.itemType === 'leftover' &&
      candidate.itemId === leftoverId &&
      candidate.portionQuantity !== null
    ) {
      mutations.push({
        entityType: 'mealPlanCandidate',
        entityId: candidate.id,
        operation: 'put',
        payload: { ...candidate, portionQuantity: null },
      });
    }
  }
  await commitLocalMutations(database, mutations);
}

/**
 * Returns the name of the location matching a name, and the mutation that
 * creates a custom location when there is none.
 *
 * Saves nothing. The caller commits `mutations` with the record that uses the
 * location, so a save that fails a later check leaves no unused location.
 *
 * @param database - The open database for the active partition.
 * @param locationName - The location name. Matched by normalized name; a
 *   preset's English name means the preset, and a blank name means the
 *   `Unassigned` preset.
 * @returns The existing location's name, or the trimmed new name, and the
 *   mutations that create it, which are empty when the location exists.
 */
async function resolveLocation(
  database: IDBPDatabase<InventoryDatabase>,
  locationName: string
): Promise<{ name: string; mutations: PendingLocalMutation[] }> {
  const name = canonicalPresetValue(
    'location',
    locationName.trim() || presetValue('location', 'unassigned')
  );
  const normalizedName = normalizeName(name);
  const existing = await database.getFromIndex(
    'locations',
    'by-normalized-name',
    normalizedName
  );
  if (existing) {
    return { name: existing.name, mutations: [] };
  }
  const timestamp = now();
  const location: KitchenLocation = {
    id: createId('location'),
    name,
    normalizedName,
    room: presetValue('room', 'unclassified'),
    source: 'custom',
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  return {
    name,
    mutations: [
      {
        entityType: 'location',
        entityId: location.id,
        operation: 'put',
        payload: location,
      },
    ],
  };
}

/**
 * Returns a trimmed preview image URL after checking that it is an HTTP or
 * HTTPS URL.
 *
 * @returns The trimmed URL, or `null` if `imageUrl` is `null` or blank.
 * @throws `InventoryError` if the URL doesn't use HTTP or HTTPS.
 * @throws `InventoryError` if the value is not a valid URL.
 */
function validateImageUrl(imageUrl: string | null): string | null {
  const value = imageUrl?.trim();
  if (!value) {
    return null;
  }
  try {
    const parsedUrl = new URL(value);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      throw new InventoryError(
        'imageUrlProtocol',
        'Preview image URL must use HTTP or HTTPS.'
      );
    }
  } catch (caught) {
    if (
      caught instanceof Error &&
      caught.message === 'Preview image URL must use HTTP or HTTPS.'
    ) {
      throw caught;
    }
    throw new InventoryError(
      'imageUrlInvalid',
      'Preview image URL must be a valid URL.'
    );
  }
  return value;
}

/**
 * Adds a custom ingredient to the kitchen and saves it to IndexedDB.
 *
 * The ingredient is present when `remainingQuantity` is above zero. Tags are
 * normalized and deduplicated, a blank category becomes the `Other` preset,
 * and a preset's English name becomes its key. Creates the location if it
 * doesn't exist yet, in the same transaction as the ingredient, so a rejected
 * add creates no location.
 *
 * @param name - The ingredient name. Must be unique by normalized name.
 * @param category - The category, such as `preset:ingredientCategory.produce`.
 * @param location - The name of the location it is stored in.
 * @param imageUrl - An HTTP or HTTPS preview image URL, or `null` for none.
 * @param tags - The ingredient tags.
 * @param measurementSystem - The measurement system of `quantityUnit`.
 * @param quantityUnit - The unit of the quantities, such as `g`.
 * @param quantity - The total quantity, zero or more.
 * @param remainingQuantity - The quantity left, from zero to `quantity`.
 * @param defrostTimeMinutes - The defrost time, in minutes. Required and
 *   positive when the location is `Freezer`; otherwise stored as `null`.
 * @throws `InventoryError` if the name is blank or already used.
 * @throws `InventoryError` if the quantities or unit are invalid.
 * @throws `InventoryError` if a freezer item has no positive defrost time.
 * @throws `InventoryError` if `imageUrl` is not a valid HTTP or HTTPS URL.
 */
export async function addIngredient(
  name: string,
  category: string,
  location: string,
  imageUrl: string | null,
  tags: string[],
  measurementSystem: MeasurementSystem,
  quantityUnit: string,
  quantity: number,
  remainingQuantity: number,
  defrostTimeMinutes: number | null
): Promise<void> {
  const database = await getDatabase();
  const normalizedName = normalizeName(name);
  if (!normalizedName) {
    throw new InventoryError(
      'ingredientNameRequired',
      'Ingredient name is required.'
    );
  }
  if (
    await database.getFromIndex(
      'ingredients',
      'by-normalized-name',
      normalizedName
    )
  ) {
    throw new InventoryError(
      'ingredientNameTaken',
      'An ingredient with this name already exists.'
    );
  }
  validateQuantity(quantity, remainingQuantity, quantityUnit);
  const resolvedLocation = await resolveLocation(database, location);
  const resolvedDefrostTime = validateDefrostTime(
    resolvedLocation.name,
    defrostTimeMinutes
  );
  const resolvedImageUrl = validateImageUrl(imageUrl);

  const ingredient: Ingredient = {
    id: createId('ingredient'),
    name: name.trim(),
    normalizedName,
    category: storedCategory('ingredientCategory', category),
    location: resolvedLocation.name,
    imageUrl: resolvedImageUrl,
    tags: [...new Set(tags.map((tag) => normalizeName(tag)).filter(Boolean))],
    measurementSystem,
    quantityUnit,
    quantity,
    remainingQuantity,
    defrostTimeMinutes: resolvedDefrostTime,
    notes: '',
    inKitchen: true,
    present: remainingQuantity > 0,
    source: 'custom',
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    ...resolvedLocation.mutations,
    {
      entityType: 'ingredient',
      entityId: ingredient.id,
      operation: 'put',
      payload: ingredient,
    },
  ]);
}

/**
 * Checks an ingredient's total and remaining quantities and their unit.
 *
 * @throws `InventoryError` if either quantity is negative or not finite.
 * @throws `InventoryError` if `remainingQuantity` is more than `quantity`.
 * @throws `InventoryError` if `quantityUnit` is blank.
 */
function validateQuantity(
  quantity: number,
  remainingQuantity: number,
  quantityUnit: string
): void {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new InventoryError(
      'quantityNegative',
      'Quantity must be zero or greater.'
    );
  }
  if (!Number.isFinite(remainingQuantity) || remainingQuantity < 0) {
    throw new InventoryError(
      'remainingQuantityNegative',
      'Quantity remaining must be zero or greater.'
    );
  }
  if (remainingQuantity > quantity) {
    throw new InventoryError(
      'remainingQuantityExceedsTotal',
      'Quantity remaining cannot exceed the total quantity.'
    );
  }
  if (!quantityUnit.trim()) {
    throw new InventoryError(
      'quantityUnitRequired',
      'Quantity unit is required.'
    );
  }
}

/**
 * Sets an ingredient's quantities and unit, and saves it to IndexedDB. The
 * ingredient is present when `remainingQuantity` is above zero.
 *
 * @throws `InventoryError` if either quantity is negative or not finite, or
 *   `remainingQuantity` is more than `quantity`.
 * @throws `InventoryError` if `quantityUnit` is blank.
 * @throws `InventoryError` if the ingredient doesn't exist.
 */
export async function setIngredientQuantity(
  id: string,
  measurementSystem: MeasurementSystem,
  quantityUnit: string,
  quantity: number,
  remainingQuantity: number
): Promise<void> {
  validateQuantity(quantity, remainingQuantity, quantityUnit);
  const database = await getDatabase();
  const ingredient = await database.get('ingredients', id);
  if (!ingredient) {
    throw new InventoryError('ingredientNotFound', 'Ingredient not found.');
  }

  const updatedIngredient: Ingredient = {
    ...ingredient,
    measurementSystem,
    quantityUnit,
    quantity,
    remainingQuantity,
    present: remainingQuantity > 0,
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    {
      entityType: 'ingredient',
      entityId: id,
      operation: 'put',
      payload: updatedIngredient,
    },
  ]);
}

/**
 * Marks an ingredient as present or used up, and saves it to IndexedDB.
 *
 * For an ingredient with tracked quantities, marking it used up sets the
 * remaining quantity to `0`, and marking it present refills an empty one to
 * its total quantity. An ingredient whose total is `0` stays absent.
 *
 * @throws `InventoryError` if the ingredient doesn't exist.
 */
export async function setIngredientPresent(
  id: string,
  present: boolean
): Promise<void> {
  const database = await getDatabase();
  const ingredient = await database.get('ingredients', id);
  if (!ingredient) {
    throw new InventoryError('ingredientNotFound', 'Ingredient not found.');
  }

  let nextPresent = present;
  let nextRemainingQuantity = ingredient.remainingQuantity;
  if (ingredient.quantity !== null && ingredient.remainingQuantity !== null) {
    nextRemainingQuantity = present
      ? ingredient.remainingQuantity > 0
        ? ingredient.remainingQuantity
        : ingredient.quantity
      : 0;
    nextPresent = nextRemainingQuantity > 0;
  }
  const updatedIngredient: Ingredient = {
    ...ingredient,
    present: nextPresent,
    remainingQuantity: nextRemainingQuantity,
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    {
      entityType: 'ingredient',
      entityId: id,
      operation: 'put',
      payload: updatedIngredient,
    },
  ]);
}

/**
 * Adds a catalog ingredient to the kitchen and marks it present, saving it to
 * IndexedDB. Its quantities are left unchanged.
 *
 * @throws `InventoryError` if the ingredient doesn't exist.
 */
export async function addIngredientToKitchen(id: string): Promise<void> {
  const database = await getDatabase();
  const ingredient = await database.get('ingredients', id);
  if (!ingredient) {
    throw new InventoryError('ingredientNotFound', 'Ingredient not found.');
  }
  const updatedIngredient: Ingredient = {
    ...ingredient,
    inKitchen: true,
    present: true,
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    {
      entityType: 'ingredient',
      entityId: id,
      operation: 'put',
      payload: updatedIngredient,
    },
  ]);
}

/**
 * Sets or clears an ingredient's preview image, and saves it to IndexedDB.
 *
 * @param id - The ingredient ID.
 * @param imageUrl - An HTTP or HTTPS URL, or `null` or blank to clear it.
 * @throws `InventoryError` if the ingredient doesn't exist.
 * @throws `InventoryError` if `imageUrl` is not a valid HTTP or HTTPS URL.
 */
export async function setIngredientImage(
  id: string,
  imageUrl: string | null
): Promise<void> {
  const database = await getDatabase();
  const ingredient = await database.get('ingredients', id);
  if (!ingredient) {
    throw new InventoryError('ingredientNotFound', 'Ingredient not found.');
  }
  const updatedIngredient: Ingredient = {
    ...ingredient,
    imageUrl: validateImageUrl(imageUrl),
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    {
      entityType: 'ingredient',
      entityId: id,
      operation: 'put',
      payload: updatedIngredient,
    },
  ]);
}

/**
 * Updates an ingredient's details from a form draft, and saves it to
 * IndexedDB.
 *
 * Quantities are optional, but the total and remaining quantity must be set
 * or left empty together. When they are set, the ingredient is present if the
 * remaining quantity is above zero; otherwise its presence is unchanged.
 * Creates the location if it doesn't exist yet, in the same transaction as
 * the ingredient, so a rejected update creates no location.
 *
 * @throws `InventoryError` if the ingredient doesn't exist.
 * @throws `InventoryError` if the name is blank or used by another ingredient.
 * @throws `InventoryError` if only one quantity is set, or the quantities or unit are
 *   invalid.
 * @throws `InventoryError` if a freezer item has no positive defrost time.
 * @throws `InventoryError` if the image URL is not a valid HTTP or HTTPS URL.
 */
export async function updateIngredient(
  id: string,
  draft: IngredientUpdateDraft
): Promise<void> {
  const database = await getDatabase();
  const ingredient = await database.get('ingredients', id);
  if (!ingredient) {
    throw new InventoryError('ingredientNotFound', 'Ingredient not found.');
  }
  const name = draft.name.trim();
  const normalizedName = normalizeName(name);
  if (!normalizedName) {
    throw new InventoryError(
      'ingredientNameRequired',
      'Ingredient name is required.'
    );
  }
  const duplicate = await database.getFromIndex(
    'ingredients',
    'by-normalized-name',
    normalizedName
  );
  if (duplicate && duplicate.id !== id) {
    throw new InventoryError(
      'ingredientNameTaken',
      'An ingredient with this name already exists.'
    );
  }
  if (draft.quantity === null || draft.remainingQuantity === null) {
    if (draft.quantity !== null || draft.remainingQuantity !== null) {
      throw new InventoryError(
        'quantityIncomplete',
        'Set both total and remaining quantity or leave both empty.'
      );
    }
  } else {
    validateQuantity(
      draft.quantity,
      draft.remainingQuantity,
      draft.quantityUnit
    );
  }
  const location = await resolveLocation(database, draft.location);
  const defrostTimeMinutes = validateDefrostTime(
    location.name,
    draft.defrostTimeMinutes
  );
  const updatedIngredient: Ingredient = {
    ...ingredient,
    name,
    normalizedName,
    category: storedCategory('ingredientCategory', draft.category),
    location: location.name,
    imageUrl: validateImageUrl(draft.imageUrl),
    tags: [
      ...new Set(draft.tags.map((tag) => normalizeName(tag)).filter(Boolean)),
    ],
    measurementSystem: draft.measurementSystem,
    quantityUnit: draft.quantityUnit.trim(),
    quantity: draft.quantity,
    remainingQuantity: draft.remainingQuantity,
    present:
      draft.quantity !== null && draft.remainingQuantity !== null
        ? draft.remainingQuantity > 0
        : ingredient.present,
    defrostTimeMinutes,
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    ...location.mutations,
    {
      entityType: 'ingredient',
      entityId: id,
      operation: 'put',
      payload: updatedIngredient,
    },
  ]);
}

/**
 * Adds a custom tool that the user owns, and saves it to IndexedDB.
 *
 * Only tools in the `Containers` preset category keep a capacity. A blank
 * category becomes the `Other` preset, and a preset's English name becomes
 * its key. Creates the location if it doesn't exist yet, in the same
 * transaction as the tool, so a rejected add creates no location.
 *
 * @param name - The tool name. Must be unique by normalized name.
 * @param category - The category, such as `preset:toolCategory.cookware`.
 * @param location - The name of the location it is stored in.
 * @param imageUrl - An HTTP or HTTPS preview image URL, or `null` for none.
 * @param capacityMeasurementSystem - The measurement system of the capacity.
 *   Defaults to `metric` for containers.
 * @param capacityUnit - The capacity unit, such as `L`. Required for
 *   containers.
 * @param capacity - The capacity. Required and positive for containers.
 * @throws `InventoryError` if the name is blank or already used.
 * @throws `InventoryError` if a container has no positive capacity or no unit.
 * @throws `InventoryError` if `imageUrl` is not a valid HTTP or HTTPS URL.
 */
export async function addTool(
  name: string,
  category: string,
  location: string,
  imageUrl: string | null,
  capacityMeasurementSystem: MeasurementSystem | null = null,
  capacityUnit: string | null = null,
  capacity: number | null = null
): Promise<void> {
  const database = await getDatabase();
  const normalizedName = normalizeName(name);
  if (!normalizedName) {
    throw new InventoryError('toolNameRequired', 'Tool name is required.');
  }
  if (
    await database.getFromIndex('tools', 'by-normalized-name', normalizedName)
  ) {
    throw new InventoryError(
      'toolNameTaken',
      'A tool with this name already exists.'
    );
  }
  const storedToolCategory = storedCategory('toolCategory', category);
  const isContainer = isContainerCategory(storedToolCategory);
  if (isContainer) {
    validateCapacity(capacity, capacityUnit);
  }
  const resolvedLocation = await resolveLocation(database, location);
  const resolvedImageUrl = validateImageUrl(imageUrl);

  const tool: CookingTool = {
    id: createId('tool'),
    name: name.trim(),
    normalizedName,
    category: storedToolCategory,
    location: resolvedLocation.name,
    imageUrl: resolvedImageUrl,
    capacityMeasurementSystem: isContainer
      ? (capacityMeasurementSystem ?? 'metric')
      : null,
    capacityUnit: isContainer ? capacityUnit : null,
    capacity: isContainer ? capacity : null,
    notes: '',
    owned: true,
    source: 'custom',
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    ...resolvedLocation.mutations,
    {
      entityType: 'tool',
      entityId: tool.id,
      operation: 'put',
      payload: tool,
    },
  ]);
}

/**
 * Checks a container's capacity and unit.
 *
 * @throws `InventoryError` if `capacity` is `null`, not finite or not above zero.
 * @throws `InventoryError` if `capacityUnit` is `null` or blank.
 */
function validateCapacity(
  capacity: number | null,
  capacityUnit: string | null
): void {
  if (capacity === null || !Number.isFinite(capacity) || capacity <= 0) {
    throw new InventoryError(
      'capacityInvalid',
      'Container capacity must be greater than zero.'
    );
  }
  if (!capacityUnit?.trim()) {
    throw new InventoryError(
      'capacityUnitRequired',
      'Container capacity unit is required.'
    );
  }
}

/**
 * Sets a container tool's capacity, and saves it to IndexedDB.
 *
 * @throws `InventoryError` if `capacity` is not positive or `capacityUnit` is blank.
 * @throws `InventoryError` if the tool doesn't exist.
 * @throws `InventoryError` if the tool is not in the `Containers` category.
 */
export async function setToolCapacity(
  id: string,
  measurementSystem: MeasurementSystem,
  capacityUnit: string,
  capacity: number
): Promise<void> {
  validateCapacity(capacity, capacityUnit);
  const database = await getDatabase();
  const tool = await database.get('tools', id);
  if (!tool) {
    throw new InventoryError('toolNotFound', 'Tool not found.');
  }
  if (!isContainerCategory(tool.category)) {
    throw new InventoryError(
      'capacityContainersOnly',
      'Only container tools can have a capacity.'
    );
  }

  const updatedTool: CookingTool = {
    ...tool,
    capacityMeasurementSystem: measurementSystem,
    capacityUnit,
    capacity,
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    {
      entityType: 'tool',
      entityId: id,
      operation: 'put',
      payload: updatedTool,
    },
  ]);
}

/**
 * Sets whether the user owns a tool, and saves it to IndexedDB.
 *
 * @throws `InventoryError` if the tool doesn't exist.
 */
export async function setToolOwned(id: string, owned: boolean): Promise<void> {
  const database = await getDatabase();
  const tool = await database.get('tools', id);
  if (!tool) {
    throw new InventoryError('toolNotFound', 'Tool not found.');
  }
  const updatedTool: CookingTool = { ...tool, owned, updatedAt: now() };
  await commitLocalMutations(database, [
    {
      entityType: 'tool',
      entityId: id,
      operation: 'put',
      payload: updatedTool,
    },
  ]);
}

/**
 * Sets or clears a tool's preview image, and saves it to IndexedDB.
 *
 * @param id - The tool ID.
 * @param imageUrl - An HTTP or HTTPS URL, or `null` or blank to clear it.
 * @throws `InventoryError` if the tool doesn't exist.
 * @throws `InventoryError` if `imageUrl` is not a valid HTTP or HTTPS URL.
 */
export async function setToolImage(
  id: string,
  imageUrl: string | null
): Promise<void> {
  const database = await getDatabase();
  const tool = await database.get('tools', id);
  if (!tool) {
    throw new InventoryError('toolNotFound', 'Tool not found.');
  }
  const updatedTool: CookingTool = {
    ...tool,
    imageUrl: validateImageUrl(imageUrl),
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    {
      entityType: 'tool',
      entityId: id,
      operation: 'put',
      payload: updatedTool,
    },
  ]);
}

/**
 * Updates a tool's details from a form draft, and saves it to IndexedDB.
 *
 * Only tools in the `Containers` preset category keep a capacity; it is
 * cleared for other categories. A blank category becomes the `Other` preset,
 * and a preset's English name becomes its key. Creates the location if it
 * doesn't exist yet, in the same transaction as the tool, so a rejected
 * update creates no location.
 *
 * @throws `InventoryError` if the tool doesn't exist.
 * @throws `InventoryError` if the name is blank or used by another tool.
 * @throws `InventoryError` if a container has no positive capacity or no unit.
 * @throws `InventoryError` if the image URL is not a valid HTTP or HTTPS URL.
 */
export async function updateTool(
  id: string,
  draft: ToolUpdateDraft
): Promise<void> {
  const database = await getDatabase();
  const tool = await database.get('tools', id);
  if (!tool) {
    throw new InventoryError('toolNotFound', 'Tool not found.');
  }
  const name = draft.name.trim();
  const normalizedName = normalizeName(name);
  if (!normalizedName) {
    throw new InventoryError('toolNameRequired', 'Tool name is required.');
  }
  const duplicate = await database.getFromIndex(
    'tools',
    'by-normalized-name',
    normalizedName
  );
  if (duplicate && duplicate.id !== id) {
    throw new InventoryError(
      'toolNameTaken',
      'A tool with this name already exists.'
    );
  }
  const category = storedCategory('toolCategory', draft.category);
  const isContainer = isContainerCategory(category);
  if (isContainer) {
    validateCapacity(draft.capacity, draft.capacityUnit);
  }
  const location = await resolveLocation(database, draft.location);
  const updatedTool: CookingTool = {
    ...tool,
    name,
    normalizedName,
    category,
    location: location.name,
    imageUrl: validateImageUrl(draft.imageUrl),
    capacityMeasurementSystem: isContainer
      ? (draft.capacityMeasurementSystem ?? 'metric')
      : null,
    capacityUnit: isContainer ? draft.capacityUnit : null,
    capacity: isContainer ? draft.capacity : null,
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    ...location.mutations,
    {
      entityType: 'tool',
      entityId: id,
      operation: 'put',
      payload: updatedTool,
    },
  ]);
}

/**
 * Creates or updates a recipe from a form draft, and saves it to IndexedDB in
 * one transaction.
 *
 * IDs and tags are deduplicated. An existing recipe keeps its ID, favorite
 * and collection status, and is removed from the chapters of any books it is
 * taken out of. A new recipe starts in the collection.
 *
 * @param draft - The recipe details.
 * @param existingId - The ID of the recipe to update. When left out, a new
 *   recipe is created.
 * @throws `InventoryError` if the draft is invalid.
 * @throws `InventoryError` if no recipe has `existingId`, such as when it was
 *   deleted in another tab.
 * @throws `InventoryError` if a selected recipe book is missing or not in the
 *   collection.
 */
export async function saveRecipe(
  draft: RecipeDraft,
  existingId?: string
): Promise<void> {
  const validation = validateRecipeDraft(draft);
  if (!validation.valid) {
    throw new InventoryError('recipeInvalid', validation.errors.join(' '));
  }

  const database = await getDatabase();
  const existing = existingId
    ? await database.get('recipes', existingId)
    : undefined;
  if (existingId && !existing) {
    throw new InventoryError('recipeNotFound', 'Recipe not found.');
  }
  const selectedBooks = await Promise.all(
    draft.bookIds.map((id) => database.get('recipeBooks', id))
  );
  if (selectedBooks.some((book) => !book?.inCollection)) {
    throw new InventoryError(
      'recipeBooksNotInCollection',
      'Every selected recipe book must be in your collection.'
    );
  }
  const timestamp = now();
  const recipeRecord: Recipe = {
    id: existing?.id ?? createId('recipe'),
    title: draft.title.trim(),
    category: canonicalPresetValue('recipeCategory', draft.category.trim()),
    description: draft.description.trim(),
    imageUrl: draft.imageUrl?.trim() || null,
    instructions: draft.instructions
      .map((instruction) => instruction.trim())
      .filter(Boolean),
    servings: draft.servings,
    prepTimeMinutes: draft.prepTimeMinutes,
    cookTimeMinutes: draft.cookTimeMinutes,
    estimatedCostPerServing: draft.estimatedCostPerServing,
    favorite: existing?.favorite ?? false,
    inCollection: existing?.inCollection ?? true,
    bookIds: [...new Set(draft.bookIds)],
    requiredIngredientIds: [...new Set(draft.requiredIngredientIds)],
    optionalIngredientIds: [...new Set(draft.optionalIngredientIds)],
    ingredientQuantities: draft.ingredientQuantities.map((amount) => ({
      ingredientId: amount.ingredientId,
      quantity: amount.quantity,
      unit: amount.unit.trim(),
      estimatedCost: amount.estimatedCost,
    })),
    requiredToolIds: [...new Set(draft.requiredToolIds)],
    tags: [
      ...new Set(draft.tags.map((tag) => normalizeName(tag)).filter(Boolean)),
    ],
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
  const mutations: PendingLocalMutation[] = [
    {
      entityType: 'recipe',
      entityId: recipeRecord.id,
      operation: 'put',
      payload: recipeRecord,
    },
  ];
  if (existing) {
    const removedBookIds = existing.bookIds.filter(
      (bookId) => !recipeRecord.bookIds.includes(bookId)
    );
    const removedBooks = await Promise.all(
      removedBookIds.map((bookId) => database.get('recipeBooks', bookId))
    );
    for (const book of removedBooks.filter(
      (candidate): candidate is RecipeBook => Boolean(candidate)
    )) {
      const updatedBook: RecipeBook = {
        ...book,
        chapters: book.chapters.map((chapter) => ({
          ...chapter,
          recipeIds: chapter.recipeIds.filter(
            (recipeId) => recipeId !== existing.id
          ),
          pageNumbers: Object.fromEntries(
            Object.entries(chapter.pageNumbers).filter(
              ([recipeId]) => recipeId !== existing.id
            )
          ),
        })),
        updatedAt: timestamp,
      };
      mutations.push({
        entityType: 'recipeBook',
        entityId: updatedBook.id,
        operation: 'put',
        payload: updatedBook,
      });
    }
  }
  await commitLocalMutations(database, mutations);
}

/**
 * Creates a custom recipe book in the collection, and saves it to IndexedDB.
 * Chapters without an ID get a new one.
 *
 * @throws `InventoryError` if the draft is invalid.
 * @throws `InventoryError` if the cover image URL is not a valid HTTP or HTTPS URL.
 * @throws `InventoryError` if another book has the same normalized title.
 */
export async function saveRecipeBook(draft: RecipeBookDraft): Promise<void> {
  const validation = validateRecipeBookDraft(draft);
  if (!validation.valid) {
    throw new InventoryError('recipeBookInvalid', validation.errors.join(' '));
  }
  const title = draft.title.trim();
  const description = draft.description.trim();
  const coverImageUrl = validateImageUrl(draft.coverImageUrl);

  const database = await getDatabase();
  const normalizedTitle = normalizeName(title);
  if (
    await database.getFromIndex(
      'recipeBooks',
      'by-normalized-title',
      normalizedTitle
    )
  ) {
    throw new InventoryError(
      'recipeBookTitleTaken',
      'A recipe book with this title already exists.'
    );
  }
  const timestamp = now();
  const book: RecipeBook = {
    id: createId('recipe-book'),
    title,
    normalizedTitle,
    description,
    coverImageUrl,
    category: draft.category.trim(),
    tags: [
      ...new Set(draft.tags.map((tag) => normalizeName(tag)).filter(Boolean)),
    ],
    chapters: draft.chapters.map((chapter) => ({
      id: chapter.id ?? createId('recipe-book-chapter'),
      title: chapter.title.trim(),
      recipeIds: [...new Set(chapter.recipeIds)],
      pageNumbers: { ...chapter.pageNumbers },
    })),
    publication: draft.publication
      ? {
          author: draft.publication.author.trim(),
          publisher: draft.publication.publisher.trim(),
          year: draft.publication.year,
        }
      : null,
    source: 'custom',
    inCollection: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await commitLocalMutations(database, [
    {
      entityType: 'recipeBook',
      entityId: book.id,
      operation: 'put',
      payload: book,
    },
  ]);
}

/**
 * Updates a recipe book's details and chapters from a form draft, and saves
 * it to IndexedDB. Chapters without an ID get a new one.
 *
 * @throws `InventoryError` if the draft is invalid.
 * @throws `InventoryError` if the book doesn't exist.
 * @throws `InventoryError` if another book has the same normalized title.
 * @throws `InventoryError` if a chapter includes a recipe that isn't in the book.
 * @throws `InventoryError` if the cover image URL is not a valid HTTP or HTTPS URL.
 */
export async function updateRecipeBook(
  id: string,
  draft: RecipeBookDraft
): Promise<void> {
  const validation = validateRecipeBookDraft(draft);
  if (!validation.valid) {
    throw new InventoryError('recipeBookInvalid', validation.errors.join(' '));
  }
  const database = await getDatabase();
  const [book, recipes] = await Promise.all([
    database.get('recipeBooks', id),
    database.getAll('recipes'),
  ]);
  if (!book) {
    throw new InventoryError('recipeBookNotFound', 'Recipe book not found.');
  }
  const normalizedTitle = normalizeName(draft.title);
  const matchingTitle = await database.getFromIndex(
    'recipeBooks',
    'by-normalized-title',
    normalizedTitle
  );
  if (matchingTitle && matchingTitle.id !== id) {
    throw new InventoryError(
      'recipeBookTitleTaken',
      'A recipe book with this title already exists.'
    );
  }
  const bookRecipeIds = new Set(
    recipes
      .filter((recipe) => recipe.bookIds.includes(id))
      .map((recipe) => recipe.id)
  );
  if (
    draft.chapters.some((chapter) =>
      chapter.recipeIds.some((recipeId) => !bookRecipeIds.has(recipeId))
    )
  ) {
    throw new InventoryError(
      'chapterRecipesOutsideBook',
      'Chapters can only include recipes from this recipe book.'
    );
  }
  const updatedBook: RecipeBook = {
    ...book,
    title: draft.title.trim(),
    normalizedTitle,
    description: draft.description.trim(),
    coverImageUrl: validateImageUrl(draft.coverImageUrl),
    category: draft.category.trim(),
    tags: [
      ...new Set(draft.tags.map((tag) => normalizeName(tag)).filter(Boolean)),
    ],
    chapters: draft.chapters.map((chapter) => ({
      id: chapter.id ?? createId('recipe-book-chapter'),
      title: chapter.title.trim(),
      recipeIds: [...new Set(chapter.recipeIds)],
      pageNumbers: { ...chapter.pageNumbers },
    })),
    publication: draft.publication
      ? {
          author: draft.publication.author.trim(),
          publisher: draft.publication.publisher.trim(),
          year: draft.publication.year,
        }
      : null,
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    {
      entityType: 'recipeBook',
      entityId: id,
      operation: 'put',
      payload: updatedBook,
    },
  ]);
}

/**
 * Adds a recipe book to the user's collection, and saves it to IndexedDB.
 *
 * @throws `InventoryError` if the book doesn't exist.
 */
export async function addRecipeBookToCollection(id: string): Promise<void> {
  const database = await getDatabase();
  const book = await database.get('recipeBooks', id);
  if (!book) {
    throw new InventoryError('recipeBookNotFound', 'Recipe book not found.');
  }
  const updatedBook: RecipeBook = {
    ...book,
    inCollection: true,
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    {
      entityType: 'recipeBook',
      entityId: id,
      operation: 'put',
      payload: updatedBook,
    },
  ]);
}

/**
 * Adds a recipe to the user's collection, and saves it to IndexedDB.
 *
 * @throws `InventoryError` if the recipe doesn't exist.
 */
export async function addRecipeToCollection(id: string): Promise<void> {
  const database = await getDatabase();
  const recipe = await database.get('recipes', id);
  if (!recipe) {
    throw new InventoryError('recipeNotFound', 'Recipe not found.');
  }
  const updatedRecipe: Recipe = {
    ...recipe,
    inCollection: true,
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    {
      entityType: 'recipe',
      entityId: id,
      operation: 'put',
      payload: updatedRecipe,
    },
  ]);
}

/**
 * Removes a library recipe book from the user's collection, and saves it to
 * IndexedDB. The book and its recipes are kept.
 *
 * @throws `InventoryError` if the book doesn't exist.
 * @throws `InventoryError` if the book is a custom book, which must be deleted instead.
 */
export async function removeRecipeBookFromCollection(
  id: string
): Promise<void> {
  const database = await getDatabase();
  const book = await database.get('recipeBooks', id);
  if (!book) {
    throw new InventoryError('recipeBookNotFound', 'Recipe book not found.');
  }
  if (book.source !== 'library') {
    throw new InventoryError(
      'customRecipeBookRemove',
      'Custom recipe books must be deleted instead.'
    );
  }
  const updatedBook: RecipeBook = {
    ...book,
    inCollection: false,
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    {
      entityType: 'recipeBook',
      entityId: id,
      operation: 'put',
      payload: updatedBook,
    },
  ]);
}

/**
 * Deletes a custom recipe book and removes it from its recipes, in one
 * IndexedDB transaction. The recipes are kept.
 *
 * @throws `InventoryError` if the book doesn't exist.
 * @throws `InventoryError` if the book is a library book, which can only be removed
 *   from the collection.
 */
export async function deleteRecipeBook(id: string): Promise<void> {
  const database = await getDatabase();
  const book = await database.get('recipeBooks', id);
  if (!book) {
    throw new InventoryError('recipeBookNotFound', 'Recipe book not found.');
  }
  if (book.source !== 'custom') {
    throw new InventoryError(
      'libraryRecipeBookDelete',
      'Library recipe books can only be removed from your collection.'
    );
  }
  const recipes = await database.getAll('recipes');
  const mutations: PendingLocalMutation[] = [
    {
      entityType: 'recipeBook',
      entityId: id,
      operation: 'delete',
      payload: null,
    },
  ];
  for (const recipe of recipes.filter((candidate) =>
    candidate.bookIds.includes(id)
  )) {
    mutations.push({
      entityType: 'recipe',
      entityId: recipe.id,
      operation: 'put',
      payload: {
        ...recipe,
        bookIds: recipe.bookIds.filter((bookId) => bookId !== id),
        updatedAt: now(),
      },
    });
  }
  await commitLocalMutations(database, mutations);
}

/**
 * Sets whether a recipe is a favorite, and saves it to IndexedDB.
 *
 * @throws `InventoryError` if the recipe doesn't exist.
 */
export async function setRecipeFavorite(
  id: string,
  favorite: boolean
): Promise<void> {
  const database = await getDatabase();
  const recipe = await database.get('recipes', id);
  if (!recipe) {
    throw new InventoryError('recipeNotFound', 'Recipe not found.');
  }
  const updatedRecipe: Recipe = {
    ...recipe,
    favorite,
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    {
      entityType: 'recipe',
      entityId: id,
      operation: 'put',
      payload: updatedRecipe,
    },
  ]);
}

/**
 * Deletes a recipe, its planned meals and candidates, and its place in book
 * chapters, in one IndexedDB transaction.
 */
export async function deleteRecipe(id: string): Promise<void> {
  const database = await getDatabase();
  const [entries, candidates, books] = await Promise.all([
    database.getAll('mealPlanEntries'),
    database.getAll('mealPlanCandidates'),
    database.getAll('recipeBooks'),
  ]);
  const mutations: PendingLocalMutation[] = [
    {
      entityType: 'recipe',
      entityId: id,
      operation: 'delete',
      payload: null,
    },
    ...entries
      .filter((entry) => entry.itemType === 'recipe' && entry.itemId === id)
      .map((entry): PendingLocalMutation => ({
        entityType: 'mealPlanEntry',
        entityId: entry.id,
        operation: 'delete',
        payload: null,
      })),
    ...candidates
      .filter(
        (candidate) =>
          candidate.itemType === 'recipe' && candidate.itemId === id
      )
      .map((candidate): PendingLocalMutation => ({
        entityType: 'mealPlanCandidate',
        entityId: candidate.id,
        operation: 'delete',
        payload: null,
      })),
  ];
  for (const book of books.filter((candidate) =>
    candidate.chapters.some((chapter) => chapter.recipeIds.includes(id))
  )) {
    mutations.push({
      entityType: 'recipeBook',
      entityId: book.id,
      operation: 'put',
      payload: {
        ...book,
        chapters: book.chapters.map((chapter) => ({
          ...chapter,
          recipeIds: chapter.recipeIds.filter((recipeId) => recipeId !== id),
          pageNumbers: Object.fromEntries(
            Object.entries(chapter.pageNumbers).filter(
              ([recipeId]) => recipeId !== id
            )
          ),
        })),
        updatedAt: now(),
      },
    });
  }
  await commitLocalMutations(database, mutations);
}

/**
 * Checks a leftover draft.
 *
 * @throws `InventoryError` if the name or unit is blank.
 * @throws `InventoryError` if the quantity is not above zero.
 * @throws `InventoryError` if the cooked or eat-by date is not a valid `YYYY-MM-DD`
 *   date, or the eat-by date is before the cooked date.
 * @throws `InventoryError` if a frozen leftover has no positive defrost time.
 */
function validateLeftoverDraft(draft: LeftoverDraft): void {
  if (!draft.name.trim()) {
    throw new InventoryError('leftoverNameRequired', 'Dish name is required.');
  }
  if (!Number.isFinite(draft.quantity) || draft.quantity <= 0) {
    throw new InventoryError(
      'leftoverQuantityInvalid',
      'Quantity must be greater than zero.'
    );
  }
  if (!draft.unit.trim()) {
    throw new InventoryError(
      'quantityUnitRequired',
      'Quantity unit is required.'
    );
  }
  validateDateOnly(draft.cookedOn, 'cookedOnInvalid');
  validateDateOnly(draft.eatBy, 'eatByInvalid');
  if (draft.eatBy < draft.cookedOn) {
    throw new InventoryError(
      'eatByBeforeCookedOn',
      'Eat-by date cannot be before the cooked date.'
    );
  }
  validateDefrostTime(storageLocation(draft.storage), draft.defrostTimeMinutes);
}

/**
 * Returns the defrost time to store for an item, which only freezer items
 * have.
 *
 * @param location - The item's location, or a leftover's storage area as
 *   `storageLocation` returns it. Only the `Freezer` preset needs a defrost
 *   time.
 * @param defrostTimeMinutes - The defrost time, in minutes.
 * @returns `defrostTimeMinutes` for freezer items, otherwise `null`.
 * @throws `InventoryError` if a freezer item's defrost time is `null` or not
 *   positive.
 */
function validateDefrostTime(
  location: string,
  defrostTimeMinutes: number | null
): number | null {
  if (!isFreezerLocation(location)) {
    return null;
  }
  if (
    defrostTimeMinutes === null ||
    !Number.isFinite(defrostTimeMinutes) ||
    defrostTimeMinutes <= 0
  ) {
    throw new InventoryError(
      'defrostTimeInvalid',
      'Defrost time must be greater than zero for freezer items.'
    );
  }
  return defrostTimeMinutes;
}

/**
 * Creates or updates a leftover from a form draft, and saves it to IndexedDB.
 *
 * @param draft - The leftover details.
 * @param existingId - The ID of the leftover to update. When left out, a new
 *   leftover is created.
 * @throws `InventoryError` if the draft is invalid.
 * @throws `InventoryError` if no leftover has `existingId`, such as when it
 *   was deleted in another tab.
 * @throws `InventoryError` if the selected container doesn't exist or isn't in the
 *   `Containers` category.
 * @throws `InventoryError` if an updated quantity is less than the portions already
 *   allocated in the meal plan.
 * @throws `InventoryError` if the image URL is not a valid HTTP or HTTPS URL.
 */
export async function saveLeftover(
  draft: LeftoverDraft,
  existingId?: string
): Promise<void> {
  validateLeftoverDraft(draft);
  const database = await getDatabase();
  const existing = existingId
    ? await database.get('leftovers', existingId)
    : undefined;
  if (existingId && !existing) {
    throw new InventoryError('leftoverNotFound', 'Leftover not found.');
  }
  const timestamp = now();
  if (draft.containerToolId) {
    const container = await database.get('tools', draft.containerToolId);
    if (!container || !isContainerCategory(container.category)) {
      throw new InventoryError(
        'containerNotFound',
        'Selected container was not found.'
      );
    }
  }
  if (existing) {
    await validateLeftoverAllocation(
      database,
      {
        id: existing.id,
        quantity: draft.quantity,
        unit: draft.unit.trim(),
      },
      0
    );
  }

  const leftover: Leftover = {
    id: existing?.id ?? createId('leftover'),
    name: draft.name.trim(),
    storage: draft.storage,
    imageUrl: validateImageUrl(draft.imageUrl),
    quantity: draft.quantity,
    unit: draft.unit.trim(),
    containerToolId: draft.containerToolId,
    cookedOn: draft.cookedOn,
    eatBy: draft.eatBy,
    defrostTimeMinutes: validateDefrostTime(
      storageLocation(draft.storage),
      draft.defrostTimeMinutes
    ),
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
  await commitLocalMutations(database, [
    {
      entityType: 'leftover',
      entityId: leftover.id,
      operation: 'put',
      payload: leftover,
    },
  ]);
}

/**
 * Deletes a leftover and its planned meals and candidates, in one IndexedDB
 * transaction.
 */
export async function deleteLeftover(id: string): Promise<void> {
  const database = await getDatabase();
  const [entries, candidates] = await Promise.all([
    database.getAll('mealPlanEntries'),
    database.getAll('mealPlanCandidates'),
  ]);
  await commitLocalMutations(database, [
    {
      entityType: 'leftover',
      entityId: id,
      operation: 'delete',
      payload: null,
    },
    ...entries
      .filter((entry) => entry.itemType === 'leftover' && entry.itemId === id)
      .map((entry): PendingLocalMutation => ({
        entityType: 'mealPlanEntry',
        entityId: entry.id,
        operation: 'delete',
        payload: null,
      })),
    ...candidates
      .filter(
        (candidate) =>
          candidate.itemType === 'leftover' && candidate.itemId === id
      )
      .map((candidate): PendingLocalMutation => ({
        entityType: 'mealPlanCandidate',
        entityId: candidate.id,
        operation: 'delete',
        payload: null,
      })),
  ]);
}

/**
 * Creates or updates a kitchen location, and saves it to IndexedDB in one
 * transaction.
 *
 * Renaming a location also moves the ingredients and tools stored there to
 * the new name. A preset's English name, as the name or the room, becomes its
 * key.
 *
 * @param draft - The location details.
 * @param existingId - The ID of the location to update. When left out, a new
 *   custom location is created.
 * @throws `InventoryError` if the name or room is blank.
 * @throws `InventoryError` if `existingId` is given but no location has it.
 * @throws `InventoryError` if another location has the same normalized name.
 */
export async function saveLocation(
  draft: KitchenLocationDraft,
  existingId?: string
): Promise<void> {
  const name = canonicalPresetValue('location', draft.name.trim());
  const room = canonicalPresetValue('room', draft.room.trim());
  if (!name) {
    throw new InventoryError(
      'locationNameRequired',
      'Location name is required.'
    );
  }
  if (!room) {
    throw new InventoryError('locationRoomRequired', 'Room is required.');
  }

  const database = await getDatabase();
  const existing = existingId
    ? await database.get('locations', existingId)
    : undefined;
  if (existingId && !existing) {
    throw new InventoryError('locationNotFound', 'Location not found.');
  }
  const normalizedName = normalizeName(name);
  const duplicate = await database.getFromIndex(
    'locations',
    'by-normalized-name',
    normalizedName
  );
  if (duplicate && duplicate.id !== existingId) {
    throw new InventoryError(
      'locationNameTaken',
      'A location with this name already exists.'
    );
  }

  const timestamp = now();
  const location: KitchenLocation = {
    id: existing?.id ?? createId('location'),
    name,
    normalizedName,
    room,
    source: existing?.source ?? 'custom',
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
  const mutations: PendingLocalMutation[] = [
    {
      entityType: 'location',
      entityId: location.id,
      operation: 'put',
      payload: location,
    },
  ];

  if (existing && existing.normalizedName !== normalizedName) {
    const [ingredients, tools] = await Promise.all([
      database.getAll('ingredients'),
      database.getAll('tools'),
    ]);
    for (const ingredient of ingredients.filter(
      (candidate) =>
        normalizeName(candidate.location) === existing.normalizedName
    )) {
      mutations.push({
        entityType: 'ingredient',
        entityId: ingredient.id,
        operation: 'put',
        payload: {
          ...ingredient,
          location: name,
          updatedAt: timestamp,
        },
      });
    }
    for (const tool of tools.filter(
      (candidate) =>
        normalizeName(candidate.location) === existing.normalizedName
    )) {
      mutations.push({
        entityType: 'tool',
        entityId: tool.id,
        operation: 'put',
        payload: {
          ...tool,
          location: name,
          updatedAt: timestamp,
        },
      });
    }
  }
  await commitLocalMutations(database, mutations);
}

/**
 * Deletes a kitchen location from IndexedDB.
 *
 * @throws `InventoryError` if the location doesn't exist.
 * @throws `InventoryError` if any ingredient or tool is still stored there.
 */
export async function deleteLocation(id: string): Promise<void> {
  const database = await getDatabase();
  const transaction = database.transaction(
    ['locations', 'ingredients', 'tools'],
    'readwrite'
  );
  const location = await transaction.objectStore('locations').get(id);
  if (!location) {
    throw new InventoryError('locationNotFound', 'Location not found.');
  }
  const [ingredients, tools] = await Promise.all([
    transaction.objectStore('ingredients').getAll(),
    transaction.objectStore('tools').getAll(),
  ]);
  const assignedItemCount =
    ingredients.filter(
      (ingredient) =>
        normalizeName(ingredient.location) === location.normalizedName
    ).length +
    tools.filter(
      (tool) => normalizeName(tool.location) === location.normalizedName
    ).length;
  if (assignedItemCount > 0) {
    throw new InventoryError(
      'locationInUse',
      `Move ${assignedItemCount} assigned ${
        assignedItemCount === 1 ? 'item' : 'items'
      } before deleting this location.`,
      { count: assignedItemCount }
    );
  }
  await transaction.done;
  await commitLocalMutations(database, [
    {
      entityType: 'location',
      entityId: id,
      operation: 'delete',
      payload: null,
    },
  ]);
}

/**
 * Deletes every record in the active partition.
 *
 * In an account partition, the deletes are queued for sync. In the guest
 * partition, every IndexedDB store is cleared, including metadata and sync
 * state, and the starter catalog is seeded again.
 */
export async function resetInventory(): Promise<void> {
  const database = await getDatabase();
  if (activePartition.kind === 'account') {
    const snapshot = await loadInventory();
    await commitLocalMutations(database, [
      ...snapshot.ingredients.map((record): PendingLocalMutation => ({
        entityType: 'ingredient',
        entityId: record.id,
        operation: 'delete',
        payload: null,
      })),
      ...snapshot.tools.map((record): PendingLocalMutation => ({
        entityType: 'tool',
        entityId: record.id,
        operation: 'delete',
        payload: null,
      })),
      ...snapshot.recipes.map((record): PendingLocalMutation => ({
        entityType: 'recipe',
        entityId: record.id,
        operation: 'delete',
        payload: null,
      })),
      ...snapshot.recipeBooks.map((record): PendingLocalMutation => ({
        entityType: 'recipeBook',
        entityId: record.id,
        operation: 'delete',
        payload: null,
      })),
      ...snapshot.leftovers.map((record): PendingLocalMutation => ({
        entityType: 'leftover',
        entityId: record.id,
        operation: 'delete',
        payload: null,
      })),
      ...snapshot.locations.map((record): PendingLocalMutation => ({
        entityType: 'location',
        entityId: record.id,
        operation: 'delete',
        payload: null,
      })),
      ...snapshot.mealPlanEntries.map((record): PendingLocalMutation => ({
        entityType: 'mealPlanEntry',
        entityId: record.id,
        operation: 'delete',
        payload: null,
      })),
      ...snapshot.mealPlanCandidates.map((record): PendingLocalMutation => ({
        entityType: 'mealPlanCandidate',
        entityId: record.id,
        operation: 'delete',
        payload: null,
      })),
    ]);
    return;
  }
  const transaction = database.transaction(
    [
      'ingredients',
      'tools',
      'recipes',
      'recipeBooks',
      'leftovers',
      'locations',
      'mealPlanEntries',
      'mealPlanCandidates',
      'metadata',
      'syncOutbox',
      'syncMetadata',
      'syncTombstones',
    ],
    'readwrite'
  );
  await Promise.all([
    transaction.objectStore('ingredients').clear(),
    transaction.objectStore('tools').clear(),
    transaction.objectStore('recipes').clear(),
    transaction.objectStore('recipeBooks').clear(),
    transaction.objectStore('leftovers').clear(),
    transaction.objectStore('locations').clear(),
    transaction.objectStore('mealPlanEntries').clear(),
    transaction.objectStore('mealPlanCandidates').clear(),
    transaction.objectStore('metadata').clear(),
    transaction.objectStore('syncOutbox').clear(),
    transaction.objectStore('syncMetadata').clear(),
    transaction.objectStore('syncTombstones').clear(),
  ]);
  await transaction.done;
  await seedStarterCatalog(database);
}

/** The `app` value of an inventory backup file: the repository's name. */
export const INVENTORY_BACKUP_APP = 'inventory';

/**
 * The version of the backup format this app writes, and the newest it can
 * restore. Version 1 holds records as database version 12 stores them. Raise
 * it when a database upgrade changes what records hold, and convert older
 * backups the same way when restoring them.
 */
export const INVENTORY_BACKUP_SCHEMA_VERSION = 1;

/** A setting from the `metadata` store, such as the starter catalog version. */
export interface InventoryBackupSetting {
  /** The setting's name, such as `starter-catalog-version`. */
  key: string;
  /** The setting's value. */
  value: string;
}

/**
 * The records in a backup: everything in each of the guest inventory's user
 * stores, as stored. Sync state, the device ID and the API token aren't in
 * it.
 */
export interface InventoryBackupData {
  /** Every ingredient. */
  ingredients: Ingredient[];
  /** Every cooking tool. */
  tools: CookingTool[];
  /** Every recipe. */
  recipes: Recipe[];
  /** Every recipe book. */
  recipeBooks: RecipeBook[];
  /** Every leftover. */
  leftovers: Leftover[];
  /** Every kitchen location. */
  locations: KitchenLocation[];
  /** Every planned meal and shopping list item. */
  mealPlanEntries: MealPlanEntry[];
  /** Every recipe and leftover waiting to be planned. */
  mealPlanCandidates: MealPlanCandidate[];
  /**
   * The `metadata` store's settings, which record how far the starter catalog
   * and leftover repairs have brought the records, so restoring doesn't
   * repeat or skip them.
   */
  metadata: InventoryBackupSetting[];
}

/**
 * A backup of the guest inventory in the format every wintermuted app shares,
 * which a backup file holds as JSON.
 */
export interface InventoryBackup {
  /** The app that made the backup. */
  app: typeof INVENTORY_BACKUP_APP;
  /** The version of the backup format. */
  schemaVersion: typeof INVENTORY_BACKUP_SCHEMA_VERSION;
  /** When the backup was made, as an ISO 8601 timestamp. */
  exportedAt: string;
  /** The records. */
  data: InventoryBackupData;
}

/**
 * Why a backup can't be restored.
 *
 * - `malformed`: the file isn't JSON, or isn't a backup.
 * - `otherApp`: another app made it.
 * - `newerSchema`: a newer version of Inventory made it, in a format this
 *   version can't read.
 * - `invalidRecords`: a record is damaged, two records have the same ID or
 *   name, or the catalog settings are missing or damaged.
 */
export type InventoryBackupProblem =
  | 'malformed'
  | 'otherApp'
  | 'newerSchema'
  | 'invalidRecords';

/**
 * The error thrown when a backup can't be restored. The UI shows catalog text
 * for its `problem`; `message` is English for developers and logs.
 */
export class InventoryBackupError extends Error {
  /** Why the backup can't be restored. */
  readonly problem: InventoryBackupProblem;
  /** The app that made the backup, for `otherApp`, or `null`. */
  readonly app: string | null;

  /**
   * Creates the error.
   *
   * @param problem - Why the backup can't be restored.
   * @param message - An English description for developers and logs.
   * @param app - The app that made the backup, for `otherApp`. Defaults to
   *   `null`.
   */
  constructor(
    problem: InventoryBackupProblem,
    message: string,
    app: string | null = null
  ) {
    super(message);
    this.name = 'InventoryBackupError';
    this.problem = problem;
    this.app = app;
  }
}

/** Each record store a backup holds, with the kind of record it holds. */
const backupRecordStores = {
  ingredients: 'ingredient',
  tools: 'tool',
  recipes: 'recipe',
  recipeBooks: 'recipeBook',
  leftovers: 'leftover',
  locations: 'location',
  mealPlanEntries: 'mealPlanEntry',
  mealPlanCandidates: 'mealPlanCandidate',
} as const satisfies Record<
  (typeof synchronizedStoreNames)[number],
  SyncEntityType
>;

/** The stores a backup holds, which restoring replaces. */
const backupStoreNames = [...synchronizedStoreNames, 'metadata'] as const;

/** Returns whether a value is a plain object rather than `null` or a list. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Returns whether a date is a real calendar date in `YYYY-MM-DD` format, as
 * {@link validateDateOnly} requires.
 */
function isDateOnly(date: string): boolean {
  try {
    validateDateOnly(date);
    return true;
  } catch (error) {
    if (error instanceof InventoryError) {
      return false;
    }
    throw error;
  }
}

/**
 * Returns the dates in a record that saving it requires to be real calendar
 * dates: a leftover's cooked and eat-by dates and a meal plan entry's date.
 * The pages that show them format them, which throws for anything else.
 */
function recordDates(
  entityType: SyncEntityType,
  record: SyncEntityPayloadMap[SyncEntityType]
): string[] {
  switch (entityType) {
    case 'leftover': {
      const { cookedOn, eatBy } = record as Leftover;
      return [cookedOn, eatBy];
    }
    case 'mealPlanEntry':
      return [(record as MealPlanEntry).date];
    default:
      return [];
  }
}

/**
 * Returns the records in a backup's store list, checked with the sync
 * contract's validation and with their presets as keys.
 *
 * @throws `InventoryBackupError` with `invalidRecords` if the list is missing,
 *   holds a damaged record, such as a leftover whose eat-by date isn't a real
 *   date, or repeats an ID.
 */
function backupRecords<K extends keyof typeof backupRecordStores>(
  data: Record<string, unknown>,
  store: K
): Array<SyncEntityPayloadMap[(typeof backupRecordStores)[K]]> {
  const entityType = backupRecordStores[store];
  const list = data[store];
  if (!Array.isArray(list)) {
    throw new InventoryBackupError(
      'invalidRecords',
      `The backup's ${store} aren't a list.`
    );
  }
  const ids = new Set<string>();
  return list.map((record: unknown, index) => {
    const result = validateSyncEntityPayload(entityType, record);
    if (
      !result.valid ||
      !recordDates(entityType, result.value).every(isDateOnly)
    ) {
      throw new InventoryBackupError(
        'invalidRecords',
        `The backup's ${store}[${index}] isn't a valid ${entityType}.`
      );
    }
    if (ids.has(result.value.id)) {
      throw new InventoryBackupError(
        'invalidRecords',
        `The backup has two ${store} with the ID ${result.value.id}.`
      );
    }
    ids.add(result.value.id);
    return withPresetKeys(
      entityType,
      result.value
    ) as SyncEntityPayloadMap[(typeof backupRecordStores)[K]];
  });
}

/**
 * Checks that no two records in a backup's store share a unique name, which
 * the store's index would refuse.
 *
 * @throws `InventoryBackupError` with `invalidRecords` if two records do.
 */
function requireUniqueNames(store: string, names: string[]): void {
  if (new Set(names).size !== names.length) {
    throw new InventoryBackupError(
      'invalidRecords',
      `The backup has two ${store} with the same name.`
    );
  }
}

/**
 * Checks that every ID a backup's records refer to belongs to a record in the
 * backup, as the Inventory API requires of an account's records: a recipe's
 * ingredients, tools and books, a book chapter's recipes, a leftover's
 * container, and the item of each planned meal and candidate. The app keeps
 * these whole, because deleting a record removes the references to it, and
 * ingredients and tools can't be deleted.
 *
 * @throws `InventoryBackupError` with `invalidRecords` if one doesn't.
 */
function requireReferences(data: InventoryBackupData): void {
  const ids = {
    ingredient: new Set(data.ingredients.map(({ id }) => id)),
    tool: new Set(data.tools.map(({ id }) => id)),
    recipe: new Set(data.recipes.map(({ id }) => id)),
    recipeBook: new Set(data.recipeBooks.map(({ id }) => id)),
    leftover: new Set(data.leftovers.map(({ id }) => id)),
  };
  type Reference = [keyof typeof ids, string];
  const references: Reference[] = [
    ...data.recipes.flatMap((recipe): Reference[] => [
      ...[
        ...recipe.requiredIngredientIds,
        ...recipe.optionalIngredientIds,
        ...recipe.ingredientQuantities.map(({ ingredientId }) => ingredientId),
      ].map((id): Reference => ['ingredient', id]),
      ...recipe.requiredToolIds.map((id): Reference => ['tool', id]),
      ...recipe.bookIds.map((id): Reference => ['recipeBook', id]),
    ]),
    ...data.recipeBooks.flatMap(({ chapters }) =>
      chapters.flatMap(({ recipeIds }) =>
        recipeIds.map((id): Reference => ['recipe', id])
      )
    ),
    ...data.leftovers.flatMap(({ containerToolId }): Reference[] =>
      containerToolId ? [['tool', containerToolId]] : []
    ),
    ...[...data.mealPlanEntries, ...data.mealPlanCandidates].map(
      ({ itemType, itemId }): Reference => [itemType, itemId]
    ),
  ];
  const missing = references.find(([type, id]) => !ids[type].has(id));
  if (missing) {
    throw new InventoryBackupError(
      'invalidRecords',
      `The backup refers to the ${missing[0]} ${missing[1]}, which it doesn't hold.`
    );
  }
}

/**
 * Returns whether a version setting is a whole number of at least `minimum`
 * that converts to a number exactly, as the starter catalog seeder and the
 * leftover repair read it.
 */
function isVersion(value: string, minimum: number): boolean {
  return (
    /^\d+$/.test(value) &&
    Number.isSafeInteger(Number(value)) &&
    Number(value) >= minimum
  );
}

/**
 * Returns the `metadata` settings in a backup, checked.
 *
 * @throws `InventoryBackupError` with `invalidRecords` if the list is missing,
 *   holds anything but text settings, repeats a key, lacks a starter catalog
 *   version of 1 or more, or holds a version too large to read. Restoring
 *   brings the starter catalog up to date from that version.
 */
function backupSettings(
  data: Record<string, unknown>
): InventoryBackupSetting[] {
  const list = data['metadata'];
  if (
    !Array.isArray(list) ||
    !list.every(
      (setting: unknown) =>
        isObject(setting) &&
        typeof setting['key'] === 'string' &&
        setting['key'] !== '' &&
        typeof setting['value'] === 'string'
    )
  ) {
    throw new InventoryBackupError(
      'invalidRecords',
      "The backup's metadata isn't a list of settings."
    );
  }
  const settings = (list as InventoryBackupSetting[]).map(({ key, value }) => ({
    key,
    value,
  }));
  const values = new Map(settings.map(({ key, value }) => [key, value]));
  if (values.size !== settings.length) {
    throw new InventoryBackupError(
      'invalidRecords',
      'The backup repeats a metadata setting.'
    );
  }
  const catalogVersion = values.get('starter-catalog-version') ?? '';
  const repairVersion = values.get('leftover-repair-version') ?? '0';
  if (!isVersion(catalogVersion, 1) || !isVersion(repairVersion, 0)) {
    throw new InventoryBackupError(
      'invalidRecords',
      "The backup's catalog versions are missing or invalid."
    );
  }
  return settings;
}

/**
 * Checks that a value is a backup this version of Inventory can restore, and
 * returns it with every record checked and its presets as keys.
 *
 * @throws `InventoryBackupError` if it isn't. See
 *   {@link InventoryBackupProblem}.
 */
function checkInventoryBackup(value: unknown): InventoryBackup {
  if (!isObject(value) || typeof value['app'] !== 'string') {
    throw new InventoryBackupError('malformed', 'The file is not a backup.');
  }
  if (value['app'] !== INVENTORY_BACKUP_APP) {
    throw new InventoryBackupError(
      'otherApp',
      `The backup is from ${value['app']}, not ${INVENTORY_BACKUP_APP}.`,
      value['app']
    );
  }
  const schemaVersion = value['schemaVersion'];
  if (!Number.isSafeInteger(schemaVersion) || Number(schemaVersion) < 1) {
    throw new InventoryBackupError(
      'malformed',
      'The backup has no valid schema version.'
    );
  }
  if (Number(schemaVersion) > INVENTORY_BACKUP_SCHEMA_VERSION) {
    throw new InventoryBackupError(
      'newerSchema',
      `The backup's schema version ${String(schemaVersion)} is newer than ${INVENTORY_BACKUP_SCHEMA_VERSION}.`
    );
  }
  const exportedAt = value['exportedAt'];
  const data = value['data'];
  if (
    typeof exportedAt !== 'string' ||
    Number.isNaN(Date.parse(exportedAt)) ||
    !isObject(data)
  ) {
    throw new InventoryBackupError(
      'malformed',
      'The backup has no valid export time or data.'
    );
  }
  const records: InventoryBackupData = {
    ingredients: backupRecords(data, 'ingredients'),
    tools: backupRecords(data, 'tools'),
    recipes: backupRecords(data, 'recipes'),
    recipeBooks: backupRecords(data, 'recipeBooks'),
    leftovers: backupRecords(data, 'leftovers'),
    locations: backupRecords(data, 'locations'),
    mealPlanEntries: backupRecords(data, 'mealPlanEntries'),
    mealPlanCandidates: backupRecords(data, 'mealPlanCandidates'),
    metadata: backupSettings(data),
  };
  requireUniqueNames(
    'ingredients',
    records.ingredients.map(({ normalizedName }) => normalizedName)
  );
  requireUniqueNames(
    'tools',
    records.tools.map(({ normalizedName }) => normalizedName)
  );
  requireUniqueNames(
    'locations',
    records.locations.map(({ normalizedName }) => normalizedName)
  );
  requireUniqueNames(
    'recipeBooks',
    records.recipeBooks.map(({ normalizedTitle }) => normalizedTitle)
  );
  requireReferences(records);
  return {
    app: INVENTORY_BACKUP_APP,
    schemaVersion: INVENTORY_BACKUP_SCHEMA_VERSION,
    exportedAt,
    data: records,
  };
}

/**
 * Returns a backup of every record in the guest inventory and the settings
 * that describe them, read in one transaction. Switches to the guest
 * inventory first if an account's is active, because an account's records
 * are kept by the Inventory API.
 */
export async function exportInventoryBackup(): Promise<InventoryBackup> {
  await useGuestInventoryPartition();
  const database = await getDatabase();
  const transaction = database.transaction(backupStoreNames, 'readonly');
  const [
    ingredients,
    tools,
    recipes,
    recipeBooks,
    leftovers,
    locations,
    mealPlanEntries,
    mealPlanCandidates,
    metadata,
  ] = await Promise.all([
    transaction.objectStore('ingredients').getAll(),
    transaction.objectStore('tools').getAll(),
    transaction.objectStore('recipes').getAll(),
    transaction.objectStore('recipeBooks').getAll(),
    transaction.objectStore('leftovers').getAll(),
    transaction.objectStore('locations').getAll(),
    transaction.objectStore('mealPlanEntries').getAll(),
    transaction.objectStore('mealPlanCandidates').getAll(),
    transaction.objectStore('metadata').getAll(),
  ]);
  await transaction.done;
  return {
    app: INVENTORY_BACKUP_APP,
    schemaVersion: INVENTORY_BACKUP_SCHEMA_VERSION,
    exportedAt: now(),
    data: {
      ingredients,
      tools,
      recipes,
      recipeBooks,
      leftovers,
      locations,
      mealPlanEntries,
      mealPlanCandidates,
      metadata,
    },
  };
}

/**
 * Reads a backup file's text, so the UI can say what restoring it replaces
 * before {@link restoreInventoryBackup} does. Presets that an older version
 * saved as English names are returned as keys.
 *
 * @throws `InventoryBackupError` if the text isn't a backup this version of
 *   Inventory can restore. See {@link InventoryBackupProblem}.
 */
export function readInventoryBackup(text: string): InventoryBackup {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    throw new InventoryBackupError('malformed', 'The file is not JSON.');
  }
  return checkInventoryBackup(value);
}

/**
 * Replaces everything in the guest inventory with a backup's records and
 * settings, in one transaction, then brings the starter catalog up to date
 * from the backup's catalog version. Switches to the guest inventory first if
 * an account's is active. Sync state, the device ID and the API token are
 * left as they are.
 *
 * Merging isn't offered: a backup's records can have the IDs or names of
 * different records here.
 *
 * @throws `InventoryBackupError` if the backup can't be restored, before
 *   anything is changed. See {@link InventoryBackupProblem}.
 */
export async function restoreInventoryBackup(
  backup: InventoryBackup
): Promise<void> {
  const { data } = checkInventoryBackup(backup);
  await useGuestInventoryPartition();
  const database = await getDatabase();
  const transaction = database.transaction(backupStoreNames, 'readwrite');
  await Promise.all([
    ...backupStoreNames.map((store) => transaction.objectStore(store).clear()),
    ...data.ingredients.map((record) =>
      transaction.objectStore('ingredients').put(record)
    ),
    ...data.tools.map((record) => transaction.objectStore('tools').put(record)),
    ...data.recipes.map((record) =>
      transaction.objectStore('recipes').put(record)
    ),
    ...data.recipeBooks.map((record) =>
      transaction.objectStore('recipeBooks').put(record)
    ),
    ...data.leftovers.map((record) =>
      transaction.objectStore('leftovers').put(record)
    ),
    ...data.locations.map((record) =>
      transaction.objectStore('locations').put(record)
    ),
    ...data.mealPlanEntries.map((record) =>
      transaction.objectStore('mealPlanEntries').put(record)
    ),
    ...data.mealPlanCandidates.map((record) =>
      transaction.objectStore('mealPlanCandidates').put(record)
    ),
    ...data.metadata.map((setting) =>
      transaction.objectStore('metadata').put(setting)
    ),
    transaction.done,
  ]);
  await seedStarterCatalog(database);
}
