import {
  Ingredient,
  Leftover,
  MealPlanEntry,
  Recipe,
  buildMealPlanShoppingList,
} from '@inventory/domain';
import { PageHeader } from '@inventory/ui';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './feature-recipes.module.css';

interface MealPlanPageProps {
  entries: MealPlanEntry[];
  ingredients: Ingredient[];
  leftovers: Leftover[];
  recipes: Recipe[];
  onAdd: (
    date: string,
    itemType: 'recipe' | 'leftover',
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
  onAdd,
  onDelete,
}: MealPlanPageProps) {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)),
    [weekStart]
  );
  const visibleDateKeys = new Set(days.map(dateKey));
  const visibleEntries = entries.filter((entry) =>
    visibleDateKeys.has(entry.date)
  );
  const shoppingList = buildMealPlanShoppingList(
    visibleEntries,
    recipes,
    ingredients
  );
  const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const leftoversById = new Map(
    leftovers.map((leftover) => [leftover.id, leftover])
  );

  async function addEntry(event: FormEvent<HTMLFormElement>, date: string) {
    event.preventDefault();
    const selection = selections[date];
    if (!selection) {
      setError('Choose a recipe or leftover before adding it.');
      return;
    }

    const separator = selection.indexOf(':');
    const itemType = selection.slice(0, separator);
    const itemId = selection.slice(separator + 1);
    if (itemType !== 'recipe' && itemType !== 'leftover') {
      setError('Choose a valid recipe or leftover.');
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
            const dayEntries = visibleEntries.filter(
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
                      const item =
                        entry.itemType === 'recipe'
                          ? recipesById.get(entry.itemId)
                          : leftoversById.get(entry.itemId);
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
                      <option value="">Choose a recipe or leftover</option>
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
              <p>Missing required ingredients for this week.</p>
            </div>
          </div>
          {shoppingList.length ? (
            <ul>
              {shoppingList.map((item) => (
                <li key={`${item.ingredientId}-${item.unit ?? ''}`}>
                  <span>{item.name}</span>
                  <strong>
                    {item.quantity === null
                      ? 'Needed'
                      : `${item.quantity} ${item.unit}`}
                  </strong>
                </li>
              ))}
            </ul>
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
