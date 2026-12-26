import {
  CookingTool,
  Ingredient,
  KitchenLocation,
  Leftover,
  ingredientIsInStock,
  ingredientQuantityStatus,
} from '@inventory/domain';
import { useFormatters } from '@inventory/i18n';
import { PageHeader, usePresetText, userTextProps } from '@inventory/ui';
import type { TFunction } from 'i18next';
import { AlertCircle, Clock3 } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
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
 * Describes how soon a leftover must be eaten in the active language, such as
 * `Eat today`, `Eat in 3 days` or `2 days past eat-by` in English.
 *
 * @param value - The eat-by date as a `YYYY-MM-DD` key.
 * @param today - Midnight local time today.
 * @param t - The translate function from `useTranslation()`, without a key
 * prefix.
 */
function eatByStatus(value: string, today: Date, t: TFunction): string {
  const days = Math.round(
    (dateFromKey(value).getTime() - today.getTime()) / 86_400_000
  );
  if (days < 0) {
    return t('inventory.dashboard.pastEatBy', { count: Math.abs(days) });
  }
  if (days === 0) {
    return t('inventory.dashboard.eatToday');
  }
  if (days === 1) {
    return t('inventory.dashboard.eatTomorrow');
  }
  return t('inventory.dashboard.eatInDays', { count: days });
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
  const { t } = useTranslation();
  const presetText = usePresetText();
  const { compare, formatDate } = useFormatters();
  const kitchenIngredients = ingredients.filter(
    (ingredient) => ingredient.inKitchen
  );
  const availableIngredientCount =
    kitchenIngredients.filter(ingredientIsInStock).length;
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
    .sort((left, right) => compare(left.name, right.name))
    .slice(0, 6);
  const countComponents = { strong: <strong />, span: <span /> };

  return (
    <>
      <PageHeader
        eyebrow={t('inventory.dashboard.eyebrow')}
        title={t('inventory.dashboard.title')}
        description={t('inventory.dashboard.description')}
        navigationPath="/kitchen"
      />

      <section
        aria-label={t('inventory.dashboard.summary')}
        className={styles.summary}
      >
        <Link className={`${styles.summaryCard} wm-stat-card`} to="/leftovers">
          <Trans
            i18nKey="inventory.dashboard.leftoversStored"
            count={leftovers.length}
            components={countComponents}
          />
        </Link>
        <Link
          className={`${styles.summaryCard} wm-stat-card`}
          to="/ingredients"
        >
          <Trans
            i18nKey="inventory.dashboard.ingredientsAvailable"
            count={availableIngredientCount}
            components={countComponents}
          />
        </Link>
        <Link className={`${styles.summaryCard} wm-stat-card`} to="/tools">
          <Trans
            i18nKey="inventory.dashboard.toolsOwned"
            count={ownedToolCount}
            components={countComponents}
          />
        </Link>
        <Link className={`${styles.summaryCard} wm-stat-card`} to="/locations">
          <Trans
            i18nKey="inventory.dashboard.storageLocations"
            count={locations.length}
            components={countComponents}
          />
        </Link>
      </section>

      <div className={styles.highlights}>
        <section className="wm-card" aria-labelledby="kitchen-use-soon">
          <div className={styles.sectionHeading}>
            <Clock3 aria-hidden="true" size={20} />
            <div>
              <h2 id="kitchen-use-soon">{t('inventory.dashboard.useSoon')}</h2>
              <p>{t('inventory.dashboard.useSoonDescription')}</p>
            </div>
          </div>
          {leftoversToUseSoon.length ? (
            <ul className={styles.highlightList}>
              {leftoversToUseSoon.map((leftover) => (
                <li key={leftover.id}>
                  <Link
                    dir="auto"
                    translate="no"
                    to={`/leftovers/${encodeURIComponent(leftover.id)}`}
                  >
                    {leftover.name}
                  </Link>
                  <span>
                    {t('inventory.dashboard.eatByDetail', {
                      status: eatByStatus(leftover.eatBy, today, t),
                      date: formatDate(dateFromKey(leftover.eatBy), {
                        month: 'short',
                        day: 'numeric',
                      }),
                    })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.empty}>
              {t('inventory.dashboard.noLeftoversSoon')}
            </p>
          )}
          <Link className={styles.sectionLink} to="/leftovers">
            {t('inventory.dashboard.viewAllLeftovers')}
          </Link>
        </section>

        <section className="wm-card" aria-labelledby="kitchen-needs-attention">
          <div className={styles.sectionHeading}>
            <AlertCircle aria-hidden="true" size={20} />
            <div>
              <h2 id="kitchen-needs-attention">
                {t('inventory.dashboard.needsAttention')}
              </h2>
              <p>{t('inventory.dashboard.needsAttentionDescription')}</p>
            </div>
          </div>
          {ingredientsNeedingAttention.length ? (
            <ul className={styles.highlightList}>
              {ingredientsNeedingAttention.map((ingredient) => (
                <li key={ingredient.id}>
                  <Link
                    dir="auto"
                    translate="no"
                    to={`/ingredients/${encodeURIComponent(ingredient.id)}`}
                  >
                    {ingredient.name}
                  </Link>
                  <span>
                    <Trans
                      i18nKey="inventory.dashboard.attentionDetail"
                      values={{
                        status: !ingredientIsInStock(ingredient)
                          ? t('inventory.dashboard.unavailable')
                          : t('inventory.dashboard.lowQuantity'),
                        location: presetText(ingredient.location),
                      }}
                      components={{
                        location: (
                          <span {...userTextProps(ingredient.location)} />
                        ),
                      }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.empty}>{t('inventory.dashboard.allGood')}</p>
          )}
          <Link className={styles.sectionLink} to="/ingredients">
            {t('inventory.dashboard.viewAllIngredients')}
          </Link>
        </section>
      </div>
    </>
  );
}
