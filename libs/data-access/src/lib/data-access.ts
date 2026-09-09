import {
  CookingTool,
  Ingredient,
  InventorySnapshot,
  IngredientUpdateDraft,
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
  ToolUpdateDraft,
  createId,
  normalizeName,
  sortByName,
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
} from '@inventory/sync-contracts';
import { DBSchema, IDBPDatabase, IDBPTransaction, openDB } from 'idb';

export type InventoryPartition =
  | { kind: 'guest' }
  | { kind: 'account'; accountId: string };

export type SyncImportState =
  | 'not-started'
  | 'previewing'
  | 'confirmed'
  | 'complete';

export interface SyncMetadata {
  partitionKey: string;
  deviceId: string;
  pullCursor: string | null;
  nextClientSequence: number;
  importState: SyncImportState;
  schemaVersion: number;
}

export interface SyncTombstone {
  key: string;
  entityType: SyncEntityType;
  entityId: string;
  mutationId: string;
  deletedAt: string;
}

interface InventoryDatabase extends DBSchema {
  ingredients: {
    key: string;
    value: Ingredient;
    indexes: { 'by-normalized-name': string };
  };
  tools: {
    key: string;
    value: CookingTool;
    indexes: { 'by-normalized-name': string };
  };
  recipes: {
    key: string;
    value: Recipe;
    indexes: { 'by-updated-at': string };
  };
  recipeBooks: {
    key: string;
    value: RecipeBook;
    indexes: { 'by-normalized-title': string };
  };
  leftovers: {
    key: string;
    value: Leftover;
    indexes: { 'by-updated-at': string };
  };
  locations: {
    key: string;
    value: KitchenLocation;
    indexes: { 'by-normalized-name': string };
  };
  mealPlanEntries: {
    key: string;
    value: MealPlanEntry;
    indexes: { 'by-date': string };
  };
  mealPlanCandidates: {
    key: string;
    value: MealPlanCandidate;
  };
  metadata: {
    key: string;
    value: { key: string; value: string };
  };
  syncOutbox: {
    key: string;
    value: LocalMutation & { queuedAt: string };
    indexes: { 'by-client-sequence': number };
  };
  syncMetadata: {
    key: string;
    value: SyncMetadata;
  };
  syncTombstones: {
    key: string;
    value: SyncTombstone;
    indexes: { 'by-entity': [SyncEntityType, string] };
  };
}

const DATABASE_NAME = 'wintermuted-inventory';
const DATABASE_VERSION = 11;
const STARTER_CATALOG_VERSION = 37;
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

type SynchronizedStoreName = (typeof synchronizedStoreNames)[number];
type SyncTransactionStoreName =
  | SynchronizedStoreName
  | 'syncOutbox'
  | 'syncMetadata'
  | 'syncTombstones';
type SyncTransaction = IDBPTransaction<
  InventoryDatabase,
  ArrayLike<SyncTransactionStoreName>,
  'readwrite'
>;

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

// Default previews use freely licensed images hosted by Wikimedia Commons and Unsplash.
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

function defaultIngredientLocation(category: string): string {
  if (category === 'Frozen') {
    return 'Freezer';
  }
  return category === 'Dairy' ||
    category === 'Produce' ||
    category === 'Protein'
    ? 'Fridge'
    : 'Pantry';
}

function defaultToolLocation(category: string): string {
  if (category === 'Appliances') {
    return 'Counter';
  }
  if (category === 'Utensils') {
    return 'Drawer';
  }
  return 'Cabinet';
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
const starterLocationNames = [
  'Cabinet',
  'Counter',
  'Drawer',
  'Freezer',
  'Fridge',
  'Pantry',
];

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

interface StarterRecipe {
  id: Recipe['id'];
  title: string;
  category: string;
  description: string;
  imageUrl?: string;
  instructions: string[];
  servings: number;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  estimatedCostPerServing: number;
  requiredIngredients: string[];
  optionalIngredients: string[];
  ingredientQuantities: Array<{
    ingredient: string;
    quantity: number;
    unit: string;
  }>;
  requiredTools: string[];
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

function starterBookIdsForRecipe(recipeId: string): string[] {
  return starterRecipeBooks
    .filter((book) => book.recipeIds.includes(recipeId))
    .map((book) => book.id);
}

function starterRecipeIsInCollection(recipeId: string): boolean {
  return starterRecipeBooks.some(
    (book) => book.inCollection && book.recipeIds.includes(recipeId)
  );
}

function now(): string {
  return new Date().toISOString();
}

function addDaysToDate(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const result = new Date(year, month - 1, day + days);
  return [
    result.getFullYear(),
    String(result.getMonth() + 1).padStart(2, '0'),
    String(result.getDate()).padStart(2, '0'),
  ].join('-');
}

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
      },
    }
  );

  const database = await databasePromise;
  if (activePartition.kind === 'guest') {
    await seedStarterCatalog(database);
  }
  return database;
}

