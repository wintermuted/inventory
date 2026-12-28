/** The stable ID of an {@link Ingredient}. */
export type IngredientId = string;
/** The stable ID of a {@link CookingTool}. */
export type ToolId = string;
/** The stable ID of a {@link Recipe}. */
export type RecipeId = string;
/** The stable ID of a {@link RecipeBook}. */
export type RecipeBookId = string;
/** The stable ID of a {@link Leftover}. */
export type LeftoverId = string;
/** The stable ID of a {@link KitchenLocation}. */
export type LocationId = string;
/** The stable ID of a {@link MealPlanEntry} or {@link MealPlanCandidate}. */
export type MealPlanEntryId = string;
/** The system of units a quantity or capacity is measured in. */
export type MeasurementSystem = 'metric' | 'imperial';
/** The units offered for each measurement system. */
export const measurementUnits: Record<MeasurementSystem, string[]> = {
  metric: ['g', 'kg', 'mL', 'L'],
  imperial: ['oz', 'lb', 'fl oz', 'cup'],
};
/** Where a leftover is kept. */
export type LeftoverStorage = 'fridge' | 'freezer';

/** An ingredient in the catalog, and whether the user has it on hand. */
export interface Ingredient {
  /** The ingredient's stable ID. */
  id: IngredientId;
  /** The display name. */
  name: string;
  /** The name normalized with {@link normalizeName}, for finding duplicates. */
  normalizedName: string;
  /**
   * The category the ingredient is grouped under: a preset value, such as
   * `preset:ingredientCategory.produce`, or text the user typed. See
   * {@link presetValue}.
   */
  category: string;
  /**
   * The name of the {@link KitchenLocation} it is stored in, not its ID: a
   * preset value, such as `preset:location.fridge`, or text the user typed.
   */
  location: string;
  /** The URL of the preview image, or `null` for none. */
  imageUrl: string | null;
  /** Free-form tags for filtering. */
  tags: string[];
  /** The measurement system of `quantityUnit`. */
  measurementSystem: MeasurementSystem;
  /** The unit that `quantity` and `remainingQuantity` are measured in. */
  quantityUnit: string;
  /**
   * The full amount when stocked, in `quantityUnit`, or `null` when the
   * amount isn't tracked.
   */
  quantity: number | null;
  /**
   * The amount left, in `quantityUnit`, or `null` when it isn't tracked.
   *
   * When both this and `quantity` are set, it decides whether the ingredient
   * is in stock instead of `present`. See {@link ingredientIsInStock}.
   */
  remainingQuantity: number | null;
  /** The time it takes to defrost, in minutes, or `null` when unknown. */
  defrostTimeMinutes: number | null;
  /** Free-form notes from the user. */
  notes: string;
  /**
   * Whether the ingredient is part of the user's kitchen, rather than only
   * in the catalog offered for discovery.
   */
  inKitchen: boolean;
  /**
   * Whether the user marked the ingredient as on hand.
   *
   * Only used for stock when the quantities aren't tracked. See
   * {@link ingredientIsInStock}.
   */
  present: boolean;
  /**
   * Where the record came from.
   *
   * - `starter`: the built-in starter catalog.
   * - `custom`: created by the user.
   */
  source: 'starter' | 'custom';
  /** When the record last changed, as an ISO 8601 timestamp. */
  updatedAt: string;
}

/** A cooking tool in the catalog, and whether the user owns it. */
export interface CookingTool {
  /** The tool's stable ID. */
  id: ToolId;
  /** The display name. */
  name: string;
  /** The name normalized with {@link normalizeName}, for finding duplicates. */
  normalizedName: string;
  /**
   * The category the tool is grouped under: a preset value, such as
   * `preset:toolCategory.containers`, or text the user typed. See
   * {@link presetValue}.
   */
  category: string;
  /**
   * The name of the {@link KitchenLocation} it is stored in, not its ID: a
   * preset value, such as `preset:location.drawer`, or text the user typed.
   */
  location: string;
  /** The URL of the preview image, or `null` for none. */
  imageUrl: string | null;
  /** The measurement system of `capacityUnit`, or `null` with no capacity. */
  capacityMeasurementSystem: MeasurementSystem | null;
  /** The unit `capacity` is measured in, or `null` with no capacity. */
  capacityUnit: string | null;
  /** How much the tool holds, in `capacityUnit`, or `null` when not set. */
  capacity: number | null;
  /** Free-form notes from the user. */
  notes: string;
  /** Whether the user owns the tool. Recipes need their tools to be owned. */
  owned: boolean;
  /**
   * Where the record came from.
   *
   * - `starter`: the built-in starter catalog.
   * - `custom`: created by the user.
   */
  source: 'starter' | 'custom';
  /** When the record last changed, as an ISO 8601 timestamp. */
  updatedAt: string;
}

/** The editable fields of an {@link Ingredient}, as saved from a form. */
export interface IngredientUpdateDraft {
  /** The display name. */
  name: string;
  /** The category the ingredient is grouped under. */
  category: string;
  /** The name of the {@link KitchenLocation} it is stored in. */
  location: string;
  /** The URL of the preview image, or `null` for none. */
  imageUrl: string | null;
  /** Free-form tags for filtering. */
  tags: string[];
  /** The measurement system of `quantityUnit`. */
  measurementSystem: MeasurementSystem;
  /** The unit that `quantity` and `remainingQuantity` are measured in. */
  quantityUnit: string;
  /** The full amount when stocked, or `null` when not tracked. */
  quantity: number | null;
  /** The amount left, or `null` when not tracked. */
  remainingQuantity: number | null;
  /** The time it takes to defrost, in minutes, or `null` when unknown. */
  defrostTimeMinutes: number | null;
}

/** The editable fields of a {@link CookingTool}, as saved from a form. */
export interface ToolUpdateDraft {
  /** The display name. */
  name: string;
  /** The category the tool is grouped under. */
  category: string;
  /** The name of the {@link KitchenLocation} it is stored in. */
  location: string;
  /** The URL of the preview image, or `null` for none. */
  imageUrl: string | null;
  /** The measurement system of `capacityUnit`, or `null` with no capacity. */
  capacityMeasurementSystem: MeasurementSystem | null;
  /** The unit `capacity` is measured in, or `null` with no capacity. */
  capacityUnit: string | null;
  /** How much the tool holds, in `capacityUnit`, or `null` when not set. */
  capacity: number | null;
}

