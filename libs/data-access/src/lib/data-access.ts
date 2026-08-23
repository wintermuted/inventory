import {
  CookingTool,
  Ingredient,
  InventorySnapshot,
  IngredientUpdateDraft,
  KitchenLocation,
  KitchenLocationDraft,
  Leftover,
  LeftoverDraft,
  MealPlanEntry,
  MeasurementSystem,
  Recipe,
  RecipeDraft,
  ToolUpdateDraft,
  createId,
  normalizeName,
  sortByName,
  validateRecipeDraft,
} from '@inventory/domain';
import { DBSchema, IDBPDatabase, openDB } from 'idb';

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
  metadata: {
    key: string;
    value: { key: string; value: string };
  };
}

const DATABASE_NAME = 'wintermuted-inventory';
const DATABASE_VERSION = 4;
const STARTER_CATALOG_VERSION = 21;
let databasePromise: Promise<IDBPDatabase<InventoryDatabase>> | undefined;

// Default previews use CC0 images hosted by Wikimedia Commons.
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
  { name: 'Bell pepper', category: 'Produce', imageUrl: null },
  { name: 'Black beans', category: 'Pantry', imageUrl: null },
  { name: 'Chicken breast', category: 'Protein', imageUrl: null },
  { name: 'Cilantro', category: 'Produce', imageUrl: null },
  { name: 'Corn tortillas', category: 'Pantry', imageUrl: null },
  { name: 'Dried chiles', category: 'Spices', imageUrl: null },
  { name: 'Frozen peas', category: 'Frozen', imageUrl: null },
  { name: 'Lime', category: 'Produce', imageUrl: null },
  { name: 'Peanuts', category: 'Pantry', imageUrl: null },
  { name: 'Rice vinegar', category: 'Pantry', imageUrl: null },
  { name: 'Sesame oil', category: 'Pantry', imageUrl: null },
  { name: 'Soy sauce', category: 'Pantry', imageUrl: null },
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
  { name: 'Frying pan', category: 'Cookware' },
  { name: 'Mixing bowl', category: 'Preparation' },
  { name: 'Oven', category: 'Appliances' },
  { name: 'Saucepan', category: 'Cookware' },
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
  instructions: string[];
  servings: number;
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
    instructions: [
      'Melt half the butter in a saucepan over medium heat.',
      'Cook the minced garlic until fragrant, about 30 seconds.',
      'Stir in the rice, salt, and water according to the rice package directions.',
      'Cover and cook until the rice is tender, then fluff with the remaining butter.',
    ],
    servings: 4,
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
    instructions: [
      'Melt the butter in a frying pan over medium heat.',
      'Crack in the eggs and cook until the whites are set.',
      'Season to taste and serve immediately.',
    ],
    servings: 1,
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
    instructions: [
      'Heat the oven to 350°F.',
      'Cream the butter and sugar in a mixing bowl.',
      'Mix in the flour until a soft dough forms.',
      'Shape into small rounds and bake until the edges are lightly golden, 10 to 12 minutes.',
    ],
    servings: 8,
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
    description: 'Simple pancakes that exercise both ingredient and tool readiness.',
    instructions: [
      'Whisk the flour, eggs, sugar, salt, and water in a mixing bowl.',
      'Heat a frying pan over medium heat.',
      'Cook each pancake until bubbles form, then flip and finish the second side.',
    ],
    servings: 4,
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
    description: 'A pantry meal for testing several missing ingredients and tools.',
    instructions: [
      'Dice the onion on a cutting board.',
      'Cook the onion in olive oil until golden.',
      'Add the rice, salt, and water, then simmer until tender.',
    ],
    servings: 4,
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
    description: 'A small recipe for testing a short shopping list and one missing tool.',
    instructions: [
      'Coat the garlic with olive oil and salt.',
      'Roast until soft and golden.',
    ],
    servings: 2,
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
    instructions: [
      'Whisk the flour, milk, eggs, sugar, and salt in a mixing bowl.',
      'Cook portions in a frying pan until golden on both sides.',
    ],
    servings: 4,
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
];

function now(): string {
  return new Date().toISOString();
}

