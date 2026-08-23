import {
  CookingTool,
  Ingredient,
  Leftover,
  MealPlanEntry,
  Recipe,
  buildMealPlanShoppingList,
  evaluateRecipe,
} from '@inventory/domain';
import { PageHeader } from '@inventory/ui';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import styles from './feature-recipes.module.css';

interface MealPlanPageProps {
  entries: MealPlanEntry[];
  ingredients: Ingredient[];
  leftovers: Leftover[];
  recipes: Recipe[];
  tools: CookingTool[];
  onAdd: (
    date: string,
    itemType: MealPlanEntry['itemType'],
    itemId: string
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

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

function startOfWeek(date: Date): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = result.getDay();
  result.setDate(result.getDate() - (day === 0 ? 6 : day - 1));
  return result;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dateFromKey(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function shoppingQuantity(quantity: number | null, unit: string | null): string {
  return quantity === null ? 'Needed' : `${quantity} ${unit}`;
}

function errorMessage(caught: unknown): string {
  return caught instanceof Error
    ? caught.message
    : 'The meal plan could not be updated.';
}

export function MealPlanPage({
  entries,
  ingredients,
  leftovers,
  recipes,
  tools,
  onAdd,
  onDelete,
}: MealPlanPageProps) {
  const [searchParams] = useSearchParams();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [selections, setSelections] = useState<Record<string, string>>(() => {
    const recipeId = searchParams.get('recipe');
    const ingredientId = searchParams.get('ingredient');
    const selection = recipeId
      ? `recipe:${recipeId}`
      : ingredientId
      ? `ingredient:${ingredientId}`
      : '';
    return selection ? { [dateKey(new Date())]: selection } : {};
  });
  const [error, setError] = useState('');
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)),
    [weekStart]
  );
  const visibleDateKeys = new Set(days.map(dateKey));
  const visibleEntries = entries.filter((entry) =>
    visibleDateKeys.has(entry.date)
  );
  const visibleMealEntries = visibleEntries.filter(
    (entry) => entry.itemType !== 'ingredient'
  );
  const shoppingList = buildMealPlanShoppingList(
    visibleEntries,
    recipes,
    ingredients
  );
  const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const ingredientsById = new Map(
    ingredients.map((ingredient) => [ingredient.id, ingredient])
  );
  const toolsById = new Map(tools.map((tool) => [tool.id, tool]));
  const leftoversById = new Map(
    leftovers.map((leftover) => [leftover.id, leftover])
  );
  const sharedShoppingItems = shoppingList.filter(
    (item) => item.neededBy.length > 1
  );
  const dishShoppingGroups = visibleEntries.flatMap((entry) => {
    if (entry.itemType !== 'recipe') {
      return [];
    }
    const recipe = recipesById.get(entry.itemId);
    if (!recipe) {
      return [];
    }
    const items = shoppingList.filter(
      (item) =>
        item.neededBy.length === 1 &&
        item.neededBy[0].mealPlanEntryId === entry.id
    );
    return items.length ? [{ entry, recipe, items }] : [];
  });
  const addedIngredientGroups = visibleEntries.flatMap((entry) => {
    if (entry.itemType !== 'ingredient') {
      return [];
    }
    const item = shoppingList.find(
      (candidate) =>
        candidate.neededBy.length === 1 &&
        candidate.neededBy[0].mealPlanEntryId === entry.id
    );
    return item ? [{ entry, item }] : [];
  });

