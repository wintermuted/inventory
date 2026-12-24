import { expect, type Page } from '@playwright/test';

/**
 * A page reachable without signing in, and how to reach it from a fresh
 * browser. The app has no sign-in, so this is every page. Keep it in step with
 * the routes in `apps/inventory-web/src/app/app.tsx`: the accessibility and
 * pseudo-locale checks both visit each one.
 */
export interface AppRoute {
  /** The name shown in test titles. */
  name: string;
  /**
   * The page's path relative to the app's base URL, such as `discovery`. For
   * a {@link AppRoute.link} route, the list page that links to it.
   */
  path: string;
  /** The page's level-one heading in English. */
  heading: string;
  /** The page's title in the browser tab in English. */
  title: string;
  /**
   * For records whose IDs are generated when the starter catalog is seeded:
   * the link in the main content to follow from `path`, and a suffix, such as
   * `/edit`, to add to the linked URL.
   */
  link?: { name: string; suffix?: string };
}

/** Every page reachable without signing in. */
export const appRoutes: AppRoute[] = [
  {
    name: 'home',
    path: './',
    heading: "Let's eat!",
    title: 'Home | Inventory',
  },
  {
    name: 'discovery',
    path: 'discovery',
    heading: 'Discovery',
    title: 'Discovery | Inventory',
  },
  {
    name: 'search',
    path: 'search',
    heading: 'Search',
    title: 'Search | Inventory',
  },
  {
    name: 'cooking actions',
    path: 'cooking-actions',
    heading: 'Cooking action wiki',
    title: 'Cooking action wiki | Inventory',
  },
  {
    name: 'cooking tools wiki',
    path: 'cooking-tools',
    heading: 'Cooking tools wiki',
    title: 'Cooking tools wiki | Inventory',
  },
  {
    name: 'kitchen',
    path: 'kitchen',
    heading: 'My Kitchen',
    title: 'My Kitchen | Inventory',
  },
  {
    name: 'ingredients',
    path: 'ingredients',
    heading: 'Ingredients',
    title: 'Ingredients | Inventory',
  },
  {
    name: 'ingredient detail',
    path: 'ingredients',
    heading: 'Butter',
    title: 'Butter | Ingredients | Inventory',
    link: { name: 'Butter' },
  },
  {
    name: 'ingredient editor',
    path: 'ingredients',
    heading: 'Edit Butter',
    title: 'Edit Butter | Ingredients | Inventory',
    link: { name: 'Butter', suffix: '/edit' },
  },
  {
    name: 'tools',
    path: 'tools',
    heading: 'Cooking tools',
    title: 'Cooking tools | Inventory',
  },
  {
    name: 'tool detail',
    path: 'tools',
    heading: 'Whisk',
    title: 'Whisk | Tools | Inventory',
    link: { name: 'Whisk' },
  },
  {
    name: 'tool editor',
    path: 'tools',
    heading: 'Edit Whisk',
    title: 'Edit Whisk | Tools | Inventory',
    link: { name: 'Whisk', suffix: '/edit' },
  },
  {
    name: 'locations',
    path: 'locations',
    heading: 'Locations',
    title: 'Locations | Inventory',
  },
  {
    name: 'location detail',
    path: 'locations',
    heading: 'Pantry',
    title: 'Pantry | Locations | Inventory',
    link: { name: 'Pantry' },
  },
  {
    name: 'location editor',
    path: 'locations',
    heading: 'Edit Pantry',
    title: 'Edit Pantry | Locations | Inventory',
    link: { name: 'Pantry', suffix: '/edit' },
  },
  {
    name: 'leftovers',
    path: 'leftovers',
    heading: 'Leftovers',
    title: 'Leftovers | Inventory',
  },
  {
    name: 'leftover detail',
    path: 'leftovers/leftover-starter-garlic-butter-rice',
    heading: 'Garlic Butter Rice',
    title: 'Garlic Butter Rice | Leftovers | Inventory',
  },
  {
    name: 'recipes',
    path: 'recipes',
    heading: 'Recipes',
    title: 'Recipes | Inventory',
  },
  {
    name: 'my recipes',
    path: 'recipes/my-recipes',
    heading: 'My Recipes',
    title: 'My Recipes | Inventory',
  },
  {
    name: 'cookbooks',
    path: 'recipes/cookbooks',
    heading: 'Cookbooks',
    title: 'Cookbooks | Inventory',
  },
  {
    name: 'new recipe',
    path: 'recipes/new',
    heading: 'New recipe',
    title: 'New recipe | Recipes | Inventory',
  },
  {
    name: 'recipe detail',
    path: 'recipes/recipe-starter-vegetable-fried-rice',
    heading: 'Chinese Vegetable Fried Rice',
    title: 'Chinese Vegetable Fried Rice | Recipes | Inventory',
  },
  {
    name: 'recipe editor',
    path: 'recipes/recipe-starter-vegetable-fried-rice/edit',
    heading: 'Edit recipe',
    title: 'Edit Chinese Vegetable Fried Rice | Recipes | Inventory',
  },
  {
    name: 'recipe book',
    path: 'recipe-books/recipe-book-library-chinese',
    heading: 'Chinese Favorites',
    title: 'Chinese Favorites | Cookbooks | Inventory',
  },
  {
    name: 'recipe book chapter',
    path: 'recipe-books/recipe-book-library-chinese/chapters/chapter-chinese-rice',
    heading: 'Rice and noodles',
    title: 'Rice and noodles | Chinese Favorites | Inventory',
  },
  {
    name: 'meal plan',
    path: 'meal-plan',
    heading: 'Meal plan',
    title: 'Meal plan | Inventory',
  },
  {
    name: 'shopping list',
    path: 'meal-plan/shopping-list',
    heading: 'Shopping list',
    title: 'Shopping list | Inventory',
  },
  { name: 'tags', path: 'tags', heading: 'Tags', title: 'Tags | Inventory' },
  {
    name: 'tag',
    path: 'tags/quick',
    heading: 'Tags',
    title: 'quick | Tags | Inventory',
  },
  {
    name: 'download',
    path: 'download',
    heading: 'Install Inventory',
    title: 'Install Inventory | Inventory',
  },
  {
    name: 'settings',
    path: 'settings',
    heading: 'Settings',
    title: 'Settings | Inventory',
  },
];

/**
 * Returns a route's path relative to the app's base URL. For a
 * {@link AppRoute.link} route, opens the list page in English and follows the
 * link to find the generated ID.
 *
 * @param page - The page to navigate with.
 * @param route - The route to resolve.
 * @returns A path such as `ingredients/ingredient-abc/edit`.
 */
export async function resolveRoutePath(
  page: Page,
  route: AppRoute
): Promise<string> {
  if (!route.link) {
    return route.path;
  }
  await page.goto(route.path);
  await page
    .getByRole('main')
    .getByRole('link', { name: route.link.name, exact: true })
    .first()
    .click();
  await expectHeading(page, route.link.name);
  const base = new URL(page.url()).pathname;
  const root = new URL(await page.evaluate(() => document.baseURI)).pathname;
  return `${base.slice(root.length)}${route.link.suffix ?? ''}`;
}

/**
 * Waits for the page's level-one heading.
 *
 * @param page - The page to check.
 * @param name - The heading's exact text.
 */
export async function expectHeading(page: Page, name: string): Promise<void> {
  await expect(
    page.getByRole('heading', { level: 1, name, exact: true })
  ).toBeVisible();
}
