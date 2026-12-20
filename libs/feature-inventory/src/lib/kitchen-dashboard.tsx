import {
  CookingTool,
  Ingredient,
  KitchenLocation,
  Leftover,
  ingredientIsInStock,
  ingredientQuantityStatus,
} from '@inventory/domain';
import { PageHeader } from '@inventory/ui';
import { AlertCircle, Clock3 } from 'lucide-react';
import { Link } from 'react-router-dom';
import styles from './kitchen-dashboard.module.css';

/** Props for {@link KitchenDashboard}. */
interface KitchenDashboardProps {
  /** All ingredients. Only those marked as in the kitchen are counted. */
  ingredients: Ingredient[];
  /** All stored leftovers. */
  leftovers: Leftover[];
  /** All storage locations. */
  locations: KitchenLocation[];
  /** All cooking tools. Only owned tools are counted. */
  tools: CookingTool[];
}

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
});

/** Parses a `YYYY-MM-DD` date key as midnight local time. */
function dateFromKey(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Returns midnight local time on the same day as a date. */
function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Describes how soon a leftover must be eaten, such as `Eat today`,
 * `Eat in 3 days` or `2 days past eat-by`.
 *
 * @param value - The eat-by date as a `YYYY-MM-DD` key.
 * @param today - Midnight local time today.
 */
function eatByStatus(value: string, today: Date): string {
  const days = Math.round(
    (dateFromKey(value).getTime() - today.getTime()) / 86_400_000
  );
  if (days < 0) {
    return `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} past eat-by`;
  }
  if (days === 0) {
    return 'Eat today';
  }
  if (days === 1) {
    return 'Eat tomorrow';
  }
  return `Eat in ${days} days`;
}

/**
 * Shows an overview of the kitchen: counts of leftovers, available ingredients,
 * owned tools and locations, the leftovers to eat within three days, and
 * kitchen ingredients that are out of stock or running low.
 */
export function KitchenDashboard({
  ingredients,
  leftovers,
  locations,
  tools,
}: KitchenDashboardProps) {
  const kitchenIngredients = ingredients.filter(
    (ingredient) => ingredient.inKitchen
  );
  const availableIngredientCount = kitchenIngredients.filter(
    ingredientIsInStock
  ).length;
  const ownedToolCount = tools.filter((tool) => tool.owned).length;
  const today = startOfDay(new Date());
  const useSoonCutoff = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + 3
  );
  const leftoversToUseSoon = leftovers
    .filter((leftover) => dateFromKey(leftover.eatBy) <= useSoonCutoff)
    .sort(
      (left, right) =>
        dateFromKey(left.eatBy).getTime() - dateFromKey(right.eatBy).getTime()
    )
    .slice(0, 4);
  const ingredientsNeedingAttention = kitchenIngredients
    .filter(
      (ingredient) =>
        !ingredientIsInStock(ingredient) ||
        ingredientQuantityStatus(ingredient) === 'low'
    )
    .sort((left, right) => left.name.localeCompare(right.name))
    .slice(0, 6);

  return (
    <>
      <PageHeader
        eyebrow="Inventory overview"
        title="My Kitchen"
        description="See what is available, what needs attention, and where everything is stored."
        navigationPath="/kitchen"
      />

      <section aria-label="Kitchen summary" className={styles.summary}>
        <Link className={`${styles.summaryCard} wm-stat-card`} to="/leftovers">
          <strong>{leftovers.length}</strong>{' '}
          <span>leftovers stored</span>
        </Link>
        <Link
          className={`${styles.summaryCard} wm-stat-card`}
          to="/ingredients"
        >
          <strong>{availableIngredientCount}</strong>{' '}
          <span>ingredients available</span>
        </Link>
        <Link className={`${styles.summaryCard} wm-stat-card`} to="/tools">
          <strong>{ownedToolCount}</strong>{' '}
          <span>tools owned</span>
        </Link>
        <Link className={`${styles.summaryCard} wm-stat-card`} to="/locations">
          <strong>{locations.length}</strong>{' '}
          <span>storage locations</span>
        </Link>
      </section>

      <div className={styles.highlights}>
        <section className="wm-card" aria-labelledby="kitchen-use-soon">
          <div className={styles.sectionHeading}>
            <Clock3 aria-hidden="true" size={20} />
            <div>
              <h2 id="kitchen-use-soon">Use soon</h2>
              <p>Leftovers closest to their eat-by date.</p>
            </div>
          </div>
          {leftoversToUseSoon.length ? (
            <ul className={styles.highlightList}>
              {leftoversToUseSoon.map((leftover) => (
                <li key={leftover.id}>
                  <Link to={`/leftovers/${encodeURIComponent(leftover.id)}`}>
                    {leftover.name}
                  </Link>
                  <span>
                    {eatByStatus(leftover.eatBy, today)} ·{' '}
                    {dateFormatter.format(dateFromKey(leftover.eatBy))}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.empty}>No leftovers need using soon.</p>
          )}
          <Link className={styles.sectionLink} to="/leftovers">
            View all leftovers
          </Link>
        </section>

        <section className="wm-card" aria-labelledby="kitchen-needs-attention">
          <div className={styles.sectionHeading}>
            <AlertCircle aria-hidden="true" size={20} />
            <div>
              <h2 id="kitchen-needs-attention">Needs attention</h2>
              <p>Unavailable or low-stock kitchen ingredients.</p>
            </div>
          </div>
          {ingredientsNeedingAttention.length ? (
            <ul className={styles.highlightList}>
              {ingredientsNeedingAttention.map((ingredient) => (
                <li key={ingredient.id}>
                  <Link
                    to={`/ingredients/${encodeURIComponent(ingredient.id)}`}
                  >
                    {ingredient.name}
                  </Link>
                  <span>
                    {!ingredientIsInStock(ingredient)
                      ? 'Unavailable'
                      : 'Low quantity'}{' '}
                    ·{' '}
                    {ingredient.location}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.empty}>Your ingredients are in good shape.</p>
          )}
          <Link className={styles.sectionLink} to="/ingredients">
            View all ingredients
          </Link>
        </section>
      </div>
    </>
  );
}
