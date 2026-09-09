export type IngredientId = string;
export type ToolId = string;
export type RecipeId = string;
export type RecipeBookId = string;
export type LeftoverId = string;
export type LocationId = string;
export type MealPlanEntryId = string;
export type MeasurementSystem = 'metric' | 'imperial';
export const measurementUnits: Record<MeasurementSystem, string[]> = {
  metric: ['g', 'kg', 'mL', 'L'],
  imperial: ['oz', 'lb', 'fl oz', 'cup'],
};
export type LeftoverStorage = 'fridge' | 'freezer';

export interface Ingredient {
  id: IngredientId;
  name: string;
  normalizedName: string;
  category: string;
  location: string;
  imageUrl: string | null;
  tags: string[];
  measurementSystem: MeasurementSystem;
  quantityUnit: string;
  quantity: number | null;
  remainingQuantity: number | null;
  defrostTimeMinutes: number | null;
  notes: string;
  inKitchen: boolean;
  present: boolean;
  source: 'starter' | 'custom';
  updatedAt: string;
}

export interface CookingTool {
  id: ToolId;
  name: string;
  normalizedName: string;
  category: string;
  location: string;
  imageUrl: string | null;
  capacityMeasurementSystem: MeasurementSystem | null;
  capacityUnit: string | null;
  capacity: number | null;
  notes: string;
  owned: boolean;
  source: 'starter' | 'custom';
  updatedAt: string;
}

export interface IngredientUpdateDraft {
  name: string;
  category: string;
  location: string;
  imageUrl: string | null;
  tags: string[];
  measurementSystem: MeasurementSystem;
  quantityUnit: string;
  quantity: number | null;
  remainingQuantity: number | null;
  defrostTimeMinutes: number | null;
}

export interface ToolUpdateDraft {
  name: string;
  category: string;
  location: string;
  imageUrl: string | null;
  capacityMeasurementSystem: MeasurementSystem | null;
  capacityUnit: string | null;
  capacity: number | null;
}