function getPartitionKey(partition = activePartition): string {
  return partition.kind === 'guest'
    ? 'guest'
    : `account:${partition.accountId}`;
}

function getDatabaseName(partition = activePartition): string {
  return partition.kind === 'guest'
    ? DATABASE_NAME
    : `${DATABASE_NAME}-account-${encodeURIComponent(partition.accountId)}`;
}

function tombstoneKey(entityType: SyncEntityType, entityId: string): string {
  return `${entityType}:${entityId}`;
}

async function abortTransaction(
  transaction: { abort(): void; done: Promise<unknown> },
  error: Error
): Promise<never> {
  transaction.abort();
  await transaction.done.catch(() => undefined);
  throw error;
}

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

async function commitLocalMutations(
  database: IDBPDatabase<InventoryDatabase>,
  mutations: PendingLocalMutation[],
  importState?: SyncImportState
): Promise<void> {
  if (mutations.length === 0) {
    return;
  }
  const transaction = database.transaction(
    [...synchronizedStoreNames, 'syncOutbox', 'syncMetadata', 'syncTombstones'],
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

async function closeActiveDatabase(): Promise<void> {
  if (!databasePromise) {
    return;
  }
  const database = await databasePromise;
  database.close();
  databasePromise = undefined;
}

export function getActiveInventoryPartition(): InventoryPartition {
  return { ...activePartition };
}

export async function useGuestInventoryPartition(): Promise<void> {
  if (activePartition.kind === 'guest') {
    return;
  }
  await closeActiveDatabase();
  activePartition = { kind: 'guest' };
  await getDatabase();
}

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

export async function getSyncMetadata(): Promise<SyncMetadata | null> {
  const database = await getDatabase();
  return (await database.get('syncMetadata', getPartitionKey())) ?? null;
}

export async function setSyncImportState(
  importState: SyncImportState
): Promise<void> {
  if (activePartition.kind !== 'account') {
    throw new Error('Guest inventory does not have cloud import state.');
  }
  const database = await getDatabase();
  const metadata = await database.get('syncMetadata', getPartitionKey());
  if (!metadata) {
    throw new Error('The active account partition is not initialized.');
  }
  await database.put('syncMetadata', { ...metadata, importState });
}

export async function confirmGuestInventoryImport(
  accountId: string,
  deviceId: string
): Promise<void> {
  if (
    activePartition.kind === 'account' &&
    activePartition.accountId === accountId.trim()
  ) {
    const metadata = await getSyncMetadata();
    if (
      metadata?.importState === 'confirmed' ||
      metadata?.importState === 'complete'
    ) {
      return;
    }
  }
  if (activePartition.kind !== 'guest') {
    throw new Error('Switch to guest inventory before confirming its import.');
  }
  const guestSnapshot = await loadInventory();
  await useAccountInventoryPartition(accountId, deviceId);
  const metadata = await getSyncMetadata();
  if (
    metadata?.importState === 'confirmed' ||
    metadata?.importState === 'complete'
  ) {
    return;
  }
  const mutations: PendingLocalMutation[] = [
    ...guestSnapshot.ingredients.map(
      (record): PendingLocalMutation => ({
        entityType: 'ingredient',
        entityId: record.id,
        operation: 'put',
        payload: record,
      })
    ),
    ...guestSnapshot.tools.map(
      (record): PendingLocalMutation => ({
        entityType: 'tool',
        entityId: record.id,
        operation: 'put',
        payload: record,
      })
    ),
    ...guestSnapshot.recipes.map(
      (record): PendingLocalMutation => ({
        entityType: 'recipe',
        entityId: record.id,
        operation: 'put',
        payload: record,
      })
    ),
    ...guestSnapshot.recipeBooks.map(
      (record): PendingLocalMutation => ({
        entityType: 'recipeBook',
        entityId: record.id,
        operation: 'put',
        payload: record,
      })
    ),
    ...guestSnapshot.leftovers.map(
      (record): PendingLocalMutation => ({
        entityType: 'leftover',
        entityId: record.id,
        operation: 'put',
        payload: record,
      })
    ),
    ...guestSnapshot.locations.map(
      (record): PendingLocalMutation => ({
        entityType: 'location',
        entityId: record.id,
        operation: 'put',
        payload: record,
      })
    ),
    ...guestSnapshot.mealPlanEntries.map(
      (record): PendingLocalMutation => ({
        entityType: 'mealPlanEntry',
        entityId: record.id,
        operation: 'put',
        payload: record,
      })
    ),
    ...guestSnapshot.mealPlanCandidates.map(
      (record): PendingLocalMutation => ({
        entityType: 'mealPlanCandidate',
        entityId: record.id,
        operation: 'put',
        payload: record,
      })
    ),
  ];
  const database = await getDatabase();
  await commitLocalMutations(database, mutations, 'confirmed');
}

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
    [...synchronizedStoreNames, 'syncOutbox', 'syncMetadata', 'syncTombstones'],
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
          payload: record.payload,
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
    return;
  }

  if (version < 1) {
    const transaction = database.transaction(
      ['ingredients', 'tools', 'metadata'],
      'readwrite'
    );
    const updatedAt = now();

    await Promise.all([
      ...starterIngredients.map(({ name, category, imageUrl }) =>
        transaction.objectStore('ingredients').put({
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
        })
      ),
      ...starterTools.map(({ name, category }) =>
        transaction.objectStore('tools').put({
          id: createId('tool'),
          name,
          normalizedName: normalizeName(name),
          category,
          location: defaultToolLocation(category),
          imageUrl: null,
          capacityMeasurementSystem:
            category === 'Containers' ? 'metric' : null,
          capacityUnit: category === 'Containers' ? 'L' : null,
          capacity: category === 'Containers' ? 1 : null,
          notes: '',
          owned: false,
          source: 'starter',
          updatedAt,
        })
      ),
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
      await ingredients.add({
        id: createId('ingredient'),
        name: ingredient.name,
        normalizedName: normalizeName(ingredient.name),
        category: ingredient.category,
        location: defaultIngredientLocation(ingredient.category),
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
      await tools.add({
        id: createId('tool'),
        name: tool.name,
        normalizedName: normalizeName(tool.name),
        category: tool.category,
        location: defaultToolLocation(tool.category),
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
        ? starterIngredients.find(
            ({ name }) => normalizeName(name) === ingredient.normalizedName
          )?.imageUrl ?? null
        : ingredient.imageUrl ?? null;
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
      room: starterLocationNames.includes(name) ? 'Kitchen' : 'Unclassified',
      source: starterLocationNames.includes(name) ? 'starter' : 'custom',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    existingLocationNames.add(normalizedName);
  }
  for (const leftover of leftoverRecords) {
    if (
      leftover.containerToolId === undefined ||
      !leftover.cookedOn ||
      !leftover.eatBy ||
      leftover.defrostTimeMinutes === undefined
    ) {
      const cookedOn =
        leftover.cookedOn ??
        leftover.createdAt?.slice(0, 10) ??
        timestamp.slice(0, 10);
      await transaction.objectStore('leftovers').put({
        ...leftover,
        containerToolId: leftover.containerToolId ?? null,
        imageUrl: leftover.imageUrl ?? null,
        cookedOn,
        eatBy:
          leftover.eatBy ??
          addDaysToDate(cookedOn, leftover.storage === 'freezer' ? 90 : 4),
        defrostTimeMinutes: leftover.defrostTimeMinutes ?? null,
      });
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
    if (version < 13) {
      for (const leftover of leftoverRecords) {
        if (leftover.imageUrl === undefined) {
          await transaction.objectStore('leftovers').put({
            ...leftover,
            imageUrl: null,
          });
        }
      }
    }
  }
  for (const recipe of recipeRecords) {
    const starterRecipe = starterRecipes.find(
      (candidate) => candidate.id === recipe.id
    );
    const starterImageUrl =
      version < 37 && starterRecipe?.imageUrl && !recipe.imageUrl
        ? starterRecipe.imageUrl
        : recipe.imageUrl ?? null;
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
        category: recipe.category || starterRecipe?.category || 'Other',
        imageUrl: starterImageUrl,
        favorite: recipe.favorite === true,
        bookIds: Array.isArray(recipe.bookIds)
          ? recipe.bookIds
          : starterBookIdsForRecipe(recipe.id),
        servings:
          Number.isInteger(recipe.servings) && recipe.servings > 0
            ? recipe.servings
            : starterRecipe?.servings ?? 2,
        prepTimeMinutes:
          Number.isInteger(recipe.prepTimeMinutes) && recipe.prepTimeMinutes > 0
            ? recipe.prepTimeMinutes
            : starterRecipe?.prepTimeMinutes ?? 10,
        cookTimeMinutes:
          Number.isInteger(recipe.cookTimeMinutes) && recipe.cookTimeMinutes > 0
            ? recipe.cookTimeMinutes
            : starterRecipe?.cookTimeMinutes ?? 30,
        estimatedCostPerServing:
          Number.isFinite(recipe.estimatedCostPerServing) &&
          recipe.estimatedCostPerServing > 0
            ? recipe.estimatedCostPerServing
            : starterRecipe?.estimatedCostPerServing ?? 2.5,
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
      category: 'Containers',
      location: defaultToolLocation('Containers'),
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
      category: recipe.category,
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
}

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
    ingredients: sortByName(ingredients),
    tools: sortByName(tools),
    recipes: [...recipes].sort((left, right) =>
      left.title.localeCompare(right.title)
    ),
    recipeBooks: [...recipeBooks].sort((left, right) =>
      left.title.localeCompare(right.title)
    ),
    leftovers: [...leftovers].sort((left, right) =>
      left.name.localeCompare(right.name)
    ),
    locations: sortByName(locations),
    mealPlanEntries: [...mealPlanEntries].sort(
      (left, right) =>
        left.date.localeCompare(right.date) ||
        left.createdAt.localeCompare(right.createdAt)
    ),
    mealPlanCandidates: [...mealPlanCandidates].sort((left, right) =>
      left.createdAt.localeCompare(right.createdAt)
    ),
  };
}

function validateDateOnly(date: string, label = 'Meal plan date'): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`${label} must use YYYY-MM-DD format.`);
  }
  const parsedDate = new Date(`${date}T00:00:00`);
  const [year, month, day] = date.split('-').map(Number);
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.getFullYear() !== year ||
    parsedDate.getMonth() + 1 !== month ||
    parsedDate.getDate() !== day
  ) {
    throw new Error(`${label} is invalid.`);
  }
}

function validatePortionQuantity(portionQuantity: number | undefined): number {
  if (
    portionQuantity === undefined ||
    !Number.isFinite(portionQuantity) ||
    portionQuantity <= 0
  ) {
    throw new Error('Leftover portions must be greater than zero.');
  }
  return portionQuantity;
}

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
    throw new Error(
      `Only ${Math.max(leftover.quantity - allocatedQuantity, 0)} ${
        leftover.unit
      } remain unallocated.`
    );
  }
}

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
    throw new Error(
      itemType === 'recipe'
        ? 'Recipe not found.'
        : itemType === 'leftover'
        ? 'Leftover not found.'
        : 'Ingredient not found.'
    );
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

