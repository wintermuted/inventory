import { InventorySnapshot } from '@inventory/domain';
import { SearchItem } from '@inventory/ui';
import {
  BookOpen,
  ChefHat,
  CookingPot,
  MapPin,
  Snowflake,
  Utensils,
} from 'lucide-react';

/**
 * Returns the search entries for every recipe, ingredient, tool, leftover,
 * location and cookbook in an inventory, each linking to its detail page.
 */
export function createSearchItems(snapshot: InventorySnapshot): SearchItem[] {
  return [
    ...snapshot.recipes.map((recipe) => ({
      id: recipe.id,
      title: recipe.title,
      type: 'Recipe',
      icon: ChefHat,
      detail: recipe.category,
      to: `/recipes/${encodeURIComponent(recipe.id)}`,
      keywords: [recipe.description, ...recipe.tags],
    })),
    ...snapshot.ingredients.map((ingredient) => ({
      id: ingredient.id,
      title: ingredient.name,
      type: 'Ingredient',
      icon: CookingPot,
      detail: `${ingredient.category} · ${ingredient.location}`,
      to: `/ingredients/${encodeURIComponent(ingredient.id)}`,
      keywords: [ingredient.notes, ...ingredient.tags],
    })),
    ...snapshot.tools.map((tool) => ({
      id: tool.id,
      title: tool.name,
      type: 'Tool',
      icon: Utensils,
      detail: `${tool.category} · ${tool.location}`,
      to: `/tools/${encodeURIComponent(tool.id)}`,
      keywords: [tool.notes],
    })),
    ...snapshot.leftovers.map((leftover) => ({
      id: leftover.id,
      title: leftover.name,
      type: 'Leftover',
      icon: Snowflake,
      detail: `${leftover.quantity} ${leftover.unit} · ${leftover.storage}`,
      to: `/leftovers/${encodeURIComponent(leftover.id)}`,
      keywords: [leftover.storage, leftover.unit],
    })),
    ...snapshot.locations.map((location) => ({
      id: location.id,
      title: location.name,
      type: 'Location',
      icon: MapPin,
      detail: location.room,
      to: `/locations/${encodeURIComponent(location.id)}`,
      keywords: [],
    })),
    ...snapshot.recipeBooks.map((book) => ({
      id: book.id,
      title: book.title,
      type: 'Cookbook',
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