/** A recipe, with the ingredients and tools it needs. */
export interface Recipe {
  /** The recipe's stable ID. */
  id: RecipeId;
  /** The display title. */
  title: string;
  /**
   * The category the recipe is grouped under: a preset value, such as
   * `preset:recipeCategory.dinner`, or text the user typed.
   */
  category: string;
  /** A short description of the dish. */
  description: string;
  /** The URL of the preview image, or `null` for none. */
  imageUrl: string | null;
  /** The steps, in order. */
  instructions: string[];
  /** The number of servings that the quantities and cost are for. */
  servings: number;
  /** The preparation time, in minutes. */
  prepTimeMinutes: number;
  /** The cooking time, in minutes. */
  cookTimeMinutes: number;
  /** The estimated cost of one serving, in US dollars. */
  estimatedCostPerServing: number;
  /** Whether the user marked the recipe as a favorite. */
  favorite: boolean;
  /**
   * Whether the user added the recipe to their collection.
   *
   * When left out, the recipe counts as collected if any of its books is in
   * the user's collection.
   */
  inCollection?: boolean;
  /** The recipe books the recipe appears in. */
  bookIds: RecipeBookId[];
  /** The ingredients that must all be in stock to cook the recipe. */
  requiredIngredientIds: IngredientId[];
  /** The ingredients the recipe can use, which never block cooking it. */
  optionalIngredientIds: IngredientId[];
  /** The amount of each required and optional ingredient for `servings`. */
  ingredientQuantities: RecipeIngredientQuantity[];
  /** The tools that must all be owned to cook the recipe. */
  requiredToolIds: ToolId[];
  /** Free-form tags for filtering. */
  tags: string[];
  /** When the recipe was created, as an ISO 8601 timestamp. */
  createdAt: string;
  /** When the recipe last changed, as an ISO 8601 timestamp. */
  updatedAt: string;
}

/** The amount of one ingredient a recipe uses. */
export interface RecipeIngredientQuantity {
  /** The ingredient the amount is for. */
  ingredientId: IngredientId;
  /** The amount, in `unit`. */
  quantity: number;
  /** The unit `quantity` is measured in. */
  unit: string;
  /** The estimated cost of the amount, in US dollars. */
  estimatedCost: number;
}

/** A recipe book, with its recipes grouped into chapters. */
export interface RecipeBook {
  /** The book's stable ID. */
  id: RecipeBookId;
  /** The display title. */
  title: string;
  /** The title normalized with {@link normalizeName}, to find duplicates. */
  normalizedTitle: string;
  /** A short description of the book. */
  description: string;
  /** The URL of the cover image, or `null` for none. */
  coverImageUrl: string | null;
  /** The category the book is grouped under. */
  category: string;
  /** Free-form tags for filtering. */
  tags: string[];
  /** The chapters, in order. */
  chapters: RecipeBookChapter[];
  /** The publishing details, or `null` for an unpublished book. */
  publication: RecipeBookPublication | null;
  /**
   * Where the record came from.
   *
   * - `library`: the built-in library of books offered for discovery.
   * - `custom`: created by the user.
   */
  source: 'library' | 'custom';
  /** Whether the user added the book to their collection. */
  inCollection: boolean;
  /** When the book was created, as an ISO 8601 timestamp. */
  createdAt: string;
  /** When the book last changed, as an ISO 8601 timestamp. */
  updatedAt: string;
}

/** A chapter of a {@link RecipeBook}. */
export interface RecipeBookChapter {
  /** The chapter's stable ID, unique within its book. */
  id: string;
  /** The chapter title. */
  title: string;
  /**
   * The recipes in the chapter. Use {@link orderedChapterRecipeIds} for the
   * order to show them in.
   */
  recipeIds: RecipeId[];
  /**
   * The page each recipe is on, by recipe ID. Recipes without a page number
   * are left out.
   */
  pageNumbers: Record<RecipeId, number>;
}

/** The publishing details of a published recipe book. */
export interface RecipeBookPublication {
  /** The author's name. */
  author: string;
  /** The publisher's name. */
  publisher: string;
  /** The year the book was published. */
  year: number;
}

/** The editable fields of a {@link RecipeBook}, as saved from a form. */
export interface RecipeBookDraft {
  /** The display title. */
  title: string;
  /** A short description of the book. */
  description: string;
  /** The URL of the cover image. Required to save, despite allowing `null`. */
  coverImageUrl: string | null;
  /** The category the book is grouped under. */
  category: string;
  /** Free-form tags for filtering. */
  tags: string[];
  /**
   * The chapters, in order. A chapter without an `id` is new and gets one
   * when the book is saved.
   */
  chapters: Array<{
    id?: string;
    title: string;
    recipeIds: RecipeId[];
    pageNumbers: Record<RecipeId, number>;
  }>;
  /** The publishing details, or `null` for an unpublished book. */
  publication: RecipeBookPublication | null;
}

/** Cooked food the user has kept to eat later. */
export interface Leftover {
  /** The leftover's stable ID. */
  id: LeftoverId;
  /** The display name. */
  name: string;
  /** Where the leftover is kept. */
  storage: LeftoverStorage;
  /** The URL of the preview image, or `null` for none. */
  imageUrl: string | null;
  /** The amount left, in `unit`. */
  quantity: number;
  /** The unit `quantity` is measured in. */
  unit: string;
  /** The tool the leftover is stored in, or `null` for none. */
  containerToolId: ToolId | null;
  /** The date it was cooked, as `YYYY-MM-DD`. */
  cookedOn: string;
  /** The date to eat it by, as `YYYY-MM-DD`. */
  eatBy: string;
  /** The time it takes to defrost, in minutes, or `null` when unknown. */
  defrostTimeMinutes: number | null;
  /** When the leftover was created, as an ISO 8601 timestamp. */
  createdAt: string;
  /** When the leftover last changed, as an ISO 8601 timestamp. */
  updatedAt: string;
}

/** The editable fields of a {@link Leftover}, as saved from a form. */
export interface LeftoverDraft {
  /** The display name. */
  name: string;
  /** Where the leftover is kept. */
  storage: LeftoverStorage;
  /** The URL of the preview image, or `null` for none. */
  imageUrl: string | null;
  /** The amount left, in `unit`. */
  quantity: number;
  /** The unit `quantity` is measured in. */
  unit: string;
  /** The tool the leftover is stored in, or `null` for none. */
  containerToolId: ToolId | null;
  /** The date it was cooked, as `YYYY-MM-DD`. */
  cookedOn: string;
  /** The date to eat it by, as `YYYY-MM-DD`. */
  eatBy: string;
  /** The time it takes to defrost, in minutes, or `null` when unknown. */
  defrostTimeMinutes: number | null;
}

/** The meal of the day that a meal-plan entry is for. */
export type MealTime = 'breakfast' | 'lunch' | 'dinner';

/**
 * An item scheduled on the meal plan for a date.
 *
 * - `recipe`: a recipe to cook for a meal.
 * - `leftover`: a portion of a leftover to eat for a meal, in the leftover's
 *   unit.
 * - `ingredient`: an ingredient to buy, shown on the shopping list. It has no
 *   meal time, and its purchase quantity and unit are `null` or left out
 *   until the user sets both.
 *
 * `date` is a `YYYY-MM-DD` date and `createdAt` an ISO 8601 timestamp.
 */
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

/**
 * A recipe or leftover waiting to be scheduled on the meal plan.
 *
 * A leftover's `portionQuantity` is in the leftover's unit, or `null` when no
 * portion has been chosen. `createdAt` is an ISO 8601 timestamp.
 */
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

