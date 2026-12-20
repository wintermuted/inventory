import {
  CookingTool,
  Ingredient,
  Leftover,
  MealPlanCandidate,
  MealPlanEntry,
  MealTime,
  MeasurementSystem,
  Recipe,
  buildMealPlanShoppingList,
  evaluateRecipe,
  ingredientIsInStock,
  measurementUnits,
  recipeTotalTimeMinutes,
  normalizeName,
} from '@inventory/domain';
import {
  Breadcrumbs,
  PageHeader,
  PreviewImage,
  RecipePreviewImage,
} from '@inventory/ui';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Snowflake,
  Trash2,
  X,
} from 'lucide-react';
import {
  memo,
  useEffect,
  useDeferredValue,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import styles from './feature-recipes.module.css';

/**
 * Props for {@link MealPlanPage}.
 *
 * Each callback's rejection is shown to the user as an error.
 */
interface MealPlanPageProps {
  /** The unscheduled meal ideas the user has kept for later. */
  candidates: MealPlanCandidate[];
  /** All scheduled meal plan entries. Only the visible week is shown. */
  entries: MealPlanEntry[];
  /** The ingredient library. */
  ingredients: Ingredient[];
  /** The leftovers that can be planned. */
  leftovers: Leftover[];
  /** The recipe library. */
  recipes: Recipe[];
  /** The cooking tools, used for readiness and leftover containers. */
  tools: CookingTool[];
  /**
   * Called when the user schedules an item, with the date as `YYYY-MM-DD`,
   * the item type and ID, the meal time, and for a leftover the portion in
   * the leftover's unit.
   */
  onAdd: (
    date: string,
    itemType: MealPlanEntry['itemType'],
    itemId: string,
    mealTime: MealTime,
    portionQuantity?: number
  ) => Promise<void>;
  /** Called when the user adds an item as a candidate, with its type and ID. */
  onAddCandidate: (
    itemType: MealPlanCandidate['itemType'],
    itemId: string
  ) => Promise<void>;
  /** Called when the user removes a candidate, with the candidate's ID. */
  onDeleteCandidate: (id: string) => Promise<void>;
  /** Called when the user removes a scheduled entry, with the entry's ID. */
  onDelete: (id: string) => Promise<void>;
  /**
   * Called when the user moves a scheduled entry, with its ID and the new
   * date, as `YYYY-MM-DD`, and meal time.
   */
  onMove: (id: string, date: string, mealTime: MealTime) => Promise<void>;
  /**
   * Called when the user moves a scheduled entry back to the candidates, with
   * the entry's ID.
   */
  onMoveToCandidates: (id: string) => Promise<void>;
  /**
   * Called when the user resets all of a leftover's planned portions, with
   * the leftover's ID.
   */
  onResetLeftoverAllocations: (leftoverId: string) => Promise<void>;
  /**
   * Called when the user schedules a candidate, with its ID, the date as
   * `YYYY-MM-DD`, the meal time, and for a leftover the portion in the
   * leftover's unit.
   */
  onScheduleCandidate: (
    id: string,
    date: string,
    mealTime: MealTime,
    portionQuantity?: number
  ) => Promise<void>;
}

/** The leftover or recipe shown in the meal idea preview dialog. */
type MealIdeaPreview =
  | { itemType: 'leftover'; item: Leftover }
  | { itemType: 'recipe'; item: Recipe };

/** A leftover the user is choosing a portion of before it is scheduled. */
interface LeftoverPortionTarget {
  /**
   * Where the leftover was picked from:
   *
   * - `catalog`: the leftover list, so scheduling adds a new entry.
   * - `candidate`: a meal candidate, so scheduling schedules the candidate.
   */
  source: 'catalog' | 'candidate';
  /** The leftover being portioned. */
  leftover: Leftover;
  /** The candidate's ID when `source` is `candidate`, otherwise `undefined`. */
  candidateId?: string;
  /** The date to schedule the portion on, as `YYYY-MM-DD`. */
  date: string;
  /** The meal time to schedule the portion for. */
  mealTime: MealTime;
  /**
   * The largest portion that can be chosen, in the leftover's unit: the
   * quantity not already planned elsewhere, and never less than `0`.
   */
  maximumQuantity: number;
}

/** A meal plan entry for a recipe or leftover, not an added ingredient. */
type ScheduledMealPlanEntry = Exclude<
  MealPlanEntry,
  { itemType: 'ingredient'; itemId: string }
>;

const dayFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  month: 'short',
  day: 'numeric',
});

const rangeFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const neededByFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
});

const foodDateFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
});

const defrostByFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
const mealHourFormatter = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
});

const allocationAmountFormatter = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 2,
});

const mealTimes: Array<{ id: MealTime; label: string }> = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
];

const mealTimeHours: Record<MealTime, number> = {
  breakfast: 8,
  lunch: 12,
  dinner: 18,
};

/** Returns local midnight at the start of a date's day. */
function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Returns local midnight a number of days after a date's day. */
function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Returns a date's local calendar day as `YYYY-MM-DD`. */
function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns the `YYYY-MM-DD` keys of the seven days starting on a date.
 *
 * @param date - The first day. Defaults to today.
 */
export function currentMealPlanDateKeys(date = new Date()): Set<string> {
  const start = startOfDay(date);
  return new Set(
    Array.from({ length: 7 }, (_, index) => dateKey(addDays(start, index)))
  );
}

