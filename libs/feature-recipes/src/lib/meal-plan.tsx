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
  isFreezerLocation,
  measurementUnits,
  recipeTotalTimeMinutes,
  normalizeName,
} from '@inventory/domain';
import {
  inlineArrowStep,
  useFormatters,
  type Formatters,
} from '@inventory/i18n';
import {
  Breadcrumbs,
  PageHeader,
  PresetText,
  PreviewImage,
  RecipePreviewImage,
  useErrorMessage,
  usePresetText,
  userTextProps,
} from '@inventory/ui';
import {
  AlertCircle,
  ArrowLeftRight,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ListPlus,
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
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import {
  Trans,
  useTranslation,
  type UseTranslationResponse,
} from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import styles from './feature-recipes.module.css';
import { revealDialogError } from './dialog-error';
import type { mealPlanMessages } from './locales/meal-plan.en';
import { ModalDialog } from './modal-dialog';
import { useToday } from './use-today';

/** The translate function for messages under `recipes.mealPlan`. */
type MealPlanT = UseTranslationResponse<'translation', 'recipes.mealPlan'>['t'];

/** Returns the translate function for messages under `recipes.mealPlan`. */
function useMealPlanTranslation(): MealPlanT {
  return useTranslation(undefined, { keyPrefix: 'recipes.mealPlan' }).t;
}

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

/**
 * A planned meal or candidate the user is choosing a day and meal time for,
 * without dragging it:
 *
 * - `entry`: a planned meal, which moves to the chosen lane.
 * - `candidate`: a candidate, which is scheduled in the chosen lane.
 *
 * `name` is the item's title, or a fallback when the item was deleted.
 */
type MealMoveTarget =
  | {
      kind: 'entry';
      id: string;
      name: string;
      date: string;
      mealTime: MealTime;
    }
  | { kind: 'candidate'; candidate: MealPlanCandidate; name: string };

/** A meal plan entry for a recipe or leftover, not an added ingredient. */
type ScheduledMealPlanEntry = Exclude<
  MealPlanEntry,
  { itemType: 'ingredient'; itemId: string }
>;

/** The format of a meal plan day, such as "Monday, Dec 21". */
const dayFormat: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  month: 'short',
  day: 'numeric',
};

/** The format of each end of the visible week, such as "Dec 21, 2026". */
const rangeFormat: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
};

/** The format of the day food is needed by, such as "Mon, Dec 21". */
const neededByFormat: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
};

/** The format of a leftover's eat-by date, such as "Dec 21". */
const foodDateFormat: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
};

/** The format of the time to start defrosting, such as "Mon, Dec 21, 6:00 PM". */
const defrostByFormat: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
};

/** The format of the hour a meal starts, such as "6 PM". */
const mealHourFormat: Intl.DateTimeFormatOptions = {
  hour: 'numeric',
};

/**
 * Returns a recipe's category and cooking times, such as "Dinner · 5 min prep · 10 min cook · 15 min total".
 *
 * @param t - The meal plan translation function.
 * @param presetText - Returns the text the reader sees for a stored category,
 *   from {@link usePresetText}.
 * @param recipe - The recipe to summarize.
 */
function recipeSummary(
  t: MealPlanT,
  presetText: (value: string) => string,
  recipe: Recipe
) {
  return (
    <Trans
      components={{ category: <span {...userTextProps(recipe.category)} /> }}
      i18nKey="ideas.recipeSummary"
      t={t}
      values={{
        category: presetText(recipe.category),
        prep: recipe.prepTimeMinutes,
        cook: recipe.cookTimeMinutes,
        total: recipeTotalTimeMinutes(recipe),
      }}
    />
  );
}

/** The format of a leftover portion amount. */
const allocationAmountFormat: Intl.NumberFormatOptions = {
  maximumFractionDigits: 2,
};

/** The format of a share of a leftover's container, such as "12.5%". */
const allocationPercentageFormat: Intl.NumberFormatOptions = {
  style: 'percent',
  maximumFractionDigits: 2,
};

/** The meal times, in the order their lanes are shown. */
const mealTimes: MealTime[] = ['breakfast', 'lunch', 'dinner'];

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

/** The catalog keys of the units the app offers, by unit code. */
const unitKeys: ReadonlyMap<string, keyof (typeof mealPlanMessages)['units']> =
  new Map([
    ['g', 'g'],
    ['kg', 'kg'],
    ['mL', 'mL'],
    ['L', 'L'],
    ['oz', 'oz'],
    ['lb', 'lb'],
    ['fl oz', 'flOz'],
    ['cup', 'cup'],
    ['units', 'units'],
  ]);

/** Returns whether a unit was typed by the user rather than offered by the app. */
function isEnteredUnit(unit: string): boolean {
  return !unitKeys.has(unit);
}

/**
 * Returns a unit as the reader sees it: the label of a unit the app offers,
 * or the unit as the user typed it.
 */
function unitText(t: MealPlanT, unit: string): string {
  const key = unitKeys.get(unit);
  return key ? t(`units.${key}`) : unit;
}

/**
 * Returns the element that wraps a unit inside a message, marked as not to be
 * translated and shown in its own direction when the user typed the unit.
 */
function unitElement(unit: string) {
  return isEnteredUnit(unit) ? <span dir="auto" translate="no" /> : <span />;
}

/**
 * Returns an amount and its unit as text, such as "2 cup". Mark the element
 * that shows it with `dir="auto"` and `translate="no"` when
 * {@link isEnteredUnit} is true.
 *
 * @param t - The meal plan translation function.
 * @param quantity - The amount, either raw or already formatted.
 * @param unit - The stored unit.
 */
function amountText(
  t: MealPlanT,
  quantity: number | string,
  unit: string
): string {
  return t('amount', { quantity, unit: unitText(t, unit) });
}

/**
 * Returns a shopping item's quantity and unit as text, or "Quantity needed"
 * when the quantity is `null`.
 */
function shoppingQuantity(
  t: MealPlanT,
  quantity: number | null,
  unit: string | null
): string {
  return quantity === null
    ? t('shoppingList.quantityNeeded')
    : amountText(t, quantity, unit ?? '');
}

/** Returns whether a shopping quantity shows a unit the user typed. */
function shoppingQuantityIsEntered(
  quantity: number | null,
  unit: string | null
): boolean {
  return quantity !== null && isEnteredUnit(unit ?? '');
}

/** Returns a shopping item's name, or "Deleted ingredient" when it has none. */
function shoppingItemName(t: MealPlanT, name: string | null): string {
  return name ?? t('deletedIngredient');
}

