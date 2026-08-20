import {
  CookingTool,
  Ingredient,
  InventorySnapshot,
  Recipe,
  RecipeDraft,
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
  metadata: {
    key: string;
    value: { key: string; value: string };
  };
}

const DATABASE_NAME = 'wintermuted-inventory';
const DATABASE_VERSION = 1;
let databasePromise: Promise<IDBPDatabase<InventoryDatabase>> | undefined;

const starterIngredients: Array<Pick<Ingredient, 'name' | 'category'>> = [
  { name: 'Butter', category: 'Dairy' },
  { name: 'Eggs', category: 'Dairy' },
  { name: 'Flour', category: 'Baking' },
  { name: 'Garlic', category: 'Produce' },
  { name: 'Olive oil', category: 'Pantry' },
  { name: 'Onion', category: 'Produce' },
  { name: 'Pepper', category: 'Spices' },
  { name: 'Rice', category: 'Pantry' },
  { name: 'Salt', category: 'Spices' },
  { name: 'Sugar', category: 'Baking' },
];

const starterTools: Array<Pick<CookingTool, 'name' | 'category'>> = [
  { name: "Chef's knife", category: 'Preparation' },
  { name: 'Cutting board', category: 'Preparation' },
  { name: 'Frying pan', category: 'Cookware' },
  { name: 'Mixing bowl', category: 'Preparation' },
  { name: 'Oven', category: 'Appliances' },
  { name: 'Saucepan', category: 'Cookware' },
  { name: 'Spatula', category: 'Utensils' },
];

function now(): string {
  return new Date().toISOString();
}

async function getDatabase(): Promise<IDBPDatabase<InventoryDatabase>> {
  databasePromise ??= openDB<InventoryDatabase>(DATABASE_NAME, DATABASE_VERSION, {
    upgrade(database) {
      const ingredients = database.createObjectStore('ingredients', {
        keyPath: 'id',
      });
      ingredients.createIndex('by-normalized-name', 'normalizedName', {
        unique: true,
      });

      const tools = database.createObjectStore('tools', { keyPath: 'id' });
      tools.createIndex('by-normalized-name', 'normalizedName', { unique: true });

      const recipes = database.createObjectStore('recipes', { keyPath: 'id' });
      recipes.createIndex('by-updated-at', 'updatedAt');
      database.createObjectStore('metadata', { keyPath: 'key' });
    },
  });

  const database = await databasePromise;
  await seedStarterCatalog(database);
  return database;
}

async function seedStarterCatalog(
  database: IDBPDatabase<InventoryDatabase>
): Promise<void> {
  if (await database.get('metadata', 'starter-catalog-version')) {
    return;
  }

  const transaction = database.transaction(
    ['ingredients', 'tools', 'metadata'],
    'readwrite'
  );
  const updatedAt = now();

  await Promise.all([
    ...starterIngredients.map(({ name, category }) =>
      transaction.objectStore('ingredients').put({
        id: createId('ingredient'),
        name,
        normalizedName: normalizeName(name),
        category,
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

export async function loadInventory(): Promise<InventorySnapshot> {
  const database = await getDatabase();
  const [ingredients, tools, recipes] = await Promise.all([
    database.getAll('ingredients'),
    database.getAll('tools'),
    database.getAll('recipes'),
  ]);

  return {
    ingredients: sortByName(ingredients),
    tools: sortByName(tools),
    recipes: [...recipes].sort((left, right) =>
      left.title.localeCompare(right.title)
    ),
  };
}

export async function addIngredient(
  name: string,
  category: string
): Promise<void> {
  const database = await getDatabase();
  const normalizedName = normalizeName(name);
  if (!normalizedName) {
    throw new Error('Ingredient name is required.');
  }
  if (await database.getFromIndex('ingredients', 'by-normalized-name', normalizedName)) {
    throw new Error('An ingredient with this name already exists.');
  }

  await database.put('ingredients', {
    id: createId('ingredient'),
    name: name.trim(),
    normalizedName,
    category: category.trim() || 'Other',
    notes: '',
    present: true,
    source: 'custom',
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

export async function addTool(name: string, category: string): Promise<void> {
  const database = await getDatabase();
  const normalizedName = normalizeName(name);
  if (!normalizedName) {
    throw new Error('Tool name is required.');
  }
  if (await database.getFromIndex('tools', 'by-normalized-name', normalizedName)) {
    throw new Error('A tool with this name already exists.');
  }

  await database.put('tools', {
    id: createId('tool'),
    name: name.trim(),
    normalizedName,
    category: category.trim() || 'Other',
    notes: '',
    owned: true,
    source: 'custom',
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
    description: draft.description.trim(),
    instructions: draft.instructions
      .map((instruction) => instruction.trim())
      .filter(Boolean),
    requiredIngredientIds: [...new Set(draft.requiredIngredientIds)],
    optionalIngredientIds: [...new Set(draft.optionalIngredientIds)],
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

export async function deleteRecipe(id: string): Promise<void> {
  const database = await getDatabase();
  await database.delete('recipes', id);
}

export async function resetInventory(): Promise<void> {
  const database = await getDatabase();
  const transaction = database.transaction(
    ['ingredients', 'tools', 'recipes', 'metadata'],
    'readwrite'
  );
  await Promise.all([
    transaction.objectStore('ingredients').clear(),
    transaction.objectStore('tools').clear(),
    transaction.objectStore('recipes').clear(),
    transaction.objectStore('metadata').clear(),
  ]);
  await transaction.done;
  await seedStarterCatalog(database);
}
