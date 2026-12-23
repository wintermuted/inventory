import {
  sortByName,
  type InventorySnapshot,
  type TextComparer,
} from '@inventory/domain';

/**
 * Returns a copy of the snapshot with its names and titles in the reader's
 * sort order, so every list follows the active language's collation rather
 * than the code-point order `loadInventory` returns.
 *
 * Meal-plan entries and candidates keep their date and creation-time order.
 *
 * @param snapshot - The loaded inventory.
 * @param compare - Orders two names or titles in the active language.
 * @returns The re-sorted snapshot. The input isn't changed.
 */
export function sortSnapshotForReader(
  snapshot: InventorySnapshot,
  compare: TextComparer
): InventorySnapshot {
  return {
    ...snapshot,
    ingredients: sortByName(snapshot.ingredients, compare),
    tools: sortByName(snapshot.tools, compare),
    recipes: [...snapshot.recipes].sort((left, right) =>
      compare(left.title, right.title)
    ),
    recipeBooks: [...snapshot.recipeBooks].sort((left, right) =>
      compare(left.title, right.title)
    ),
    leftovers: sortByName(snapshot.leftovers, compare),
    locations: sortByName(snapshot.locations, compare),
  };
}