/** An ingredient to buy for the meal plan, in one unit. */
export interface MealPlanShoppingItem {
  /** The ingredient to buy. */
  ingredientId: IngredientId;
  /** The ingredient's name, or `null` if it no longer exists. */
  name: string | null;
  /** The total amount to buy, in `unit`, or `null` when unknown. */
  quantity: number | null;
  /** The unit `quantity` is measured in, or `null` when unknown. */
  unit: string | null;
  /** The meal-plan entries that need the ingredient. */
  neededBy: MealPlanShoppingNeed[];
}

/** A meal-plan entry that a {@link MealPlanShoppingItem} is needed for. */
export interface MealPlanShoppingNeed {
  /** The meal-plan entry that needs the ingredient. */
  mealPlanEntryId: MealPlanEntryId;
  /** The recipe that needs it, or `null` for an ingredient added by hand. */
  recipeId: RecipeId | null;
  /** The recipe's title, or `null` for an ingredient added by hand. */
  recipeTitle: string | null;
  /** The date of the meal-plan entry, as `YYYY-MM-DD`. */
  date: string;
}

/** A named place where ingredients and tools are stored. */
export interface KitchenLocation {
  /** The location's stable ID. */
  id: LocationId;
  /**
   * The name, which ingredients and tools refer to: a preset value, such as
   * `preset:location.fridge`, or text the user typed. See {@link presetValue}.
   */
  name: string;
  /** The name normalized with {@link normalizeName}, for finding duplicates. */
  normalizedName: string;
  /**
   * The room the location is in: a preset value, such as
   * `preset:room.kitchen`, or text the user typed.
   */
  room: string;
  /**
   * Where the record came from.
   *
   * - `starter`: the built-in starter locations.
   * - `custom`: created by the user or from a name an item referred to.
   */
  source: 'starter' | 'custom';
  /** When the location was created, as an ISO 8601 timestamp. */
  createdAt: string;
  /** When the location last changed, as an ISO 8601 timestamp. */
  updatedAt: string;
}

/** The editable fields of a {@link KitchenLocation}, as saved from a form. */
export interface KitchenLocationDraft {
  /** The name: a preset value or text the user typed. */
  name: string;
  /** The room the location is in: a preset value or text the user typed. */
  room: string;
}

/** Whether a recipe can be cooked now, and what is missing if not. */
export interface RecipeMatch {
  /** The recipe that was checked. */
  recipeId: RecipeId;
  /** Whether every required ingredient is in stock and every tool owned. */
  cookable: boolean;
  /** The required ingredients that are not in stock. */
  missingIngredientIds: IngredientId[];
  /** The required tools that are not owned. */
  missingToolIds: ToolId[];
}

/** A recipe with some, but not all, of its required ingredients in stock. */
export interface PartialRecipeMatch {
  /** The recipe that was checked. */
  recipe: Recipe;
  /** The number of required ingredients that are in stock. */
  availableIngredientCount: number;
  /** The number of required ingredients. */
  requiredIngredientCount: number;
  /** The required ingredients that are not in stock. */
  missingIngredientIds: IngredientId[];
}

/** Every persisted record, as loaded for the application. */
export interface InventorySnapshot {
  /** All ingredients, sorted by name. */
  ingredients: Ingredient[];
  /** All cooking tools, sorted by name. */
  tools: CookingTool[];
  /** All recipes, sorted by title. */
  recipes: Recipe[];
  /** All recipe books, sorted by title. */
  recipeBooks: RecipeBook[];
  /** All leftovers, sorted by name. */
  leftovers: Leftover[];
  /** All kitchen locations, sorted by name. */
  locations: KitchenLocation[];
  /** All scheduled meal-plan entries, by date and then creation time. */
  mealPlanEntries: MealPlanEntry[];
  /** All unscheduled meal-plan candidates, by creation time. */
  mealPlanCandidates: MealPlanCandidate[];
}

/** The editable fields of a {@link Recipe}, as saved from a form. */
export interface RecipeDraft {
  /** The display title. */
  title: string;
  /**
   * The category the recipe is grouped under: a preset value, such as
   * `preset:recipeCategory.dinner`, or text the user typed.
   */
  category: string;
  /** A short description of the dish. */
  description: string;
  /** The URL of the preview image, or `null` for none. */
  imageUrl: string | null;
  /** The steps, in order. Blank steps are ignored by validation. */
  instructions: string[];
  /** The number of servings that the quantities and cost are for. */
  servings: number;
  /** The preparation time, in minutes. */
  prepTimeMinutes: number;
  /** The cooking time, in minutes. */
  cookTimeMinutes: number;
  /** The estimated cost of one serving, in US dollars. */
  estimatedCostPerServing: number;
  /** The recipe books the recipe appears in. */
  bookIds: RecipeBookId[];
  /** The ingredients that must all be in stock to cook the recipe. */
  requiredIngredientIds: IngredientId[];
  /** The ingredients the recipe can use, which never block cooking it. */
  optionalIngredientIds: IngredientId[];
  /** The amount of each required and optional ingredient for `servings`. */
  ingredientQuantities: RecipeIngredientQuantity[];
  /** The tools that must all be owned to cook the recipe. */
  requiredToolIds: ToolId[];
  /** Free-form tags for filtering. */
  tags: string[];
}

/**
 * The outcome of validating a draft, with one stable error code per problem.
 * The UI maps each code to a message in the reader's language.
 */
export interface ValidationResult<TError extends string = string> {
  /** Whether the draft has no errors. */
  valid: boolean;
  /** One code per problem, in the order they were checked. Empty when valid. */
  errors: TError[];
}

/**
 * A problem that stops a recipe draft being saved.
 *
 * - `titleRequired`, `categoryRequired`: the field is blank.
 * - `imageUrlProtocol`: the preview image URL doesn't use HTTP or HTTPS.
 * - `imageUrlInvalid`: the preview image URL can't be parsed.
 * - `servingsInvalid`, `prepTimeInvalid`, `cookTimeInvalid`: the value isn't
 *   a whole number greater than zero.
 * - `costPerServingInvalid`: the estimated cost per serving isn't greater
 *   than zero.
 * - `instructionsRequired`: there is no non-blank instruction.
 * - `duplicateRequiredIngredients`, `duplicateOptionalIngredients`,
 *   `duplicateBooks`, `duplicateIngredientQuantities`,
 *   `duplicateRequiredTools`: the list repeats an ID.
 * - `ingredientRequiredAndOptional`: an ingredient is both required and
 *   optional.
 * - `ingredientQuantityMissing`: a selected ingredient has no quantity, or a
 *   quantity is for an ingredient that isn't selected.
 * - `ingredientQuantityInvalid`: a quantity isn't greater than zero, has no
 *   unit, or has a negative or non-finite estimated cost.
 */
export type RecipeValidationError =
  | 'titleRequired'
  | 'categoryRequired'
  | 'imageUrlProtocol'
  | 'imageUrlInvalid'
  | 'servingsInvalid'
  | 'prepTimeInvalid'
  | 'cookTimeInvalid'
  | 'costPerServingInvalid'
  | 'instructionsRequired'
  | 'duplicateRequiredIngredients'
  | 'duplicateOptionalIngredients'
  | 'duplicateBooks'
  | 'ingredientRequiredAndOptional'
  | 'duplicateIngredientQuantities'
  | 'ingredientQuantityMissing'
  | 'ingredientQuantityInvalid'
  | 'duplicateRequiredTools';