export interface Recipe {
  id: RecipeId;
  title: string;
  category: string;
  description: string;
  imageUrl: string | null;
  instructions: string[];
  servings: number;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  estimatedCostPerServing: number;
  favorite: boolean;
  inCollection?: boolean;
  bookIds: RecipeBookId[];
  requiredIngredientIds: IngredientId[];
  optionalIngredientIds: IngredientId[];
  ingredientQuantities: RecipeIngredientQuantity[];
  requiredToolIds: ToolId[];
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface RecipeIngredientQuantity {
  ingredientId: IngredientId;
  quantity: number;
  unit: string;
  estimatedCost: number;
}

export interface RecipeBook {
  id: RecipeBookId;
  title: string;
  normalizedTitle: string;
  description: string;
  coverImageUrl: string | null;
  category: string;
  tags: string[];
  chapters: RecipeBookChapter[];
  publication: RecipeBookPublication | null;
  source: 'library' | 'custom';
  inCollection: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeBookChapter {
  id: string;
  title: string;
  recipeIds: RecipeId[];
  pageNumbers: Record<RecipeId, number>;
}

export interface RecipeBookPublication {
  author: string;
  publisher: string;
  year: number;
}

export interface RecipeBookDraft {
  title: string;
  description: string;
  coverImageUrl: string | null;
  category: string;
  tags: string[];
  chapters: Array<{
    id?: string;
    title: string;
    recipeIds: RecipeId[];
    pageNumbers: Record<RecipeId, number>;
  }>;
  publication: RecipeBookPublication | null;
}

export interface Leftover {
  id: LeftoverId;
  name: string;
  storage: LeftoverStorage;
  imageUrl: string | null;
  quantity: number;
  unit: string;
  containerToolId: ToolId | null;
  cookedOn: string;
  eatBy: string;
  defrostTimeMinutes: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeftoverDraft {
  name: string;
  storage: LeftoverStorage;
  imageUrl: string | null;
  quantity: number;
  unit: string;
  containerToolId: ToolId | null;
  cookedOn: string;
  eatBy: string;
  defrostTimeMinutes: number | null;
}

export type MealTime = 'breakfast' | 'lunch' | 'dinner';

export type MealPlanEntry = {
  id: MealPlanEntryId;
  date: string;
  createdAt: string;
} & (
  | { itemType: 'recipe'; itemId: RecipeId; mealTime: MealTime }
  | {
      itemType: 'leftover';
      itemId: LeftoverId;
      mealTime: MealTime;
      portionQuantity: number;
    }
  | {
      itemType: 'ingredient';
      itemId: IngredientId;
      purchaseQuantity?: number | null;
      purchaseUnit?: string | null;
    }
);

export type MealPlanCandidate = {
  id: MealPlanEntryId;
  createdAt: string;
} & (
  | { itemType: 'recipe'; itemId: RecipeId }
  | {
      itemType: 'leftover';
      itemId: LeftoverId;
      portionQuantity: number | null;
    }
);

export interface MealPlanShoppingItem {
  ingredientId: IngredientId;
  name: string;
  quantity: number | null;
  unit: string | null;
  neededBy: MealPlanShoppingNeed[];
}

export interface MealPlanShoppingNeed {
  mealPlanEntryId: MealPlanEntryId;
  recipeId: RecipeId | null;
  recipeTitle: string;
  date: string;
}

export interface KitchenLocation {
  id: LocationId;
  name: string;
  normalizedName: string;
  room: string;
  source: 'starter' | 'custom';
  createdAt: string;
  updatedAt: string;
}

export interface KitchenLocationDraft {
  name: string;
  room: string;
}

export interface RecipeMatch {
  recipeId: RecipeId;
  cookable: boolean;
  missingIngredientIds: IngredientId[];
  missingToolIds: ToolId[];
}

export interface PartialRecipeMatch {
  recipe: Recipe;
  availableIngredientCount: number;
  requiredIngredientCount: number;
  missingIngredientIds: IngredientId[];
}

export interface InventorySnapshot {
  ingredients: Ingredient[];
  tools: CookingTool[];
  recipes: Recipe[];
  recipeBooks: RecipeBook[];
  leftovers: Leftover[];
  locations: KitchenLocation[];
  mealPlanEntries: MealPlanEntry[];
  mealPlanCandidates: MealPlanCandidate[];
}

export interface RecipeDraft {
  title: string;
  category: string;
  description: string;
  imageUrl: string | null;
  instructions: string[];
  servings: number;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  estimatedCostPerServing: number;
  bookIds: RecipeBookId[];
  requiredIngredientIds: IngredientId[];
  optionalIngredientIds: IngredientId[];
  ingredientQuantities: RecipeIngredientQuantity[];
  requiredToolIds: ToolId[];
  tags: string[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface TagSummary {
  tag: string;
  count: number;
}

export function summarizeTags(items: Array<{ tags: string[] }>): TagSummary[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const tag of new Set(item.tags.map(normalizeName).filter(Boolean))) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort(
      (left, right) =>
        right.count - left.count || left.tag.localeCompare(right.tag)
    );
}

export function orderedChapterRecipeIds(
  chapter: Pick<RecipeBookChapter, 'recipeIds' | 'pageNumbers'>
): RecipeId[] {
  return chapter.recipeIds
    .map((recipeId, index) => ({
      recipeId,
      index,
      pageNumber: chapter.pageNumbers[recipeId] ?? null,
    }))
    .sort(
      (left, right) =>
        (left.pageNumber === null ? 1 : 0) -
          (right.pageNumber === null ? 1 : 0) ||
        (left.pageNumber ?? 0) - (right.pageNumber ?? 0) ||
        left.index - right.index
    )
    .map(({ recipeId }) => recipeId);
}

export function createId(
  prefix:
    | 'ingredient'
    | 'tool'
    | 'recipe'
    | 'recipe-book'
    | 'recipe-book-chapter'
    | 'leftover'
    | 'location'
    | 'meal-plan'
): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function recipeTotalTimeMinutes(
  recipe: Pick<Recipe, 'prepTimeMinutes' | 'cookTimeMinutes'>
): number {
  return recipe.prepTimeMinutes + recipe.cookTimeMinutes;
}

export function buildMealPlanShoppingList(
  entries: MealPlanEntry[],
  recipes: Recipe[],
  ingredients: Ingredient[]
): MealPlanShoppingItem[] {
  const recipeLookup = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const ingredientLookup = new Map(
    ingredients.map((ingredient) => [ingredient.id, ingredient])
  );
  const shoppingItems = new Map<string, MealPlanShoppingItem>();

  for (const entry of entries) {
    if (entry.itemType === 'ingredient') {
      const ingredient = ingredientLookup.get(entry.itemId);
      if (!ingredient) {
        continue;
      }
      const quantity = entry.purchaseQuantity ?? null;
      const unit = entry.purchaseUnit?.trim() || null;
      const key = `${ingredient.id}:${unit ?? ''}`;
      const existing = shoppingItems.get(key);
      const neededBy = {
        mealPlanEntryId: entry.id,
        recipeId: null,
        recipeTitle: 'Shopping list',
        date: entry.date,
      };
      shoppingItems.set(key, {
        ingredientId: ingredient.id,
        name: ingredient.name,
        quantity:
          existing === undefined
            ? quantity
            : existing.quantity !== null && quantity !== null
            ? existing.quantity + quantity
            : null,
        unit,
        neededBy: existing ? [...existing.neededBy, neededBy] : [neededBy],
      });
      continue;
    }
    if (entry.itemType !== 'recipe') {
      continue;
    }
    const recipe = recipeLookup.get(entry.itemId);
    if (!recipe) {
      continue;
    }
    const quantityLookup = new Map(
      recipe.ingredientQuantities.map((amount) => [amount.ingredientId, amount])
    );
    for (const ingredientId of recipe.requiredIngredientIds) {
      const ingredient = ingredientLookup.get(ingredientId);
      if (ingredient && ingredientIsInStock(ingredient)) {
        continue;
      }
      const amount = quantityLookup.get(ingredientId);
      const unit = amount?.unit ?? null;
      const key = `${ingredientId}:${unit ?? ''}`;
      const existing = shoppingItems.get(key);
      const neededBy = {
        mealPlanEntryId: entry.id,
        recipeId: recipe.id,
        recipeTitle: recipe.title,
        date: entry.date,
      };
      shoppingItems.set(key, {
        ingredientId,
        name: ingredient?.name ?? 'Deleted ingredient',
        quantity:
          existing?.quantity !== undefined &&
          existing.quantity !== null &&
          amount
            ? existing.quantity + amount.quantity
            : amount?.quantity ?? null,
        unit,
        neededBy: existing ? [...existing.neededBy, neededBy] : [neededBy],
      });
    }
  }

  return [...shoppingItems.values()].sort(
    (left, right) =>
      left.name.localeCompare(right.name) ||
      (left.unit ?? '').localeCompare(right.unit ?? '')
  );
}

export function normalizeName(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

export type IngredientQuantityStatus = 'known' | 'low' | 'unknown';

export function ingredientIsInStock(
  ingredient: Pick<Ingredient, 'present' | 'quantity' | 'remainingQuantity'>
): boolean {
  if (ingredient.quantity !== null && ingredient.remainingQuantity !== null) {
    return ingredient.remainingQuantity > 0;
  }

  return ingredient.present;
}

export function ingredientQuantityStatus(
  ingredient: Pick<Ingredient, 'quantity' | 'remainingQuantity'>
): IngredientQuantityStatus {
  if (ingredient.quantity === null || ingredient.remainingQuantity === null) {
    return 'unknown';
  }
  return ingredient.remainingQuantity <= ingredient.quantity * 0.25
    ? 'low'
    : 'known';
}

export function estimatedRecipeCost(
  recipe: Pick<Recipe, 'estimatedCostPerServing' | 'servings'>,
  servings = recipe.servings
): number {
  return Math.round(recipe.estimatedCostPerServing * servings * 100) / 100;
}

export function scaleRecipeIngredient(
  amount: RecipeIngredientQuantity,
  recipeServings: number,
  requestedServings: number
): RecipeIngredientQuantity {
  const scale = requestedServings / recipeServings;
  return {
    ...amount,
    quantity: Math.round(amount.quantity * scale * 100) / 100,
    estimatedCost: Math.round(amount.estimatedCost * scale * 100) / 100,
  };
}

export function evaluateRecipe(
  recipe: Recipe,
  ingredients: Ingredient[],
  tools: CookingTool[]
): RecipeMatch {
  const presentIngredients = new Set(
    ingredients.filter(ingredientIsInStock).map(({ id }) => id)
  );
  const ownedTools = new Set(
    tools.filter((tool) => tool.owned).map(({ id }) => id)
  );
  const missingIngredientIds = recipe.requiredIngredientIds.filter(
    (id) => !presentIngredients.has(id)
  );
  const missingToolIds = recipe.requiredToolIds.filter(
    (id) => !ownedTools.has(id)
  );

  return {
    recipeId: recipe.id,
    cookable: missingIngredientIds.length === 0 && missingToolIds.length === 0,
    missingIngredientIds,
    missingToolIds,
  };
}

export function rankPartiallyMatchedRecipes(
  recipes: Recipe[],
  ingredients: Ingredient[]
): PartialRecipeMatch[] {
  const presentIngredientIds = new Set(
    ingredients.filter(ingredientIsInStock).map(({ id }) => id)
  );

  return recipes
    .map((recipe) => {
      const missingIngredientIds = recipe.requiredIngredientIds.filter(
        (id) => !presentIngredientIds.has(id)
      );

      return {
        recipe,
        availableIngredientCount:
          recipe.requiredIngredientIds.length - missingIngredientIds.length,
        requiredIngredientCount: recipe.requiredIngredientIds.length,
        missingIngredientIds,
      };
    })
    .filter(
      ({ availableIngredientCount, missingIngredientIds }) =>
        availableIngredientCount > 0 && missingIngredientIds.length > 0
    )
    .sort(
      (left, right) =>
        right.availableIngredientCount - left.availableIngredientCount ||
        left.recipe.title.localeCompare(right.recipe.title)
    );
}

export function validateRecipeDraft(draft: RecipeDraft): ValidationResult {
  const errors: string[] = [];
  const instructions = draft.instructions.filter((instruction) =>
    instruction.trim()
  );

  if (!draft.title.trim()) {
    errors.push('Recipe title is required.');
  }

  if (!draft.category.trim()) {
    errors.push('Recipe category is required.');
  }
  if (draft.imageUrl) {
    try {
      const imageUrl = new URL(draft.imageUrl);
      if (imageUrl.protocol !== 'http:' && imageUrl.protocol !== 'https:') {
        errors.push('Preview image URL must use HTTP or HTTPS.');
      }
    } catch {
      errors.push('Preview image URL must be a valid URL.');
    }
  }
  if (!Number.isInteger(draft.servings) || draft.servings <= 0) {
    errors.push('Servings must be a whole number greater than zero.');
  }
  if (!Number.isInteger(draft.prepTimeMinutes) || draft.prepTimeMinutes <= 0) {
    errors.push('Prep time must be a whole number greater than zero.');
  }
  if (!Number.isInteger(draft.cookTimeMinutes) || draft.cookTimeMinutes <= 0) {
    errors.push('Cook time must be a whole number greater than zero.');
  }
  if (
    !Number.isFinite(draft.estimatedCostPerServing) ||
    draft.estimatedCostPerServing <= 0
  ) {
    errors.push('Estimated cost per serving must be greater than zero.');
  }
  if (instructions.length === 0) {
    errors.push('Add at least one instruction.');
  }
  if (
    new Set(draft.requiredIngredientIds).size !==
    draft.requiredIngredientIds.length
  ) {
    errors.push('Required ingredients cannot contain duplicates.');
  }
  if (
    new Set(draft.optionalIngredientIds).size !==
    draft.optionalIngredientIds.length
  ) {
    errors.push('Optional ingredients cannot contain duplicates.');
  }
  if (new Set(draft.bookIds).size !== draft.bookIds.length) {
    errors.push('Recipe books cannot contain duplicates.');
  }
  if (
    draft.requiredIngredientIds.some((id) =>
      draft.optionalIngredientIds.includes(id)
    )
  ) {
    errors.push('An ingredient cannot be both required and optional.');
  }
  const selectedIngredientIds = [
    ...draft.requiredIngredientIds,
    ...draft.optionalIngredientIds,
  ];
  if (
    new Set(draft.ingredientQuantities.map(({ ingredientId }) => ingredientId))
      .size !== draft.ingredientQuantities.length
  ) {
    errors.push('Ingredient quantities cannot contain duplicates.');
  }
  if (
    selectedIngredientIds.some(
      (id) =>
        !draft.ingredientQuantities.some(
          ({ ingredientId }) => ingredientId === id
        )
    ) ||
    draft.ingredientQuantities.some(
      ({ ingredientId }) => !selectedIngredientIds.includes(ingredientId)
    )
  ) {
    errors.push('Every selected ingredient must have one quantity.');
  }
  if (
    draft.ingredientQuantities.some(
      ({ quantity, unit, estimatedCost }) =>
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        !unit.trim() ||
        !Number.isFinite(estimatedCost) ||
        estimatedCost < 0
    )
  ) {
    errors.push(
      'Ingredient quantities must be greater than zero and include a unit and non-negative estimated cost.'
    );
  }
  if (new Set(draft.requiredToolIds).size !== draft.requiredToolIds.length) {
    errors.push('Required tools cannot contain duplicates.');
  }

  return { valid: errors.length === 0, errors };
}

export function validateRecipeBookDraft(
  draft: RecipeBookDraft
): ValidationResult {
  const errors: string[] = [];
  if (!draft.title.trim()) {
    errors.push('Recipe book title is required.');
  }
  if (!draft.description.trim()) {
    errors.push('Recipe book description is required.');
  }
  if (!draft.category.trim()) {
    errors.push('Recipe book category is required.');
  }
  if (!draft.coverImageUrl) {
    errors.push('Recipe book cover image is required.');
  } else {
    try {
      const imageUrl = new URL(draft.coverImageUrl);
      if (imageUrl.protocol !== 'http:' && imageUrl.protocol !== 'https:') {
        errors.push('Recipe book cover image URL must use HTTP or HTTPS.');
      }
    } catch {
      errors.push('Recipe book cover image URL must be a valid URL.');
    }
  }
  const chapterTitles = draft.chapters.map(({ title }) => normalizeName(title));
  if (chapterTitles.some((title) => !title)) {
    errors.push('Every chapter must have a title.');
  }
  if (new Set(chapterTitles).size !== chapterTitles.length) {
    errors.push('Chapter titles cannot contain duplicates.');
  }
  const chapterIds = draft.chapters
    .map(({ id }) => id)
    .filter((id): id is string => Boolean(id));
  if (new Set(chapterIds).size !== chapterIds.length) {
    errors.push('Chapters cannot contain duplicate IDs.');
  }
  const chapterRecipeIds = draft.chapters.flatMap(({ recipeIds }) => recipeIds);
  if (new Set(chapterRecipeIds).size !== chapterRecipeIds.length) {
    errors.push('A recipe can only belong to one chapter in a recipe book.');
  }
  if (
    draft.chapters.some((chapter) =>
      Object.entries(chapter.pageNumbers).some(
        ([recipeId, pageNumber]) =>
          !chapter.recipeIds.includes(recipeId) ||
          !Number.isInteger(pageNumber) ||
          pageNumber <= 0
      )
    )
  ) {
    errors.push(
      'Chapter page numbers must be positive whole numbers for recipes in that chapter.'
    );
  }
  if (draft.publication) {
    if (!draft.publication.author.trim()) {
      errors.push('Published recipe books require an author.');
    }
    if (!draft.publication.publisher.trim()) {
      errors.push('Published recipe books require a publisher.');
    }
    if (
      !Number.isInteger(draft.publication.year) ||
      draft.publication.year < 1000 ||
      draft.publication.year > new Date().getFullYear()
    ) {
      errors.push('Publication year must be a valid year.');
    }
  }
  return { valid: errors.length === 0, errors };
}

export function sortByName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((left, right) => left.name.localeCompare(right.name));
}
