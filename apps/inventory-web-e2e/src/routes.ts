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
  /**
   * For records whose IDs are generated when the starter catalog is seeded:
   * the link in the main content to follow from `path`, and a suffix, such as
   * `/edit`, to add to the linked URL.
   */
  link?: { name: string; suffix?: string };
}

/** Every page reachable without signing in. */
export const appRoutes: AppRoute[] = [
  { name: 'home', path: './', heading: "Let's eat!" },
  { name: 'discovery', path: 'discovery', heading: 'Discovery' },
  { name: 'search', path: 'search', heading: 'Search' },
  {
    name: 'cooking actions',
    path: 'cooking-actions',
    heading: 'Cooking action wiki',
  },
  {
    name: 'cooking tools wiki',
    path: 'cooking-tools',
    heading: 'Cooking tools wiki',
  },
  { name: 'kitchen', path: 'kitchen', heading: 'My Kitchen' },
  { name: 'ingredients', path: 'ingredients', heading: 'Ingredients' },
  {
    name: 'ingredient detail',
    path: 'ingredients',
    heading: 'Butter',
    link: { name: 'Butter' },
  },
  {
    name: 'ingredient editor',
    path: 'ingredients',
    heading: 'Edit Butter',
    link: { name: 'Butter', suffix: '/edit' },
  },
  { name: 'tools', path: 'tools', heading: 'Cooking tools' },
  {
    name: 'tool detail',
    path: 'tools',
    heading: 'Whisk',
    link: { name: 'Whisk' },
  },
  {
    name: 'tool editor',
    path: 'tools',
    heading: 'Edit Whisk',
    link: { name: 'Whisk', suffix: '/edit' },
  },
  { name: 'locations', path: 'locations', heading: 'Locations' },
  {
    name: 'location detail',
    path: 'locations',
    heading: 'Pantry',
    link: { name: 'Pantry' },
  },
  {
    name: 'location editor',
    path: 'locations',
    heading: 'Edit Pantry',
    link: { name: 'Pantry', suffix: '/edit' },
  },
  { name: 'leftovers', path: 'leftovers', heading: 'Leftovers' },
  {
    name: 'leftover detail',
    path: 'leftovers/leftover-starter-garlic-butter-rice',
    heading: 'Garlic Butter Rice',
  },
  { name: 'recipes', path: 'recipes', heading: 'Recipes' },
  { name: 'my recipes', path: 'recipes/my-recipes', heading: 'My Recipes' },
  { name: 'cookbooks', path: 'recipes/cookbooks', heading: 'Cookbooks' },
  { name: 'new recipe', path: 'recipes/new', heading: 'New recipe' },
  {
    name: 'recipe detail',
    path: 'recipes/recipe-starter-vegetable-fried-rice',
    heading: 'Chinese Vegetable Fried Rice',
  },
  {
    name: 'recipe editor',
    path: 'recipes/recipe-starter-vegetable-fried-rice/edit',
    heading: 'Edit recipe',
  },
  {
    name: 'recipe book',
    path: 'recipe-books/recipe-book-library-chinese',
    heading: 'Chinese Favorites',
  },
  {
    name: 'recipe book chapter',
    path: 'recipe-books/recipe-book-library-chinese/chapters/chapter-chinese-rice',
    heading: 'Rice and noodles',
  },
  { name: 'meal plan', path: 'meal-plan', heading: 'Meal plan' },
  {
    name: 'shopping list',
    path: 'meal-plan/shopping-list',
    heading: 'Shopping list',
  },
  { name: 'tags', path: 'tags', heading: 'Tags' },
  { name: 'tag', path: 'tags/quick', heading: 'Tags' },
  { name: 'download', path: 'download', heading: 'Install Inventory' },
  { name: 'settings', path: 'settings', heading: 'Settings' },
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