/**
 * A problem that stops a recipe book draft being saved.
 *
 * - `titleRequired`, `descriptionRequired`, `categoryRequired`,
 *   `coverImageRequired`: the field is blank.
 * - `coverImageUrlProtocol`: the cover image URL doesn't use HTTP or HTTPS.
 * - `coverImageUrlInvalid`: the cover image URL can't be parsed.
 * - `chapterTitleRequired`: a chapter title is blank.
 * - `duplicateChapterTitles`: two chapter titles have the same normalized
 *   name.
 * - `duplicateChapterIds`: two chapters have the same ID.
 * - `recipeInMultipleChapters`: a recipe is in more than one chapter.
 * - `chapterPageNumbersInvalid`: a page number isn't a positive whole number
 *   or is for a recipe that isn't in its chapter.
 * - `authorRequired`, `publisherRequired`: a published book's field is blank.
 * - `publicationYearInvalid`: the year isn't a whole number from 1000 to the
 *   current year.
 */
export type RecipeBookValidationError =
  | 'titleRequired'
  | 'descriptionRequired'
  | 'categoryRequired'
  | 'coverImageRequired'
  | 'coverImageUrlProtocol'
  | 'coverImageUrlInvalid'
  | 'chapterTitleRequired'
  | 'duplicateChapterTitles'
  | 'duplicateChapterIds'
  | 'recipeInMultipleChapters'
  | 'chapterPageNumbersInvalid'
  | 'authorRequired'
  | 'publisherRequired'
  | 'publicationYearInvalid';

/** A tag and how many items use it. */
export interface TagSummary {
  /** The tag, normalized with {@link normalizeName}. */
  tag: string;
  /** The number of items that have the tag. */
  count: number;
}

/**
 * Counts how many items use each tag.
 *
 * Tags are normalized with {@link normalizeName}, blank tags are skipped and
 * each item counts at most once per tag.
 *
 * @param items - The items whose tags to count.
 * @param compare - Orders two tags with the same count, such as the reader's
 *   `Intl.Collator(language).compare`.
 * @returns The tags, most used first and then in alphabetical order.
 */
export function summarizeTags(
  items: Array<{ tags: string[] }>,
  compare: TextComparer
): TagSummary[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const tag of new Set(item.tags.map(normalizeName).filter(Boolean))) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort(
      (left, right) => right.count - left.count || compare(left.tag, right.tag)
    );
}

/**
 * Returns a chapter's recipe IDs in reading order.
 *
 * Recipes with a page number come first, by page. Recipes without one follow
 * in the order they appear in `recipeIds`, which also breaks ties.
 */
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

/**
 * Creates a new random stable ID, such as `recipe-<uuid>`.
 *
 * @param prefix - The kind of record the ID is for, put before the UUID.
 */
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

/** Returns a recipe's preparation and cooking time added up, in minutes. */
export function recipeTotalTimeMinutes(
  recipe: Pick<Recipe, 'prepTimeMinutes' | 'cookTimeMinutes'>
): number {
  return recipe.prepTimeMinutes + recipe.cookTimeMinutes;
}

/**
 * Builds the shopping list for a set of meal-plan entries.
 *
 * Recipe entries add each required ingredient that is not in stock; optional
 * ingredients are skipped. Ingredient entries, added to the shopping list by
 * hand, are always included. Leftover entries add nothing. Entries whose
 * recipe or hand-added ingredient no longer exists are skipped.
 *
 * Needs for the same ingredient and unit are merged into one item and their
 * quantities added up. The total is `null` when any merged need has no
 * quantity, whatever the entry order. Recipe quantities are not scaled.
 *
 * @param entries - The meal-plan entries to shop for.
 * @param recipes - Every recipe, to look up recipe entries.
 * @param ingredients - Every ingredient, to check stock and names.
 * @param compare - Orders two names or units, such as the reader's
 *   `Intl.Collator(language).compare`.
 * @returns The items to buy, by name and then unit.
 */
export function buildMealPlanShoppingList(
  entries: MealPlanEntry[],
  recipes: Recipe[],
  ingredients: Ingredient[],
  compare: TextComparer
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
        recipeTitle: null,
        date: entry.date,
      };
      shoppingItems.set(key, {
        ingredientId: ingredient.id,
        name: ingredient.name,
        quantity: mergeShoppingQuantity(existing, quantity),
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
        name: ingredient?.name ?? null,
        quantity: mergeShoppingQuantity(existing, amount?.quantity ?? null),
        unit,
        neededBy: existing ? [...existing.neededBy, neededBy] : [neededBy],
      });
    }
  }

  return [...shoppingItems.values()].sort(
    (left, right) =>
      compare(left.name ?? '', right.name ?? '') ||
      compare(left.unit ?? '', right.unit ?? '')
  );
}

/**
 * Returns a shopping item's total quantity after merging one more need into
 * it.
 *
 * @param existing - The item so far, or `undefined` for its first need.
 * @param quantity - The new need's quantity, or `null` when it has none.
 * @returns The sum, or `null` when any merged need has no quantity.
 */
function mergeShoppingQuantity(
  existing: MealPlanShoppingItem | undefined,
  quantity: number | null
): number | null {
  if (existing === undefined) {
    return quantity;
  }
  return existing.quantity !== null && quantity !== null
    ? existing.quantity + quantity
    : null;
}

/**
 * Returns a name in the form used to find duplicates: trimmed, lowercase and
 * with runs of whitespace replaced by one space.
 */
