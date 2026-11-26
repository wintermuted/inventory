import type {
  CookingTool,
  Ingredient,
  MealPlanEntry,
  Recipe,
} from '@inventory/domain';

const timestamp = '2026-11-26T00:00:00.000Z';

export const ingredients: Ingredient[] = [
  {
    id: 'ingredient-chickpeas',
    name: 'Chickpeas',
    normalizedName: 'chickpeas',
    category: 'Pantry',
    location: 'Pantry',
    imageUrl: null,
    tags: [],
    measurementSystem: 'metric',
    quantityUnit: 'g',
    quantity: 1000,
    remainingQuantity: 500,
    defrostTimeMinutes: null,
    notes: '',
    inKitchen: true,
    present: true,
    source: 'custom',
    updatedAt: timestamp,
  },
  {
    id: 'ingredient-tomatoes',
    name: 'Tomatoes',
    normalizedName: 'tomatoes',
    category: 'Produce',
    location: 'Fridge',
    imageUrl: null,
    tags: [],
    measurementSystem: 'metric',
    quantityUnit: 'g',
    quantity: 500,
    remainingQuantity: 0,
    defrostTimeMinutes: null,
    notes: '',
    inKitchen: true,
    present: false,
    source: 'custom',
    updatedAt: timestamp,
  },
];

export const stockedIngredients: Ingredient[] = ingredients.map(
  (ingredient) => ({
    ...ingredient,
    present: true,
    remainingQuantity: ingredient.quantity,
  })
);

export const tools: CookingTool[] = [
  {
    id: 'tool-knife',
    name: 'Kitchen knife',
    normalizedName: 'kitchen knife',
    category: 'Preparation',
    location: 'Kitchen',
    imageUrl: null,
    capacityMeasurementSystem: null,
    capacityUnit: null,
    capacity: null,
    notes: '',
    owned: true,
    source: 'custom',
    updatedAt: timestamp,
  },
];

export const recipe: Recipe = {
  id: 'recipe-chickpea-salad',
  title: 'Chickpea salad',
  category: 'Lunch',
  description: 'Chickpeas and tomatoes with optional parsley.',
  imageUrl: null,
  instructions: ['Combine the chickpeas and chopped tomatoes.'],
  servings: 2,
  prepTimeMinutes: 10,
  cookTimeMinutes: 0,
  estimatedCostPerServing: 2,
  favorite: false,
  bookIds: [],
  requiredIngredientIds: ingredients.map(({ id }) => id),
  optionalIngredientIds: ['ingredient-parsley'],
  ingredientQuantities: ingredients.map(({ id }) => ({
    ingredientId: id,
    quantity: 200,
    unit: 'g',
    estimatedCost: 2,
  })),
  requiredToolIds: ['tool-knife'],
  tags: ['Weeknight meals'],
  createdAt: timestamp,
  updatedAt: timestamp,
};

export const secondRecipe: Recipe = {
  ...recipe,
  id: 'recipe-tomato-toast',
  title: 'Tomato toast',
  requiredIngredientIds: ['ingredient-tomatoes'],
  optionalIngredientIds: [],
  ingredientQuantities: [
    {
      ingredientId: 'ingredient-tomatoes',
      quantity: 100,
      unit: 'g',
      estimatedCost: 1,
    },
  ],
};

export const recipeEntry: MealPlanEntry = {
  id: 'meal-salad',
  itemType: 'recipe',
  itemId: recipe.id,
  mealTime: 'lunch',
  date: '2026-12-01',
  createdAt: timestamp,
};

export const ingredientEntry: Extract<
  MealPlanEntry,
  { itemType: 'ingredient' }
> = {
  id: 'meal-purchase-chickpeas',
  itemType: 'ingredient',
  itemId: 'ingredient-chickpeas',
  purchaseQuantity: null,
  purchaseUnit: 'g',
  date: '2026-12-02',
  createdAt: timestamp,
};