async function getDatabase(): Promise<IDBPDatabase<InventoryDatabase>> {
  databasePromise ??= openDB<InventoryDatabase>(DATABASE_NAME, DATABASE_VERSION, {
    upgrade(database, oldVersion) {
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

        const recipes = database.createObjectStore('recipes', { keyPath: 'id' });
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
        const mealPlanEntries = database.createObjectStore('mealPlanEntries', {
          keyPath: 'id',
        });
        mealPlanEntries.createIndex('by-date', 'date');
      }
    },
  });

  const database = await databasePromise;
  await seedStarterCatalog(database);
  return database;
}

async function seedStarterCatalog(
  database: IDBPDatabase<InventoryDatabase>
): Promise<void> {
  const versionRecord = await database.get('metadata', 'starter-catalog-version');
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
          notes: '',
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

  if (version < 18) {
    const transaction = database.transaction(['ingredients', 'tools'], 'readwrite');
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
        notes: '',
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
    ['ingredients', 'tools', 'recipes', 'leftovers', 'locations', 'metadata'],
    'readwrite'
  );
  const ingredientRecords = await transaction.objectStore('ingredients').getAll();
  const toolRecords = await transaction.objectStore('tools').getAll();
  const leftoverRecords = await transaction.objectStore('leftovers').getAll();
  const locationRecords = await transaction.objectStore('locations').getAll();
  const recipeRecords = await transaction.objectStore('recipes').getAll();
  const ingredientIds = new Map(
    ingredientRecords.map((ingredient) => [ingredient.normalizedName, ingredient.id])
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
    const starterImageUrl =
      version < 14 && ingredient.source === 'starter' && !ingredient.imageUrl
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
      !ingredient.quantityUnit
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
    if (leftover.containerToolId === undefined) {
      await transaction.objectStore('leftovers').put({
        ...leftover,
        containerToolId: null,
        imageUrl: leftover.imageUrl ?? null,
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
    const ingredientCount = Math.max(recipe.ingredientQuantities?.length ?? 0, 1);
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
      !Number.isInteger(recipe.cookTimeMinutes) ||
      !Number.isFinite(recipe.estimatedCostPerServing) ||
      recipe.estimatedCostPerServing <= 0 ||
      typeof recipe.favorite !== 'boolean' ||
      !Array.isArray(recipe.ingredientQuantities) ||
      recipe.ingredientQuantities.some(
        (amount) =>
          !Number.isFinite(amount.estimatedCost) || amount.estimatedCost < 0
      ) ||
      recipe.imageUrl === undefined
    ) {
      const starterRecipe = starterRecipes.find(
        (candidate) => candidate.id === recipe.id
      );
      const selectedIngredientIds = [
        ...recipe.requiredIngredientIds,
        ...recipe.optionalIngredientIds,
      ];
      await transaction.objectStore('recipes').put({
        ...recipe,
        category: recipe.category || starterRecipe?.category || 'Other',
        imageUrl: recipe.imageUrl ?? null,
        favorite: recipe.favorite === true,
        servings:
          Number.isInteger(recipe.servings) && recipe.servings > 0
            ? recipe.servings
            : starterRecipe?.servings ?? 2,
        cookTimeMinutes:
          Number.isInteger(recipe.cookTimeMinutes) &&
          recipe.cookTimeMinutes > 0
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
                Number.isFinite(amount.estimatedCost) && amount.estimatedCost >= 0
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
      imageUrl: null,
      instructions: recipe.instructions,
      servings: recipe.servings,
      cookTimeMinutes: recipe.cookTimeMinutes,
      estimatedCostPerServing: recipe.estimatedCostPerServing,
      favorite: false,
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
            (recipe.estimatedCostPerServing *
              recipe.servings *
              100) /
              recipe.ingredientQuantities.length
          ) / 100,
      })),
      requiredToolIds: resolveIds(recipe.requiredTools, toolIds, 'tool'),
      tags: recipe.tags,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }
  await transaction
    .objectStore('metadata')
    .put({ key: 'starter-catalog-version', value: String(STARTER_CATALOG_VERSION) });
  await transaction.done;
}

export async function loadInventory(): Promise<InventorySnapshot> {
  const database = await getDatabase();
  const [ingredients, tools, recipes, leftovers, locations, mealPlanEntries] =
    await Promise.all([
      database.getAll('ingredients'),
      database.getAll('tools'),
      database.getAll('recipes'),
      database.getAll('leftovers'),
      database.getAll('locations'),
      database.getAll('mealPlanEntries'),
    ]);

  return {
    ingredients: sortByName(ingredients),
    tools: sortByName(tools),
    recipes: [...recipes].sort((left, right) =>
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
  };
}

function validateMealPlanDate(date: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('Meal plan date must use YYYY-MM-DD format.');
  }
  const parsedDate = new Date(`${date}T00:00:00`);
  const [year, month, day] = date.split('-').map(Number);
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.getFullYear() !== year ||
    parsedDate.getMonth() + 1 !== month ||
    parsedDate.getDate() !== day
  ) {
    throw new Error('Meal plan date is invalid.');
  }
}

