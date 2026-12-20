import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** The axe rule tags for WCAG 2.2 Level AA, the accessibility standard's target. */
const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** The narrowest supported viewport: WCAG 1.4.10 reflow at 320 CSS pixels. */
const NARROW_VIEWPORT = { width: 320, height: 568 };

/** The color schemes the footer theme toggle switches between. */
const colorSchemes = ['light', 'dark'] as const;

/** The theme flavors offered in the footer, by stored ID and button label. */
const flavors = [
  { id: 'neutral', label: 'Neutral' },
  { id: 'herb', label: 'Herb' },
  { id: 'citrus', label: 'Citrus' },
  { id: 'tomato', label: 'Tomato' },
  { id: 'oat', label: 'Oat' },
] as const;

/** A page to scan, and how to reach it from a fresh browser. */
interface PageCase {
  /** The name shown in the test title. */
  name: string;
  /** Opens the page and resolves once its level-one heading is visible. */
  open: (page: Page) => Promise<void>;
}

/** Returns a page case that opens `path` and waits for `heading`. */
function route(name: string, path: string, heading: string): PageCase {
  return {
    name,
    open: async (page) => {
      await page.goto(path);
      await expectHeading(page, heading);
    },
  };
}

/**
 * Returns a page case that opens `listPath` and follows the link named
 * `linkName` in the main content, for records whose IDs are generated when
 * the starter catalog is seeded. A `suffix`, such as `/edit`, is appended to
 * the linked URL.
 */
function linkedRoute(
  name: string,
  listPath: string,
  linkName: string,
  heading: string,
  suffix = ''
): PageCase {
  return {
    name,
    open: async (page) => {
      await page.goto(listPath);
      await page
        .getByRole('main')
        .getByRole('link', { name: linkName, exact: true })
        .first()
        .click();
      if (suffix) {
        await expectHeading(page, linkName);
        await page.goto(`${new URL(page.url()).pathname}${suffix}`);
      }
      await expectHeading(page, heading);
    },
  };
}

/** Waits for the page's level-one heading. */
async function expectHeading(page: Page, name: string): Promise<void> {
  await expect(
    page.getByRole('heading', { level: 1, name, exact: true })
  ).toBeVisible();
}

/** Every page reachable without signing in. The app has no sign-in. */
const pages: PageCase[] = [
  route('home', '/', "Let's eat!"),
  route('discovery', '/discovery', 'Discovery'),
  route('search', '/search', 'Search'),
  route('cooking actions', '/cooking-actions', 'Cooking action wiki'),
  route('cooking tools wiki', '/cooking-tools', 'Cooking tools wiki'),
  route('kitchen', '/kitchen', 'My Kitchen'),
  route('ingredients', '/ingredients', 'Ingredients'),
  linkedRoute('ingredient detail', '/ingredients', 'Butter', 'Butter'),
  linkedRoute(
    'ingredient editor',
    '/ingredients',
    'Butter',
    'Edit Butter',
    '/edit'
  ),
  route('tools', '/tools', 'Cooking tools'),
  linkedRoute('tool detail', '/tools', 'Whisk', 'Whisk'),
  linkedRoute('tool editor', '/tools', 'Whisk', 'Edit Whisk', '/edit'),
  route('locations', '/locations', 'Locations'),
  linkedRoute('location detail', '/locations', 'Pantry', 'Pantry'),
  linkedRoute(
    'location editor',
    '/locations',
    'Pantry',
    'Edit Pantry',
    '/edit'
  ),
  route('leftovers', '/leftovers', 'Leftovers'),
  route(
    'leftover detail',
    '/leftovers/leftover-starter-garlic-butter-rice',
    'Garlic Butter Rice'
  ),
  route('recipes', '/recipes', 'Recipes'),
  route('my recipes', '/recipes/my-recipes', 'My Recipes'),
  route('cookbooks', '/recipes/cookbooks', 'Cookbooks'),
  route('new recipe', '/recipes/new', 'New recipe'),
  route(
    'recipe detail',
    '/recipes/recipe-starter-vegetable-fried-rice',
    'Chinese Vegetable Fried Rice'
  ),
  route(
    'recipe editor',
    '/recipes/recipe-starter-vegetable-fried-rice/edit',
    'Edit recipe'
  ),
  route(
    'recipe book',
    '/recipe-books/recipe-book-library-chinese',
    'Chinese Favorites'
  ),
  route(
    'recipe book chapter',
    '/recipe-books/recipe-book-library-chinese/chapters/chapter-chinese-rice',
    'Rice and noodles'
  ),
  route('meal plan', '/meal-plan', 'Meal plan'),
  route('shopping list', '/meal-plan/shopping-list', 'Shopping list'),
  route('tags', '/tags', 'Tags'),
  route('tag', '/tags/quick', 'Tags'),
  route('download', '/download', 'Install Inventory'),
  route('settings', '/settings', 'Settings'),
];