export async function setShoppingListItemQuantity(
  id: string,
  purchaseQuantity: number | null,
  purchaseUnit: string | null
): Promise<void> {
  const database = await getDatabase();
  const entry = await database.get('mealPlanEntries', id);
  if (!entry || entry.itemType !== 'ingredient') {
    throw new Error('Shopping list ingredient not found.');
  }
  if (
    purchaseQuantity !== null &&
    (!Number.isFinite(purchaseQuantity) || purchaseQuantity <= 0)
  ) {
    throw new Error('Purchase quantity must be greater than zero.');
  }
  const normalizedUnit = purchaseUnit?.trim() || null;
  if (
    (purchaseQuantity === null && normalizedUnit !== null) ||
    (purchaseQuantity !== null && normalizedUnit === null)
  ) {
    throw new Error('Purchase quantity and unit must be provided together.');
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

export async function moveMealPlanEntry(
  id: string,
  date: string,
  mealTime: MealTime
): Promise<void> {
  validateDateOnly(date);
  const database = await getDatabase();
  const entry = await database.get('mealPlanEntries', id);
  if (!entry || entry.itemType === 'ingredient') {
    throw new Error('Planned meal not found.');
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
    throw new Error(
      itemType === 'recipe' ? 'Recipe not found.' : 'Leftover not found.'
    );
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
    throw new Error('Meal plan candidate not found.');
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
      throw new Error('Leftover not found.');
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

export async function moveMealPlanEntryToCandidates(id: string): Promise<void> {
  const database = await getDatabase();
  const entry = await database.get('mealPlanEntries', id);
  if (!entry || entry.itemType === 'ingredient') {
    throw new Error('Planned meal not found.');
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

export async function resetLeftoverMealPlanAllocations(
  leftoverId: string
): Promise<void> {
  const database = await getDatabase();
  const leftover = await database.get('leftovers', leftoverId);
  if (!leftover) {
    throw new Error('Leftover not found.');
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

async function ensureLocation(
  database: IDBPDatabase<InventoryDatabase>,
  locationName: string
): Promise<string> {
  const name = locationName.trim() || 'Unassigned';
  const normalizedName = normalizeName(name);
  const existing = await database.getFromIndex(
    'locations',
    'by-normalized-name',
    normalizedName
  );
  if (existing) {
    return existing.name;
  }
  const timestamp = now();
  const location: KitchenLocation = {
    id: createId('location'),
    name,
    normalizedName,
    room: 'Unclassified',
    source: 'custom',
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await commitLocalMutations(database, [
    {
      entityType: 'location',
      entityId: location.id,
      operation: 'put',
      payload: location,
    },
  ]);
  return name;
}

function validateImageUrl(imageUrl: string | null): string | null {
  const value = imageUrl?.trim();
  if (!value) {
    return null;
  }
  try {
    const parsedUrl = new URL(value);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      throw new Error('Preview image URL must use HTTP or HTTPS.');
    }
  } catch (caught) {
    if (
      caught instanceof Error &&
      caught.message === 'Preview image URL must use HTTP or HTTPS.'
    ) {
      throw caught;
    }
    throw new Error('Preview image URL must be a valid URL.');
  }
  return value;
}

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
    throw new Error('Ingredient name is required.');
  }
  if (
    await database.getFromIndex(
      'ingredients',
      'by-normalized-name',
      normalizedName
    )
  ) {
    throw new Error('An ingredient with this name already exists.');
  }
  validateQuantity(quantity, remainingQuantity, quantityUnit);
  const resolvedLocation = await ensureLocation(database, location);
  const resolvedDefrostTime = validateDefrostTime(
    resolvedLocation,
    defrostTimeMinutes
  );
  const resolvedImageUrl = validateImageUrl(imageUrl);

  const ingredient: Ingredient = {
    id: createId('ingredient'),
    name: name.trim(),
    normalizedName,
    category: category.trim() || 'Other',
    location: resolvedLocation,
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
    {
      entityType: 'ingredient',
      entityId: ingredient.id,
      operation: 'put',
      payload: ingredient,
    },
  ]);
}

function validateQuantity(
  quantity: number,
  remainingQuantity: number,
  quantityUnit: string
): void {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new Error('Quantity must be zero or greater.');
  }
  if (!Number.isFinite(remainingQuantity) || remainingQuantity < 0) {
    throw new Error('Quantity remaining must be zero or greater.');
  }
  if (remainingQuantity > quantity) {
    throw new Error('Quantity remaining cannot exceed the total quantity.');
  }
  if (!quantityUnit.trim()) {
    throw new Error('Quantity unit is required.');
  }
}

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
    throw new Error('Ingredient not found.');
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

export async function setIngredientPresent(
  id: string,
  present: boolean
): Promise<void> {
  const database = await getDatabase();
  const ingredient = await database.get('ingredients', id);
  if (!ingredient) {
    throw new Error('Ingredient not found.');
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

export async function addIngredientToKitchen(id: string): Promise<void> {
  const database = await getDatabase();
  const ingredient = await database.get('ingredients', id);
  if (!ingredient) {
    throw new Error('Ingredient not found.');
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

export async function setIngredientImage(
  id: string,
  imageUrl: string | null
): Promise<void> {
  const database = await getDatabase();
  const ingredient = await database.get('ingredients', id);
  if (!ingredient) {
    throw new Error('Ingredient not found.');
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

export async function updateIngredient(
  id: string,
  draft: IngredientUpdateDraft
): Promise<void> {
  const database = await getDatabase();
  const ingredient = await database.get('ingredients', id);
  if (!ingredient) {
    throw new Error('Ingredient not found.');
  }
  const name = draft.name.trim();
  const normalizedName = normalizeName(name);
  if (!normalizedName) {
    throw new Error('Ingredient name is required.');
  }
  const duplicate = await database.getFromIndex(
    'ingredients',
    'by-normalized-name',
    normalizedName
  );
  if (duplicate && duplicate.id !== id) {
    throw new Error('An ingredient with this name already exists.');
  }
  if (draft.quantity === null || draft.remainingQuantity === null) {
    if (draft.quantity !== null || draft.remainingQuantity !== null) {
      throw new Error(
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
  const location = await ensureLocation(database, draft.location);
  const defrostTimeMinutes = validateDefrostTime(
    location,
    draft.defrostTimeMinutes
  );
  const updatedIngredient: Ingredient = {
    ...ingredient,
    name,
    normalizedName,
    category: draft.category.trim() || 'Other',
    location,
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
    {
      entityType: 'ingredient',
      entityId: id,
      operation: 'put',
      payload: updatedIngredient,
    },
  ]);
}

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
    throw new Error('Tool name is required.');
  }
  if (
    await database.getFromIndex('tools', 'by-normalized-name', normalizedName)
  ) {
    throw new Error('A tool with this name already exists.');
  }
  const isContainer = normalizeName(category) === 'containers';
  if (isContainer) {
    validateCapacity(capacity, capacityUnit);
  }
  const resolvedLocation = await ensureLocation(database, location);
  const resolvedImageUrl = validateImageUrl(imageUrl);

  const tool: CookingTool = {
    id: createId('tool'),
    name: name.trim(),
    normalizedName,
    category: category.trim() || 'Other',
    location: resolvedLocation,
    imageUrl: resolvedImageUrl,
    capacityMeasurementSystem: isContainer
      ? capacityMeasurementSystem ?? 'metric'
      : null,
    capacityUnit: isContainer ? capacityUnit : null,
    capacity: isContainer ? capacity : null,
    notes: '',
    owned: true,
    source: 'custom',
    updatedAt: now(),
  };
  await commitLocalMutations(database, [
    {
      entityType: 'tool',
      entityId: tool.id,
      operation: 'put',
      payload: tool,
    },
  ]);
}

function validateCapacity(
  capacity: number | null,
  capacityUnit: string | null
): void {
  if (capacity === null || !Number.isFinite(capacity) || capacity <= 0) {
    throw new Error('Container capacity must be greater than zero.');
  }
  if (!capacityUnit?.trim()) {
    throw new Error('Container capacity unit is required.');
  }
}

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
    throw new Error('Tool not found.');
  }
  if (normalizeName(tool.category) !== 'containers') {
    throw new Error('Only container tools can have a capacity.');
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

export async function setToolOwned(id: string, owned: boolean): Promise<void> {
  const database = await getDatabase();
  const tool = await database.get('tools', id);
  if (!tool) {
    throw new Error('Tool not found.');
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

export async function setToolImage(
  id: string,
  imageUrl: string | null
): Promise<void> {
  const database = await getDatabase();
  const tool = await database.get('tools', id);
  if (!tool) {
    throw new Error('Tool not found.');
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

export async function updateTool(
  id: string,
  draft: ToolUpdateDraft
): Promise<void> {
  const database = await getDatabase();
  const tool = await database.get('tools', id);
  if (!tool) {
    throw new Error('Tool not found.');
  }
  const name = draft.name.trim();
  const normalizedName = normalizeName(name);
  if (!normalizedName) {
    throw new Error('Tool name is required.');
  }
  const duplicate = await database.getFromIndex(
    'tools',
    'by-normalized-name',
    normalizedName
  );
  if (duplicate && duplicate.id !== id) {
    throw new Error('A tool with this name already exists.');
  }
  const category = draft.category.trim() || 'Other';
  const isContainer = normalizeName(category) === 'containers';
  if (isContainer) {
    validateCapacity(draft.capacity, draft.capacityUnit);
  }
  const location = await ensureLocation(database, draft.location);
  const updatedTool: CookingTool = {
    ...tool,
    name,
    normalizedName,
    category,
    location,
    imageUrl: validateImageUrl(draft.imageUrl),
    capacityMeasurementSystem: isContainer
      ? draft.capacityMeasurementSystem ?? 'metric'
      : null,
    capacityUnit: isContainer ? draft.capacityUnit : null,
    capacity: isContainer ? draft.capacity : null,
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

export async function saveRecipe(
  draft: RecipeDraft,
  existingId?: string
): Promise<void> {
  const validation = validateRecipeDraft(draft);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }

  const database = await getDatabase();
  const existing = existingId
    ? await database.get('recipes', existingId)
    : undefined;
  const selectedBooks = await Promise.all(
    draft.bookIds.map((id) => database.get('recipeBooks', id))
  );
  if (selectedBooks.some((book) => !book?.inCollection)) {
    throw new Error('Every selected recipe book must be in your collection.');
  }
  const timestamp = now();
  const recipeRecord: Recipe = {
    id: existing?.id ?? createId('recipe'),
    title: draft.title.trim(),
    category: draft.category.trim(),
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

export async function saveRecipeBook(draft: RecipeBookDraft): Promise<void> {
  const validation = validateRecipeBookDraft(draft);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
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
    throw new Error('A recipe book with this title already exists.');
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

export async function updateRecipeBook(
  id: string,
  draft: RecipeBookDraft
): Promise<void> {
  const validation = validateRecipeBookDraft(draft);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }
  const database = await getDatabase();
  const [book, recipes] = await Promise.all([
    database.get('recipeBooks', id),
    database.getAll('recipes'),
  ]);
  if (!book) {
    throw new Error('Recipe book not found.');
  }
  const normalizedTitle = normalizeName(draft.title);
  const matchingTitle = await database.getFromIndex(
    'recipeBooks',
    'by-normalized-title',
    normalizedTitle
  );
  if (matchingTitle && matchingTitle.id !== id) {
    throw new Error('A recipe book with this title already exists.');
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
    throw new Error('Chapters can only include recipes from this recipe book.');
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

export async function addRecipeBookToCollection(id: string): Promise<void> {
  const database = await getDatabase();
  const book = await database.get('recipeBooks', id);
  if (!book) {
    throw new Error('Recipe book not found.');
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

export async function addRecipeToCollection(id: string): Promise<void> {
  const database = await getDatabase();
  const recipe = await database.get('recipes', id);
  if (!recipe) {
    throw new Error('Recipe not found.');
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

export async function removeRecipeBookFromCollection(
  id: string
): Promise<void> {
  const database = await getDatabase();
  const book = await database.get('recipeBooks', id);
  if (!book) {
    throw new Error('Recipe book not found.');
  }
  if (book.source !== 'library') {
    throw new Error('Custom recipe books must be deleted instead.');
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

export async function deleteRecipeBook(id: string): Promise<void> {
  const database = await getDatabase();
  const book = await database.get('recipeBooks', id);
  if (!book) {
    throw new Error('Recipe book not found.');
  }
  if (book.source !== 'custom') {
    throw new Error(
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

export async function setRecipeFavorite(
  id: string,
  favorite: boolean
): Promise<void> {
  const database = await getDatabase();
  const recipe = await database.get('recipes', id);
  if (!recipe) {
    throw new Error('Recipe not found.');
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
      .map(
        (entry): PendingLocalMutation => ({
          entityType: 'mealPlanEntry',
          entityId: entry.id,
          operation: 'delete',
          payload: null,
        })
      ),
    ...candidates
      .filter(
        (candidate) =>
          candidate.itemType === 'recipe' && candidate.itemId === id
      )
      .map(
        (candidate): PendingLocalMutation => ({
          entityType: 'mealPlanCandidate',
          entityId: candidate.id,
          operation: 'delete',
          payload: null,
        })
      ),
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

function validateLeftoverDraft(draft: LeftoverDraft): void {
  if (!draft.name.trim()) {
    throw new Error('Dish name is required.');
  }
  if (!Number.isFinite(draft.quantity) || draft.quantity <= 0) {
    throw new Error('Quantity must be greater than zero.');
  }
  if (!draft.unit.trim()) {
    throw new Error('Quantity unit is required.');
  }
  validateDateOnly(draft.cookedOn, 'Cooked date');
  validateDateOnly(draft.eatBy, 'Eat-by date');
  if (draft.eatBy < draft.cookedOn) {
    throw new Error('Eat-by date cannot be before the cooked date.');
  }
  validateDefrostTime(draft.storage, draft.defrostTimeMinutes);
}

function validateDefrostTime(
  storageLocation: string,
  defrostTimeMinutes: number | null
): number | null {
  if (normalizeName(storageLocation) !== 'freezer') {
    return null;
  }
  if (
    defrostTimeMinutes === null ||
    !Number.isFinite(defrostTimeMinutes) ||
    defrostTimeMinutes <= 0
  ) {
    throw new Error(
      'Defrost time must be greater than zero for freezer items.'
    );
  }
  return defrostTimeMinutes;
}

export async function saveLeftover(
  draft: LeftoverDraft,
  existingId?: string
): Promise<void> {
  validateLeftoverDraft(draft);
  const database = await getDatabase();
  const existing = existingId
    ? await database.get('leftovers', existingId)
    : undefined;
  const timestamp = now();
  if (draft.containerToolId) {
    const container = await database.get('tools', draft.containerToolId);
    if (!container || normalizeName(container.category) !== 'containers') {
      throw new Error('Selected container was not found.');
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
      draft.storage,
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
      .map(
        (entry): PendingLocalMutation => ({
          entityType: 'mealPlanEntry',
          entityId: entry.id,
          operation: 'delete',
          payload: null,
        })
      ),
    ...candidates
      .filter(
        (candidate) =>
          candidate.itemType === 'leftover' && candidate.itemId === id
      )
      .map(
        (candidate): PendingLocalMutation => ({
          entityType: 'mealPlanCandidate',
          entityId: candidate.id,
          operation: 'delete',
          payload: null,
        })
      ),
  ]);
}

export async function saveLocation(
  draft: KitchenLocationDraft,
  existingId?: string
): Promise<void> {
  const name = draft.name.trim();
  const room = draft.room.trim();
  if (!name) {
    throw new Error('Location name is required.');
  }
  if (!room) {
    throw new Error('Room is required.');
  }

  const database = await getDatabase();
  const existing = existingId
    ? await database.get('locations', existingId)
    : undefined;
  if (existingId && !existing) {
    throw new Error('Location not found.');
  }
  const normalizedName = normalizeName(name);
  const duplicate = await database.getFromIndex(
    'locations',
    'by-normalized-name',
    normalizedName
  );
  if (duplicate && duplicate.id !== existingId) {
    throw new Error('A location with this name already exists.');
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

export async function deleteLocation(id: string): Promise<void> {
  const database = await getDatabase();
  const transaction = database.transaction(
    ['locations', 'ingredients', 'tools'],
    'readwrite'
  );
  const location = await transaction.objectStore('locations').get(id);
  if (!location) {
    throw new Error('Location not found.');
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
    throw new Error(
      `Move ${assignedItemCount} assigned ${
        assignedItemCount === 1 ? 'item' : 'items'
      } before deleting this location.`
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

export async function resetInventory(): Promise<void> {
  const database = await getDatabase();
  if (activePartition.kind === 'account') {
    const snapshot = await loadInventory();
    await commitLocalMutations(database, [
      ...snapshot.ingredients.map(
        (record): PendingLocalMutation => ({
          entityType: 'ingredient',
          entityId: record.id,
          operation: 'delete',
          payload: null,
        })
      ),
      ...snapshot.tools.map(
        (record): PendingLocalMutation => ({
          entityType: 'tool',
          entityId: record.id,
          operation: 'delete',
          payload: null,
        })
      ),
      ...snapshot.recipes.map(
        (record): PendingLocalMutation => ({
          entityType: 'recipe',
          entityId: record.id,
          operation: 'delete',
          payload: null,
        })
      ),
      ...snapshot.recipeBooks.map(
        (record): PendingLocalMutation => ({
          entityType: 'recipeBook',
          entityId: record.id,
          operation: 'delete',
          payload: null,
        })
      ),
      ...snapshot.leftovers.map(
        (record): PendingLocalMutation => ({
          entityType: 'leftover',
          entityId: record.id,
          operation: 'delete',
          payload: null,
        })
      ),
      ...snapshot.locations.map(
        (record): PendingLocalMutation => ({
          entityType: 'location',
          entityId: record.id,
          operation: 'delete',
          payload: null,
        })
      ),
      ...snapshot.mealPlanEntries.map(
        (record): PendingLocalMutation => ({
          entityType: 'mealPlanEntry',
          entityId: record.id,
          operation: 'delete',
          payload: null,
        })
      ),
      ...snapshot.mealPlanCandidates.map(
        (record): PendingLocalMutation => ({
          entityType: 'mealPlanCandidate',
          entityId: record.id,
          operation: 'delete',
          payload: null,
        })
      ),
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
