import { InventorySnapshot, type LeftoverStorage } from '@inventory/domain';
import type { Formatters } from '@inventory/i18n';
import { SearchItem, presetText } from '@inventory/ui';
import type { TFunction } from 'i18next';
import {
  BookOpen,
  ChefHat,
  CookingPot,
  MapPin,
  Snowflake,
  Utensils,
} from 'lucide-react';

/** The kinds of record the app's search finds, used as `SearchItem.type`. */
export type SearchKind =
  | 'recipe'
  | 'ingredient'
  | 'tool'
  | 'leftover'
  | 'location'
  | 'cookbook';

/**
 * Returns the translated name, group heading and results-region label for a
 * kind of search record.
 */
export function searchKindLabels(
  t: TFunction<'translation'>,
  kind: SearchKind
): { typeLabel: string; typeHeading: string; results: string } {
  switch (kind) {
    case 'recipe':
      return {
        typeLabel: t('app.search.kinds.recipe.label'),
        typeHeading: t('app.search.kinds.recipe.heading'),
        results: t('app.search.kinds.recipe.results'),
      };
    case 'ingredient':
      return {
        typeLabel: t('app.search.kinds.ingredient.label'),
        typeHeading: t('app.search.kinds.ingredient.heading'),
        results: t('app.search.kinds.ingredient.results'),
      };
    case 'tool':
      return {
        typeLabel: t('app.search.kinds.tool.label'),
        typeHeading: t('app.search.kinds.tool.heading'),
        results: t('app.search.kinds.tool.results'),
      };
    case 'leftover':
      return {
        typeLabel: t('app.search.kinds.leftover.label'),
        typeHeading: t('app.search.kinds.leftover.heading'),
        results: t('app.search.kinds.leftover.results'),
      };
    case 'location':
      return {
        typeLabel: t('app.search.kinds.location.label'),
        typeHeading: t('app.search.kinds.location.heading'),
        results: t('app.search.kinds.location.results'),
      };
    case 'cookbook':
      return {
        typeLabel: t('app.search.kinds.cookbook.label'),
        typeHeading: t('app.search.kinds.cookbook.heading'),
        results: t('app.search.kinds.cookbook.results'),
      };
  }
}

/** Returns the translated name of a leftover storage place, in lowercase. */
function storageLabel(
  t: TFunction<'translation'>,
  storage: LeftoverStorage
): string {
  return storage === 'fridge'
    ? t('app.search.storage.fridge')
    : t('app.search.storage.freezer');
}

/**
 * Returns the search entries for every recipe, ingredient, tool, leftover,
 * location and cookbook in an inventory, each linking to its detail page.
 * Preset categories, rooms and locations are given in the active language.
 *
 * @param snapshot - The inventory to search.
 * @param t - The translation function for type names and details.
 * @param formatters - The active language's formatters, for quantities.
 */
export function createSearchItems(
  snapshot: InventorySnapshot,
  t: TFunction<'translation'>,
  formatters: Formatters
): SearchItem[] {
  const kind = (type: SearchKind) => {
    const { typeLabel, typeHeading } = searchKindLabels(t, type);
    return { type, typeLabel, typeHeading };
  };
  return [
    ...snapshot.recipes.map((recipe) => ({
      id: recipe.id,
      title: recipe.title,
      ...kind('recipe'),
      icon: ChefHat,
      detail: presetText(t, recipe.category),
      to: `/recipes/${encodeURIComponent(recipe.id)}`,
      keywords: [recipe.description, ...recipe.tags],
    })),
    ...snapshot.ingredients.map((ingredient) => ({
      id: ingredient.id,
      title: ingredient.name,
      ...kind('ingredient'),
      icon: CookingPot,
      detail: t('app.search.detail', {
        category: presetText(t, ingredient.category),
        location: presetText(t, ingredient.location),
      }),
      to: `/ingredients/${encodeURIComponent(ingredient.id)}`,
      keywords: [ingredient.notes, ...ingredient.tags],
    })),
    ...snapshot.tools.map((tool) => ({
      id: tool.id,
      title: tool.name,
      ...kind('tool'),
      icon: Utensils,
      detail: t('app.search.detail', {
        category: presetText(t, tool.category),
        location: presetText(t, tool.location),
      }),
      to: `/tools/${encodeURIComponent(tool.id)}`,
      keywords: [tool.notes],
    })),
    ...snapshot.leftovers.map((leftover) => ({
      id: leftover.id,
      title: leftover.name,
      ...kind('leftover'),
      icon: Snowflake,
      detail: t('app.search.leftoverDetail', {
        quantity: formatters.formatNumber(leftover.quantity),
        unit: leftover.unit,
        storage: storageLabel(t, leftover.storage),
      }),
      to: `/leftovers/${encodeURIComponent(leftover.id)}`,
      keywords: [storageLabel(t, leftover.storage), leftover.unit],
    })),
    ...snapshot.locations.map((location) => ({
      id: location.id,
      title: presetText(t, location.name),
      ...kind('location'),
      icon: MapPin,
      detail: presetText(t, location.room),
      to: `/locations/${encodeURIComponent(location.id)}`,
      keywords: [],
    })),
    ...snapshot.recipeBooks.map((book) => ({
      id: book.id,
      title: book.title,
      ...kind('cookbook'),
      icon: BookOpen,
      detail: book.category,
      to: `/recipe-books/${encodeURIComponent(book.id)}`,
      keywords: [
        book.description,
        book.publication?.author ?? '',
        book.publication?.publisher ?? '',
        ...book.tags,
      ],
    })),
  ];
}