export async function addMealPlanEntry(
  date: string,
  itemType: MealPlanEntry['itemType'],
  itemId: string
): Promise<void> {
  validateMealPlanDate(date);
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
  await database.add('mealPlanEntries', {
    id,
    date,
    itemType,
    itemId,
    createdAt,
  });
}

export async function deleteMealPlanEntry(id: string): Promise<void> {
  const database = await getDatabase();
  await database.delete('mealPlanEntries', id);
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
  await database.put('locations', {
    id: createId('location'),
    name,
    normalizedName,
    room: 'Unclassified',
    source: 'custom',
    createdAt: timestamp,
    updatedAt: timestamp,
  });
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
  remainingQuantity: number
): Promise<void> {
  const database = await getDatabase();
  const normalizedName = normalizeName(name);
  if (!normalizedName) {
    throw new Error('Ingredient name is required.');
  }
  if (await database.getFromIndex('ingredients', 'by-normalized-name', normalizedName)) {
    throw new Error('An ingredient with this name already exists.');
  }
  validateQuantity(quantity, remainingQuantity, quantityUnit);
  const resolvedLocation = await ensureLocation(database, location);
  const resolvedImageUrl = validateImageUrl(imageUrl);

  await database.put('ingredients', {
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
    notes: '',
    present: true,
    source: 'custom',
    updatedAt: now(),
  });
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

  await database.put('ingredients', {
    ...ingredient,
    measurementSystem,
    quantityUnit,
    quantity,
    remainingQuantity,
    updatedAt: now(),
  });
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
  await database.put('ingredients', { ...ingredient, present, updatedAt: now() });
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
  await database.put('ingredients', {
    ...ingredient,
    imageUrl: validateImageUrl(imageUrl),
    updatedAt: now(),
  });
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
      throw new Error('Set both total and remaining quantity or leave both empty.');
    }
  } else {
    validateQuantity(
      draft.quantity,
      draft.remainingQuantity,
      draft.quantityUnit
    );
  }
  const location = await ensureLocation(database, draft.location);
  await database.put('ingredients', {
    ...ingredient,
    name,
    normalizedName,
    category: draft.category.trim() || 'Other',
    location,
    imageUrl: validateImageUrl(draft.imageUrl),
    tags: [
      ...new Set(
        draft.tags.map((tag) => normalizeName(tag)).filter(Boolean)
      ),
    ],
    measurementSystem: draft.measurementSystem,
    quantityUnit: draft.quantityUnit.trim(),
    quantity: draft.quantity,
    remainingQuantity: draft.remainingQuantity,
    updatedAt: now(),
  });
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
  if (await database.getFromIndex('tools', 'by-normalized-name', normalizedName)) {
    throw new Error('A tool with this name already exists.');
  }
  const isContainer = normalizeName(category) === 'containers';
  if (isContainer) {
    validateCapacity(capacity, capacityUnit);
  }
  const resolvedLocation = await ensureLocation(database, location);
  const resolvedImageUrl = validateImageUrl(imageUrl);

  await database.put('tools', {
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
  });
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

  await database.put('tools', {
    ...tool,
    capacityMeasurementSystem: measurementSystem,
    capacityUnit,
    capacity,
    updatedAt: now(),
  });
}

export async function setToolOwned(id: string, owned: boolean): Promise<void> {
  const database = await getDatabase();
  const tool = await database.get('tools', id);
  if (!tool) {
    throw new Error('Tool not found.');
  }
  await database.put('tools', { ...tool, owned, updatedAt: now() });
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
  await database.put('tools', {
    ...tool,
    imageUrl: validateImageUrl(imageUrl),
    updatedAt: now(),
  });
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
  await database.put('tools', {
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
  });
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
  const timestamp = now();
  await database.put('recipes', {
    id: existing?.id ?? createId('recipe'),
    title: draft.title.trim(),
    category: draft.category.trim(),
    description: draft.description.trim(),
    imageUrl: draft.imageUrl?.trim() || null,
    instructions: draft.instructions
      .map((instruction) => instruction.trim())
      .filter(Boolean),
    servings: draft.servings,
    cookTimeMinutes: draft.cookTimeMinutes,
    estimatedCostPerServing: draft.estimatedCostPerServing,
    favorite: existing?.favorite ?? false,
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
      ...new Set(
        draft.tags.map((tag) => normalizeName(tag)).filter(Boolean)
      ),
    ],
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  });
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
  await database.put('recipes', {
    ...recipe,
    favorite,
    updatedAt: now(),
  });
}