/** Switches the app to `scheme` with the footer theme toggle. */
async function useColorScheme(
  page: Page,
  scheme: (typeof colorSchemes)[number]
): Promise<void> {
  const html = page.locator('html');
  if ((await html.getAttribute('data-theme')) !== scheme) {
    await page
      .getByRole('contentinfo')
      .getByRole('button', { name: `Use ${scheme} theme` })
      .click();
  }
  await expect(html).toHaveAttribute('data-theme', scheme);
}

/** Switches the app to `flavor` with the footer flavor buttons. */
async function useFlavor(
  page: Page,
  flavor: (typeof flavors)[number]
): Promise<void> {
  await page
    .getByRole('group', { name: 'Theme flavor' })
    .getByRole('button', { name: flavor.label, exact: true })
    .click();
  await expect(page.locator('html')).toHaveAttribute('data-flavor', flavor.id);
}

/** Waits for finite animations and transitions, such as theme color fades. */
async function settleAnimations(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.effect?.getComputedTiming().endTime !== Infinity
        )
        .map((animation) => animation.finished.catch(() => undefined))
    )
  );
}

/**
 * Runs axe against the WCAG 2.2 AA rules and returns the violations,
 * summarized so a failure names each rule, element and reason.
 */
async function scan(page: Page) {
  await settleAnimations(page);
  const { violations } = await new AxeBuilder({ page })
    .withTags(wcagTags)
    .analyze();
  return violations.map(({ id, impact, help, nodes }) => ({
    rule: id,
    impact,
    help,
    nodes: nodes.map(({ target, failureSummary }) =>
      `${target.join(' ')}: ${failureSummary ?? ''}`.replace(/\s+/g, ' ')
    ),
  }));
}

/** Scans the current page once per flavor of `scheme`. */
async function scanFlavors(
  page: Page,
  scheme: (typeof colorSchemes)[number]
): Promise<void> {
  await useColorScheme(page, scheme);
  for (const flavor of flavors) {
    await useFlavor(page, flavor);
    expect.soft(await scan(page), `${scheme} ${flavor.id} theme`).toEqual([]);
  }
}

for (const { name, open } of pages) {
  for (const scheme of colorSchemes) {
    test(`${name} page has no WCAG 2.2 AA violations in ${scheme} themes`, async ({
      page,
    }) => {
      // One full axe scan per flavor.
      test.slow();
      await open(page);
      await scanFlavors(page, scheme);
    });
  }

  test(`${name} page has no WCAG 2.2 AA violations at 320px wide`, async ({
    page,
  }) => {
    await page.setViewportSize(NARROW_VIEWPORT);
    await open(page);
    expect(await scan(page)).toEqual([]);
  });
}

for (const scheme of colorSchemes) {
  test(`open mobile menu has no WCAG 2.2 AA violations in ${scheme} themes`, async ({
    page,
  }) => {
    test.slow();
    await page.setViewportSize(NARROW_VIEWPORT);
    await page.goto('/');
    await expectHeading(page, "Let's eat!");
    await useColorScheme(page, scheme);
    for (const flavor of flavors) {
      await page.evaluate(
        (id) => localStorage.setItem('inventory-theme-flavor', id),
        flavor.id
      );
      await page.reload();
      await expectHeading(page, "Let's eat!");
      await page.getByRole('button', { name: 'Open menu' }).click();
      await expect(
        page.getByRole('navigation', { name: 'Menu' })
      ).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute(
        'data-flavor',
        flavor.id
      );
      expect.soft(await scan(page), `${scheme} ${flavor.id} theme`).toEqual([]);
    }
  });
}