export function normalizeName(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

/**
 * The presets the app offers for each field, by stable ID, in the order it
 * offers them. A record stores a preset as the key {@link presetValue}
 * returns, and the UI shows catalog text for it; any other value is text the
 * user typed, shown as typed.
 */
export const presetIds = {
  ingredientCategory: [
    'baking',
    'dairy',
    'pantry',
    'produce',
    'spices',
    'other',
  ],
  toolCategory: [
    'appliances',
    'containers',
    'cookware',
    'preparation',
    'utensils',
    'other',
  ],
  recipeCategory: [
    'breakfast',
    'lunch',
    'dinner',
    'snack',
    'dessert',
    'sideDish',
    'beverage',
    'other',
  ],
  room: [
    'kitchen',
    'diningRoom',
    'garage',
    'basement',
    'utilityRoom',
    'other',
    'unclassified',
  ],
  location: [
    'cabinet',
    'counter',
    'drawer',
    'freezer',
    'fridge',
    'pantry',
    'unassigned',
  ],
} as const;

/**
 * A field whose value can be a preset: an ingredient's, tool's or recipe's
 * category, a location's room, or a location's name, which ingredients and
 * tools refer to.
 */
export type PresetField = keyof typeof presetIds;

/** The ID of one of a field's presets, such as `fridge` for `location`. */
export type PresetId<Field extends PresetField> =
  (typeof presetIds)[Field][number];

/**
 * The English names presets were stored as before records stored keys.
 * Records saved by older versions, and changes from older clients, still hold
 * them.
 */
const legacyPresetNames: {
  [Field in PresetField]: Record<PresetId<Field>, string>;
} = {
  ingredientCategory: {
    baking: 'Baking',
    dairy: 'Dairy',
    pantry: 'Pantry',
    produce: 'Produce',
    spices: 'Spices',
    other: 'Other',
  },
  toolCategory: {
    appliances: 'Appliances',
    containers: 'Containers',
    cookware: 'Cookware',
    preparation: 'Preparation',
    utensils: 'Utensils',
    other: 'Other',
  },
  recipeCategory: {
    breakfast: 'Breakfast',
    lunch: 'Lunch',
    dinner: 'Dinner',
    snack: 'Snack',
    dessert: 'Dessert',
    sideDish: 'Side dish',
    beverage: 'Beverage',
    other: 'Other',
  },
  room: {
    kitchen: 'Kitchen',
    diningRoom: 'Dining room',
    garage: 'Garage',
    basement: 'Basement',
    utilityRoom: 'Utility room',
    other: 'Other',
    unclassified: 'Unclassified',
  },
  location: {
    cabinet: 'Cabinet',
    counter: 'Counter',
    drawer: 'Drawer',
    freezer: 'Freezer',
    fridge: 'Fridge',
    pantry: 'Pantry',
    unassigned: 'Unassigned',
  },
};

/** The text every stored preset value starts with. */
export const PRESET_VALUE_PREFIX = 'preset:';

/**
 * Returns the value a record stores for a preset: `preset:`, the field, a dot
 * and the ID, such as `preset:location.fridge`. User text never starts with
 * `preset:` unless the user typed it.
 */
export function presetValue<Field extends PresetField>(
  field: Field,
  id: PresetId<Field>
): string {
  return `${PRESET_VALUE_PREFIX}${field}.${id}`;
}

/** Returns the stored values of a field's presets, in the order offered. */
export function presetValues(field: PresetField): string[] {
  return presetIds[field].map((id) => `${PRESET_VALUE_PREFIX}${field}.${id}`);
}

/** Returns whether a stored value is one of a field's presets. */
export function isPresetValue(field: PresetField, value: string): boolean {
  return presetValues(field).includes(value);
}

/**
 * Returns the value to store for a value that may be a preset's English name,
 * as records saved before presets were keys hold them.
 *
 * Categories and rooms match their English name exactly, as the app compared
 * them. Location names, and the tool category `Containers`, match after
 * {@link normalizeName}, because the app already treated those names as the
 * same whatever their case and spacing. Anything else, including a preset
 * key, is returned unchanged, so text the user typed keeps its spelling.
 *
 * @example
 * canonicalPresetValue('location', 'fridge'); // 'preset:location.fridge'
 * canonicalPresetValue('room', 'garage'); // 'garage'
 */
export function canonicalPresetValue(
  field: PresetField,
  value: string
): string {
  const names: Record<string, string> = legacyPresetNames[field];
  const normalized = normalizeName(value);
  for (const id of presetIds[field]) {
    const name = names[id];
    const matches =
      field === 'location' || (field === 'toolCategory' && id === 'containers')
        ? normalizeName(name) === normalized
        : name === value;
    if (matches) {
      return `${PRESET_VALUE_PREFIX}${field}.${id}`;
    }
  }
  return value;
}

/**
 * Returns the value to store for text the user typed into a field: the preset
 * whose label or English name it matches after {@link normalizeName}, or the
 * text unchanged. Typing a preset's name chooses the preset rather than
 * making a copy of it.
 *
 * @param field - The field the text was typed into.
 * @param text - The text as typed.
 * @param labelFor - Returns the label the reader sees for a stored preset
 *   value, in the active language.
 * @param original - The stored value the field started with, when editing.
 *   While the text is still what the field showed for it, it is kept as it
 *   is, so editing something else doesn't change its spelling.
 */
export function presetValueForText(
  field: PresetField,
  text: string,
  labelFor: (value: string) => string,
  original?: string
): string {
  if (original !== undefined && text === labelFor(original)) {
    return original;
  }
  const names: Record<string, string> = legacyPresetNames[field];
  const normalized = normalizeName(text);
  for (const id of presetIds[field]) {
    const value = `${PRESET_VALUE_PREFIX}${field}.${id}`;
    if (
      normalizeName(names[id]) === normalized ||
      normalizeName(labelFor(value)) === normalized
    ) {
      return value;
    }
  }
  return text;
}

/**
 * Returns whether a tool category is the `Containers` preset, whose tools have
 * a capacity and can hold leftovers.
 */
export function isContainerCategory(category: string): boolean {
  return category === presetValue('toolCategory', 'containers');
}

/**
 * Returns whether a location is the `Freezer` preset, whose items need a
 * defrost time.
 */
export function isFreezerLocation(location: string): boolean {
  return location === presetValue('location', 'freezer');
}

/**
 * Returns the location that a leftover storage area is: the `Fridge` or
 * `Freezer` preset.
 */
export function storageLocation(storage: LeftoverStorage): string {
  return presetValue('location', storage);
}

/**
 * How much of an ingredient is left.
 *
 * - `known`: more than a quarter of the full amount is left.
 * - `low`: a quarter of the full amount or less is left.
 * - `unknown`: the amount isn't tracked.
 */
export type IngredientQuantityStatus = 'known' | 'low' | 'unknown';

/**
 * Returns whether an ingredient is in stock.
 *
 * When both quantities are tracked, the ingredient is in stock if some is
 * left. Otherwise the user's `present` flag decides.
 */
export function ingredientIsInStock(
  ingredient: Pick<Ingredient, 'present' | 'quantity' | 'remainingQuantity'>
): boolean {
  if (ingredient.quantity !== null && ingredient.remainingQuantity !== null) {
    return ingredient.remainingQuantity > 0;
  }

  return ingredient.present;
}

/** Returns how much of an ingredient is left, compared with its full amount. */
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

/**
 * Returns the estimated cost of a recipe, in US dollars rounded to cents.
 *
 * @param recipe - The recipe to price.
 * @param servings - The number of servings to price. Defaults to the
 *   recipe's own `servings`.
 */
export function estimatedRecipeCost(
  recipe: Pick<Recipe, 'estimatedCostPerServing' | 'servings'>,
  servings = recipe.servings
): number {
  return Math.round(recipe.estimatedCostPerServing * servings * 100) / 100;
}

/**
 * Returns an ingredient amount scaled to a different number of servings.
 *
 * The quantity and estimated cost are rounded to two decimal places.
 *
 * @param amount - The amount for the recipe's own servings.
 * @param recipeServings - The number of servings `amount` is for. Must not be
 *   `0`.
 * @param requestedServings - The number of servings to scale to.
 */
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

/**
 * Checks whether a recipe can be cooked with the current inventory.
 *
 * The recipe is cookable only when every required ingredient is in stock and
 * every required tool is owned. Optional ingredients are ignored.
 */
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

/**
 * Finds recipes that are close to cookable, best matches first.
 *
 * Only required ingredients count; tools are not checked. Recipes with none
 * or all of their required ingredients in stock are left out.
 *
 * @param recipes - The recipes to rank.
 * @param ingredients - The ingredients the household has.
 * @param compare - Orders two titles, such as the reader's
 *   `Intl.Collator(language).compare`.
 * @returns The partial matches, by most ingredients in stock and then by
 *   title.
 */
export function rankPartiallyMatchedRecipes(
  recipes: Recipe[],
  ingredients: Ingredient[],
  compare: TextComparer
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
        compare(left.recipe.title, right.recipe.title)
    );
}