export async function deleteRecipe(id: string): Promise<void> {
  const database = await getDatabase();
  const transaction = database.transaction(
    ['recipes', 'mealPlanEntries'],
    'readwrite'
  );
  const entries = await transaction.objectStore('mealPlanEntries').getAll();
  await Promise.all([
    transaction.objectStore('recipes').delete(id),
    ...entries
      .filter((entry) => entry.itemType === 'recipe' && entry.itemId === id)
      .map((entry) =>
        transaction.objectStore('mealPlanEntries').delete(entry.id)
      ),
  ]);
  await transaction.done;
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

  await database.put('leftovers', {
    id: existing?.id ?? createId('leftover'),
    name: draft.name.trim(),
    storage: draft.storage,
    imageUrl: validateImageUrl(draft.imageUrl),
    quantity: draft.quantity,
    unit: draft.unit.trim(),
    containerToolId: draft.containerToolId,
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  });
}

export async function deleteLeftover(id: string): Promise<void> {
  const database = await getDatabase();
  const transaction = database.transaction(
    ['leftovers', 'mealPlanEntries'],
    'readwrite'
  );
  const entries = await transaction.objectStore('mealPlanEntries').getAll();
  await Promise.all([
    transaction.objectStore('leftovers').delete(id),
    ...entries
      .filter((entry) => entry.itemType === 'leftover' && entry.itemId === id)
      .map((entry) =>
        transaction.objectStore('mealPlanEntries').delete(entry.id)
      ),
  ]);
  await transaction.done;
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
  const transaction = database.transaction(
    ['locations', 'ingredients', 'tools'],
    'readwrite'
  );
  const locations = transaction.objectStore('locations');
  const existing = existingId ? await locations.get(existingId) : undefined;
  if (existingId && !existing) {
    throw new Error('Location not found.');
  }
  const normalizedName = normalizeName(name);
  const duplicate = await locations.index('by-normalized-name').get(normalizedName);
  if (duplicate && duplicate.id !== existingId) {
    throw new Error('A location with this name already exists.');
  }

  const timestamp = now();
  await locations.put({
    id: existing?.id ?? createId('location'),
    name,
    normalizedName,
    room,
    source: existing?.source ?? 'custom',
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  });

  if (existing && existing.normalizedName !== normalizedName) {
    const ingredients = await transaction.objectStore('ingredients').getAll();
    const tools = await transaction.objectStore('tools').getAll();
    await Promise.all([
      ...ingredients
        .filter(
          (ingredient) =>
            normalizeName(ingredient.location) === existing.normalizedName
        )
        .map((ingredient) =>
          transaction.objectStore('ingredients').put({
            ...ingredient,
            location: name,
            updatedAt: timestamp,
          })
        ),
      ...tools
        .filter((tool) => normalizeName(tool.location) === existing.normalizedName)
        .map((tool) =>
          transaction.objectStore('tools').put({
            ...tool,
            location: name,
            updatedAt: timestamp,
          })
        ),
    ]);
  }
  await transaction.done;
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
  await transaction.objectStore('locations').delete(id);
  await transaction.done;
}

export async function resetInventory(): Promise<void> {
  const database = await getDatabase();
  const transaction = database.transaction(
    [
      'ingredients',
      'tools',
      'recipes',
      'leftovers',
      'locations',
      'mealPlanEntries',
      'metadata',
    ],
    'readwrite'
  );
  await Promise.all([
    transaction.objectStore('ingredients').clear(),
    transaction.objectStore('tools').clear(),
    transaction.objectStore('recipes').clear(),
    transaction.objectStore('leftovers').clear(),
    transaction.objectStore('locations').clear(),
    transaction.objectStore('mealPlanEntries').clear(),
    transaction.objectStore('metadata').clear(),
  ]);
  await transaction.done;
  await seedStarterCatalog(database);
}