/** Returns local midnight on a `YYYY-MM-DD` date. */
function dateFromKey(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Returns a shopping item's quantity and unit as text, or "Quantity needed"
 * when the quantity is `null`.
 */
function shoppingQuantity(
  quantity: number | null,
  unit: string | null
): string {
  return quantity === null ? 'Quantity needed' : `${quantity} ${unit}`;
}

/**
 * How a purchase quantity is measured: a metric or imperial unit, or `count`
 * for a number of units.
 */
type PurchaseQuantitySystem = MeasurementSystem | 'count';
const purchaseQuantitySystems: PurchaseQuantitySystem[] = [
  'metric',
  'imperial',
  'count',
];
const countUnit = 'units';

/**
 * Returns the purchase quantity system a unit belongs to, or `fallback` when
 * the unit is missing or unknown.
 */
function quantitySystemForUnit(
  unit: string | null | undefined,
  fallback: MeasurementSystem
): PurchaseQuantitySystem {
  if (unit === countUnit) {
    return 'count';
  }
  if (unit && measurementUnits.imperial.includes(unit)) {
    return 'imperial';
  }
  if (unit && measurementUnits.metric.includes(unit)) {
    return 'metric';
  }
  return fallback;
}

/**
 * Returns the message of a caught error, or a generic meal plan message when
 * it is not an `Error`.
 */
function errorMessage(caught: unknown): string {
  return caught instanceof Error
    ? caught.message
    : 'The meal plan could not be updated.';
}

/**
 * Formats a duration in minutes as minutes, hours, or hours and minutes.
 *
 * @example
 * ```ts
 * formatDuration(45); // "45 min"
 * formatDuration(90); // "1 hr 30 min"
 * ```
 */
function formatDuration(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes
    ? `${hours} hr ${remainingMinutes} min`
    : `${hours} hr`;
}

/**
 * Returns the local time a meal starts: 08:00 for breakfast, 12:00 for lunch
 * and 18:00 for dinner on a `YYYY-MM-DD` date.
 */
function plannedMealTime(date: string, mealTime: MealTime): Date {
  const result = dateFromKey(date);
  result.setHours(mealTimeHours[mealTime], 0, 0, 0);
  return result;
}

/** Props for {@link FoodTimingGuidance}. */
interface FoodTimingGuidanceProps {
  /**
   * The planned date, as `YYYY-MM-DD`. When omitted, no defrost start time or
   * eat-by warning is shown.
   */
  date?: string;
  /** The planned meal time. When omitted, no defrost start time is shown. */
  mealTime?: MealTime;
  /** The planned leftover. Omit for a recipe. */
  leftover?: Leftover;
  /** The planned recipe. Omit for a leftover. */
  recipe?: Recipe;
  /** The ingredient library, keyed by ingredient ID. */
  ingredientsById: Map<string, Ingredient>;
}

/** How long a meal needs to defrost. */
interface DefrostTiming {
  /** The defrost time in minutes, or `null` when none is known or needed. */
  minutes: number | null;
  /** The names of frozen items with no defrost time set. */
  unknownItems: string[];
}

/** A reminder to start defrosting food for a planned meal. */
interface DefrostReminder {
  /** The ID of the meal plan entry the reminder is for. */
  entryId: string;
  /** The date to start defrosting, as `YYYY-MM-DD`. */
  date: string;
  /** The meal lane the reminder is shown in, from its start time. */
  mealTime: MealTime;
  /** The name of the leftover or recipe to defrost. */
  itemTitle: string;
  /** The meal time the food is planned for. */
  plannedMealTime: MealTime;
  /** When to start defrosting. */
  startAt: Date;
  /** When the planned meal starts. */
  endsAt: Date;
  /** The defrost time, in minutes. */
  durationMinutes: number;
}

/** A reminder to start a long recipe early enough for a planned meal. */
interface PreparationReminder {
  /** The ID of the meal plan entry the reminder is for. */
  entryId: string;
  /** The date to start preparing, as `YYYY-MM-DD`. */
  date: string;
  /** The meal lane the reminder is shown in, from its start time. */
  mealTime: MealTime;
  /** The recipe's title. */
  recipeTitle: string;
  /** The meal time the recipe is planned for. */
  plannedMealTime: MealTime;
  /** When to start preparing. */
  startAt: Date;
  /** When the planned meal starts. */
  endsAt: Date;
  /** The recipe's preparation time, in minutes. */
  prepTimeMinutes: number;
  /** The recipe's cooking time, in minutes. */
  cookTimeMinutes: number;
}

const longRecipeMinutes = 45;

/**
 * Works out how long a leftover or recipe needs to defrost before a meal.
 *
 * For a recipe, only in-stock required ingredients stored in the freezer
 * count, and the longest known defrost time is used.
 *
 * @param leftover - The planned leftover, if the meal is a leftover.
 * @param recipe - The planned recipe, if the meal is a recipe.
 * @param ingredientsById - The ingredient library, keyed by ingredient ID.
 * @returns The defrost time in minutes, or `null` when nothing needs
 *   defrosting or no time is known, and the names of frozen items with no
 *   defrost time.
 */
function defrostTiming(
  leftover: Leftover | undefined,
  recipe: Recipe | undefined,
  ingredientsById: Map<string, Ingredient>
): DefrostTiming {
  const frozenIngredients =
    recipe?.requiredIngredientIds
      .map((id) => ingredientsById.get(id))
      .filter(
        (ingredient): ingredient is Ingredient =>
          ingredient !== undefined &&
          ingredientIsInStock(ingredient) &&
          normalizeName(ingredient.location) === 'freezer'
      ) ?? [];
  const knownDefrostTimes = frozenIngredients
    .map((ingredient) => ingredient.defrostTimeMinutes)
    .filter((minutes): minutes is number => minutes !== null);

  return {
    minutes:
      leftover?.storage === 'freezer'
        ? leftover.defrostTimeMinutes
        : knownDefrostTimes.length
        ? Math.max(...knownDefrostTimes)
        : null,
    unknownItems: [
      ...(leftover?.storage === 'freezer' &&
      leftover.defrostTimeMinutes === null
        ? [leftover.name]
        : []),
      ...frozenIngredients
        .filter((ingredient) => ingredient.defrostTimeMinutes === null)
        .map((ingredient) => ingredient.name),
    ],
  };
}

/**
 * Returns the meal lane a reminder at a time belongs in: breakfast before
 * 10:00, lunch before 15:00, and dinner otherwise.
 */
function reminderMealTime(date: Date): MealTime {
  const hour = date.getHours();
  if (hour < 10) {
    return 'breakfast';
  }
  return hour < 15 ? 'lunch' : 'dinner';
}

/**
 * Shows a leftover's eat-by date and the defrost time a meal needs, with a
 * warning when a frozen item has no defrost time. Renders nothing when there
 * is no timing to show.
 */
const FoodTimingGuidance = memo(function FoodTimingGuidance({
  date,
  mealTime,
  leftover,
  recipe,
  ingredientsById,
}: FoodTimingGuidanceProps) {
  const { minutes: defrostTimeMinutes, unknownItems: unknownDefrostItems } =
    defrostTiming(leftover, recipe, ingredientsById);
  const mealDateTime =
    date && mealTime ? plannedMealTime(date, mealTime) : undefined;
  const defrostBy =
    mealDateTime && defrostTimeMinutes
      ? new Date(mealDateTime.getTime() - defrostTimeMinutes * 60_000)
      : undefined;
  const afterEatBy = Boolean(leftover && date && date > leftover.eatBy);
  const onEatBy = Boolean(leftover && date && date === leftover.eatBy);

  if (
    !leftover?.eatBy &&
    defrostTimeMinutes === null &&
    unknownDefrostItems.length === 0
  ) {
    return null;
  }

  return (
    <div className={styles.foodTiming}>
      {leftover?.eatBy ? (
        <p
          className={
            afterEatBy
              ? styles.foodTimingDanger
              : onEatBy
              ? styles.foodTimingWarning
              : undefined
          }
        >
          <Clock3 aria-hidden="true" size={13} />
          {afterEatBy
            ? `Scheduled after eat-by date (${foodDateFormatter.format(
                dateFromKey(leftover.eatBy)
              )})`
            : onEatBy
            ? 'Eat by this meal'
            : `Eat by ${foodDateFormatter.format(dateFromKey(leftover.eatBy))}`}
        </p>
      ) : null}
      {defrostTimeMinutes !== null ? (
        <p>
          <Snowflake aria-hidden="true" size={13} />
          {defrostBy
            ? `Start defrosting by ${defrostByFormatter.format(
                defrostBy
              )} (${formatDuration(defrostTimeMinutes)})`
            : `${formatDuration(defrostTimeMinutes)} defrost required`}
        </p>
      ) : null}
      {unknownDefrostItems.length > 0 ? (
        <p className={styles.foodTimingWarning}>
          <AlertCircle aria-hidden="true" size={13} />
          Defrost time not set for {unknownDefrostItems.join(', ')}
        </p>
      ) : null}
    </div>
  );
});

/**
 * Shows a modal preview of a recipe or leftover with its key details and a
 * link to its full page. `onClose` is called on Escape, the close button or a
 * click on the backdrop.
 */
function MealIdeaPreviewDialog({
  preview,
  onClose,
}: {
  preview: MealIdeaPreview;
  onClose: () => void;
}) {
  const isLeftover = preview.itemType === 'leftover';
  const title = isLeftover ? preview.item.name : preview.item.title;
  const detailPath = isLeftover
    ? `/leftovers/${encodeURIComponent(preview.item.id)}`
    : `/recipes/${encodeURIComponent(preview.item.id)}`;

  return (
    <div
      className={styles.modalBackdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        aria-labelledby="meal-idea-preview-title"
        aria-modal="true"
        className={`${styles.modal} ${styles.mealIdeaPreviewModal} wm-card`}
        role="dialog"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            onClose();
          }
        }}
      >
        <div className={styles.modalHeader}>
          <div>
            <p>{isLeftover ? 'Leftover preview' : 'Recipe preview'}</p>
            <h2 id="meal-idea-preview-title">{title}</h2>
          </div>
          <button
            autoFocus
            aria-label="Close preview"
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            onClick={onClose}
          >
            <X aria-hidden="true" size={16} />
            Close
          </button>
        </div>

        {isLeftover ? (
          <>
            <PreviewImage
              className={styles.mealIdeaPreviewImage}
              imageUrl={preview.item.imageUrl}
              name={preview.item.name}
              variant="detail"
            />
            <dl className={styles.mealIdeaPreviewDetails}>
              <div>
                <dt>Quantity</dt>
                <dd>
                  {preview.item.quantity} {preview.item.unit}
                </dd>
              </div>
              <div>
                <dt>Stored in</dt>
                <dd>{preview.item.storage}</dd>
              </div>
              <div>
                <dt>Cooked on</dt>
                <dd>
                  {neededByFormatter.format(dateFromKey(preview.item.cookedOn))}
                </dd>
              </div>
              <div>
                <dt>Eat by</dt>
                <dd>
                  {neededByFormatter.format(dateFromKey(preview.item.eatBy))}
                </dd>
              </div>
              {preview.item.storage === 'freezer' ? (
                <div>
                  <dt>Defrost time</dt>
                  <dd>
                    {preview.item.defrostTimeMinutes === null
                      ? 'Not set'
                      : formatDuration(preview.item.defrostTimeMinutes)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </>
        ) : (
          <>
            <RecipePreviewImage
              className={styles.mealIdeaPreviewImage}
              recipe={preview.item}
              variant="detail"
            />
            <p className={styles.mealIdeaPreviewDescription}>
              {preview.item.description}
            </p>
            <dl className={styles.mealIdeaPreviewDetails}>
              <div>
                <dt>Category</dt>
                <dd>{preview.item.category}</dd>
              </div>
              <div>
                <dt>Servings</dt>
                <dd>{preview.item.servings}</dd>
              </div>
              <div>
                <dt>Prep</dt>
                <dd>{formatDuration(preview.item.prepTimeMinutes)}</dd>
              </div>
              <div>
                <dt>Cook</dt>
                <dd>{formatDuration(preview.item.cookTimeMinutes)}</dd>
              </div>
              <div>
                <dt>Total time</dt>
                <dd>{formatDuration(recipeTotalTimeMinutes(preview.item))}</dd>
              </div>
            </dl>
          </>
        )}

        <div className={styles.mealIdeaPreviewActions}>
          <Link className="btn btn-sm btn-primary-neutral" to={detailPath}>
            View full {isLeftover ? 'leftover' : 'recipe'}
          </Link>
        </div>
      </section>
    </div>
  );
}

/**
 * Shows a "Needs supplies" button on a planned recipe that opens a popover
 * listing its missing ingredients and tools. The popover closes on Escape or
 * a click outside it.
 */
const MealSupplyStatus = memo(function MealSupplyStatus({
  entryId,
  missingIngredients,
  missingTools,
  recipeTitle,
}: {
  entryId: string;
  missingIngredients: string[];
  missingTools: string[];
  recipeTitle: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverId = `meal-supplies-${entryId}`;

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  return (
    <div className={styles.mealReadiness} ref={rootRef}>
      <button
        aria-controls={popoverId}
        aria-expanded={isOpen}
        className={`${styles.mealReadinessStatus} ${styles.mealBlocked} ${styles.mealSupplyWarning}`}
        type="button"
        onClick={() => setIsOpen((current) => !current)}
      >
        <AlertCircle aria-hidden="true" size={14} />
        Needs supplies
      </button>
      {isOpen ? (
        <div
          aria-label={`Missing supplies for ${recipeTitle}`}
          className={styles.mealSupplyPopover}
          id={popoverId}
          role="dialog"
        >
          <div className={styles.mealSupplyPopoverHeading}>
            <strong>Needed to cook</strong>
            <button
              aria-label="Close missing supplies"
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => setIsOpen(false)}
            >
              <X aria-hidden="true" size={14} />
            </button>
          </div>
          {missingIngredients.length ? (
            <p>
              <strong>Missing ingredients:</strong>{' '}
              {missingIngredients.join(', ')}
            </p>
          ) : null}
          {missingTools.length ? (
            <p>
              <strong>Missing tools:</strong> {missingTools.join(', ')}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
});

/**
 * Groups shopping list items by the meal plan entries that need them.
 *
 * @param shoppingList - The shopping list built from `entries`.
 * @param entries - The meal plan entries, in display order.
 * @param recipes - The recipe library, used to look up planned recipes.
 * @returns The items needed by more than one entry, the items for each
 *   planned recipe, and the item for each added ingredient. Recipes and
 *   ingredients with nothing to buy are left out.
 */
function buildShoppingListGroups(
  shoppingList: ReturnType<typeof buildMealPlanShoppingList>,
  entries: MealPlanEntry[],
  recipes: Recipe[]
) {
  const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const sharedShoppingItems = shoppingList.filter(
    (item) => item.neededBy.length > 1
  );
  const itemsByEntryId = new Map<string, (typeof shoppingList)[number][]>();
  shoppingList.forEach((item) => {
    if (item.neededBy.length !== 1) {
      return;
    }
    const entryId = item.neededBy[0].mealPlanEntryId;
    const groupedItems = itemsByEntryId.get(entryId);
    if (groupedItems) {
      groupedItems.push(item);
    } else {
      itemsByEntryId.set(entryId, [item]);
    }
  });

  return {
    sharedShoppingItems,
    dishShoppingGroups: entries.flatMap((entry) => {
      if (entry.itemType !== 'recipe') {
        return [];
      }
      const recipe = recipesById.get(entry.itemId);
      const items = itemsByEntryId.get(entry.id) ?? [];
      return recipe && items.length ? [{ entry, recipe, items }] : [];
    }),
    addedIngredientGroups: entries.flatMap((entry) => {
      if (entry.itemType !== 'ingredient') {
        return [];
      }
      const item = itemsByEntryId.get(entry.id)?.[0];
      return item ? [{ entry, item }] : [];
    }),
  };
}

/** Props for {@link ShoppingListContents}. */
interface ShoppingListContentsProps {
  /** The meal plan entries to build the shopping list from. */
  entries: MealPlanEntry[];
  /** The ingredient library, used to find missing ingredients. */
  ingredients: Ingredient[];
  /** The recipe library, used to look up planned recipes. */
  recipes: Recipe[];
  /**
   * The ID of the tab that labels the list. When set, the list is rendered as
   * a `tabpanel`; when omitted, it has no role.
   */
  labelledBy?: string;
  /** The `id` of the list's root element. Defaults to no `id`. */
  panelId?: string;
  /** Whether to show the "Shopping list" heading. Defaults to `true`. */
  showHeading?: boolean;
  /**
   * Called when the user picks the quantity of an added ingredient, with its
   * meal plan entry and the ingredient's name. When omitted, quantities are
   * shown as plain text.
   */
  onEditIngredientQuantity?: (
    entry: Extract<MealPlanEntry, { itemType: 'ingredient' }>,
    ingredientName: string
  ) => void;
}

/**
 * Shows the shopping list for a set of meal plan entries, grouped into
 * ingredients shared by several dishes, added ingredients and each dish's own
 * ingredients.
 */
export function ShoppingListContents({
  entries,
  ingredients,
  recipes,
  labelledBy,
  panelId,
  showHeading = true,
  onEditIngredientQuantity,
}: ShoppingListContentsProps) {
  const shoppingList = useMemo(
    () => buildMealPlanShoppingList(entries, recipes, ingredients),
    [entries, ingredients, recipes]
  );
  const { addedIngredientGroups, dishShoppingGroups, sharedShoppingItems } =
    useMemo(
      () => buildShoppingListGroups(shoppingList, entries, recipes),
      [entries, recipes, shoppingList]
    );

  return (
    <div
      aria-labelledby={labelledBy}
      className={styles.sidebarTabPanel}
      id={panelId}
      role={labelledBy ? 'tabpanel' : undefined}
    >
      {showHeading ? (
        <div className={styles.shoppingListHeading}>
          <ShoppingCart aria-hidden="true" size={22} />
          <div>
            <h2>Shopping list</h2>
            <p>Missing recipe supplies and ingredients added for this week.</p>
          </div>
        </div>
      ) : null}
      {shoppingList.length ? (
        <div className={styles.shoppingGroups}>
          {sharedShoppingItems.length ? (
            <section
              aria-labelledby="shared-shopping-ingredients"
              className={styles.shoppingGroup}
            >
              <div className={styles.shoppingGroupHeading}>
                <h3 id="shared-shopping-ingredients">Shared ingredients</h3>
                <p>Combined across multiple planned dishes.</p>
              </div>
              <ul>
                {sharedShoppingItems.map((item) => (
                  <li
                    className={styles.shoppingItem}
                    key={`${item.ingredientId}-${item.unit ?? ''}`}
                  >
                    <div className={styles.shoppingItemHeading}>
                      <span className={styles.shoppingItemName}>
                        {item.name}
                      </span>
                      <strong>
                        {shoppingQuantity(item.quantity, item.unit)}
                      </strong>
                    </div>
                    <ul
                      aria-label={`${item.name} needed by`}
                      className={styles.shoppingNeededBy}
                    >
                      {item.neededBy.map((need) => (
                        <li key={need.mealPlanEntryId}>
                          {need.recipeId ? (
                            <Link
                              to={`/recipes/${encodeURIComponent(
                                need.recipeId
                              )}`}
                            >
                              {need.recipeTitle}
                            </Link>
                          ) : (
                            <span>Added ingredient</span>
                          )}
                          <span>
                            Needed by{' '}
                            {neededByFormatter.format(dateFromKey(need.date))}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {addedIngredientGroups.map(({ entry, item }) => (
            <section
              aria-labelledby={`shopping-ingredient-${entry.id}`}
              className={styles.shoppingGroup}
              key={entry.id}
            >
              <div className={styles.shoppingGroupHeading}>
                <h3 id={`shopping-ingredient-${entry.id}`}>Added ingredient</h3>
                <p>
                  Needed by{' '}
                  <time dateTime={entry.date}>
                    {neededByFormatter.format(dateFromKey(entry.date))}
                  </time>
                </p>
              </div>
              <ul>
                <li className={styles.shoppingItemHeading}>
                  <Link
                    className={styles.shoppingItemName}
                    to={`/ingredients/${encodeURIComponent(item.ingredientId)}`}
                  >
                    {item.name}
                  </Link>
                  {onEditIngredientQuantity ? (
                    <button
                      aria-label={`${shoppingQuantity(
                        item.quantity,
                        item.unit
                      )}: set purchase quantity for ${item.name}`}
                      className={`${styles.shoppingQuantityButton} ${
                        item.quantity === null
                          ? styles.shoppingQuantityMissing
                          : ''
                      }`}
                      type="button"
                      onClick={() =>
                        onEditIngredientQuantity(entry, item.name)
                      }
                    >
                      {item.quantity === null ? (
                        <AlertCircle aria-hidden="true" size={16} />
                      ) : (
                        <Pencil aria-hidden="true" size={15} />
                      )}
                      {shoppingQuantity(item.quantity, item.unit)}
                    </button>
                  ) : (
                    <strong
                      className={
                        item.quantity === null
                          ? styles.shoppingQuantityMissing
                          : undefined
                      }
                    >
                      {shoppingQuantity(item.quantity, item.unit)}
                    </strong>
                  )}
                </li>
              </ul>
            </section>
          ))}
          {dishShoppingGroups.map(({ entry, recipe, items }) => (
            <section
              aria-labelledby={`shopping-dish-${entry.id}`}
              className={styles.shoppingGroup}
              key={entry.id}
            >
              <div className={styles.shoppingGroupHeading}>
                <h3 id={`shopping-dish-${entry.id}`}>
                  <Link to={`/recipes/${encodeURIComponent(recipe.id)}`}>
                    {recipe.title}
                  </Link>
                </h3>
                <p>
                  Needed by{' '}
                  <time dateTime={entry.date}>
                    {neededByFormatter.format(dateFromKey(entry.date))}
                  </time>
                </p>
              </div>
              <ul>
                {items.map((item) => (
                  <li
                    className={styles.shoppingItemHeading}
                    key={`${item.ingredientId}-${item.unit ?? ''}`}
                  >
                    <span className={styles.shoppingItemName}>{item.name}</span>
                    <strong>
                      {shoppingQuantity(item.quantity, item.unit)}
                    </strong>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className={styles.shoppingListEmpty}>
          <p>Nothing to buy for the meals in this week.</p>
        </div>
      )}
    </div>
  );
}

/** Props for {@link ShoppingListPage}. */
interface ShoppingListPageProps {
  /** All meal plan entries. Only those in the next seven days are shown. */
  entries: MealPlanEntry[];
  /** The ingredient library, used for stock and suggestions. */
  ingredients: Ingredient[];
  /** The recipe library, used to look up planned recipes. */
  recipes: Recipe[];
  /**
   * Called when the user adds an out-of-stock ingredient to the shopping
   * list, with the ingredient's ID. A rejection is shown as an error.
   */
  onAddSuggestedIngredient: (ingredientId: string) => Promise<void>;
  /**
   * Called when the user saves or clears the purchase quantity of an added
   * ingredient, with the meal plan entry ID and the quantity and unit, or
   * `null` for both when cleared. A rejection is shown as an error.
   */
  onSetIngredientQuantity: (
    entryId: string,
    quantity: number | null,
    unit: string | null
  ) => Promise<void>;
}

/**
 * Shows the shopping list for the next seven days and lets the user set
 * purchase quantities for added ingredients and add out-of-stock ingredients
 * from the library.
 */
export function ShoppingListPage({
  entries,
  ingredients,
  recipes,
  onAddSuggestedIngredient,
  onSetIngredientQuantity,
}: ShoppingListPageProps) {
  const quantityDialog = useRef<HTMLDialogElement>(null);
  const dateKeys = useMemo(() => currentMealPlanDateKeys(), []);
  const [addingIngredientId, setAddingIngredientId] = useState<string>();
  const [suggestionError, setSuggestionError] = useState('');
  const [quantityTarget, setQuantityTarget] = useState<{
    entry: Extract<MealPlanEntry, { itemType: 'ingredient' }>;
    ingredientName: string;
  } | null>(null);
  const [purchaseQuantity, setPurchaseQuantity] = useState('');
  const [purchaseQuantitySystem, setPurchaseQuantitySystem] =
    useState<PurchaseQuantitySystem>('metric');
  const [purchaseUnit, setPurchaseUnit] = useState('');
  const [quantityError, setQuantityError] = useState('');
  const [savingQuantity, setSavingQuantity] = useState(false);
  const visibleEntries = useMemo(
    () => entries.filter((entry) => dateKeys.has(entry.date)),
    [dateKeys, entries]
  );
  const shoppingList = useMemo(
    () => buildMealPlanShoppingList(visibleEntries, recipes, ingredients),
    [ingredients, recipes, visibleEntries]
  );
  const suggestedIngredients = useMemo(() => {
    const listedIngredientIds = new Set(
      shoppingList.map(({ ingredientId }) => ingredientId)
    );
    return ingredients
      .filter(
        (ingredient) =>
          ingredient.inKitchen &&
          !ingredientIsInStock(ingredient) &&
          !listedIngredientIds.has(ingredient.id)
      )
      .sort((left, right) => left.name.localeCompare(right.name));
  }, [ingredients, shoppingList]);

  async function addSuggestedIngredient(ingredientId: string) {
    setAddingIngredientId(ingredientId);
    setSuggestionError('');
    try {
      await onAddSuggestedIngredient(ingredientId);
    } catch (caught) {
      setSuggestionError(errorMessage(caught));
    } finally {
      setAddingIngredientId(undefined);
    }
  }

  function editIngredientQuantity(
    entry: Extract<MealPlanEntry, { itemType: 'ingredient' }>,
    ingredientName: string
  ) {
    const ingredient = ingredients.find(({ id }) => id === entry.itemId);
    const quantitySystem = quantitySystemForUnit(
      entry.purchaseUnit ?? ingredient?.quantityUnit,
      ingredient?.measurementSystem ?? 'metric'
    );
    setQuantityTarget({ entry, ingredientName });
    setPurchaseQuantity(
      entry.purchaseQuantity === null || entry.purchaseQuantity === undefined
        ? ''
        : String(entry.purchaseQuantity)
    );
    setPurchaseQuantitySystem(quantitySystem);
    setPurchaseUnit(
      entry.purchaseUnit ??
        (quantitySystem === 'count'
          ? countUnit
          : measurementUnits[quantitySystem][0])
    );
    setQuantityError('');
    quantityDialog.current?.showModal();
  }

  function changePurchaseQuantitySystem(system: PurchaseQuantitySystem) {
    setPurchaseQuantitySystem(system);
    setPurchaseUnit(
      system === 'count' ? countUnit : measurementUnits[system][0]
    );
  }

  async function saveIngredientQuantity(
    quantity: number | null,
    unit: string | null
  ) {
    if (!quantityTarget) {
      return;
    }
    setSavingQuantity(true);
    setQuantityError('');
    try {
      await onSetIngredientQuantity(quantityTarget.entry.id, quantity, unit);
      quantityDialog.current?.close();
    } catch (caught) {
      setQuantityError(errorMessage(caught));
    } finally {
      setSavingQuantity(false);
    }
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Meal plan', to: '/meal-plan' },
          { label: 'Shopping list' },
        ]}
      />
      <PageHeader
        title="Shopping list"
        description="Missing recipe supplies and ingredients added for this week."
        navigationPath="/meal-plan"
      />
      <section
        aria-label="Shopping list"
        className={`wm-card ${styles.shoppingList} ${styles.shoppingListPage}`}
      >
        <ShoppingListContents
          entries={visibleEntries}
          ingredients={ingredients}
          recipes={recipes}
          showHeading={false}
          onEditIngredientQuantity={editIngredientQuantity}
        />
      </section>
      {suggestedIngredients.length ? (
        <section
          aria-labelledby="shopping-suggestions-title"
          className={`wm-card ${styles.shoppingSuggestions}`}
        >
          <div>
            <h2 id="shopping-suggestions-title">Out-of-stock suggestions</h2>
            <p>Add other ingredients from your library that need restocking.</p>
          </div>
          <ul>
            {suggestedIngredients.map((ingredient) => (
              <li key={ingredient.id}>
                <div>
                  <Link
                    to={`/ingredients/${encodeURIComponent(ingredient.id)}`}
                  >
                    {ingredient.name}
                  </Link>
                  <span>{ingredient.category}</span>
                </div>
                <button
                  aria-label={`Add ${ingredient.name} to shopping list`}
                  className="btn btn-sm btn-secondary-neutral"
                  disabled={addingIngredientId !== undefined}
                  type="button"
                  onClick={() => void addSuggestedIngredient(ingredient.id)}
                >
                  <Plus aria-hidden="true" size={16} />
                  <span className="wm-mobile-action-label">
                    {addingIngredientId === ingredient.id ? 'Adding…' : 'Add'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {suggestionError ? (
            <p className={styles.error} role="alert">
              {suggestionError}
            </p>
          ) : null}
        </section>
      ) : null}
      <dialog
        aria-labelledby="shopping-quantity-title"
        className={styles.shoppingQuantityModal}
        ref={quantityDialog}
        onClose={() => {
          setQuantityTarget(null);
          setQuantityError('');
        }}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const quantity = Number(purchaseQuantity);
            if (!Number.isFinite(quantity) || quantity <= 0) {
              setQuantityError('Enter a quantity greater than zero.');
              return;
            }
            if (!purchaseUnit.trim()) {
              setQuantityError('Enter a unit.');
              return;
            }
            void saveIngredientQuantity(quantity, purchaseUnit);
          }}
        >
          <div>
            <h2 id="shopping-quantity-title">
              How much {quantityTarget?.ingredientName ?? 'ingredient'}?
            </h2>
          </div>
          <div className={styles.shoppingQuantityFields}>
            <fieldset className={styles.shoppingQuantitySystem}>
              <legend>Quantity type</legend>
              <div className={styles.shoppingQuantitySystemOptions}>
                {purchaseQuantitySystems.map((system) => (
                  <label
                    className={styles.shoppingQuantitySystemOption}
                    key={system}
                  >
                    <input
                      checked={purchaseQuantitySystem === system}
                      name="shopping-quantity-system"
                      type="radio"
                      value={system}
                      onChange={() => changePurchaseQuantitySystem(system)}
                    />
                    <span>
                      {system === 'metric'
                        ? 'Metric'
                        : system === 'imperial'
                          ? 'Imperial'
                          : 'Count'}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {purchaseQuantitySystem === 'count' ? null : (
              <label>
                Unit
                <select
                  value={purchaseUnit}
                  onChange={(event) =>
                    setPurchaseUnit(event.currentTarget.value)
                  }
                >
                  {measurementUnits[purchaseQuantitySystem].map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Quantity
              <input
                autoFocus
                min="0.01"
                required
                step="any"
                type="number"
                value={purchaseQuantity}
                onChange={(event) =>
                  setPurchaseQuantity(event.currentTarget.value)
                }
              />
            </label>
          </div>
          {quantityError ? (
            <p className={styles.error} role="alert">
              {quantityError}
            </p>
          ) : null}
          <div className={styles.shoppingQuantityActions}>
            <button
              className="btn btn-sm btn-secondary-neutral"
              disabled={savingQuantity}
              type="button"
              onClick={() => quantityDialog.current?.close()}
            >
              Cancel
            </button>
            {quantityTarget?.entry.purchaseQuantity != null ? (
              <button
                className="btn btn-sm btn-secondary-neutral"
                disabled={savingQuantity}
                type="button"
                onClick={() => void saveIngredientQuantity(null, null)}
              >
                Clear quantity
              </button>
            ) : null}
            <button
              className="btn btn-sm btn-primary-neutral"
              disabled={savingQuantity}
              type="submit"
            >
              {savingQuantity ? 'Saving...' : 'Save quantity'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

/**
 * Shows a seven-day meal plan with breakfast, lunch and dinner lanes, and
 * lets the user schedule, move and remove recipes and leftovers, keep meal
 * candidates, portion leftovers, and see defrost and preparation reminders
 * and the week's shopping list.
 */
export function MealPlanPage({
  candidates,
  entries,
  ingredients,
  leftovers,
  recipes,
  tools,
  onAdd,
  onAddCandidate,
  onDeleteCandidate,
  onDelete,
  onMove,
  onMoveToCandidates,
  onResetLeftoverAllocations,
  onScheduleCandidate,
}: MealPlanPageProps) {
  const [searchParams] = useSearchParams();
  const [rangeStart, setRangeStart] = useState(() => startOfDay(new Date()));
  const recipeId = searchParams.get('recipe');
  const ingredientId = searchParams.get('ingredient');
  const initialChooserQuery =
    recipes.find((recipe) => recipe.id === recipeId)?.title ??
    ingredients.find((ingredient) => ingredient.id === ingredientId)?.name ??
    '';
  const [chooserQuery, setChooserQuery] = useState(initialChooserQuery);
  const [addTarget, setAddTarget] = useState<{
    date: string;
    mealTime: MealTime;
  } | null>(
    initialChooserQuery
      ? { date: dateKey(new Date()), mealTime: 'dinner' }
      : null
  );
  const [moveStatus, setMoveStatus] = useState('');
  const [error, setError] = useState('');
  const [mealIdeaPreview, setMealIdeaPreview] =
    useState<MealIdeaPreview | null>(null);
  const [leftoverPortionTarget, setLeftoverPortionTarget] =
    useState<LeftoverPortionTarget | null>(null);
  const [leftoverPortionQuantity, setLeftoverPortionQuantity] = useState('');
  const [leftoverAllocationMode, setLeftoverAllocationMode] = useState<
    'percentage' | 'portions'
  >('portions');
  const [allocationEditorLeftover, setAllocationEditorLeftover] =
    useState<Leftover | null>(null);
  const [sidebarTab, setSidebarTab] = useState<'shopping' | 'ideas'>('ideas');
  const [collapsedMealTimes, setCollapsedMealTimes] = useState<Set<MealTime>>(
    () => new Set()
  );
  const [openIdeaSections, setOpenIdeaSections] = useState({
    available: true,
    planned: false,
    ready: true,
    library: true,
  });
  const [openChooserSections, setOpenChooserSections] = useState({
    leftovers: true,
    ready: true,
    library: true,
    ingredients: Boolean(ingredientId),
  });
  const draggingEntryId = useRef<string | null>(null);
  const mealPlanLayoutRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const layout = mealPlanLayoutRef.current;
    if (!layout) {
      return;
    }

    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    const desktopQuery = window.matchMedia?.('(min-width: 901px)');

    const updateWorkspaceHeight = () => {
      if (!desktopQuery?.matches) {
        root.style.overflow = previousOverflow;
        layout.style.removeProperty('--meal-plan-workspace-height');
        return;
      }

      root.style.overflow = 'hidden';
      layout.style.setProperty(
        '--meal-plan-workspace-height',
        `${Math.max(
          0,
          window.innerHeight - layout.getBoundingClientRect().top - 76
        )}px`
      );
    };

    updateWorkspaceHeight();
    window.addEventListener('resize', updateWorkspaceHeight);
    desktopQuery?.addEventListener('change', updateWorkspaceHeight);

    return () => {
      root.style.overflow = previousOverflow;
      window.removeEventListener('resize', updateWorkspaceHeight);
      desktopQuery?.removeEventListener('change', updateWorkspaceHeight);
    };
  }, []);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(rangeStart, index)),
    [rangeStart]
  );
  const visibleDateKeys = useMemo(() => new Set(days.map(dateKey)), [days]);
  const visibleEntries = useMemo(
    () => entries.filter((entry) => visibleDateKeys.has(entry.date)),
    [entries, visibleDateKeys]
  );
  const visibleMealEntries = useMemo(
    () =>
      visibleEntries.filter(
        (entry): entry is ScheduledMealPlanEntry =>
          entry.itemType !== 'ingredient'
      ),
    [visibleEntries]
  );
  const shoppingList = useMemo(
    () => buildMealPlanShoppingList(visibleEntries, recipes, ingredients),
    [visibleEntries, recipes, ingredients]
  );
  const recipesById = useMemo(
    () => new Map(recipes.map((recipe) => [recipe.id, recipe])),
    [recipes]
  );
  const ingredientsById = useMemo(
    () => new Map(ingredients.map((ingredient) => [ingredient.id, ingredient])),
    [ingredients]
  );
  const toolsById = useMemo(
    () => new Map(tools.map((tool) => [tool.id, tool])),
    [tools]
  );
  const leftoversById = useMemo(
    () => new Map(leftovers.map((leftover) => [leftover.id, leftover])),
    [leftovers]
  );
  const recipeMatchesById = useMemo(
    () =>
      new Map(
        recipes.map((recipe) => [
          recipe.id,
          evaluateRecipe(recipe, ingredients, tools),
        ])
      ),
    [recipes, ingredients, tools]
  );
  const recipeSupplyDetailsById = useMemo(
    () =>
      new Map(
        recipes.map((recipe) => {
          const match = recipeMatchesById.get(recipe.id);
          return [
            recipe.id,
            {
              missingIngredients:
                match?.missingIngredientIds.map(
                  (id) => ingredientsById.get(id)?.name ?? 'Deleted ingredient'
                ) ?? [],
              missingTools:
                match?.missingToolIds.map(
                  (id) => toolsById.get(id)?.name ?? 'Deleted tool'
                ) ?? [],
            },
          ] as const;
        })
      ),
    [recipes, recipeMatchesById, ingredientsById, toolsById]
  );
  const readyRecipeIds = useMemo(
    () =>
      new Set(
        recipes
          .filter((recipe) => recipeMatchesById.get(recipe.id)?.cookable)
          .map((recipe) => recipe.id)
      ),
    [recipes, recipeMatchesById]
  );
  const mealEntriesByLane = useMemo(() => {
    const grouped = new Map<string, ScheduledMealPlanEntry[]>();
    visibleMealEntries.forEach((entry) => {
      const key = `${entry.date}:${entry.mealTime}`;
      const laneEntries = grouped.get(key);
      if (laneEntries) {
        laneEntries.push(entry);
      } else {
        grouped.set(key, [entry]);
      }
    });
    return grouped;
  }, [visibleMealEntries]);
  const mealEntryCountsByDate = useMemo(() => {
    const counts = new Map<string, number>();
    visibleMealEntries.forEach((entry) => {
      counts.set(entry.date, (counts.get(entry.date) ?? 0) + 1);
    });
    return counts;
  }, [visibleMealEntries]);
  const allocatedLeftoverQuantities = useMemo(() => {
    const totals = new Map<string, number>();
    entries.forEach((entry) => {
      if (entry.itemType === 'leftover') {
        totals.set(
          entry.itemId,
          (totals.get(entry.itemId) ?? 0) + entry.portionQuantity
        );
      }
    });
    candidates.forEach((candidate) => {
      if (candidate.itemType === 'leftover') {
        totals.set(
          candidate.itemId,
          (totals.get(candidate.itemId) ?? 0) + (candidate.portionQuantity ?? 0)
        );
      }
    });
    return totals;
  }, [entries, candidates]);
  const allocatedLeftoverQuantity = (
    leftoverId: string,
    excludedCandidateId?: string
  ) => {
    const excludedCandidate = excludedCandidateId
      ? candidates.find((candidate) => candidate.id === excludedCandidateId)
      : undefined;
    return (
      (allocatedLeftoverQuantities.get(leftoverId) ?? 0) -
      (excludedCandidate?.itemType === 'leftover' &&
      excludedCandidate.itemId === leftoverId
        ? excludedCandidate.portionQuantity ?? 0
        : 0)
    );
  };
  const remainingLeftoverQuantities = useMemo(
    () =>
      new Map(
        leftovers.map((leftover) => [
          leftover.id,
          Math.max(
            leftover.quantity -
              (allocatedLeftoverQuantities.get(leftover.id) ?? 0),
            0
          ),
        ])
      ),
    [leftovers, allocatedLeftoverQuantities]
  );
  const remainingLeftoverQuantity = (leftover: Leftover) =>
    remainingLeftoverQuantities.get(leftover.id) ?? leftover.quantity;
  const defrostReminders = useMemo(
    () =>
      entries.flatMap<DefrostReminder>((entry) => {
        if (entry.itemType === 'ingredient') {
          return [];
        }
        const leftover =
          entry.itemType === 'leftover'
            ? leftoversById.get(entry.itemId)
            : undefined;
        const recipe =
          entry.itemType === 'recipe'
            ? recipesById.get(entry.itemId)
            : undefined;
        const itemTitle = leftover?.name ?? recipe?.title;
        const { minutes } = defrostTiming(leftover, recipe, ingredientsById);
        if (!itemTitle || minutes === null || minutes <= 0) {
          return [];
        }

        const endsAt = plannedMealTime(entry.date, entry.mealTime);
        const startAt = new Date(endsAt.getTime() - minutes * 60_000);
        const reminderDate = dateKey(startAt);
        return visibleDateKeys.has(reminderDate)
          ? [
              {
                entryId: entry.id,
                date: reminderDate,
                mealTime: reminderMealTime(startAt),
                itemTitle,
                plannedMealTime: entry.mealTime,
                startAt,
                endsAt,
                durationMinutes: minutes,
              },
            ]
          : [];
      }),
    [entries, leftoversById, recipesById, ingredientsById, visibleDateKeys]
  );
  const preparationReminders = useMemo(
    () =>
      entries.flatMap<PreparationReminder>((entry) => {
        if (entry.itemType !== 'recipe') {
          return [];
        }
        const recipe = recipesById.get(entry.itemId);
        const durationMinutes = recipe ? recipeTotalTimeMinutes(recipe) : 0;
        if (!recipe || durationMinutes < longRecipeMinutes) {
          return [];
        }

        const endsAt = plannedMealTime(entry.date, entry.mealTime);
        const startAt = new Date(endsAt.getTime() - durationMinutes * 60_000);
        const reminderDate = dateKey(startAt);
        return visibleDateKeys.has(reminderDate)
          ? [
              {
                entryId: entry.id,
                date: reminderDate,
                mealTime: reminderMealTime(startAt),
                recipeTitle: recipe.title,
                plannedMealTime: entry.mealTime,
                startAt,
                endsAt,
                prepTimeMinutes: recipe.prepTimeMinutes,
                cookTimeMinutes: recipe.cookTimeMinutes,
              },
            ]
          : [];
      }),
    [entries, recipesById, visibleDateKeys]
  );
  const remindersByLane = useMemo(() => {
    const grouped = new Map<string, DefrostReminder[]>();
    defrostReminders.forEach((reminder) => {
      const key = `${reminder.date}:${reminder.mealTime}`;
      const reminders = grouped.get(key);
      if (reminders) {
        reminders.push(reminder);
      } else {
        grouped.set(key, [reminder]);
      }
    });
    return grouped;
  }, [defrostReminders]);
  const preparationRemindersByLane = useMemo(() => {
    const grouped = new Map<string, PreparationReminder[]>();
    preparationReminders.forEach((reminder) => {
      const key = `${reminder.date}:${reminder.mealTime}`;
      const reminders = grouped.get(key);
      if (reminders) {
        reminders.push(reminder);
      } else {
        grouped.set(key, [reminder]);
      }
    });
    return grouped;
  }, [preparationReminders]);
  const deferredChooserQuery = useDeferredValue(chooserQuery);
  const normalizedChooserQuery = normalizeName(deferredChooserQuery);
  const filteredLeftovers = useMemo(
    () =>
      leftovers
        .filter(
          (leftover) =>
            !normalizedChooserQuery ||
            normalizeName(
              [
                leftover.name,
                leftover.storage,
                leftover.unit,
                leftover.eatBy,
              ].join(' ')
            ).includes(normalizedChooserQuery)
        )
        .sort(
          (left, right) =>
            left.eatBy.localeCompare(right.eatBy) ||
            left.name.localeCompare(right.name)
        ),
    [leftovers, normalizedChooserQuery]
  );
  const availableLeftovers = useMemo(
    () =>
      filteredLeftovers.filter(
        (leftover) =>
          (remainingLeftoverQuantities.get(leftover.id) ?? leftover.quantity) >
          0
      ),
    [filteredLeftovers, remainingLeftoverQuantities]
  );
  const plannedLeftovers = useMemo(
    () =>
      filteredLeftovers.filter(
        (leftover) =>
          (remainingLeftoverQuantities.get(leftover.id) ?? leftover.quantity) <=
          0
      ),
    [filteredLeftovers, remainingLeftoverQuantities]
  );
  const filteredRecipes = useMemo(
    () =>
      recipes.filter(
        (recipe) =>
          !normalizedChooserQuery ||
          normalizeName(
            [
              recipe.title,
              recipe.description,
              recipe.category,
              ...recipe.tags,
            ].join(' ')
          ).includes(normalizedChooserQuery)
      ),
    [recipes, normalizedChooserQuery]
  );
  const filteredReadyRecipes = useMemo(
    () => filteredRecipes.filter((recipe) => readyRecipeIds.has(recipe.id)),
    [filteredRecipes, readyRecipeIds]
  );
  const filteredLibraryRecipes = useMemo(
    () => filteredRecipes.filter((recipe) => !readyRecipeIds.has(recipe.id)),
    [filteredRecipes, readyRecipeIds]
  );
  const filteredShoppingIngredients = useMemo(
    () =>
      ingredients.filter(
        (ingredient) =>
          !normalizedChooserQuery ||
          normalizeName(
            [
              ingredient.name,
              ingredient.category,
              ingredient.location,
              ...ingredient.tags,
            ].join(' ')
          ).includes(normalizedChooserQuery)
      ),
    [ingredients, normalizedChooserQuery]
  );
  const mealIdeaSections = useMemo(
    () => [
      {
        id: 'available-leftovers',
        openKey: 'available' as const,
        title: 'Available leftovers',
        items: availableLeftovers.map((leftover) => ({
          id: leftover.id,
          itemType: 'leftover' as const,
          title: leftover.name,
          description: `${
            remainingLeftoverQuantities.get(leftover.id) ?? leftover.quantity
          } of ${leftover.quantity} ${leftover.unit} unallocated · ${
            leftover.storage
          }`,
          fullyAllocated: false,
          leftover,
        })),
      },
      {
        id: 'planned-leftovers',
        openKey: 'planned' as const,
        title: 'Planned for use',
        items: plannedLeftovers.map((leftover) => ({
          id: leftover.id,
          itemType: 'leftover' as const,
          title: leftover.name,
          description: `${leftover.quantity} ${leftover.unit} planned for use`,
          fullyAllocated: true,
          leftover,
        })),
      },
      {
        id: 'ready-recipes',
        openKey: 'ready' as const,
        title: 'Ready recipes',
        items: recipes
          .filter((recipe) => readyRecipeIds.has(recipe.id))
          .map((recipe) => ({
            id: recipe.id,
            itemType: 'recipe' as const,
            title: recipe.title,
            description: `${recipe.category} · ${
              recipe.prepTimeMinutes
            } min prep · ${
              recipe.cookTimeMinutes
            } min cook · ${recipeTotalTimeMinutes(recipe)} min total`,
            recipe,
          })),
      },
      {
        id: 'recipe-library',
        openKey: 'library' as const,
        title: 'Recipe library',
        items: recipes
          .filter((recipe) => !readyRecipeIds.has(recipe.id))
          .map((recipe) => ({
            id: recipe.id,
            itemType: 'recipe' as const,
            title: recipe.title,
            description: `${recipe.category} · ${
              recipe.prepTimeMinutes
            } min prep · ${
              recipe.cookTimeMinutes
            } min cook · ${recipeTotalTimeMinutes(recipe)} min total`,
            recipe,
          })),
      },
    ],
    [
      availableLeftovers,
      plannedLeftovers,
      recipes,
      readyRecipeIds,
      remainingLeftoverQuantities,
    ]
  );
  const mealIdeaCount = leftovers.length + recipes.length;

  async function addItemToPlan(
    itemType: MealPlanEntry['itemType'],
    itemId: string,
    date: string,
    mealTime: MealTime,
    closeChooser: boolean,
    portionQuantity?: number
  ) {
    try {
      await onAdd(date, itemType, itemId, mealTime, portionQuantity);
      if (closeChooser) {
        setChooserQuery('');
        setAddTarget(null);
      }
      setError('');
      return true;
    } catch (caught) {
      setError(errorMessage(caught));
      return false;
    }
  }

  function requestLeftoverPortions(
    leftover: Leftover,
    date: string,
    mealTime: MealTime,
    candidate?: MealPlanCandidate
  ) {
    const candidateId =
      candidate?.itemType === 'leftover' ? candidate.id : undefined;
    const maximumQuantity = Math.max(
      leftover.quantity - allocatedLeftoverQuantity(leftover.id, candidateId),
      0
    );
    const initialQuantity =
      candidate?.itemType === 'leftover' && candidate.portionQuantity !== null
        ? candidate.portionQuantity
        : Math.min(1, maximumQuantity);
    const container =
      leftover.containerToolId === null
        ? undefined
        : toolsById.get(leftover.containerToolId);
    setLeftoverAllocationMode(
      container?.capacity !== null &&
        container?.capacity !== undefined &&
        container.capacity > 0 &&
        Boolean(container.capacityUnit)
        ? 'percentage'
        : 'portions'
    );
    setLeftoverPortionQuantity(String(initialQuantity));
    setLeftoverPortionTarget({
      source: candidate ? 'candidate' : 'catalog',
      leftover,
      candidateId,
      date,
      mealTime,
      maximumQuantity,
    });
  }

  async function addEntry(itemType: MealPlanEntry['itemType'], itemId: string) {
    if (!addTarget) {
      setError('Choose a meal time before adding an item.');
      return;
    }
    if (itemType === 'leftover') {
      const leftover = leftoversById.get(itemId);
      if (!leftover) {
        setError('Leftover not found.');
        return;
      }
      requestLeftoverPortions(leftover, addTarget.date, addTarget.mealTime);
      setAddTarget(null);
      return;
    }
    await addItemToPlan(
      itemType,
      itemId,
      addTarget.date,
      addTarget.mealTime,
      true
    );
  }

  async function moveEntry(id: string, date: string, mealTime: MealTime) {
    const mealTimeLabel =
      mealTimes.find((candidate) => candidate.id === mealTime)?.label ??
      mealTime;
    try {
      await onMove(id, date, mealTime);
      setMoveStatus(
        `Meal moved to ${mealTimeLabel} on ${dayFormatter.format(
          dateFromKey(date)
        )}.`
      );
      setError('');
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function addCandidate(
    itemType: MealPlanCandidate['itemType'],
    itemId: string
  ) {
    try {
      await onAddCandidate(itemType, itemId);
      setMoveStatus('Meal added to candidates.');
      setError('');
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function scheduleCandidate(
    id: string,
    date: string,
    mealTime: MealTime,
    portionQuantity?: number
  ) {
    const mealTimeLabel =
      mealTimes.find((candidate) => candidate.id === mealTime)?.label ??
      mealTime;
    try {
      await onScheduleCandidate(id, date, mealTime, portionQuantity);
      setMoveStatus(
        `Candidate scheduled for ${mealTimeLabel} on ${dayFormatter.format(
          dateFromKey(date)
        )}.`
      );
      setError('');
      return true;
    } catch (caught) {
      setError(errorMessage(caught));
      return false;
    }
  }

  async function confirmLeftoverPortions() {
    if (!leftoverPortionTarget) {
      return;
    }
    const portionQuantity = Number(leftoverPortionQuantity);
    if (
      !Number.isFinite(portionQuantity) ||
      portionQuantity <= 0 ||
      portionQuantity > leftoverPortionTarget.maximumQuantity
    ) {
      setError(
        `Choose an amount greater than zero and no more than ${leftoverPortionTarget.maximumQuantity} ${leftoverPortionTarget.leftover.unit}.`
      );
      return;
    }
    const saved =
      leftoverPortionTarget.source === 'candidate' &&
      leftoverPortionTarget.candidateId
        ? await scheduleCandidate(
            leftoverPortionTarget.candidateId,
            leftoverPortionTarget.date,
            leftoverPortionTarget.mealTime,
            portionQuantity
          )
        : await addItemToPlan(
            'leftover',
            leftoverPortionTarget.leftover.id,
            leftoverPortionTarget.date,
            leftoverPortionTarget.mealTime,
            false,
            portionQuantity
          );
    if (saved) {
      setLeftoverPortionTarget(null);
      setLeftoverPortionQuantity('');
    }
  }

  async function moveEntryToCandidates(id: string) {
    try {
      await onMoveToCandidates(id);
      setMoveStatus('Meal moved to candidates.');
      setError('');
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function removeEntry(id: string) {
    try {
      await onDelete(id);
      setError('');
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function removeCandidate(id: string) {
    try {
      await onDeleteCandidate(id);
      setError('');
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function resetLeftoverAllocations(leftoverId: string) {
    try {
      await onResetLeftoverAllocations(leftoverId);
      setAllocationEditorLeftover(null);
      setMoveStatus('Leftover allocations reset.');
      setError('');
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  const portionContainer =
    leftoverPortionTarget?.leftover.containerToolId === null ||
    leftoverPortionTarget?.leftover.containerToolId === undefined
      ? undefined
      : toolsById.get(leftoverPortionTarget.leftover.containerToolId);
  const portionContainerCapacity =
    portionContainer?.capacity !== null &&
    portionContainer?.capacity !== undefined &&
    portionContainer.capacity > 0 &&
    portionContainer.capacityUnit
      ? {
          amount: portionContainer.capacity,
          name: portionContainer.name,
          unit: portionContainer.capacityUnit,
        }
      : null;
  const selectedPortionQuantity = Math.max(
    Number(leftoverPortionQuantity) || 0,
    0
  );
  const selectedContainerPercentage = leftoverPortionTarget
    ? (selectedPortionQuantity / leftoverPortionTarget.leftover.quantity) * 100
    : 0;
  const selectedContainerAmount = portionContainerCapacity
    ? (selectedContainerPercentage / 100) * portionContainerCapacity.amount
    : 0;
  const maximumContainerPercentage = leftoverPortionTarget
    ? (leftoverPortionTarget.maximumQuantity /
        leftoverPortionTarget.leftover.quantity) *
      100
    : 0;

  return (
    <>
      <PageHeader title="Meal plan" navigationPath="/meal-plan" />

      <div className={styles.mealPlanToolbar}>
        <div className={styles.weekControls}>
          <button
            aria-label="Previous week"
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            onClick={() => setRangeStart((current) => addDays(current, -7))}
          >
            <ChevronLeft aria-hidden="true" size={16} />
          </button>
          <button
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            onClick={() => setRangeStart(startOfDay(new Date()))}
          >
            Today
          </button>
          <button
            aria-label="Next week"
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            onClick={() => setRangeStart((current) => addDays(current, 7))}
          >
            <ChevronRight aria-hidden="true" size={16} />
          </button>
        </div>
        <p aria-live="polite">
          <CalendarDays aria-hidden="true" size={18} />
          <strong>
            {rangeFormatter.format(days[0])} -{' '}
            {rangeFormatter.format(days[days.length - 1])}
          </strong>
        </p>
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <p className="sr-only" aria-live="polite">
        {moveStatus}
      </p>

      <div className={styles.mealPlanLayout} ref={mealPlanLayoutRef}>
        <div className={styles.mealPlanMain}>
          <section
            aria-label="Seven day meal calendar"
            className={styles.mealCalendar}
            style={{
              gridTemplateRows: `auto ${mealTimes
                .map((mealTime) =>
                  collapsedMealTimes.has(mealTime.id)
                    ? 'minmax(4rem, auto)'
                    : 'minmax(15rem, auto)'
                )
                .join(' ')}`,
            }}
          >
            <div className={styles.mealLaneLabels}>
              <div className={styles.mealLaneLabelSpacer}>Meal</div>
              {mealTimes.map((mealTime) => {
                const isExpanded = !collapsedMealTimes.has(mealTime.id);
                const mealHour = mealHourFormatter.format(
                  new Date(2026, 0, 1, mealTimeHours[mealTime.id])
                );
                return (
                  <div className={styles.mealLaneLabel} key={mealTime.id}>
                    <button
                      aria-expanded={isExpanded}
                      aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${
                        mealTime.label
                      } ${mealHour} swim lane`}
                      type="button"
                      onClick={() =>
                        setCollapsedMealTimes((current) => {
                          const next = new Set(current);
                          if (isExpanded) {
                            next.add(mealTime.id);
                          } else {
                            next.delete(mealTime.id);
                          }
                          return next;
                        })
                      }
                    >
                      <ChevronDown
                        aria-hidden="true"
                        className={
                          isExpanded ? styles.mealLaneToggleExpanded : ''
                        }
                        size={15}
                      />
                      <span>
                        <strong>{mealTime.label}</strong>{' '}
                        <small>{mealHour}</small>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
            {days.map((day) => {
              const date = dateKey(day);
              return (
                <article className={`wm-card ${styles.mealDay}`} key={date}>
                  <div className={styles.mealDayHeading}>
                    <div>
                      <h2>{dayFormatter.format(day)}</h2>
                      <time dateTime={date}>{date}</time>
                    </div>
                    <span className="wm-badge">
                      {mealEntryCountsByDate.get(date) ?? 0}
                    </span>
                  </div>

                  {mealTimes.map((mealTime) => {
                    const laneKey = `${date}:${mealTime.id}`;
                    const laneEntries = mealEntriesByLane.get(laneKey) ?? [];
                    const laneReminders = remindersByLane.get(laneKey) ?? [];
                    const lanePreparationReminders =
                      preparationRemindersByLane.get(laneKey) ?? [];
                    const isExpanded = !collapsedMealTimes.has(mealTime.id);
                    return (
                      <section
                        aria-label={`${mealTime.label} on ${dayFormatter.format(
                          day
                        )}`}
                        className={`${styles.mealLane} ${
                          isExpanded ? '' : styles.mealLaneCollapsed
                        }`}
                        key={mealTime.id}
                        onDragEnter={(event) => {
                          setCollapsedMealTimes((current) => {
                            const next = new Set(current);
                            next.delete(mealTime.id);
                            return next;
                          });
                          event.currentTarget.classList.add(
                            styles.mealLaneDropTarget
                          );
                        }}
                        onDragOver={(event) => {
                          event.preventDefault();
                          event.dataTransfer.dropEffect =
                            event.dataTransfer.types.includes(
                              'application/x-inventory-meal-item'
                            )
                              ? 'copy'
                              : 'move';
                        }}
                        onDragLeave={(event) => {
                          if (
                            !event.currentTarget.contains(
                              event.relatedTarget as Node
                            )
                          ) {
                            event.currentTarget.classList.remove(
                              styles.mealLaneDropTarget
                            );
                          }
                        }}
                        onDrop={(event) => {
                          event.preventDefault();
                          event.currentTarget.classList.remove(
                            styles.mealLaneDropTarget
                          );
                          const catalogItem = event.dataTransfer.getData(
                            'application/x-inventory-meal-item'
                          );
                          const separator = catalogItem.indexOf(':');
                          const itemType = catalogItem.slice(0, separator);
                          const itemId = catalogItem.slice(separator + 1);
                          if (
                            separator > 0 &&
                            itemId &&
                            (itemType === 'recipe' || itemType === 'leftover')
                          ) {
                            if (itemType === 'leftover') {
                              const leftover = leftoversById.get(itemId);
                              if (leftover) {
                                requestLeftoverPortions(
                                  leftover,
                                  date,
                                  mealTime.id
                                );
                              } else {
                                setError('Leftover not found.');
                              }
                              return;
                            }
                            void addItemToPlan(
                              itemType,
                              itemId,
                              date,
                              mealTime.id,
                              false
                            );
                            return;
                          }
                          const transferredId =
                            event.dataTransfer.getData('text/plain');
                          const candidateId =
                            event.dataTransfer.getData(
                              'application/x-inventory-meal-candidate'
                            ) ||
                            (transferredId.startsWith('candidate:')
                              ? transferredId.slice('candidate:'.length)
                              : '');
                          if (candidateId) {
                            const candidate = candidates.find(
                              (item) => item.id === candidateId
                            );
                            if (candidate?.itemType === 'leftover') {
                              const leftover = leftoversById.get(
                                candidate.itemId
                              );
                              if (leftover) {
                                requestLeftoverPortions(
                                  leftover,
                                  date,
                                  mealTime.id,
                                  candidate
                                );
                              } else {
                                setError('Leftover not found.');
                              }
                              return;
                            }
                            void scheduleCandidate(
                              candidateId,
                              date,
                              mealTime.id
                            );
                            return;
                          }
                          const entryId =
                            transferredId || draggingEntryId.current;
                          if (entryId) {
                            void moveEntry(entryId, date, mealTime.id);
                          }
                        }}
                      >
                        <div className={styles.mealLaneHeading}>
                          <span className="wm-badge">{laneEntries.length}</span>
                        </div>
                        {isExpanded ? (
                          <>
                            {laneReminders.length ? (
                              <ul
                                aria-label={`${mealTime.label} defrost reminders`}
                                className={styles.defrostReminders}
                              >
                                {laneReminders.map((reminder) => (
                                  <li
                                    key={`${reminder.entryId}-${reminder.date}`}
                                  >
                                    <Snowflake aria-hidden="true" size={16} />
                                    <div>
                                      <strong>
                                        Defrost {reminder.itemTitle} for{' '}
                                        {
                                          mealTimes.find(
                                            ({ id }) =>
                                              id === reminder.plannedMealTime
                                          )?.label
                                        }
                                      </strong>
                                      <span>
                                        Start by{' '}
                                        {defrostByFormatter.format(
                                          reminder.startAt
                                        )}{' '}
                                        ·{' '}
                                        {formatDuration(
                                          reminder.durationMinutes
                                        )}
                                      </span>
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                            {lanePreparationReminders.length ? (
                              <ul
                                aria-label={`${mealTime.label} preparation reminders`}
                                className={`${styles.defrostReminders} ${styles.preparationReminders}`}
                              >
                                {lanePreparationReminders.map((reminder) => (
                                  <li
                                    key={`${reminder.entryId}-${reminder.date}`}
                                  >
                                    <Clock3 aria-hidden="true" size={16} />
                                    <div>
                                      <strong>
                                        Start {reminder.recipeTitle} for{' '}
                                        {
                                          mealTimes.find(
                                            ({ id }) =>
                                              id === reminder.plannedMealTime
                                          )?.label
                                        }
                                      </strong>
                                      <span>
                                        Start by{' '}
                                        {defrostByFormatter.format(
                                          reminder.startAt
                                        )}{' '}
                                        ·{' '}
                                        {formatDuration(
                                          reminder.prepTimeMinutes
                                        )}{' '}
                                        prep ·{' '}
                                        {formatDuration(
                                          reminder.cookTimeMinutes
                                        )}{' '}
                                        cook
                                      </span>
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                            {laneEntries.length ? (
                              <ul className={styles.plannedMeals}>
                                {laneEntries.map((entry) => {
                                  const recipe =
                                    entry.itemType === 'recipe'
                                      ? recipesById.get(entry.itemId)
                                      : undefined;
                                  const leftover =
                                    entry.itemType === 'leftover'
                                      ? leftoversById.get(entry.itemId)
                                      : undefined;
                                  const item = recipe ?? leftover;
                                  const match = recipe
                                    ? recipeMatchesById.get(recipe.id)
                                    : undefined;
                                  const supplyDetails = recipe
                                    ? recipeSupplyDetailsById.get(recipe.id)
                                    : undefined;
                                  const path =
                                    entry.itemType === 'recipe'
                                      ? `/recipes/${encodeURIComponent(
                                          entry.itemId
                                        )}`
                                      : `/leftovers/${encodeURIComponent(
                                          entry.itemId
                                        )}`;
                                  return (
                                    <li
                                      draggable
                                      key={entry.id}
                                      title="Drag to another meal time or day"
                                      onDragEnd={(event) => {
                                        draggingEntryId.current = null;
                                        event.currentTarget.classList.remove(
                                          styles.plannedMealDragging
                                        );
                                      }}
                                      onDragStart={(event) => {
                                        draggingEntryId.current = entry.id;
                                        event.dataTransfer.effectAllowed =
                                          'move';
                                        event.dataTransfer.setData(
                                          'text/plain',
                                          entry.id
                                        );
                                        event.currentTarget.classList.add(
                                          styles.plannedMealDragging
                                        );
                                      }}
                                    >
                                      <div>
                                        <span className={styles.mealType}>
                                          {entry.itemType}
                                        </span>
                                        {item ? (
                                          <Link draggable={false} to={path}>
                                            {'title' in item
                                              ? item.title
                                              : item.name}
                                          </Link>
                                        ) : (
                                          <span>Deleted item</span>
                                        )}
                                        {entry.itemType === 'leftover' &&
                                        leftover ? (
                                          <span className={styles.mealPortion}>
                                            {entry.portionQuantity}{' '}
                                            {leftover.unit}
                                          </span>
                                        ) : null}
                                        {match ? (
                                          match.cookable ? (
                                            <div
                                              className={styles.mealReadiness}
                                            >
                                              <span
                                                className={`${styles.mealReadinessStatus} ${styles.mealReady}`}
                                              >
                                                <CheckCircle2
                                                  aria-hidden="true"
                                                  size={14}
                                                />
                                                Ready to cook
                                              </span>
                                            </div>
                                          ) : (
                                            <MealSupplyStatus
                                              entryId={entry.id}
                                              missingIngredients={
                                                supplyDetails?.missingIngredients ??
                                                []
                                              }
                                              missingTools={
                                                supplyDetails?.missingTools ??
                                                []
                                              }
                                              recipeTitle={
                                                recipe?.title ?? 'recipe'
                                              }
                                            />
                                          )
                                        ) : null}
                                        <FoodTimingGuidance
                                          date={entry.date}
                                          ingredientsById={ingredientsById}
                                          leftover={leftover}
                                          mealTime={entry.mealTime}
                                          recipe={recipe}
                                        />
                                      </div>
                                      <button
                                        aria-label={`Remove ${
                                          item
                                            ? 'title' in item
                                              ? item.title
                                              : item.name
                                            : 'deleted item'
                                        } from ${
                                          mealTime.label
                                        } on ${dayFormatter.format(day)}`}
                                        className="btn btn-sm btn-secondary-neutral"
                                        type="button"
                                        onClick={() =>
                                          void removeEntry(entry.id)
                                        }
                                      >
                                        <Trash2 aria-hidden="true" size={15} />
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            ) : (
                              <p className={styles.mealDayEmpty}>
                                No {mealTime.label.toLocaleLowerCase()} planned.
                              </p>
                            )}
                            <button
                              className={`btn btn-sm btn-secondary-neutral ${styles.addMealButton}`}
                              type="button"
                              onClick={() => {
                                setChooserQuery('');
                                setError('');
                                setAddTarget({ date, mealTime: mealTime.id });
                              }}
                            >
                              <Plus aria-hidden="true" size={16} />
                              Add
                            </button>
                          </>
                        ) : null}
                      </section>
                    );
                  })}
                </article>
              );
            })}
          </section>

          <section
            aria-labelledby="meal-plan-candidates-title"
            className={`wm-card ${styles.mealPlanCandidates}`}
            onDragEnter={(event) =>
              event.currentTarget.classList.add(styles.mealLaneDropTarget)
            }
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                event.currentTarget.classList.remove(styles.mealLaneDropTarget);
              }
            }}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = event.dataTransfer.types.includes(
                'application/x-inventory-meal-item'
              )
                ? 'copy'
                : 'move';
            }}
            onDrop={(event) => {
              event.preventDefault();
              event.currentTarget.classList.remove(styles.mealLaneDropTarget);
              const catalogItem = event.dataTransfer.getData(
                'application/x-inventory-meal-item'
              );
              const separator = catalogItem.indexOf(':');
              const itemType = catalogItem.slice(0, separator);
              const itemId = catalogItem.slice(separator + 1);
              if (
                separator > 0 &&
                itemId &&
                (itemType === 'recipe' || itemType === 'leftover')
              ) {
                void addCandidate(itemType, itemId);
                return;
              }
              const transferredId = event.dataTransfer.getData('text/plain');
              const entryId = transferredId.startsWith('candidate:')
                ? ''
                : transferredId || draggingEntryId.current;
              if (entryId) {
                void moveEntryToCandidates(entryId);
              }
            }}
          >
            <div className={styles.mealPlanCandidatesHeading}>
              <div>
                <h2 id="meal-plan-candidates-title">Meal plan candidates</h2>
                <p>
                  Drop meals here when you want them this week but have not
                  chosen a day or meal time.
                </p>
              </div>
              <span className="wm-badge">{candidates.length}</span>
            </div>
            {candidates.length ? (
              <ul className={styles.mealPlanCandidateList}>
                {candidates.map((candidate) => {
                  const recipe =
                    candidate.itemType === 'recipe'
                      ? recipesById.get(candidate.itemId)
                      : undefined;
                  const leftover =
                    candidate.itemType === 'leftover'
                      ? leftoversById.get(candidate.itemId)
                      : undefined;
                  const item = recipe ?? leftover;
                  const title = item
                    ? 'title' in item
                      ? item.title
                      : item.name
                    : 'Deleted item';
                  const path =
                    candidate.itemType === 'recipe'
                      ? `/recipes/${encodeURIComponent(candidate.itemId)}`
                      : `/leftovers/${encodeURIComponent(candidate.itemId)}`;
                  const fullyAllocated = Boolean(
                    leftover && remainingLeftoverQuantity(leftover) <= 0
                  );
                  return (
                    <li
                      draggable
                      key={candidate.id}
                      title="Drag into a meal time"
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData(
                          'application/x-inventory-meal-candidate',
                          candidate.id
                        );
                        event.dataTransfer.setData(
                          'text/plain',
                          `candidate:${candidate.id}`
                        );
                      }}
                    >
                      <div>
                        <span className={styles.mealType}>
                          {candidate.itemType}
                        </span>
                        {item ? (
                          <Link draggable={false} to={path}>
                            {title}
                          </Link>
                        ) : (
                          <span>{title}</span>
                        )}
                        {candidate.itemType === 'leftover' &&
                        candidate.portionQuantity !== null &&
                        leftover ? (
                          <span className={styles.mealPortion}>
                            {candidate.portionQuantity} {leftover.unit}
                          </span>
                        ) : null}
                        {fullyAllocated ? (
                          <span className={styles.fullyAllocatedBadge}>
                            Fully allocated
                          </span>
                        ) : null}
                        <FoodTimingGuidance
                          ingredientsById={ingredientsById}
                          leftover={leftover}
                          recipe={recipe}
                        />
                      </div>
                      <div className={styles.candidateActions}>
                        {fullyAllocated && leftover ? (
                          <button
                            aria-label={`Edit allocations for ${leftover.name}`}
                            className="btn btn-sm btn-secondary-neutral"
                            type="button"
                            onClick={() =>
                              setAllocationEditorLeftover(leftover)
                            }
                          >
                            <Pencil aria-hidden="true" size={15} />
                          </button>
                        ) : null}
                        <button
                          aria-label={`Remove ${title} from meal plan candidates`}
                          className="btn btn-sm btn-secondary-neutral"
                          type="button"
                          onClick={() => void removeCandidate(candidate.id)}
                        >
                          <Trash2 aria-hidden="true" size={15} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={styles.mealPlanCandidatesEmpty}>
                Drag a leftover or recipe from Meal ideas here.
              </p>
            )}
          </section>
        </div>

        <aside className={`wm-card ${styles.shoppingList}`}>
          <div
            aria-label="Meal plan sidebar"
            className={styles.sidebarTabs}
            role="tablist"
          >
            <button
              aria-controls="meal-plan-ideas-panel"
              aria-selected={sidebarTab === 'ideas'}
              className="btn btn-sm btn-secondary-neutral"
              id="meal-plan-ideas-tab"
              role="tab"
              type="button"
              onClick={() => setSidebarTab('ideas')}
            >
              <span>Meal ideas</span>
              <span
                aria-label={`${mealIdeaCount} meal ${
                  mealIdeaCount === 1 ? 'idea' : 'ideas'
                }`}
                className="wm-badge"
              >
                {mealIdeaCount}
              </span>
            </button>
            <button
              aria-controls="meal-plan-shopping-panel"
              aria-selected={sidebarTab === 'shopping'}
              className="btn btn-sm btn-secondary-neutral"
              id="meal-plan-shopping-tab"
              role="tab"
              type="button"
              onClick={() => setSidebarTab('shopping')}
            >
              <span>Shopping list</span>
              <span
                aria-label={`${shoppingList.length} shopping list ${
                  shoppingList.length === 1 ? 'item' : 'items'
                }`}
                className="wm-badge"
              >
                {shoppingList.length}
              </span>
            </button>
          </div>
          {sidebarTab === 'shopping' ? (
            <ShoppingListContents
              entries={visibleEntries}
              ingredients={ingredients}
              labelledBy="meal-plan-shopping-tab"
              panelId="meal-plan-shopping-panel"
              recipes={recipes}
            />
          ) : (
            <div
              aria-labelledby="meal-plan-ideas-tab"
              className={styles.sidebarTabPanel}
              id="meal-plan-ideas-panel"
              role="tabpanel"
            >
              <div className={styles.shoppingListHeading}>
                <CalendarDays aria-hidden="true" size={22} />
                <div>
                  <h2>Meal ideas</h2>
                  <p>Drag an item into any breakfast, lunch, or dinner lane.</p>
                </div>
              </div>
              <div className={styles.mealIdeaSections}>
                {mealIdeaSections.map((section) => (
                  <details
                    key={section.id}
                    open={openIdeaSections[section.openKey]}
                    onToggle={(event) => {
                      const open = event.currentTarget.open;
                      setOpenIdeaSections((current) =>
                        current[section.openKey] === open
                          ? current
                          : { ...current, [section.openKey]: open }
                      );
                    }}
                  >
                    <summary>
                      <span>{section.title}</span>
                      <span className="wm-badge">{section.items.length}</span>
                    </summary>
                    {openIdeaSections[section.openKey] ? (
                      <div className={styles.mealIdeaList}>
                        {section.items.map((item) => (
                          <article
                            draggable={
                              !('fullyAllocated' in item && item.fullyAllocated)
                            }
                            key={`${item.itemType}-${item.id}`}
                            title={
                              'fullyAllocated' in item && item.fullyAllocated
                                ? 'Planned for use'
                                : 'Drag into the meal calendar'
                            }
                            onDragStart={(event) => {
                              if (
                                'fullyAllocated' in item &&
                                item.fullyAllocated
                              ) {
                                event.preventDefault();
                                return;
                              }
                              event.dataTransfer.effectAllowed = 'copy';
                              event.dataTransfer.setData(
                                'application/x-inventory-meal-item',
                                `${item.itemType}:${item.id}`
                              );
                            }}
                          >
                            <Link
                              className={styles.mealIdeaTitle}
                              draggable={false}
                              to={
                                item.itemType === 'leftover'
                                  ? `/leftovers/${encodeURIComponent(item.id)}`
                                  : `/recipes/${encodeURIComponent(item.id)}`
                              }
                              onClick={(event) => {
                                if (
                                  event.button !== 0 ||
                                  event.metaKey ||
                                  event.ctrlKey ||
                                  event.shiftKey ||
                                  event.altKey
                                ) {
                                  return;
                                }
                                event.preventDefault();
                                setMealIdeaPreview(
                                  'leftover' in item
                                    ? {
                                        itemType: 'leftover',
                                        item: item.leftover,
                                      }
                                    : {
                                        itemType: 'recipe',
                                        item: item.recipe,
                                      }
                                );
                              }}
                            >
                              {item.title}
                            </Link>
                            <span>{item.description}</span>
                            <FoodTimingGuidance
                              ingredientsById={ingredientsById}
                              leftover={
                                'leftover' in item ? item.leftover : undefined
                              }
                              recipe={
                                'recipe' in item ? item.recipe : undefined
                              }
                            />
                            {'fullyAllocated' in item &&
                            item.fullyAllocated &&
                            'leftover' in item ? (
                              <button
                                className="btn btn-sm btn-secondary-neutral"
                                type="button"
                                onClick={() =>
                                  setAllocationEditorLeftover(item.leftover)
                                }
                              >
                                Edit allocations
                              </button>
                            ) : null}
                          </article>
                        ))}
                        {section.items.length === 0 ? (
                          <p>No items available.</p>
                        ) : null}
                      </div>
                    ) : null}
                  </details>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
      {mealIdeaPreview ? (
        <MealIdeaPreviewDialog
          preview={mealIdeaPreview}
          onClose={() => setMealIdeaPreview(null)}
        />
      ) : null}
      {allocationEditorLeftover ? (
        <div className={styles.modalBackdrop}>
          <section
            aria-labelledby="allocation-editor-title"
            aria-modal="true"
            className={`${styles.modal} ${styles.leftoverPortionModal} wm-card`}
            role="dialog"
          >
            <div className={styles.modalHeader}>
              <div>
                <p>Leftover allocation</p>
                <h2 id="allocation-editor-title">
                  Edit allocations for {allocationEditorLeftover.name}
                </h2>
              </div>
              <button
                aria-label="Close allocation editor"
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                onClick={() => setAllocationEditorLeftover(null)}
              >
                <X aria-hidden="true" size={16} />
                Close
              </button>
            </div>
            <p>
              {allocatedLeftoverQuantity(allocationEditorLeftover.id)} of{' '}
              {allocationEditorLeftover.quantity}{' '}
              {allocationEditorLeftover.unit} allocated.
            </p>
            <ul className={styles.allocationList}>
              {entries
                .filter(
                  (entry) =>
                    entry.itemType === 'leftover' &&
                    entry.itemId === allocationEditorLeftover.id
                )
                .map((entry) =>
                  entry.itemType === 'leftover' ? (
                    <li key={entry.id}>
                      <span>
                        {dayFormatter.format(dateFromKey(entry.date))} ·{' '}
                        {
                          mealTimes.find(({ id }) => id === entry.mealTime)
                            ?.label
                        }
                      </span>
                      <strong>
                        {entry.portionQuantity} {allocationEditorLeftover.unit}
                      </strong>
                    </li>
                  ) : null
                )}
              {candidates
                .filter(
                  (candidate) =>
                    candidate.itemType === 'leftover' &&
                    candidate.itemId === allocationEditorLeftover.id &&
                    candidate.portionQuantity !== null
                )
                .map((candidate) => (
                  <li key={candidate.id}>
                    <span>Meal plan candidate</span>
                    <strong>
                      {candidate.itemType === 'leftover'
                        ? candidate.portionQuantity
                        : 0}{' '}
                      {allocationEditorLeftover.unit}
                    </strong>
                  </li>
                ))}
            </ul>
            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
            <div className={styles.mealIdeaPreviewActions}>
              <button
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                onClick={() => setAllocationEditorLeftover(null)}
              >
                Cancel
              </button>
              <button
                className="btn btn-sm btn-primary-neutral"
                type="button"
                onClick={() =>
                  void resetLeftoverAllocations(allocationEditorLeftover.id)
                }
              >
                Reset allocations
              </button>
            </div>
          </section>
        </div>
      ) : null}
      {leftoverPortionTarget ? (
        <div className={styles.modalBackdrop}>
          <section
            aria-labelledby="leftover-portions-title"
            aria-modal="true"
            className={`${styles.modal} ${styles.leftoverPortionModal} wm-card`}
            role="dialog"
          >
            <div className={styles.modalHeader}>
              <div>
                <p>Plan leftover portions</p>
                <h2 id="leftover-portions-title">
                  {leftoverPortionTarget.leftover.name}
                </h2>
              </div>
              <button
                aria-label="Close portion chooser"
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                onClick={() => setLeftoverPortionTarget(null)}
              >
                <X aria-hidden="true" size={16} />
                Close
              </button>
            </div>
            <p>
              Choose how many {leftoverPortionTarget.leftover.unit} to use for{' '}
              {
                mealTimes.find(
                  ({ id }) => id === leftoverPortionTarget.mealTime
                )?.label
              }{' '}
              on {dayFormatter.format(dateFromKey(leftoverPortionTarget.date))}.
            </p>
            <form
              className={styles.leftoverPortionForm}
              onSubmit={(event) => {
                event.preventDefault();
                void confirmLeftoverPortions();
              }}
            >
              <fieldset className={styles.leftoverAllocationMode}>
                <legend>Allocate by</legend>
                <div>
                  <button
                    aria-pressed={leftoverAllocationMode === 'percentage'}
                    className="btn btn-sm btn-secondary-neutral"
                    disabled={!portionContainerCapacity}
                    type="button"
                    onClick={() => setLeftoverAllocationMode('percentage')}
                  >
                    Container %
                  </button>
                  <button
                    aria-pressed={leftoverAllocationMode === 'portions'}
                    className="btn btn-sm btn-secondary-neutral"
                    type="button"
                    onClick={() => setLeftoverAllocationMode('portions')}
                  >
                    Portions
                  </button>
                </div>
              </fieldset>
              {leftoverAllocationMode === 'percentage' &&
              portionContainerCapacity ? (
                <label className={styles.leftoverAllocationSlider}>
                  <span>
                    Container percentage
                    <output>
                      {allocationAmountFormatter.format(
                        selectedContainerPercentage
                      )}
                      %
                    </output>
                  </span>
                  <input
                    aria-label="Container percentage"
                    autoFocus
                    max={maximumContainerPercentage}
                    min="0.1"
                    required
                    step="0.1"
                    type="range"
                    value={selectedContainerPercentage}
                    onChange={(event) => {
                      const percentage = Number(event.currentTarget.value);
                      const quantity =
                        (percentage / 100) *
                        leftoverPortionTarget.leftover.quantity;
                      setLeftoverPortionQuantity(
                        String(Number(quantity.toFixed(4)))
                      );
                    }}
                  />
                </label>
              ) : (
                <>
                  <label>
                    <span>{leftoverPortionTarget.leftover.unit} to use</span>
                    <input
                      autoFocus
                      max={leftoverPortionTarget.maximumQuantity}
                      min="0.01"
                      required
                      step="any"
                      type="number"
                      value={leftoverPortionQuantity}
                      onChange={(event) =>
                        setLeftoverPortionQuantity(event.currentTarget.value)
                      }
                    />
                  </label>
                  <label className={styles.leftoverAllocationSlider}>
                    <span>
                      Portion slider
                      <output>
                        {allocationAmountFormatter.format(
                          selectedPortionQuantity
                        )}{' '}
                        {leftoverPortionTarget.leftover.unit}
                      </output>
                    </span>
                    <input
                      aria-label="Portion allocation slider"
                      max={leftoverPortionTarget.maximumQuantity}
                      min="0.01"
                      step="0.01"
                      type="range"
                      value={selectedPortionQuantity}
                      onChange={(event) =>
                        setLeftoverPortionQuantity(event.currentTarget.value)
                      }
                    />
                  </label>
                </>
              )}
              <div
                aria-live="polite"
                className={styles.leftoverAllocationEquivalent}
              >
                <strong>
                  {allocationAmountFormatter.format(selectedPortionQuantity)}{' '}
                  {leftoverPortionTarget.leftover.unit}
                </strong>
                {portionContainerCapacity ? (
                  <span>
                    {allocationAmountFormatter.format(
                      selectedContainerPercentage
                    )}
                    % of {portionContainerCapacity.name} ={' '}
                    {allocationAmountFormatter.format(selectedContainerAmount)}{' '}
                    {portionContainerCapacity.unit} of{' '}
                    {allocationAmountFormatter.format(
                      portionContainerCapacity.amount
                    )}{' '}
                    {portionContainerCapacity.unit}
                  </span>
                ) : (
                  <span>
                    Container measurement unavailable. Assign a container with
                    capacity to use percentage allocation.
                  </span>
                )}
              </div>
              <p>
                {leftoverPortionTarget.maximumQuantity}{' '}
                {leftoverPortionTarget.leftover.unit} available to allocate.
              </p>
              {error ? (
                <p className={styles.error} role="alert">
                  {error}
                </p>
              ) : null}
              <div className={styles.mealIdeaPreviewActions}>
                <button
                  className="btn btn-sm btn-secondary-neutral"
                  type="button"
                  onClick={() => setLeftoverPortionTarget(null)}
                >
                  Cancel
                </button>
                <button
                  className="btn btn-sm btn-primary-neutral"
                  disabled={leftoverPortionTarget.maximumQuantity <= 0}
                  type="submit"
                >
                  Add to meal plan
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
      {addTarget ? (
        <div className={styles.modalBackdrop}>
          <section
            aria-labelledby="add-meal-title"
            aria-modal="true"
            className={`${styles.modal} ${styles.mealChooserModal} wm-card`}
            role="dialog"
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 id="add-meal-title">
                  Add to{' '}
                  {mealTimes.find(({ id }) => id === addTarget.mealTime)?.label}
                </h2>
                <p>{dayFormatter.format(dateFromKey(addTarget.date))}</p>
              </div>
              <button
                aria-label="Close meal chooser"
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                onClick={() => setAddTarget(null)}
              >
                Close
              </button>
            </div>
            <label className={styles.mealChooserSearch}>
              <span className="sr-only">Search meal choices</span>
              <Search aria-hidden="true" size={18} />
              <input
                autoFocus
                placeholder="Search leftovers and recipes"
                type="search"
                value={chooserQuery}
                onChange={(event) => setChooserQuery(event.currentTarget.value)}
              />
            </label>
            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
            <div className={styles.mealChooserSections}>
              <details
                open={openChooserSections.leftovers}
                onToggle={(event) => {
                  const open = event.currentTarget.open;
                  setOpenChooserSections((current) =>
                    current.leftovers === open
                      ? current
                      : { ...current, leftovers: open }
                  );
                }}
              >
                <summary>
                  <span>Leftovers</span>
                  <span className="wm-badge">{filteredLeftovers.length}</span>
                </summary>
                {openChooserSections.leftovers ? (
                  <div className={styles.mealChooserList}>
                    {filteredLeftovers.map((leftover) => (
                      <article key={leftover.id}>
                        <div>
                          <h3>{leftover.name}</h3>
                          <p>
                            {remainingLeftoverQuantity(leftover)} of{' '}
                            {leftover.quantity} {leftover.unit} unallocated ·{' '}
                            {leftover.storage}
                          </p>
                          <FoodTimingGuidance
                            date={addTarget.date}
                            ingredientsById={ingredientsById}
                            leftover={leftover}
                            mealTime={addTarget.mealTime}
                          />
                        </div>
                        <button
                          aria-label={`Add ${leftover.name}`}
                          className="btn btn-sm btn-primary-neutral"
                          disabled={remainingLeftoverQuantity(leftover) <= 0}
                          type="button"
                          onClick={() => void addEntry('leftover', leftover.id)}
                        >
                          <Plus aria-hidden="true" size={16} />
                          Add
                        </button>
                      </article>
                    ))}
                    {filteredLeftovers.length === 0 ? (
                      <p className={styles.mealChooserEmpty}>
                        No matching leftovers.
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </details>
              <details
                open={openChooserSections.ready}
                onToggle={(event) => {
                  const open = event.currentTarget.open;
                  setOpenChooserSections((current) =>
                    current.ready === open
                      ? current
                      : { ...current, ready: open }
                  );
                }}
              >
                <summary>
                  <span>Ready recipes</span>
                  <span className="wm-badge">
                    {filteredReadyRecipes.length}
                  </span>
                </summary>
                <div className={styles.mealChooserList}>
                  {filteredReadyRecipes.map((recipe) => (
                    <article key={recipe.id}>
                      <div>
                        <h3>{recipe.title}</h3>
                        <p>
                          {recipe.category} · {recipe.prepTimeMinutes} min prep
                          · {recipe.cookTimeMinutes} min cook ·{' '}
                          {recipeTotalTimeMinutes(recipe)} min total
                        </p>
                        <FoodTimingGuidance
                          date={addTarget.date}
                          ingredientsById={ingredientsById}
                          mealTime={addTarget.mealTime}
                          recipe={recipe}
                        />
                      </div>
                      <button
                        aria-label={`Add ${recipe.title}`}
                        className="btn btn-sm btn-primary-neutral"
                        type="button"
                        onClick={() => void addEntry('recipe', recipe.id)}
                      >
                        <Plus aria-hidden="true" size={16} />
                        Add
                      </button>
                    </article>
                  ))}
                  {filteredReadyRecipes.length === 0 ? (
                    <p className={styles.mealChooserEmpty}>
                      No matching ready recipes.
                    </p>
                  ) : null}
                </div>
              </details>
              <details
                open={openChooserSections.library}
                onToggle={(event) => {
                  const open = event.currentTarget.open;
                  setOpenChooserSections((current) =>
                    current.library === open
                      ? current
                      : { ...current, library: open }
                  );
                }}
              >
                <summary>
                  <span>Recipe library</span>
                  <span className="wm-badge">
                    {filteredLibraryRecipes.length}
                  </span>
                </summary>
                <div className={styles.mealChooserList}>
                  {filteredLibraryRecipes.map((recipe) => (
                    <article key={recipe.id}>
                      <div>
                        <h3>{recipe.title}</h3>
                        <p>
                          {recipe.category} · {recipe.prepTimeMinutes} min prep
                          · {recipe.cookTimeMinutes} min cook ·{' '}
                          {recipeTotalTimeMinutes(recipe)} min total
                        </p>
                        <FoodTimingGuidance
                          date={addTarget.date}
                          ingredientsById={ingredientsById}
                          mealTime={addTarget.mealTime}
                          recipe={recipe}
                        />
                      </div>
                      <button
                        aria-label={`Add ${recipe.title}`}
                        className="btn btn-sm btn-primary-neutral"
                        type="button"
                        onClick={() => void addEntry('recipe', recipe.id)}
                      >
                        <Plus aria-hidden="true" size={16} />
                        Add
                      </button>
                    </article>
                  ))}
                  {filteredLibraryRecipes.length === 0 ? (
                    <p className={styles.mealChooserEmpty}>
                      No matching library recipes.
                    </p>
                  ) : null}
                </div>
              </details>
              <details
                open={openChooserSections.ingredients}
                onToggle={(event) => {
                  const open = event.currentTarget.open;
                  setOpenChooserSections((current) =>
                    current.ingredients === open
                      ? current
                      : { ...current, ingredients: open }
                  );
                }}
              >
                <summary>
                  <span>Shopping ingredients</span>
                  <span className="wm-badge">
                    {filteredShoppingIngredients.length}
                  </span>
                </summary>
                {openChooserSections.ingredients ? (
                  <div className={styles.mealChooserList}>
                    {filteredShoppingIngredients.map((ingredient) => (
                      <article key={ingredient.id}>
                        <div>
                          <h3>{ingredient.name}</h3>
                          <p>
                            {ingredient.category} · {ingredient.location}
                          </p>
                        </div>
                        <button
                          aria-label={`Add ${ingredient.name}`}
                          className="btn btn-sm btn-primary-neutral"
                          type="button"
                          onClick={() =>
                            void addEntry('ingredient', ingredient.id)
                          }
                        >
                          <Plus aria-hidden="true" size={16} />
                          Add
                        </button>
                      </article>
                    ))}
                    {filteredShoppingIngredients.length === 0 ? (
                      <p className={styles.mealChooserEmpty}>
                        No matching shopping ingredients.
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </details>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