/** Joins names into a list, such as "Flour, Eggs, Milk" in English. */
function formatNameList(formatters: Formatters, names: string[]): string {
  return formatters.formatList(names, { type: 'unit', style: 'short' });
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
 * Formats a duration in minutes as minutes, hours, or hours and minutes.
 *
 * @example
 * ```ts
 * formatDuration(t, 45); // "45 min"
 * formatDuration(t, 90); // "1 hr 30 min"
 * ```
 */
function formatDuration(t: MealPlanT, minutes: number): string {
  if (minutes < 60) {
    return t('duration.minutes', { minutes });
  }
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes
    ? t('duration.hoursMinutes', { hours, minutes: remainingMinutes })
    : t('duration.hours', { hours });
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
          isFreezerLocation(ingredient.location)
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
  const t = useMealPlanTranslation();
  const formatters = useFormatters();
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
            ? t('foodTiming.afterEatBy', {
                date: formatters.formatDate(
                  dateFromKey(leftover.eatBy),
                  foodDateFormat
                ),
              })
            : onEatBy
              ? t('foodTiming.eatByThisMeal')
              : t('foodTiming.eatBy', {
                  date: formatters.formatDate(
                    dateFromKey(leftover.eatBy),
                    foodDateFormat
                  ),
                })}
        </p>
      ) : null}
      {defrostTimeMinutes !== null ? (
        <p>
          <Snowflake aria-hidden="true" size={13} />
          {defrostBy
            ? t('foodTiming.startDefrostingBy', {
                time: formatters.formatDate(defrostBy, defrostByFormat),
                duration: formatDuration(t, defrostTimeMinutes),
              })
            : t('foodTiming.defrostRequired', {
                duration: formatDuration(t, defrostTimeMinutes),
              })}
        </p>
      ) : null}
      {unknownDefrostItems.length > 0 ? (
        <p className={styles.foodTimingWarning}>
          <AlertCircle aria-hidden="true" size={13} />
          <Trans
            components={{ names: <span dir="auto" translate="no" /> }}
            i18nKey="foodTiming.defrostTimeNotSet"
            t={t}
            values={{ names: formatNameList(formatters, unknownDefrostItems) }}
          />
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
  const t = useMealPlanTranslation();
  const formatters = useFormatters();
  const isLeftover = preview.itemType === 'leftover';
  const title = isLeftover ? preview.item.name : preview.item.title;
  const detailPath = isLeftover
    ? `/leftovers/${encodeURIComponent(preview.item.id)}`
    : `/recipes/${encodeURIComponent(preview.item.id)}`;

  return (
    <ModalDialog
      closeOnBackdropClick
      labelledBy="meal-idea-preview-title"
      onClose={onClose}
    >
      <section
        className={`${styles.modal} ${styles.mealIdeaPreviewModal} wm-card`}
      >
        <div className={styles.modalHeader}>
          <div>
            <p>
              {isLeftover
                ? t('preview.leftoverHeading')
                : t('preview.recipeHeading')}
            </p>
            <h2 id="meal-idea-preview-title" dir="auto" translate="no">
              {title}
            </h2>
          </div>
          <button
            autoFocus
            aria-label={t('preview.close')}
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            onClick={onClose}
          >
            <X aria-hidden="true" size={16} />
            {t('close')}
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
                <dt>{t('preview.quantity')}</dt>
                <dd
                  dir={isEnteredUnit(preview.item.unit) ? 'auto' : undefined}
                  translate={
                    isEnteredUnit(preview.item.unit) ? 'no' : undefined
                  }
                >
                  {amountText(t, preview.item.quantity, preview.item.unit)}
                </dd>
              </div>
              <div>
                <dt>{t('preview.storedIn')}</dt>
                <dd>{t(`storage.${preview.item.storage}`)}</dd>
              </div>
              <div>
                <dt>{t('preview.cookedOn')}</dt>
                <dd>
                  {formatters.formatDate(
                    dateFromKey(preview.item.cookedOn),
                    neededByFormat
                  )}
                </dd>
              </div>
              <div>
                <dt>{t('preview.eatBy')}</dt>
                <dd>
                  {formatters.formatDate(
                    dateFromKey(preview.item.eatBy),
                    neededByFormat
                  )}
                </dd>
              </div>
              {preview.item.storage === 'freezer' ? (
                <div>
                  <dt>{t('preview.defrostTime')}</dt>
                  <dd>
                    {preview.item.defrostTimeMinutes === null
                      ? t('preview.notSet')
                      : formatDuration(t, preview.item.defrostTimeMinutes)}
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
            <p
              className={styles.mealIdeaPreviewDescription}
              dir="auto"
              translate="no"
            >
              {preview.item.description}
            </p>
            <dl className={styles.mealIdeaPreviewDetails}>
              <div>
                <dt>{t('preview.category')}</dt>
                <dd>
                  <PresetText value={preview.item.category} />
                </dd>
              </div>
              <div>
                <dt>{t('preview.servings')}</dt>
                <dd>{preview.item.servings}</dd>
              </div>
              <div>
                <dt>{t('preview.prep')}</dt>
                <dd>{formatDuration(t, preview.item.prepTimeMinutes)}</dd>
              </div>
              <div>
                <dt>{t('preview.cook')}</dt>
                <dd>{formatDuration(t, preview.item.cookTimeMinutes)}</dd>
              </div>
              <div>
                <dt>{t('preview.totalTime')}</dt>
                <dd>
                  {formatDuration(t, recipeTotalTimeMinutes(preview.item))}
                </dd>
              </div>
            </dl>
          </>
        )}

        <div className={styles.mealIdeaPreviewActions}>
          <Link className="btn btn-sm btn-primary-neutral" to={detailPath}>
            {isLeftover ? t('preview.viewLeftover') : t('preview.viewRecipe')}
          </Link>
        </div>
      </section>
    </ModalDialog>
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
  const t = useMealPlanTranslation();
  const formatters = useFormatters();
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
        {t('supplies.needsSupplies')}
      </button>
      {isOpen ? (
        <div
          aria-label={t('supplies.popoverLabel', { recipe: recipeTitle })}
          className={styles.mealSupplyPopover}
          id={popoverId}
          role="dialog"
        >
          <div className={styles.mealSupplyPopoverHeading}>
            <strong>{t('supplies.neededToCook')}</strong>
            <button
              aria-label={t('supplies.close')}
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => setIsOpen(false)}
            >
              <X aria-hidden="true" size={14} />
            </button>
          </div>
          {missingIngredients.length ? (
            <p>
              <Trans
                components={{
                  strong: <strong />,
                  names: <span dir="auto" translate="no" />,
                }}
                i18nKey="supplies.missingIngredients"
                t={t}
                values={{
                  names: formatNameList(formatters, missingIngredients),
                }}
              />
            </p>
          ) : null}
          {missingTools.length ? (
            <p>
              <Trans
                components={{
                  strong: <strong />,
                  names: <span dir="auto" translate="no" />,
                }}
                i18nKey="supplies.missingTools"
                t={t}
                values={{ names: formatNameList(formatters, missingTools) }}
              />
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
  const t = useMealPlanTranslation();
  const formatters = useFormatters();
  const { compare } = formatters;
  const shoppingList = useMemo(
    () =>
      buildMealPlanShoppingList(entries, recipes, ingredients, compare).sort(
        (left, right) =>
          compare(
            shoppingItemName(t, left.name),
            shoppingItemName(t, right.name)
          ) || compare(left.unit ?? '', right.unit ?? '')
      ),
    [compare, entries, ingredients, recipes, t]
  );
  const { addedIngredientGroups, dishShoppingGroups, sharedShoppingItems } =
    useMemo(
      () => buildShoppingListGroups(shoppingList, entries, recipes),
      [entries, recipes, shoppingList]
    );
  const neededByDate = (date: string) =>
    formatters.formatDate(dateFromKey(date), neededByFormat);
  const quantityAttributes = (item: (typeof shoppingList)[number]) =>
    shoppingQuantityIsEntered(item.quantity, item.unit)
      ? ({ dir: 'auto', translate: 'no' } as const)
      : {};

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
            <h2>{t('shoppingList.title')}</h2>
            <p>{t('shoppingList.description')}</p>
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
                <h3 id="shared-shopping-ingredients">
                  {t('shoppingList.sharedIngredients')}
                </h3>
                <p>{t('shoppingList.sharedDescription')}</p>
              </div>
              <ul>
                {sharedShoppingItems.map((item) => (
                  <li
                    className={styles.shoppingItem}
                    key={`${item.ingredientId}-${item.unit ?? ''}`}
                  >
                    <div className={styles.shoppingItemHeading}>
                      <span
                        className={styles.shoppingItemName}
                        dir={item.name === null ? undefined : 'auto'}
                        translate={item.name === null ? undefined : 'no'}
                      >
                        {shoppingItemName(t, item.name)}
                      </span>
                      <strong {...quantityAttributes(item)}>
                        {shoppingQuantity(t, item.quantity, item.unit)}
                      </strong>
                    </div>
                    <ul
                      aria-label={t('shoppingList.neededByLabel', {
                        name: shoppingItemName(t, item.name),
                      })}
                      className={styles.shoppingNeededBy}
                    >
                      {item.neededBy.map((need) => (
                        <li key={need.mealPlanEntryId}>
                          {need.recipeId ? (
                            <Link
                              to={`/recipes/${encodeURIComponent(
                                need.recipeId
                              )}`}
                              dir="auto"
                              translate="no"
                            >
                              {need.recipeTitle}
                            </Link>
                          ) : (
                            <span>{t('shoppingList.addedIngredient')}</span>
                          )}
                          <span>
                            {t('shoppingList.neededBy', {
                              date: neededByDate(need.date),
                            })}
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
                <h3 id={`shopping-ingredient-${entry.id}`}>
                  {t('shoppingList.addedIngredient')}
                </h3>
                <p>
                  <Trans
                    components={{ time: <time dateTime={entry.date} /> }}
                    i18nKey="shoppingList.neededByTime"
                    t={t}
                    values={{ date: neededByDate(entry.date) }}
                  />
                </p>
              </div>
              <ul>
                <li className={styles.shoppingItemHeading}>
                  <Link
                    className={styles.shoppingItemName}
                    to={`/ingredients/${encodeURIComponent(item.ingredientId)}`}
                    dir={item.name === null ? undefined : 'auto'}
                    translate={item.name === null ? undefined : 'no'}
                  >
                    {shoppingItemName(t, item.name)}
                  </Link>
                  {onEditIngredientQuantity ? (
                    <button
                      aria-label={t('shoppingList.setPurchaseQuantity', {
                        quantity: shoppingQuantity(t, item.quantity, item.unit),
                        name: shoppingItemName(t, item.name),
                      })}
                      className={`${styles.shoppingQuantityButton} ${
                        item.quantity === null
                          ? styles.shoppingQuantityMissing
                          : ''
                      }`}
                      type="button"
                      onClick={() =>
                        onEditIngredientQuantity(
                          entry,
                          shoppingItemName(t, item.name)
                        )
                      }
                    >
                      {item.quantity === null ? (
                        <AlertCircle aria-hidden="true" size={16} />
                      ) : (
                        <Pencil aria-hidden="true" size={15} />
                      )}
                      <span {...quantityAttributes(item)}>
                        {shoppingQuantity(t, item.quantity, item.unit)}
                      </span>
                    </button>
                  ) : (
                    <strong
                      className={
                        item.quantity === null
                          ? styles.shoppingQuantityMissing
                          : undefined
                      }
                      {...quantityAttributes(item)}
                    >
                      {shoppingQuantity(t, item.quantity, item.unit)}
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
                  <Link
                    to={`/recipes/${encodeURIComponent(recipe.id)}`}
                    dir="auto"
                    translate="no"
                  >
                    {recipe.title}
                  </Link>
                </h3>
                <p>
                  <Trans
                    components={{ time: <time dateTime={entry.date} /> }}
                    i18nKey="shoppingList.neededByTime"
                    t={t}
                    values={{ date: neededByDate(entry.date) }}
                  />
                </p>
              </div>
              <ul>
                {items.map((item) => (
                  <li
                    className={styles.shoppingItemHeading}
                    key={`${item.ingredientId}-${item.unit ?? ''}`}
                  >
                    <span
                      className={styles.shoppingItemName}
                      dir={item.name === null ? undefined : 'auto'}
                      translate={item.name === null ? undefined : 'no'}
                    >
                      {shoppingItemName(t, item.name)}
                    </span>
                    <strong {...quantityAttributes(item)}>
                      {shoppingQuantity(t, item.quantity, item.unit)}
                    </strong>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className={styles.shoppingListEmpty}>
          <p>{t('shoppingList.empty')}</p>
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
  const t = useMealPlanTranslation();
  const errorMessage = useErrorMessage();
  const { compare } = useFormatters();
  const quantityDialog = useRef<HTMLDialogElement>(null);
  const today = useToday();
  const dateKeys = useMemo(() => currentMealPlanDateKeys(today), [today]);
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
    () =>
      buildMealPlanShoppingList(visibleEntries, recipes, ingredients, compare),
    [compare, ingredients, recipes, visibleEntries]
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
      .sort((left, right) => compare(left.name, right.name));
  }, [compare, ingredients, shoppingList]);

  async function addSuggestedIngredient(ingredientId: string) {
    setAddingIngredientId(ingredientId);
    setSuggestionError('');
    try {
      await onAddSuggestedIngredient(ingredientId);
    } catch (caught) {
      setSuggestionError(errorMessage(caught, t('updateFailed')));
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
      setQuantityError(errorMessage(caught, t('updateFailed')));
    } finally {
      setSavingQuantity(false);
    }
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t('title'), to: '/meal-plan' },
          { label: t('shoppingList.title') },
        ]}
      />
      <PageHeader
        title={t('shoppingList.title')}
        description={t('shoppingList.description')}
        navigationPath="/meal-plan"
      />
      <section
        aria-label={t('shoppingList.title')}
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
            <h2 id="shopping-suggestions-title">
              {t('shoppingList.suggestionsTitle')}
            </h2>
            <p>{t('shoppingList.suggestionsDescription')}</p>
          </div>
          <ul>
            {suggestedIngredients.map((ingredient) => (
              <li key={ingredient.id}>
                <div>
                  <Link
                    to={`/ingredients/${encodeURIComponent(ingredient.id)}`}
                    dir="auto"
                    translate="no"
                  >
                    {ingredient.name}
                  </Link>
                  <span>
                    <PresetText value={ingredient.category} />
                  </span>
                </div>
                <button
                  aria-label={t('shoppingList.addSuggestion', {
                    name: ingredient.name,
                  })}
                  className="btn btn-sm btn-secondary-neutral"
                  disabled={addingIngredientId !== undefined}
                  type="button"
                  onClick={() => void addSuggestedIngredient(ingredient.id)}
                >
                  <Plus aria-hidden="true" size={16} />
                  <span className="wm-mobile-action-label">
                    {addingIngredientId === ingredient.id
                      ? t('shoppingList.adding')
                      : t('add')}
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
              setQuantityError(t('quantityDialog.quantityRequired'));
              return;
            }
            if (!purchaseUnit.trim()) {
              setQuantityError(t('quantityDialog.unitRequired'));
              return;
            }
            void saveIngredientQuantity(quantity, purchaseUnit);
          }}
        >
          <div>
            <h2 id="shopping-quantity-title">
              {quantityTarget ? (
                <Trans
                  components={{ name: <span dir="auto" translate="no" /> }}
                  i18nKey="quantityDialog.title"
                  t={t}
                  values={{ name: quantityTarget.ingredientName }}
                />
              ) : (
                t('quantityDialog.titleFallback')
              )}
            </h2>
          </div>
          <div className={styles.shoppingQuantityFields}>
            <fieldset className={styles.shoppingQuantitySystem}>
              <legend>{t('quantityDialog.quantityType')}</legend>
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
                    <span>{t(`quantityDialog.${system}`)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {purchaseQuantitySystem === 'count' ? null : (
              <label>
                {t('quantityDialog.unit')}
                <select
                  value={purchaseUnit}
                  onChange={(event) =>
                    setPurchaseUnit(event.currentTarget.value)
                  }
                >
                  {measurementUnits[purchaseQuantitySystem].map((unit) => (
                    <option key={unit} value={unit}>
                      {unitText(t, unit)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {t('quantityDialog.quantity')}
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
            <p className={styles.error} ref={revealDialogError} role="alert">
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
              {t('cancel')}
            </button>
            {quantityTarget?.entry.purchaseQuantity != null ? (
              <button
                className="btn btn-sm btn-secondary-neutral"
                disabled={savingQuantity}
                type="button"
                onClick={() => void saveIngredientQuantity(null, null)}
              >
                {t('quantityDialog.clearQuantity')}
              </button>
            ) : null}
            <button
              className="btn btn-sm btn-primary-neutral"
              disabled={savingQuantity}
              type="submit"
            >
              {savingQuantity
                ? t('quantityDialog.saving')
                : t('quantityDialog.saveQuantity')}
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
  const t = useMealPlanTranslation();
  const presetText = usePresetText();
  const errorMessage = useErrorMessage();
  const formatters = useFormatters();
  const { compare } = formatters;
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
  const [error, setError] = useState<ReactNode>('');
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
  const [moveTarget, setMoveTarget] = useState<MealMoveTarget | null>(null);
  const [moveDate, setMoveDate] = useState('');
  const [moveMealTime, setMoveMealTime] = useState<MealTime>('breakfast');
  // The `data-meal-focus` key of the control that takes focus once a move
  // from the dialog shows on the page.
  const [focusRequest, setFocusRequest] = useState<string | null>(null);
  const draggingEntryId = useRef<string | null>(null);
  const mealPlanLayoutRef = useRef<HTMLDivElement | null>(null);
  const moveDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = moveDialog.current;
    if (moveTarget && dialog && !dialog.open) {
      dialog.showModal();
    }
  }, [moveTarget]);

  useEffect(() => {
    if (!focusRequest) {
      return;
    }
    const target = Array.from(
      mealPlanLayoutRef.current?.querySelectorAll<HTMLElement>(
        '[data-meal-focus]'
      ) ?? []
    ).find((element) => element.dataset.mealFocus === focusRequest);
    if (target) {
      target.focus();
      setFocusRequest(null);
    }
  }, [focusRequest, entries, candidates]);

  useLayoutEffect(() => {
    const layout = mealPlanLayoutRef.current;
    if (!layout) {
      return;
    }

    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    // Below either breakpoint the page scrolls instead: in a short window the
    // header and footer scroll away, and fitting the planner between them left
    // the calendar a few lines tall.
    const desktopQuery = window.matchMedia?.(
      '(min-width: 901px) and (min-height: 481px)'
    );
    const main = layout.closest('main');

    const updateWorkspaceHeight = () => {
      if (!desktopQuery?.matches) {
        root.style.overflow = previousOverflow;
        layout.style.removeProperty('--meal-plan-workspace-height');
        return;
      }

      // Stop at the main region's bottom padding, which keeps the page clear
      // of the fixed footer and grows when the footer wraps.
      const clearance = main
        ? parseFloat(getComputedStyle(main).paddingBottom)
        : 0;
      root.style.overflow = 'hidden';
      layout.style.setProperty(
        '--meal-plan-workspace-height',
        `${Math.max(
          0,
          window.innerHeight - layout.getBoundingClientRect().top - clearance
        )}px`
      );
    };

    updateWorkspaceHeight();
    window.addEventListener('resize', updateWorkspaceHeight);
    desktopQuery?.addEventListener('change', updateWorkspaceHeight);
    // The main region grows when content above the workspace grows, or when
    // its bottom padding does, so measure again. Resizing the workspace
    // resizes the main region, so wait a frame rather than resize it while
    // the observer delivers.
    let frame = 0;
    let observer: ResizeObserver | undefined;
    if (main) {
      observer = new ResizeObserver(() => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(updateWorkspaceHeight);
      });
      observer.observe(main, { box: 'border-box' });
    }

    return () => {
      root.style.overflow = previousOverflow;
      window.removeEventListener('resize', updateWorkspaceHeight);
      desktopQuery?.removeEventListener('change', updateWorkspaceHeight);
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(rangeStart, index)),
    [rangeStart]
  );
  const visibleDateKeys = useMemo(() => new Set(days.map(dateKey)), [days]);
  const mealHours = useMemo(
    () =>
      new Map(
        mealTimes.map((mealTime) => [
          mealTime,
          formatters.formatDate(
            new Date(2026, 0, 1, mealTimeHours[mealTime]),
            mealHourFormat
          ),
        ])
      ),
    [formatters]
  );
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
    () =>
      buildMealPlanShoppingList(visibleEntries, recipes, ingredients, compare),
    [compare, visibleEntries, recipes, ingredients]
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
                  (id) =>
                    ingredientsById.get(id)?.name ?? t('deletedIngredient')
                ) ?? [],
              missingTools:
                match?.missingToolIds.map(
                  (id) => toolsById.get(id)?.name ?? t('deletedTool')
                ) ?? [],
            },
          ] as const;
        })
      ),
    [recipes, recipeMatchesById, ingredientsById, toolsById, t]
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
        ? (excludedCandidate.portionQuantity ?? 0)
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
            (left.eatBy < right.eatBy
              ? -1
              : left.eatBy > right.eatBy
                ? 1
                : 0) || compare(left.name, right.name)
        ),
    [compare, leftovers, normalizedChooserQuery]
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
              presetText(recipe.category),
              ...recipe.tags,
            ].join(' ')
          ).includes(normalizedChooserQuery)
      ),
    [presetText, recipes, normalizedChooserQuery]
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
              presetText(ingredient.category),
              presetText(ingredient.location),
              ...ingredient.tags,
            ].join(' ')
          ).includes(normalizedChooserQuery)
      ),
    [ingredients, normalizedChooserQuery, presetText]
  );
  const mealIdeaSections = useMemo(() => {
    return [
      {
        id: 'available-leftovers',
        openKey: 'available' as const,
        title: t('ideas.availableLeftovers'),
        items: availableLeftovers.map((leftover) => ({
          id: leftover.id,
          itemType: 'leftover' as const,
          title: leftover.name,
          description: (
            <Trans
              components={{ unit: unitElement(leftover.unit) }}
              i18nKey="ideas.leftoverRemaining"
              t={t}
              values={{
                remaining:
                  remainingLeftoverQuantities.get(leftover.id) ??
                  leftover.quantity,
                total: leftover.quantity,
                unit: unitText(t, leftover.unit),
                storage: t(`storage.${leftover.storage}`),
              }}
            />
          ),
          fullyAllocated: false,
          leftover,
        })),
      },
      {
        id: 'planned-leftovers',
        openKey: 'planned' as const,
        title: t('ideas.plannedForUse'),
        items: plannedLeftovers.map((leftover) => ({
          id: leftover.id,
          itemType: 'leftover' as const,
          title: leftover.name,
          description: (
            <Trans
              components={{ unit: unitElement(leftover.unit) }}
              i18nKey="ideas.leftoverPlanned"
              t={t}
              values={{
                quantity: leftover.quantity,
                unit: unitText(t, leftover.unit),
              }}
            />
          ),
          fullyAllocated: true,
          leftover,
        })),
      },
      {
        id: 'ready-recipes',
        openKey: 'ready' as const,
        title: t('ideas.readyRecipes'),
        items: recipes
          .filter((recipe) => readyRecipeIds.has(recipe.id))
          .map((recipe) => ({
            id: recipe.id,
            itemType: 'recipe' as const,
            title: recipe.title,
            description: recipeSummary(t, presetText, recipe),
            recipe,
          })),
      },
      {
        id: 'recipe-library',
        openKey: 'library' as const,
        title: t('ideas.recipeLibrary'),
        items: recipes
          .filter((recipe) => !readyRecipeIds.has(recipe.id))
          .map((recipe) => ({
            id: recipe.id,
            itemType: 'recipe' as const,
            title: recipe.title,
            description: recipeSummary(t, presetText, recipe),
            recipe,
          })),
      },
    ];
  }, [
    availableLeftovers,
    plannedLeftovers,
    presetText,
    recipes,
    readyRecipeIds,
    remainingLeftoverQuantities,
    t,
  ]);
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
      setError(errorMessage(caught, t('updateFailed')));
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
      setError(t('errors.chooseMealTime'));
      return;
    }
    if (itemType === 'leftover') {
      const leftover = leftoversById.get(itemId);
      if (!leftover) {
        setError(t('errors.leftoverNotFound'));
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
    try {
      await onMove(id, date, mealTime);
      setMoveStatus(
        t('status.mealMoved', {
          mealTime: t(`mealTimes.${mealTime}`),
          date: formatters.formatDate(dateFromKey(date), dayFormat),
        })
      );
      setError('');
      return true;
    } catch (caught) {
      setError(errorMessage(caught, t('updateFailed')));
      return false;
    }
  }

  async function addCandidate(
    itemType: MealPlanCandidate['itemType'],
    itemId: string
  ) {
    try {
      await onAddCandidate(itemType, itemId);
      setMoveStatus(t('status.addedToCandidates'));
      setError('');
    } catch (caught) {
      setError(errorMessage(caught, t('updateFailed')));
    }
  }

  async function scheduleCandidate(
    id: string,
    date: string,
    mealTime: MealTime,
    portionQuantity?: number
  ) {
    try {
      await onScheduleCandidate(id, date, mealTime, portionQuantity);
      setMoveStatus(
        t('status.candidateScheduled', {
          mealTime: t(`mealTimes.${mealTime}`),
          date: formatters.formatDate(dateFromKey(date), dayFormat),
        })
      );
      setError('');
      return true;
    } catch (caught) {
      setError(errorMessage(caught, t('updateFailed')));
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
        <Trans
          components={{
            unit: unitElement(leftoverPortionTarget.leftover.unit),
          }}
          i18nKey="errors.portionOutOfRange"
          t={t}
          values={{
            maximum: leftoverPortionTarget.maximumQuantity,
            unit: unitText(t, leftoverPortionTarget.leftover.unit),
          }}
        />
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
      setMoveStatus(t('status.movedToCandidates'));
      setError('');
      return true;
    } catch (caught) {
      setError(errorMessage(caught, t('updateFailed')));
      return false;
    }
  }

  function openMoveDialog(target: MealMoveTarget) {
    setError('');
    setMoveDate(
      target.kind === 'entry' && visibleDateKeys.has(target.date)
        ? target.date
        : dateKey(days[0])
    );
    setMoveMealTime(target.kind === 'entry' ? target.mealTime : 'breakfast');
    setMoveTarget(target);
  }

  function showMealTime(mealTime: MealTime) {
    setCollapsedMealTimes((current) => {
      if (!current.has(mealTime)) {
        return current;
      }
      const next = new Set(current);
      next.delete(mealTime);
      return next;
    });
  }

  async function submitMove() {
    if (!moveTarget) {
      return;
    }
    const date = moveDate;
    const mealTime = moveMealTime;
    if (moveTarget.kind === 'entry') {
      if (await moveEntry(moveTarget.id, date, mealTime)) {
        moveDialog.current?.close();
        showMealTime(mealTime);
        setFocusRequest(`entry:${moveTarget.id}`);
      }
      return;
    }
    const { candidate } = moveTarget;
    if (candidate.itemType === 'leftover') {
      const leftover = leftoversById.get(candidate.itemId);
      if (!leftover) {
        setError(t('errors.leftoverNotFound'));
        return;
      }
      moveDialog.current?.close();
      requestLeftoverPortions(leftover, date, mealTime, candidate);
      return;
    }
    if (await scheduleCandidate(candidate.id, date, mealTime)) {
      moveDialog.current?.close();
      showMealTime(mealTime);
      setFocusRequest(`lane:${date}:${mealTime}`);
    }
  }

  async function moveTargetToCandidates() {
    if (moveTarget?.kind !== 'entry') {
      return;
    }
    if (await moveEntryToCandidates(moveTarget.id)) {
      moveDialog.current?.close();
      setFocusRequest('candidates');
    }
  }

  async function removeEntry(id: string) {
    try {
      await onDelete(id);
      setError('');
    } catch (caught) {
      setError(errorMessage(caught, t('updateFailed')));
    }
  }

  async function removeCandidate(id: string) {
    try {
      await onDeleteCandidate(id);
      setError('');
    } catch (caught) {
      setError(errorMessage(caught, t('updateFailed')));
    }
  }

  async function resetLeftoverAllocations(leftoverId: string) {
    try {
      await onResetLeftoverAllocations(leftoverId);
      setAllocationEditorLeftover(null);
      setMoveStatus(t('status.allocationsReset'));
      setError('');
    } catch (caught) {
      setError(errorMessage(caught, t('updateFailed')));
    }
  }

  function handleSidebarTabKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number
  ) {
    const tabs = ['ideas', 'shopping'] as const;
    let nextIndex: number | undefined;
    // The tabs stack when the sidebar is narrow, so the block-direction
    // arrows move between them as well as the inline ones.
    const step =
      event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowUp'
          ? -1
          : inlineArrowStep(event.key, event.currentTarget);
    if (step !== 0) {
      nextIndex = (index + step + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    }
    if (nextIndex === undefined) {
      return;
    }
    event.preventDefault();
    setSidebarTab(tabs[nextIndex]);
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
      .item(nextIndex)
      ?.focus();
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
  const portionUnit = leftoverPortionTarget?.leftover.unit ?? '';
  const portionUnitAttributes = isEnteredUnit(portionUnit)
    ? ({ dir: 'auto', translate: 'no' } as const)
    : {};
  const maximumContainerPercentage = leftoverPortionTarget
    ? (leftoverPortionTarget.maximumQuantity /
        leftoverPortionTarget.leftover.quantity) *
      100
    : 0;

  return (
    <>
      <PageHeader title={t('title')} navigationPath="/meal-plan" />

      <div className={styles.mealPlanToolbar}>
        <div className={styles.weekControls}>
          <button
            aria-label={t('week.previous')}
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
            {t('week.today')}
          </button>
          <button
            aria-label={t('week.next')}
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
            {t('week.range', {
              start: formatters.formatDate(days[0], rangeFormat),
              end: formatters.formatDate(days[days.length - 1], rangeFormat),
            })}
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
            aria-label={t('calendar.label')}
            className={styles.mealCalendar}
            style={{
              gridTemplateRows: `auto ${mealTimes
                .map((mealTime) =>
                  collapsedMealTimes.has(mealTime)
                    ? 'minmax(4rem, auto)'
                    : 'minmax(15rem, auto)'
                )
                .join(' ')}`,
            }}
          >
            <div className={styles.mealLaneLabels}>
              <div className={styles.mealLaneLabelSpacer}>
                {t('calendar.meal')}
              </div>
              {mealTimes.map((mealTime) => {
                const isExpanded = !collapsedMealTimes.has(mealTime);
                const mealHour = mealHours.get(mealTime);
                return (
                  <div className={styles.mealLaneLabel} key={mealTime}>
                    <button
                      aria-expanded={isExpanded}
                      aria-label={t(
                        isExpanded
                          ? 'calendar.collapseLane'
                          : 'calendar.expandLane',
                        { mealTime: t(`mealTimes.${mealTime}`), hour: mealHour }
                      )}
                      type="button"
                      onClick={() =>
                        setCollapsedMealTimes((current) => {
                          const next = new Set(current);
                          if (isExpanded) {
                            next.add(mealTime);
                          } else {
                            next.delete(mealTime);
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
                        <strong>{t(`mealTimes.${mealTime}`)}</strong>{' '}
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
                    <h2>
                      <time dateTime={date}>
                        {formatters.formatDate(day, dayFormat)}
                      </time>
                    </h2>
                    <span className="wm-badge">
                      {mealEntryCountsByDate.get(date) ?? 0}
                    </span>
                  </div>

                  {mealTimes.map((mealTime) => {
                    const laneKey = `${date}:${mealTime}`;
                    const laneEntries = mealEntriesByLane.get(laneKey) ?? [];
                    const laneReminders = remindersByLane.get(laneKey) ?? [];
                    const lanePreparationReminders =
                      preparationRemindersByLane.get(laneKey) ?? [];
                    const isExpanded = !collapsedMealTimes.has(mealTime);
                    return (
                      <section
                        aria-label={t('calendar.laneLabel', {
                          mealTime: t(`mealTimes.${mealTime}`),
                          date: formatters.formatDate(day, dayFormat),
                        })}
                        className={`${styles.mealLane} ${
                          isExpanded ? '' : styles.mealLaneCollapsed
                        }`}
                        key={mealTime}
                        onDragEnter={(event) => {
                          setCollapsedMealTimes((current) => {
                            const next = new Set(current);
                            next.delete(mealTime);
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
                                  mealTime
                                );
                              } else {
                                setError(t('errors.leftoverNotFound'));
                              }
                              return;
                            }
                            void addItemToPlan(
                              itemType,
                              itemId,
                              date,
                              mealTime,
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
                                  mealTime,
                                  candidate
                                );
                              } else {
                                setError(t('errors.leftoverNotFound'));
                              }
                              return;
                            }
                            void scheduleCandidate(candidateId, date, mealTime);
                            return;
                          }
                          const entryId =
                            transferredId || draggingEntryId.current;
                          if (entryId) {
                            void moveEntry(entryId, date, mealTime);
                          }
                        }}
                      >
                        <div className={styles.mealLaneHeading}>
                          <span className={styles.mealLaneName}>
                            <strong>{t(`mealTimes.${mealTime}`)}</strong>{' '}
                            <small>{mealHours.get(mealTime)}</small>
                          </span>
                          <span className="wm-badge">{laneEntries.length}</span>
                        </div>
                        {isExpanded ? (
                          <>
                            {laneReminders.length ? (
                              <ul
                                aria-label={t('calendar.defrostReminders', {
                                  mealTime: t(`mealTimes.${mealTime}`),
                                })}
                                className={styles.defrostReminders}
                              >
                                {laneReminders.map((reminder) => (
                                  <li
                                    key={`${reminder.entryId}-${reminder.date}`}
                                  >
                                    <Snowflake aria-hidden="true" size={16} />
                                    <div>
                                      <strong>
                                        <Trans
                                          components={{
                                            item: (
                                              <span dir="auto" translate="no" />
                                            ),
                                          }}
                                          i18nKey="calendar.defrostReminder"
                                          t={t}
                                          values={{
                                            item: reminder.itemTitle,
                                            mealTime: t(
                                              `mealTimes.${reminder.plannedMealTime}`
                                            ),
                                          }}
                                        />
                                      </strong>
                                      <span>
                                        {t('calendar.defrostStartBy', {
                                          time: formatters.formatDate(
                                            reminder.startAt,
                                            defrostByFormat
                                          ),
                                          duration: formatDuration(
                                            t,
                                            reminder.durationMinutes
                                          ),
                                        })}
                                      </span>
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                            {lanePreparationReminders.length ? (
                              <ul
                                aria-label={t('calendar.preparationReminders', {
                                  mealTime: t(`mealTimes.${mealTime}`),
                                })}
                                className={`${styles.defrostReminders} ${styles.preparationReminders}`}
                              >
                                {lanePreparationReminders.map((reminder) => (
                                  <li
                                    key={`${reminder.entryId}-${reminder.date}`}
                                  >
                                    <Clock3 aria-hidden="true" size={16} />
                                    <div>
                                      <strong>
                                        <Trans
                                          components={{
                                            item: (
                                              <span dir="auto" translate="no" />
                                            ),
                                          }}
                                          i18nKey="calendar.preparationReminder"
                                          t={t}
                                          values={{
                                            item: reminder.recipeTitle,
                                            mealTime: t(
                                              `mealTimes.${reminder.plannedMealTime}`
                                            ),
                                          }}
                                        />
                                      </strong>
                                      <span>
                                        {t('calendar.preparationStartBy', {
                                          time: formatters.formatDate(
                                            reminder.startAt,
                                            defrostByFormat
                                          ),
                                          prep: formatDuration(
                                            t,
                                            reminder.prepTimeMinutes
                                          ),
                                          cook: formatDuration(
                                            t,
                                            reminder.cookTimeMinutes
                                          ),
                                        })}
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
                                  const entryName = item
                                    ? 'title' in item
                                      ? item.title
                                      : item.name
                                    : t('deletedItemLower');
                                  const entryLabelValues = {
                                    name: entryName,
                                    mealTime: t(`mealTimes.${mealTime}`),
                                    date: formatters.formatDate(day, dayFormat),
                                  };
                                  return (
                                    <li
                                      draggable
                                      key={entry.id}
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
                                          {t(`itemTypes.${entry.itemType}`)}
                                        </span>
                                        {item ? (
                                          <Link
                                            draggable={false}
                                            to={path}
                                            dir="auto"
                                            translate="no"
                                          >
                                            {'title' in item
                                              ? item.title
                                              : item.name}
                                          </Link>
                                        ) : (
                                          <span>{t('deletedItem')}</span>
                                        )}
                                        {entry.itemType === 'leftover' &&
                                        leftover ? (
                                          <span
                                            className={styles.mealPortion}
                                            dir={
                                              isEnteredUnit(leftover.unit)
                                                ? 'auto'
                                                : undefined
                                            }
                                            translate={
                                              isEnteredUnit(leftover.unit)
                                                ? 'no'
                                                : undefined
                                            }
                                          >
                                            {amountText(
                                              t,
                                              entry.portionQuantity,
                                              leftover.unit
                                            )}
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
                                                {t('calendar.readyToCook')}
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
                                                recipe?.title ??
                                                t('recipeFallback')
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
                                      <div
                                        className={styles.plannedMealActions}
                                      >
                                        <button
                                          aria-label={t(
                                            'calendar.moveEntry',
                                            entryLabelValues
                                          )}
                                          className="btn btn-sm btn-secondary-neutral"
                                          data-meal-focus={`entry:${entry.id}`}
                                          type="button"
                                          onClick={() =>
                                            openMoveDialog({
                                              kind: 'entry',
                                              id: entry.id,
                                              name: entryName,
                                              date: entry.date,
                                              mealTime: entry.mealTime,
                                            })
                                          }
                                        >
                                          <ArrowLeftRight
                                            aria-hidden="true"
                                            size={15}
                                          />
                                        </button>
                                        <button
                                          aria-label={t(
                                            'calendar.removeEntry',
                                            entryLabelValues
                                          )}
                                          className="btn btn-sm btn-secondary-neutral"
                                          type="button"
                                          onClick={() =>
                                            void removeEntry(entry.id)
                                          }
                                        >
                                          <Trash2
                                            aria-hidden="true"
                                            size={15}
                                          />
                                        </button>
                                      </div>
                                    </li>
                                  );
                                })}
                              </ul>
                            ) : (
                              <p className={styles.mealDayEmpty}>
                                {t(`calendar.emptyLane.${mealTime}`)}
                              </p>
                            )}
                            <button
                              className={`btn btn-sm btn-secondary-neutral ${styles.addMealButton}`}
                              data-meal-focus={`lane:${laneKey}`}
                              type="button"
                              onClick={() => {
                                setChooserQuery('');
                                setError('');
                                setAddTarget({ date, mealTime });
                              }}
                            >
                              <Plus aria-hidden="true" size={16} />
                              {t('add')}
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
                <h2
                  data-meal-focus="candidates"
                  id="meal-plan-candidates-title"
                  tabIndex={-1}
                >
                  {t('candidates.title')}
                </h2>
                <p>{t('candidates.description')}</p>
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
                    : t('deletedItem');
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
                          {t(`itemTypes.${candidate.itemType}`)}
                        </span>
                        {item ? (
                          <Link
                            draggable={false}
                            to={path}
                            dir="auto"
                            translate="no"
                          >
                            {title}
                          </Link>
                        ) : (
                          <span>{title}</span>
                        )}
                        {candidate.itemType === 'leftover' &&
                        candidate.portionQuantity !== null &&
                        leftover ? (
                          <span
                            className={styles.mealPortion}
                            dir={
                              isEnteredUnit(leftover.unit) ? 'auto' : undefined
                            }
                            translate={
                              isEnteredUnit(leftover.unit) ? 'no' : undefined
                            }
                          >
                            {amountText(
                              t,
                              candidate.portionQuantity,
                              leftover.unit
                            )}
                          </span>
                        ) : null}
                        {fullyAllocated ? (
                          <span className={styles.fullyAllocatedBadge}>
                            {t('candidates.fullyAllocated')}
                          </span>
                        ) : null}
                        <FoodTimingGuidance
                          ingredientsById={ingredientsById}
                          leftover={leftover}
                          recipe={recipe}
                        />
                      </div>
                      <div className={styles.candidateActions}>
                        <button
                          aria-label={t(
                            `candidates.plan.${candidate.itemType}`,
                            {
                              name: title,
                            }
                          )}
                          className="btn btn-sm btn-secondary-neutral"
                          type="button"
                          onClick={() =>
                            openMoveDialog({
                              kind: 'candidate',
                              candidate,
                              name: title,
                            })
                          }
                        >
                          <CalendarPlus aria-hidden="true" size={15} />
                        </button>
                        {fullyAllocated && leftover ? (
                          <button
                            aria-label={t('candidates.editAllocations', {
                              name: leftover.name,
                            })}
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
                          aria-label={t('candidates.remove', { name: title })}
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
                {t('candidates.empty')}
              </p>
            )}
          </section>
        </div>

        <aside className={`wm-card ${styles.shoppingList}`}>
          <div
            aria-label={t('sidebar.label')}
            className={styles.sidebarTabs}
            role="tablist"
          >
            <button
              aria-controls={
                sidebarTab === 'ideas' ? 'meal-plan-ideas-panel' : undefined
              }
              aria-selected={sidebarTab === 'ideas'}
              className="btn btn-sm btn-secondary-neutral"
              id="meal-plan-ideas-tab"
              role="tab"
              tabIndex={sidebarTab === 'ideas' ? 0 : -1}
              type="button"
              onClick={() => setSidebarTab('ideas')}
              onKeyDown={(event) => handleSidebarTabKeyDown(event, 0)}
            >
              <span>{t('sidebar.mealIdeas')}</span>
              <span
                aria-label={t('sidebar.mealIdeaCount', {
                  count: mealIdeaCount,
                })}
                className="wm-badge"
              >
                {mealIdeaCount}
              </span>
            </button>
            <button
              aria-controls={
                sidebarTab === 'shopping'
                  ? 'meal-plan-shopping-panel'
                  : undefined
              }
              aria-selected={sidebarTab === 'shopping'}
              className="btn btn-sm btn-secondary-neutral"
              id="meal-plan-shopping-tab"
              role="tab"
              tabIndex={sidebarTab === 'shopping' ? 0 : -1}
              type="button"
              onClick={() => setSidebarTab('shopping')}
              onKeyDown={(event) => handleSidebarTabKeyDown(event, 1)}
            >
              <span>{t('sidebar.shoppingList')}</span>
              <span
                aria-label={t('sidebar.shoppingItemCount', {
                  count: shoppingList.length,
                })}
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
                  <h2>{t('ideas.title')}</h2>
                  <p>{t('ideas.description')}</p>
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
                                ? t('ideas.plannedForUse')
                                : undefined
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
                              dir="auto"
                              translate="no"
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
                            {'fullyAllocated' in item && item.fullyAllocated ? (
                              'leftover' in item ? (
                                <button
                                  className="btn btn-sm btn-secondary-neutral"
                                  type="button"
                                  onClick={() =>
                                    setAllocationEditorLeftover(item.leftover)
                                  }
                                >
                                  {t('ideas.editAllocations')}
                                </button>
                              ) : null
                            ) : (
                              <button
                                aria-label={t(
                                  `ideas.addToCandidates.${item.itemType}`,
                                  { name: item.title }
                                )}
                                className={`btn btn-sm btn-secondary-neutral ${styles.mealIdeaAction}`}
                                type="button"
                                onClick={() =>
                                  void addCandidate(item.itemType, item.id)
                                }
                              >
                                <ListPlus aria-hidden="true" size={15} />
                              </button>
                            )}
                          </article>
                        ))}
                        {section.items.length === 0 ? (
                          <p>{t('ideas.empty')}</p>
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
        <ModalDialog
          labelledBy="allocation-editor-title"
          onClose={() => setAllocationEditorLeftover(null)}
        >
          <section
            className={`${styles.modal} ${styles.leftoverPortionModal} wm-card`}
          >
            <div className={styles.modalHeader}>
              <div>
                <p>{t('allocations.heading')}</p>
                <h2 id="allocation-editor-title">
                  <Trans
                    components={{ name: <span dir="auto" translate="no" /> }}
                    i18nKey="allocations.title"
                    t={t}
                    values={{ name: allocationEditorLeftover.name }}
                  />
                </h2>
              </div>
              <button
                autoFocus
                aria-label={t('allocations.close')}
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                onClick={() => setAllocationEditorLeftover(null)}
              >
                <X aria-hidden="true" size={16} />
                {t('close')}
              </button>
            </div>
            <p>
              <Trans
                components={{
                  unit: unitElement(allocationEditorLeftover.unit),
                }}
                i18nKey="allocations.allocated"
                t={t}
                values={{
                  allocated: allocatedLeftoverQuantity(
                    allocationEditorLeftover.id
                  ),
                  total: allocationEditorLeftover.quantity,
                  unit: unitText(t, allocationEditorLeftover.unit),
                }}
              />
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
                        {t('allocations.scheduled', {
                          date: formatters.formatDate(
                            dateFromKey(entry.date),
                            dayFormat
                          ),
                          mealTime: t(`mealTimes.${entry.mealTime}`),
                        })}
                      </span>
                      <strong
                        dir={
                          isEnteredUnit(allocationEditorLeftover.unit)
                            ? 'auto'
                            : undefined
                        }
                        translate={
                          isEnteredUnit(allocationEditorLeftover.unit)
                            ? 'no'
                            : undefined
                        }
                      >
                        {amountText(
                          t,
                          entry.portionQuantity,
                          allocationEditorLeftover.unit
                        )}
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
                    <span>{t('allocations.candidate')}</span>
                    <strong
                      dir={
                        isEnteredUnit(allocationEditorLeftover.unit)
                          ? 'auto'
                          : undefined
                      }
                      translate={
                        isEnteredUnit(allocationEditorLeftover.unit)
                          ? 'no'
                          : undefined
                      }
                    >
                      {amountText(
                        t,
                        candidate.itemType === 'leftover'
                          ? (candidate.portionQuantity ?? 0)
                          : 0,
                        allocationEditorLeftover.unit
                      )}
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
                {t('cancel')}
              </button>
              <button
                className="btn btn-sm btn-primary-neutral"
                type="button"
                onClick={() =>
                  void resetLeftoverAllocations(allocationEditorLeftover.id)
                }
              >
                {t('allocations.reset')}
              </button>
            </div>
          </section>
        </ModalDialog>
      ) : null}
      {leftoverPortionTarget ? (
        <ModalDialog
          labelledBy="leftover-portions-title"
          onClose={() => setLeftoverPortionTarget(null)}
        >
          <section
            className={`${styles.modal} ${styles.leftoverPortionModal} wm-card`}
          >
            <div className={styles.modalHeader}>
              <div>
                <p>{t('portions.heading')}</p>
                <h2 id="leftover-portions-title" dir="auto" translate="no">
                  {leftoverPortionTarget.leftover.name}
                </h2>
              </div>
              <button
                aria-label={t('portions.close')}
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                onClick={() => setLeftoverPortionTarget(null)}
              >
                <X aria-hidden="true" size={16} />
                {t('close')}
              </button>
            </div>
            <p>
              <Trans
                components={{ unit: unitElement(portionUnit) }}
                i18nKey="portions.instructions"
                t={t}
                values={{
                  unit: unitText(t, portionUnit),
                  mealTime: t(`mealTimes.${leftoverPortionTarget.mealTime}`),
                  date: formatters.formatDate(
                    dateFromKey(leftoverPortionTarget.date),
                    dayFormat
                  ),
                }}
              />
            </p>
            <form
              className={styles.leftoverPortionForm}
              onSubmit={(event) => {
                event.preventDefault();
                void confirmLeftoverPortions();
              }}
            >
              <fieldset className={styles.leftoverAllocationMode}>
                <legend>{t('portions.allocateBy')}</legend>
                <div>
                  <button
                    aria-pressed={leftoverAllocationMode === 'percentage'}
                    className="btn btn-sm btn-secondary-neutral"
                    disabled={!portionContainerCapacity}
                    type="button"
                    onClick={() => setLeftoverAllocationMode('percentage')}
                  >
                    {t('portions.containerPercentageMode')}
                  </button>
                  <button
                    aria-pressed={leftoverAllocationMode === 'portions'}
                    className="btn btn-sm btn-secondary-neutral"
                    type="button"
                    onClick={() => setLeftoverAllocationMode('portions')}
                  >
                    {t('portions.portionsMode')}
                  </button>
                </div>
              </fieldset>
              {leftoverAllocationMode === 'percentage' &&
              portionContainerCapacity ? (
                <label className={styles.leftoverAllocationSlider}>
                  <span>
                    {t('portions.containerPercentage')}
                    <output>
                      {formatters.formatNumber(
                        selectedContainerPercentage / 100,
                        allocationPercentageFormat
                      )}
                    </output>
                  </span>
                  <input
                    aria-label={t('portions.containerPercentage')}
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
                    <span>
                      <Trans
                        components={{ unit: unitElement(portionUnit) }}
                        i18nKey="portions.unitToUse"
                        t={t}
                        values={{ unit: unitText(t, portionUnit) }}
                      />
                    </span>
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
                      {t('portions.portionSlider')}
                      <output {...portionUnitAttributes}>
                        {amountText(
                          t,
                          formatters.formatNumber(
                            selectedPortionQuantity,
                            allocationAmountFormat
                          ),
                          portionUnit
                        )}
                      </output>
                    </span>
                    <input
                      aria-label={t('portions.portionSliderLabel')}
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
                <strong {...portionUnitAttributes}>
                  {amountText(
                    t,
                    formatters.formatNumber(
                      selectedPortionQuantity,
                      allocationAmountFormat
                    ),
                    portionUnit
                  )}
                </strong>
                {portionContainerCapacity ? (
                  <span>
                    <Trans
                      components={{
                        container: <span dir="auto" translate="no" />,
                        unit: unitElement(portionContainerCapacity.unit),
                      }}
                      i18nKey="portions.containerEquivalent"
                      t={t}
                      values={{
                        percentage: formatters.formatNumber(
                          selectedContainerPercentage / 100,
                          allocationPercentageFormat
                        ),
                        container: portionContainerCapacity.name,
                        amount: formatters.formatNumber(
                          selectedContainerAmount,
                          allocationAmountFormat
                        ),
                        unit: unitText(t, portionContainerCapacity.unit),
                        capacity: formatters.formatNumber(
                          portionContainerCapacity.amount,
                          allocationAmountFormat
                        ),
                      }}
                    />
                  </span>
                ) : (
                  <span>{t('portions.containerUnavailable')}</span>
                )}
              </div>
              <p>
                <Trans
                  components={{ unit: unitElement(portionUnit) }}
                  i18nKey="portions.available"
                  t={t}
                  values={{
                    maximum: leftoverPortionTarget.maximumQuantity,
                    unit: unitText(t, portionUnit),
                  }}
                />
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
                  {t('cancel')}
                </button>
                <button
                  className="btn btn-sm btn-primary-neutral"
                  disabled={leftoverPortionTarget.maximumQuantity <= 0}
                  type="submit"
                >
                  {t('portions.addToMealPlan')}
                </button>
              </div>
            </form>
          </section>
        </ModalDialog>
      ) : null}
      {addTarget ? (
        <ModalDialog
          labelledBy="add-meal-title"
          onClose={() => setAddTarget(null)}
        >
          <section
            className={`${styles.modal} ${styles.mealChooserModal} wm-card`}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 id="add-meal-title">
                  {t('chooser.title', {
                    mealTime: t(`mealTimes.${addTarget.mealTime}`),
                  })}
                </h2>
                <p>
                  {formatters.formatDate(
                    dateFromKey(addTarget.date),
                    dayFormat
                  )}
                </p>
              </div>
              <button
                aria-label={t('chooser.close')}
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                onClick={() => setAddTarget(null)}
              >
                {t('close')}
              </button>
            </div>
            <label className={styles.mealChooserSearch}>
              <span className="sr-only">{t('chooser.searchLabel')}</span>
              <Search aria-hidden="true" size={18} />
              <input
                dir="auto"
                autoFocus
                placeholder={t('chooser.searchPlaceholder')}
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
                  <span>{t('chooser.leftovers')}</span>
                  <span className="wm-badge">{filteredLeftovers.length}</span>
                </summary>
                {openChooserSections.leftovers ? (
                  <div className={styles.mealChooserList}>
                    {filteredLeftovers.map((leftover) => (
                      <article key={leftover.id}>
                        <div>
                          <h3 dir="auto" translate="no">
                            {leftover.name}
                          </h3>
                          <p>
                            <Trans
                              components={{ unit: unitElement(leftover.unit) }}
                              i18nKey="ideas.leftoverRemaining"
                              t={t}
                              values={{
                                remaining: remainingLeftoverQuantity(leftover),
                                total: leftover.quantity,
                                unit: unitText(t, leftover.unit),
                                storage: t(`storage.${leftover.storage}`),
                              }}
                            />
                          </p>
                          <FoodTimingGuidance
                            date={addTarget.date}
                            ingredientsById={ingredientsById}
                            leftover={leftover}
                            mealTime={addTarget.mealTime}
                          />
                        </div>
                        <button
                          aria-label={t('chooser.addItem', {
                            name: leftover.name,
                          })}
                          className="btn btn-sm btn-primary-neutral"
                          disabled={remainingLeftoverQuantity(leftover) <= 0}
                          type="button"
                          onClick={() => void addEntry('leftover', leftover.id)}
                        >
                          <Plus aria-hidden="true" size={16} />
                          {t('add')}
                        </button>
                      </article>
                    ))}
                    {filteredLeftovers.length === 0 ? (
                      <p className={styles.mealChooserEmpty}>
                        {t('chooser.noLeftovers')}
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
                  <span>{t('chooser.readyRecipes')}</span>
                  <span className="wm-badge">
                    {filteredReadyRecipes.length}
                  </span>
                </summary>
                <div className={styles.mealChooserList}>
                  {filteredReadyRecipes.map((recipe) => (
                    <article key={recipe.id}>
                      <div>
                        <h3 dir="auto" translate="no">
                          {recipe.title}
                        </h3>
                        <p>{recipeSummary(t, presetText, recipe)}</p>
                        <FoodTimingGuidance
                          date={addTarget.date}
                          ingredientsById={ingredientsById}
                          mealTime={addTarget.mealTime}
                          recipe={recipe}
                        />
                      </div>
                      <button
                        aria-label={t('chooser.addItem', {
                          name: recipe.title,
                        })}
                        className="btn btn-sm btn-primary-neutral"
                        type="button"
                        onClick={() => void addEntry('recipe', recipe.id)}
                      >
                        <Plus aria-hidden="true" size={16} />
                        {t('add')}
                      </button>
                    </article>
                  ))}
                  {filteredReadyRecipes.length === 0 ? (
                    <p className={styles.mealChooserEmpty}>
                      {t('chooser.noReadyRecipes')}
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
                  <span>{t('chooser.recipeLibrary')}</span>
                  <span className="wm-badge">
                    {filteredLibraryRecipes.length}
                  </span>
                </summary>
                <div className={styles.mealChooserList}>
                  {filteredLibraryRecipes.map((recipe) => (
                    <article key={recipe.id}>
                      <div>
                        <h3 dir="auto" translate="no">
                          {recipe.title}
                        </h3>
                        <p>{recipeSummary(t, presetText, recipe)}</p>
                        <FoodTimingGuidance
                          date={addTarget.date}
                          ingredientsById={ingredientsById}
                          mealTime={addTarget.mealTime}
                          recipe={recipe}
                        />
                      </div>
                      <button
                        aria-label={t('chooser.addItem', {
                          name: recipe.title,
                        })}
                        className="btn btn-sm btn-primary-neutral"
                        type="button"
                        onClick={() => void addEntry('recipe', recipe.id)}
                      >
                        <Plus aria-hidden="true" size={16} />
                        {t('add')}
                      </button>
                    </article>
                  ))}
                  {filteredLibraryRecipes.length === 0 ? (
                    <p className={styles.mealChooserEmpty}>
                      {t('chooser.noLibraryRecipes')}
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
                  <span>{t('chooser.shoppingIngredients')}</span>
                  <span className="wm-badge">
                    {filteredShoppingIngredients.length}
                  </span>
                </summary>
                {openChooserSections.ingredients ? (
                  <div className={styles.mealChooserList}>
                    {filteredShoppingIngredients.map((ingredient) => (
                      <article key={ingredient.id}>
                        <div>
                          <h3 dir="auto" translate="no">
                            {ingredient.name}
                          </h3>
                          <p>
                            <PresetText value={ingredient.category} /> ·{' '}
                            <PresetText value={ingredient.location} />
                          </p>
                        </div>
                        <button
                          aria-label={t('chooser.addItem', {
                            name: ingredient.name,
                          })}
                          className="btn btn-sm btn-primary-neutral"
                          type="button"
                          onClick={() =>
                            void addEntry('ingredient', ingredient.id)
                          }
                        >
                          <Plus aria-hidden="true" size={16} />
                          {t('add')}
                        </button>
                      </article>
                    ))}
                    {filteredShoppingIngredients.length === 0 ? (
                      <p className={styles.mealChooserEmpty}>
                        {t('chooser.noIngredients')}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </details>
            </div>
          </section>
        </ModalDialog>
      ) : null}
      <dialog
        aria-labelledby="meal-move-title"
        className={styles.mealMoveModal}
        ref={moveDialog}
        onClose={(event) => {
          // A close event queued before the dialog reopened mustn't clear the
          // new target.
          if (!event.currentTarget.open) {
            setMoveTarget(null);
          }
        }}
      >
        {moveTarget ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void submitMove();
            }}
          >
            <div>
              <h2 id="meal-move-title">
                <Trans
                  components={{ name: <span dir="auto" translate="no" /> }}
                  i18nKey={
                    moveTarget.kind === 'entry'
                      ? 'moveDialog.moveTitle'
                      : 'moveDialog.planTitle'
                  }
                  t={t}
                  values={{ name: moveTarget.name }}
                />
              </h2>
              <p>
                {moveTarget.kind === 'entry'
                  ? t('moveDialog.current', {
                      mealTime: t(`mealTimes.${moveTarget.mealTime}`),
                      date: formatters.formatDate(
                        dateFromKey(moveTarget.date),
                        dayFormat
                      ),
                    })
                  : t('moveDialog.choose')}
              </p>
            </div>
            <div className={styles.mealMoveFields}>
              <label>
                {t('moveDialog.day')}
                <select
                  autoFocus
                  value={moveDate}
                  onChange={(event) => setMoveDate(event.currentTarget.value)}
                >
                  {days.map((day) => (
                    <option key={dateKey(day)} value={dateKey(day)}>
                      {formatters.formatDate(day, dayFormat)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t('moveDialog.mealTime')}
                <select
                  value={moveMealTime}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    setMoveMealTime(
                      mealTimes.find((mealTime) => mealTime === value) ??
                        'breakfast'
                    );
                  }}
                >
                  {mealTimes.map((mealTime) => (
                    <option key={mealTime} value={mealTime}>
                      {t(`mealTimes.${mealTime}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {error ? (
              <p className={styles.error} ref={revealDialogError} role="alert">
                {error}
              </p>
            ) : null}
            <div className={styles.mealMoveActions}>
              <button
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                onClick={() => moveDialog.current?.close()}
              >
                {t('cancel')}
              </button>
              {moveTarget.kind === 'entry' ? (
                <button
                  className="btn btn-sm btn-secondary-neutral"
                  type="button"
                  onClick={() => void moveTargetToCandidates()}
                >
                  {t('moveDialog.toCandidates')}
                </button>
              ) : null}
              <button className="btn btn-sm btn-primary-neutral" type="submit">
                {t(
                  moveTarget.kind === 'entry'
                    ? 'moveDialog.move'
                    : 'moveDialog.plan'
                )}
              </button>
            </div>
          </form>
        ) : null}
      </dialog>
    </>
  );
}