  async function addEntry(event: FormEvent<HTMLFormElement>, date: string) {
    event.preventDefault();
    const selection = selections[date];
    if (!selection) {
      setError('Choose a recipe, leftover, or shopping ingredient before adding it.');
      return;
    }

    const separator = selection.indexOf(':');
    const itemType = selection.slice(0, separator);
    const itemId = selection.slice(separator + 1);
    if (
      itemType !== 'recipe' &&
      itemType !== 'leftover' &&
      itemType !== 'ingredient'
    ) {
      setError('Choose a valid recipe, leftover, or ingredient.');
      return;
    }

    try {
      await onAdd(date, itemType, itemId);
      setSelections((current) => ({ ...current, [date]: '' }));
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

  return (
    <>
      <PageHeader
        eyebrow="Plan ahead"
        title="Meal plan"
        description="Schedule recipes and leftovers for the week, then use the shopping list to fill the gaps."
      />

      <div className={styles.mealPlanToolbar}>
        <div className={styles.weekControls}>
          <button
            aria-label="Previous week"
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            onClick={() => setWeekStart((current) => addDays(current, -7))}
          >
            <ChevronLeft aria-hidden="true" size={16} />
          </button>
          <button
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            onClick={() => setWeekStart(startOfWeek(new Date()))}
          >
            Today
          </button>
          <button
            aria-label="Next week"
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            onClick={() => setWeekStart((current) => addDays(current, 7))}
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

      <div className={styles.mealPlanLayout}>
        <section aria-label="Seven day meal calendar" className={styles.mealCalendar}>
          {days.map((day) => {
            const date = dateKey(day);
            const dayEntries = visibleMealEntries.filter(
              (entry) => entry.date === date
            );
            return (
              <article className={`wm-card ${styles.mealDay}`} key={date}>
                <div className={styles.mealDayHeading}>
                  <div>
                    <h2>{dayFormatter.format(day)}</h2>
                    <time dateTime={date}>{date}</time>
                  </div>
                  <span className="wm-badge">{dayEntries.length}</span>
                </div>

                {dayEntries.length ? (
                  <ul className={styles.plannedMeals}>
                    {dayEntries.map((entry) => {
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
                        ? evaluateRecipe(recipe, ingredients, tools)
                        : undefined;
                      const missingIngredients =
                        match?.missingIngredientIds.map(
                          (id) => ingredientsById.get(id)?.name ?? 'Deleted ingredient'
                        ) ?? [];
                      const missingTools =
                        match?.missingToolIds.map(
                          (id) => toolsById.get(id)?.name ?? 'Deleted tool'
                        ) ?? [];
                      const path =
                        entry.itemType === 'recipe'
                          ? `/recipes/${encodeURIComponent(entry.itemId)}`
                          : `/leftovers/${encodeURIComponent(entry.itemId)}`;
                      return (
                        <li key={entry.id}>
                          <div>
                            <span className={styles.mealType}>
                              {entry.itemType}
                            </span>
                            {item ? (
                              <Link to={path}>
                                {'title' in item ? item.title : item.name}
                              </Link>
                            ) : (
                              <span>Deleted item</span>
                            )}
                            {match ? (
                              <div className={styles.mealReadiness}>
                                <span
                                  className={`${styles.mealReadinessStatus} ${
                                    match.cookable
                                      ? styles.mealReady
                                      : styles.mealBlocked
                                  }`}
                                >
                                  {match.cookable ? (
                                    <CheckCircle2 aria-hidden="true" size={14} />
                                  ) : (
                                    <AlertCircle aria-hidden="true" size={14} />
                                  )}
                                  {match.cookable
                                    ? 'Ready to cook'
                                    : 'Needs supplies'}
                                </span>
                                {missingIngredients.length ? (
                                  <p>
                                    <strong>Missing ingredients:</strong>{' '}
                                    {missingIngredients.join(', ')}
                                  </p>
                                ) : null}
                                {missingTools.length ? (
                                  <p>
                                    <strong>Missing tools:</strong>{' '}
                                    {missingTools.join(', ')}
                                  </p>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                          <button
                            aria-label={`Remove ${
                              item
                                ? 'title' in item
                                  ? item.title
                                  : item.name
                                : 'deleted item'
                            } from ${dayFormatter.format(day)}`}
                            className="btn btn-sm btn-secondary-neutral"
                            type="button"
                            onClick={() => void removeEntry(entry.id)}
                          >
                            <Trash2 aria-hidden="true" size={15} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className={styles.mealDayEmpty}>No meals planned.</p>
                )}

                <form
                  className={styles.addMealForm}
                  onSubmit={(event) => void addEntry(event, date)}
                >
                  <label htmlFor={`meal-choice-${date}`}>
                    Add a meal
                    <select
                      id={`meal-choice-${date}`}
                      value={selections[date] ?? ''}
                      onChange={(event) => {
                        const selection = event.currentTarget.value;
                        setSelections((current) => ({
                          ...current,
                          [date]: selection,
                        }));
                      }}
                    >
                      <option value="">Choose a recipe, leftover, or ingredient</option>
                      <optgroup label="Recipes">
                        {recipes.map((recipe) => (
                          <option key={recipe.id} value={`recipe:${recipe.id}`}>
                            {recipe.title}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Leftovers">
                        {leftovers.map((leftover) => (
                          <option
                            key={leftover.id}
                            value={`leftover:${leftover.id}`}
                          >
                            {leftover.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Shopping ingredients">
                        {ingredients.map((ingredient) => (
                          <option
                            key={ingredient.id}
                            value={`ingredient:${ingredient.id}`}
                          >
                            {ingredient.name}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </label>
                  <button className="btn btn-sm btn-primary-neutral" type="submit">
                    <Plus aria-hidden="true" size={16} /> Add
                  </button>
                </form>
              </article>
            );
          })}
        </section>

        <aside className={`wm-card ${styles.shoppingList}`}>
          <div className={styles.shoppingListHeading}>
            <ShoppingCart aria-hidden="true" size={22} />
            <div>
              <h2>Shopping list</h2>
              <p>Missing recipe supplies and ingredients added for this week.</p>
            </div>
          </div>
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
                          <span className={styles.shoppingItemName}>{item.name}</span>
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
                    <h3 id={`shopping-ingredient-${entry.id}`}>
                      Added ingredient
                    </h3>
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
                      <strong>Needed</strong>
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
                        <strong>{shoppingQuantity(item.quantity, item.unit)}</strong>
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
        </aside>
      </div>
    </>
  );
}