/**
 * Checks a recipe draft for every problem that would stop it being saved.
 *
 * Every selected ingredient needs exactly one quantity, an ingredient can't be
 * both required and optional, and lists can't contain duplicates.
 *
 * @returns Whether the draft is valid, and a {@link RecipeValidationError}
 *   code for each problem, in a fixed order.
 */
export function validateRecipeDraft(
  draft: RecipeDraft
): ValidationResult<RecipeValidationError> {
  const errors: RecipeValidationError[] = [];
  const instructions = draft.instructions.filter((instruction) =>
    instruction.trim()
  );

  if (!draft.title.trim()) {
    errors.push('titleRequired');
  }

  if (!draft.category.trim()) {
    errors.push('categoryRequired');
  }
  if (draft.imageUrl) {
    try {
      const imageUrl = new URL(draft.imageUrl);
      if (imageUrl.protocol !== 'http:' && imageUrl.protocol !== 'https:') {
        errors.push('imageUrlProtocol');
      }
    } catch {
      errors.push('imageUrlInvalid');
    }
  }
  if (!Number.isInteger(draft.servings) || draft.servings <= 0) {
    errors.push('servingsInvalid');
  }
  if (!Number.isInteger(draft.prepTimeMinutes) || draft.prepTimeMinutes <= 0) {
    errors.push('prepTimeInvalid');
  }
  if (!Number.isInteger(draft.cookTimeMinutes) || draft.cookTimeMinutes <= 0) {
    errors.push('cookTimeInvalid');
  }
  if (
    !Number.isFinite(draft.estimatedCostPerServing) ||
    draft.estimatedCostPerServing <= 0
  ) {
    errors.push('costPerServingInvalid');
  }
  if (instructions.length === 0) {
    errors.push('instructionsRequired');
  }
  if (
    new Set(draft.requiredIngredientIds).size !==
    draft.requiredIngredientIds.length
  ) {
    errors.push('duplicateRequiredIngredients');
  }
  if (
    new Set(draft.optionalIngredientIds).size !==
    draft.optionalIngredientIds.length
  ) {
    errors.push('duplicateOptionalIngredients');
  }
  if (new Set(draft.bookIds).size !== draft.bookIds.length) {
    errors.push('duplicateBooks');
  }
  if (
    draft.requiredIngredientIds.some((id) =>
      draft.optionalIngredientIds.includes(id)
    )
  ) {
    errors.push('ingredientRequiredAndOptional');
  }
  const selectedIngredientIds = [
    ...draft.requiredIngredientIds,
    ...draft.optionalIngredientIds,
  ];
  if (
    new Set(draft.ingredientQuantities.map(({ ingredientId }) => ingredientId))
      .size !== draft.ingredientQuantities.length
  ) {
    errors.push('duplicateIngredientQuantities');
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
    errors.push('ingredientQuantityMissing');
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
    errors.push('ingredientQuantityInvalid');
  }
  if (new Set(draft.requiredToolIds).size !== draft.requiredToolIds.length) {
    errors.push('duplicateRequiredTools');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Checks a recipe book draft for every problem that would stop it being saved.
 *
 * A cover image is required. A recipe can be in only one chapter, and page
 * numbers must be for recipes in their chapter. A published book needs an
 * author, a publisher and a year from 1000 to the current year.
 *
 * @returns Whether the draft is valid, and a
 *   {@link RecipeBookValidationError} code for each problem, in a fixed order.
 */
export function validateRecipeBookDraft(
  draft: RecipeBookDraft
): ValidationResult<RecipeBookValidationError> {
  const errors: RecipeBookValidationError[] = [];
  if (!draft.title.trim()) {
    errors.push('titleRequired');
  }
  if (!draft.description.trim()) {
    errors.push('descriptionRequired');
  }
  if (!draft.category.trim()) {
    errors.push('categoryRequired');
  }
  if (!draft.coverImageUrl) {
    errors.push('coverImageRequired');
  } else {
    try {
      const imageUrl = new URL(draft.coverImageUrl);
      if (imageUrl.protocol !== 'http:' && imageUrl.protocol !== 'https:') {
        errors.push('coverImageUrlProtocol');
      }
    } catch {
      errors.push('coverImageUrlInvalid');
    }
  }
  const chapterTitles = draft.chapters.map(({ title }) => normalizeName(title));
  if (chapterTitles.some((title) => !title)) {
    errors.push('chapterTitleRequired');
  }
  if (new Set(chapterTitles).size !== chapterTitles.length) {
    errors.push('duplicateChapterTitles');
  }
  const chapterIds = draft.chapters
    .map(({ id }) => id)
    .filter((id): id is string => Boolean(id));
  if (new Set(chapterIds).size !== chapterIds.length) {
    errors.push('duplicateChapterIds');
  }
  const chapterRecipeIds = draft.chapters.flatMap(({ recipeIds }) => recipeIds);
  if (new Set(chapterRecipeIds).size !== chapterRecipeIds.length) {
    errors.push('recipeInMultipleChapters');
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
    errors.push('chapterPageNumbersInvalid');
  }
  if (draft.publication) {
    if (!draft.publication.author.trim()) {
      errors.push('authorRequired');
    }
    if (!draft.publication.publisher.trim()) {
      errors.push('publisherRequired');
    }
    if (
      !Number.isInteger(draft.publication.year) ||
      draft.publication.year < 1000 ||
      draft.publication.year > new Date().getFullYear()
    ) {
      errors.push('publicationYearInvalid');
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * The function that orders two pieces of text for display: negative when the
 * first sorts before the second, positive when after and `0` when equal.
 * The UI passes one for the reader's language, such as
 * `Intl.Collator(language).compare`.
 */
export type TextComparer = (left: string, right: string) => number;

/**
 * Returns a copy of the items sorted by name, without changing the input.
 *
 * @param items - The items to sort.
 * @param compare - Orders two names, such as the reader's
 *   `Intl.Collator(language).compare`.
 */
export function sortByName<T extends { name: string }>(
  items: T[],
  compare: TextComparer
): T[] {
  return [...items].sort((left, right) => compare(left.name, right.name));
}

/**
 * A guest record that an import can neither copy nor match, because a
 * different account record has its name: one that another guest record
 * matches by ID, usually because it was renamed in the account after an
 * earlier import.
 */
export interface GuestImportConflict {
  /** The type of the record. */
  entityType: 'ingredient' | 'tool' | 'location' | 'recipeBook';
  /** The guest record's ID. */
  guestId: string;
  /** The ID of the account record that has the same name. */
  accountId: string;
  /** The guest record's name, or a recipe book's title. */
  name: string;
}

/**
 * The guest records that importing the guest inventory into an account
 * copies, the ones it leaves alone because the account already has them, the
 * account records it adds to copied recipe books, and the ones it can't tell
 * apart from a different account record.
 */
export interface GuestImportPlan {
  /**
   * The guest records the account doesn't have, ready to copy. References to
   * guest records that the account has under another ID point at the
   * account's records instead.
   */
  copy: InventorySnapshot;
  /**
   * The guest records the account already has and the import leaves
   * unchanged.
   */
  existing: InventorySnapshot;
  /**
   * The account's own records that the import changes, ready to save. Only
   * recipes: a recipe the account has that a copied recipe book lists, in
   * its `bookIds` or a chapter, gets that book added to its `bookIds`, so the
   * book shows it and its chapters list only recipes in the book. The
   * account's other changes to the recipe are kept.
   */
  update: InventorySnapshot;
  /**
   * The guest records whose name a different account record has. They're in
   * neither `copy` nor `existing`. Nothing should be imported while there
   * are any: copying one would repeat a name that must be unique, and
   * matching it would merge two different records.
   */
  conflicts: GuestImportConflict[];
}

/** How the guest records of one type match the account's records. */
interface AccountMatches {
  /** The ID of the account record that each matched guest record is. */
  matches: Map<string, string>;
  /**
   * The ID of the account record that each conflicting guest record has the
   * name of.
   */
  conflicts: Map<string, string>;
}

/**
 * Returns the account records that guest records match: a record with the
 * same ID, or else one with the same `key`, such as a normalized name. When
 * a guest record matches by key an account record that another guest record
 * matches by ID, the two guest records are different records, so the one
 * matched by key is a conflict instead of a match.
 */
function matchAccountRecords<T extends { id: string }>(
  guestRecords: T[],
  accountRecords: T[],
  key?: (record: T) => string
): AccountMatches {
  const accountIds = new Set(accountRecords.map(({ id }) => id));
  const accountIdsByKey = new Map<string, string>(
    key
      ? accountRecords.map((record): [string, string] => [
          key(record),
          record.id,
        ])
      : []
  );
  const guestIds = new Set(guestRecords.map(({ id }) => id));
  const matches = new Map<string, string>();
  const conflicts = new Map<string, string>();
  for (const record of guestRecords) {
    if (accountIds.has(record.id)) {
      matches.set(record.id, record.id);
      continue;
    }
    const match = key && accountIdsByKey.get(key(record));
    if (match && guestIds.has(match)) {
      conflicts.set(record.id, match);
    } else if (match) {
      matches.set(record.id, match);
    }
  }
  return { matches, conflicts };
}

/**
 * Returns which guest records an import copies into an account, which it
 * skips because the account already has them, and which conflict with a
 * different account record.
 *
 * A guest record is in the account when the account has a record of its type
 * with its ID. Ingredients, tools and locations also match an account record
 * with the same normalized name, and recipe books one with the same
 * normalized title, because a name can be used only once in an inventory.
 * Copied recipes, leftovers and planned ingredients that refer to a record
 * matched by name refer to the account's record instead. Records the account
 * has aren't overwritten, so an import can be repeated to copy only the guest
 * records added since. The one change is to recipes the account has that a
 * copied recipe book lists: they're added to that book, because a book's
 * chapters can list only recipes in the book.
 *
 * A guest record whose name belongs to an account record that another guest
 * record matches by ID is a conflict, not a match, so two different guest
 * records never become one account record.
 *
 * @param guest - The guest inventory.
 * @param account - The account's inventory.
 */
export function planGuestImport(
  guest: InventorySnapshot,
  account: InventorySnapshot
): GuestImportPlan {
  const ingredients = matchAccountRecords(
    guest.ingredients,
    account.ingredients,
    ({ normalizedName }) => normalizedName
  );
  const tools = matchAccountRecords(
    guest.tools,
    account.tools,
    ({ normalizedName }) => normalizedName
  );
  const locations = matchAccountRecords(
    guest.locations,
    account.locations,
    ({ normalizedName }) => normalizedName
  );
  const recipeBooks = matchAccountRecords(
    guest.recipeBooks,
    account.recipeBooks,
    ({ normalizedTitle }) => normalizedTitle
  );
  const recipes = matchAccountRecords(guest.recipes, account.recipes);
  const leftovers = matchAccountRecords(guest.leftovers, account.leftovers);
  const mealPlanEntries = matchAccountRecords(
    guest.mealPlanEntries,
    account.mealPlanEntries
  );
  const mealPlanCandidates = matchAccountRecords(
    guest.mealPlanCandidates,
    account.mealPlanCandidates
  );
  const accountId = ({ matches }: AccountMatches, id: string) =>
    matches.get(id) ?? id;
  const missing = <T extends { id: string }>(
    records: T[],
    { matches, conflicts }: AccountMatches
  ) => records.filter(({ id }) => !matches.has(id) && !conflicts.has(id));
  const present = <T extends { id: string }>(
    records: T[],
    { matches }: AccountMatches
  ) => records.filter(({ id }) => matches.has(id));
  const conflicting = <T extends { id: string }>(
    entityType: GuestImportConflict['entityType'],
    records: T[],
    { conflicts }: AccountMatches,
    name: (record: T) => string
  ) =>
    records.flatMap((record): GuestImportConflict[] => {
      const match = conflicts.get(record.id);
      return match
        ? [
            {
              entityType,
              guestId: record.id,
              accountId: match,
              name: name(record),
            },
          ]
        : [];
    });
  const copiedBooks = missing(guest.recipeBooks, recipeBooks);
  const accountRecipes = new Map(
    account.recipes.map((recipe): [string, Recipe] => [recipe.id, recipe])
  );
  const joinedRecipes = present(guest.recipes, recipes).flatMap(
    (guestRecipe): Recipe[] => {
      const accountRecipe = accountRecipes.get(
        accountId(recipes, guestRecipe.id)
      );
      if (!accountRecipe) {
        return [];
      }
      const addedBookIds = copiedBooks
        .filter(
          (book) =>
            !accountRecipe.bookIds.includes(book.id) &&
            (guestRecipe.bookIds.includes(book.id) ||
              book.chapters.some(({ recipeIds }) =>
                recipeIds.includes(guestRecipe.id)
              ))
        )
        .map(({ id }) => id);
      return addedBookIds.length > 0
        ? [
            {
              ...accountRecipe,
              bookIds: [...accountRecipe.bookIds, ...addedBookIds],
            },
          ]
        : [];
    }
  );
  const joinedRecipeIds = new Set(joinedRecipes.map(({ id }) => id));

  return {
    copy: {
      ingredients: missing(guest.ingredients, ingredients),
      tools: missing(guest.tools, tools),
      recipes: missing(guest.recipes, recipes).map((recipe) => ({
        ...recipe,
        bookIds: recipe.bookIds.map((id) => accountId(recipeBooks, id)),
        requiredIngredientIds: recipe.requiredIngredientIds.map((id) =>
          accountId(ingredients, id)
        ),
        optionalIngredientIds: recipe.optionalIngredientIds.map((id) =>
          accountId(ingredients, id)
        ),
        ingredientQuantities: recipe.ingredientQuantities.map((quantity) => ({
          ...quantity,
          ingredientId: accountId(ingredients, quantity.ingredientId),
        })),
        requiredToolIds: recipe.requiredToolIds.map((id) =>
          accountId(tools, id)
        ),
      })),
      recipeBooks: missing(guest.recipeBooks, recipeBooks),
      leftovers: missing(guest.leftovers, leftovers).map((leftover) => ({
        ...leftover,
        containerToolId:
          leftover.containerToolId === null
            ? null
            : accountId(tools, leftover.containerToolId),
      })),
      locations: missing(guest.locations, locations),
      mealPlanEntries: missing(guest.mealPlanEntries, mealPlanEntries).map(
        (entry) =>
          entry.itemType === 'ingredient'
            ? { ...entry, itemId: accountId(ingredients, entry.itemId) }
            : entry
      ),
      mealPlanCandidates: missing(guest.mealPlanCandidates, mealPlanCandidates),
    },
    existing: {
      ingredients: present(guest.ingredients, ingredients),
      tools: present(guest.tools, tools),
      recipes: present(guest.recipes, recipes).filter(
        ({ id }) => !joinedRecipeIds.has(accountId(recipes, id))
      ),
      recipeBooks: present(guest.recipeBooks, recipeBooks),
      leftovers: present(guest.leftovers, leftovers),
      locations: present(guest.locations, locations),
      mealPlanEntries: present(guest.mealPlanEntries, mealPlanEntries),
      mealPlanCandidates: present(guest.mealPlanCandidates, mealPlanCandidates),
    },
    update: {
      ingredients: [],
      tools: [],
      recipes: joinedRecipes,
      recipeBooks: [],
      leftovers: [],
      locations: [],
      mealPlanEntries: [],
      mealPlanCandidates: [],
    },
    conflicts: [
      ...conflicting(
        'ingredient',
        guest.ingredients,
        ingredients,
        ({ name }) => name
      ),
      ...conflicting('tool', guest.tools, tools, ({ name }) => name),
      ...conflicting(
        'location',
        guest.locations,
        locations,
        ({ name }) => name
      ),
      ...conflicting(
        'recipeBook',
        guest.recipeBooks,
        recipeBooks,
        ({ title }) => title
      ),
    ],
  };
}

/**
 * A reason an inventory operation was refused, which the UI turns into a
 * catalog message.
 *
 * - `*NotFound`: the record, or one it refers to, doesn't exist.
 * - `*Required`: the field is blank.
 * - `*Taken`: another record already has the name or title.
 * - `imageUrlProtocol`, `imageUrlInvalid`: the image URL doesn't use HTTP or
 *   HTTPS, or can't be parsed.
 * - `mealPlanDateInvalid`, `cookedOnInvalid`, `eatByInvalid`: the date isn't
 *   a real date in `YYYY-MM-DD` format.
 * - `eatByBeforeCookedOn`: the eat-by date is before the cooked date.
 * - `quantityNegative`, `remainingQuantityNegative`: the amount is below zero.
 * - `remainingQuantityExceedsTotal`: more remains than the total.
 * - `quantityIncomplete`: only one of the total and remaining amounts is set.
 * - `leftoverQuantityInvalid`, `purchaseQuantityInvalid`,
 *   `capacityInvalid`, `defrostTimeInvalid`, `leftoverPortionsInvalid`: the
 *   amount isn't greater than zero.
 * - `purchaseUnitMismatch`: only one of a purchase's quantity and unit is set.
 * - `leftoverPortionsUnavailable`: more portions are planned than remain;
 *   `count` in the values is how many are left.
 * - `capacityContainersOnly`: the tool isn't a container.
 * - `recipeInvalid`, `recipeBookInvalid`: the draft failed
 *   {@link validateRecipeDraft} or {@link validateRecipeBookDraft}.
 * - `recipeBooksNotInCollection`: a selected book isn't in the collection.
 * - `chapterRecipesOutsideBook`: a chapter lists a recipe that isn't in the
 *   book.
 * - `customRecipeBookRemove`: a custom book can be deleted, not removed.
 * - `libraryRecipeBookDelete`: a library book can be removed, not deleted.
 * - `locationInUse`: items are still assigned to the location; `count` in the
 *   values is how many.
 */
export type InventoryErrorCode =
  | 'ingredientNotFound'
  | 'toolNotFound'
  | 'recipeNotFound'
  | 'recipeBookNotFound'
  | 'leftoverNotFound'
  | 'locationNotFound'
  | 'containerNotFound'
  | 'mealPlanEntryNotFound'
  | 'mealPlanCandidateNotFound'
  | 'ingredientNameRequired'
  | 'toolNameRequired'
  | 'leftoverNameRequired'
  | 'locationNameRequired'
  | 'locationRoomRequired'
  | 'quantityUnitRequired'
  | 'capacityUnitRequired'
  | 'ingredientNameTaken'
  | 'toolNameTaken'
  | 'recipeBookTitleTaken'
  | 'locationNameTaken'
  | 'imageUrlProtocol'
  | 'imageUrlInvalid'
  | 'mealPlanDateInvalid'
  | 'cookedOnInvalid'
  | 'eatByInvalid'
  | 'eatByBeforeCookedOn'
  | 'quantityNegative'
  | 'remainingQuantityNegative'
  | 'remainingQuantityExceedsTotal'
  | 'quantityIncomplete'
  | 'leftoverQuantityInvalid'
  | 'purchaseQuantityInvalid'
  | 'purchaseUnitMismatch'
  | 'capacityInvalid'
  | 'capacityContainersOnly'
  | 'defrostTimeInvalid'
  | 'leftoverPortionsInvalid'
  | 'leftoverPortionsUnavailable'
  | 'recipeInvalid'
  | 'recipeBookInvalid'
  | 'recipeBooksNotInCollection'
  | 'chapterRecipesOutsideBook'
  | 'customRecipeBookRemove'
  | 'libraryRecipeBookDelete'
  | 'locationInUse';

/** The values a message for an {@link InventoryErrorCode} shows. */
export type InventoryErrorValues = Readonly<Record<string, string | number>>;

/**
 * The error an inventory operation throws when it refuses a change. The UI
 * shows catalog text for its `code`; `message` is English for developers and
 * logs, and is never shown.
 */
export class InventoryError extends Error {
  /** Why the operation was refused. */
  readonly code: InventoryErrorCode;
  /** The values the message for `code` shows, such as a count. */
  readonly values: InventoryErrorValues;

  /**
   * Creates the error.
   *
   * @param code - Why the operation was refused.
   * @param message - An English description for developers and logs.
   * @param values - The values the message for `code` shows. Defaults to
   *   none.
   */
  constructor(
    code: InventoryErrorCode,
    message: string,
    values: InventoryErrorValues = {}
  ) {
    super(message);
    this.name = 'InventoryError';
    this.code = code;
    this.values = values;
  }
}
