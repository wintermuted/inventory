import { expect, test } from '@playwright/test';

test('catalog lists product components', async ({ page, isMobile }) => {
  await page.goto('/?path=/story/components-page-header--default', {
    waitUntil: 'domcontentloaded',
  });
  const preview = page.frameLocator('#storybook-preview-iframe');
  await expect(
    preview.getByRole('heading', { name: 'Ingredients' })
  ).toBeVisible();
  if (isMobile) {
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
  }
  await expect(
    page
      .getByRole('navigation', { name: 'Stories' })
      .getByRole('button', { name: 'Page header', exact: true })
  ).toBeVisible();
});

test('search stories remain interactive and show empty results', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=patterns-search--page&viewMode=story', {
    waitUntil: 'domcontentloaded',
  });
  const search = page.getByRole('combobox');
  await search.fill('chick');
  await expect(page.getByRole('option')).toHaveCount(2);
  await search.fill('zzzzzz');
  await expect(page.getByText('No matching items')).toBeVisible();
});

test('failed image displays the product fallback', async ({ page }) => {
  await page.goto(
    '/iframe.html?id=components-preview-image--failed&viewMode=story',
    { waitUntil: 'domcontentloaded' }
  );
  await expect(
    page.getByRole('img', { name: 'Chickpea salad image placeholder' })
  ).toBeVisible();
  await expect(page.getByText('No preview image')).toBeVisible();
});

test('toolbar globals apply the product theme', async ({ page }) => {
  await page.goto(
    '/iframe.html?id=components-page-header--default&viewMode=story&globals=theme:dark;flavor:herb',
    { waitUntil: 'domcontentloaded' }
  );
  await expect(
    page.getByRole('heading', { name: 'Ingredients' })
  ).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-flavor', 'herb');
});

test('shell controls update theme and flavor without persistence', async ({
  page,
  isMobile,
}) => {
  await page.goto('/iframe.html?id=product-app-shell--default&viewMode=story', {
    waitUntil: 'domcontentloaded',
  });
  await page.getByRole('button', { name: 'Use Dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  if (isMobile) {
    await page.getByRole('button', { name: 'Open menu' }).click();
    await expect(
      page.getByRole('navigation', { name: 'Menu', exact: true })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Close menu' }).click();
    await expect(
      page.getByRole('navigation', { name: 'Menu', exact: true })
    ).toBeHidden();
  } else {
    await page.getByRole('button', { name: 'Herb', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-flavor', 'herb');
  }
});

test('dark herb shell initializes without locking appearance controls', async ({
  page,
  isMobile,
}) => {
  await page.goto(
    '/iframe.html?id=product-app-shell--dark-herb&viewMode=story',
    { waitUntil: 'domcontentloaded' }
  );
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-flavor', 'herb');
  await page.getByRole('button', { name: 'Use Light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(
    page.getByRole('button', { name: 'Use Dark theme' })
  ).toBeVisible();
  if (!isMobile) {
    await page.getByRole('button', { name: 'Citrus', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-flavor', 'citrus');
    await expect(
      page.getByRole('button', { name: 'Citrus', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
  }
});

test('filter stories retain controlled values through mobile disclosure', async ({
  page,
  isMobile,
}, testInfo) => {
  await page.goto(
    '/iframe.html?id=components-filter-panel--default&viewMode=story',
    {
      waitUntil: 'domcontentloaded',
    }
  );
  await page
    .getByRole('searchbox', { name: 'Search ingredients' })
    .fill('chick');
  const controls = page.getByRole('complementary', { name: 'Filter controls' });
  const toggle = page.getByRole('button', { name: 'Filters', exact: true });
  if (isMobile) {
    await expect(controls).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  }
  await expect(controls).toBeVisible();
  const availability = page.getByRole('combobox', { name: 'Availability' });
  await availability.selectOption('in-stock');
  await expect(page.getByText('Search: chick · In stock only')).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('filters.png'),
    fullPage: true,
  });
  if (isMobile) {
    await availability.press('Escape');
    await expect(controls).toBeHidden();
    await expect(toggle).toBeFocused();
    await toggle.click();
    await expect(availability).toHaveValue('in-stock');
    await page.getByRole('button', { name: 'Close filters' }).click();
    await expect(controls).toBeHidden();
    await expect(toggle).toBeFocused();
  }
});

test('Inventory filter disclosure keeps its 760px breakpoint and drawer layout', async ({
  page,
}) => {
  await page.goto(
    '/iframe.html?id=components-filter-panel--default&viewMode=story'
  );
  const controls = page.getByRole('complementary', { name: 'Filter controls' });
  const toggle = page.getByRole('button', { name: 'Filters', exact: true });

  for (const width of [769, 764, 761]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(controls).toBeVisible();
    await expect(controls).toHaveCSS('position', 'static');
    await expect(toggle).toBeHidden();
    await expect(
      page.getByRole('button', { name: 'Close filters' })
    ).toBeHidden();
  }

  await page.setViewportSize({ width: 760, height: 800 });
  await expect(controls).toBeHidden();
  await toggle.click();
  await expect(controls).toHaveCSS('position', 'fixed');
  await expect(controls).toHaveCSS('width', '288px');
  const close = controls.getByRole('button', { name: 'Close filters' });
  await expect(close.locator('svg')).toHaveCSS('width', '20px');
  await expect(close.locator('svg')).toHaveCSS('height', '20px');
  await expect(close).toHaveCSS('padding', '0px');
  const availability = page.getByRole('combobox', { name: 'Availability' });
  await availability.selectOption('in-stock');
  await availability.press('Escape');
  await expect(controls).toBeHidden();
  await expect(toggle).toBeFocused();
  await toggle.click();
  await expect(availability).toHaveValue('in-stock');
  await page.getByRole('button', { name: 'Dismiss filters' }).click();
  await expect(controls).toBeHidden();
  await expect(toggle).toBeFocused();
});

test('shared previews preserve Inventory card and detail heights', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  for (const [story, height] of [
    ['available', '176px'],
    ['missing', '176px'],
    ['failed', '176px'],
    ['detail', '340px'],
  ]) {
    await page.goto(
      `/iframe.html?id=components-preview-image--${story}&viewMode=story`
    );
    const image = page.getByRole('img');
    await expect(image).toHaveCSS('height', height);
    await expect(image).toHaveCSS('aspect-ratio', 'auto');
    if (story !== 'available') {
      await expect(image).toHaveAccessibleName(
        'Chickpea salad image placeholder'
      );
      await expect(image).toHaveCSS('padding', '0px');
    }
  }
  for (const [story, height] of [
    ['discovery', '160px'],
    ['catalog', '192px'],
  ]) {
    await page.goto(
      `/iframe.html?id=components-recipe-card--${story}&viewMode=story`
    );
    await expect(page.getByRole('img')).toHaveCSS('height', height);
  }
});

test('shared breadcrumbs and headers retain product composition', async ({
  page,
}) => {
  await page.goto(
    '/iframe.html?id=components-breadcrumbs--detail&viewMode=story'
  );
  const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(
    trail.getByRole('link', { name: 'Ingredients' })
  ).toHaveAttribute('href', '/ingredients');
  await expect(trail.getByText('Chickpeas')).toHaveAttribute(
    'aria-current',
    'page'
  );
  const separators = await trail.locator('li').evaluateAll((items) =>
    items.map((item) => ({
      before: getComputedStyle(item, '::before').content,
      after: getComputedStyle(item, '::after').content,
    }))
  );
  expect(separators.map(({ before }) => before)).toEqual([
    'none',
    'none',
    'none',
  ]);
  expect(separators.map(({ after }) => after)).toEqual(['"/"', '"/"', 'none']);

  await page.goto(
    '/iframe.html?id=components-page-header--with-action&viewMode=story'
  );
  const heading = page.getByRole('heading', { name: 'Ingredients' });
  await expect(heading).toHaveCSS('font-weight', '400');
  await expect(
    heading.locator('..').locator('.lucide-cooking-pot')
  ).toBeVisible();
  const header = heading.locator('xpath=ancestor::header');
  const action = header.getByRole('button', { name: 'Add ingredient' });
  await expect(action).toBeVisible();
  // The action stays at the end of the title's row. On phones the header
  // wraps only an action group too wide to fit beside the title.
  const [headingBox, actionBox] = await Promise.all([
    heading.boundingBox(),
    action.boundingBox(),
  ]);
  if (!headingBox || !actionBox) {
    throw new Error('The page header was not laid out.');
  }
  expect(actionBox.y).toBeLessThan(headingBox.y + headingBox.height);
  expect(actionBox.y + actionBox.height).toBeGreaterThan(headingBox.y);
  expect(actionBox.x).toBeGreaterThanOrEqual(headingBox.x + headingBox.width);
});

test('quantity stories update amounts, percentages, and measurement systems', async ({
  page,
}, testInfo) => {
  await page.goto(
    '/iframe.html?id=components-quantity-fields--count&viewMode=story',
    {
      waitUntil: 'domcontentloaded',
    }
  );
  await expect(
    page.getByRole('radio', { name: 'Count', exact: true })
  ).toBeChecked();
  await expect(
    page.getByRole('combobox', { name: 'Unit', exact: true })
  ).toHaveCount(0);
  await page.getByText('Percentage', { exact: true }).click();
  const percentage = page.getByRole('slider', { name: 'Percentage remaining' });
  await expect(percentage).toHaveValue('37.5');
  await percentage.press('ArrowRight');
  await expect(percentage).toHaveValue('50');
  await expect(page.getByText('Estimated: 4 units')).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('quantities.png'),
    fullPage: true,
  });
  await page.getByText('Amount', { exact: true }).click();
  await expect(
    page.getByRole('spinbutton', { name: 'Quantity remaining' })
  ).toHaveValue('4');
  await page.getByText('Metric', { exact: true }).click();
  const unit = page.getByRole('combobox', { name: 'Unit', exact: true });
  await expect(unit).toHaveValue('g');
  await unit.selectOption('kg');
  await expect(unit).toHaveValue('kg');
  await page.getByText('Imperial', { exact: true }).click();
  await expect(unit).toHaveValue('oz');
  await page.getByRole('spinbutton', { name: 'Total quantity' }).fill('10');
  await expect(
    page.getByRole('spinbutton', { name: 'Total quantity' })
  ).toHaveValue('10');
});

test('recipe stories preserve navigation, action placement, and chapter headings', async ({
  page,
}, testInfo) => {
  await page.goto(
    '/iframe.html?id=components-recipe-card--catalog&viewMode=story',
    {
      waitUntil: 'domcontentloaded',
    }
  );
  await expect(
    page.getByRole('heading', { name: 'Chickpea salad', level: 3 })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Chickpea salad', exact: true })
  ).toHaveAttribute('href', '/recipes/recipe-chickpea-salad');
  await expect(page.getByRole('link', { name: 'Edit recipe' })).toHaveAttribute(
    'href',
    '/recipes/recipe-chickpea-salad/edit'
  );
  await expect(
    page.getByText(/Serves 2.*15 min total.*\$4.00 estimated/)
  ).toBeVisible();
  await page.goto(
    '/iframe.html?id=components-recipe-card--discovery&viewMode=story'
  );
  await expect(page.locator('article > button')).toHaveText('Add recipe');
  await expect(page.getByRole('link')).toHaveCount(1);
  await expect(page.locator('a button, a a')).toHaveCount(0);
  await page.goto(
    '/iframe.html?id=components-recipe-card--adding&viewMode=story'
  );
  await expect(page.getByRole('button', { name: 'Adding...' })).toBeDisabled();
  await page.goto(
    '/iframe.html?id=components-recipe-card--chapter&viewMode=story'
  );
  await expect(
    page.getByRole('heading', { name: 'Chickpea salad', level: 2 })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Chickpea salad', exact: true })
  ).toHaveAttribute(
    'href',
    '/recipes/recipe-chickpea-salad?book=book-weeknight'
  );
  await expect(page.getByText('Page 24')).toBeVisible();
  await page.goto(
    '/iframe.html?id=components-recipe-card--long-title&viewMode=story'
  );
  await expect(page.getByRole('heading', { level: 3 })).toBeVisible();
  await expect(page.getByText('No preview image')).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('recipe-card.png'),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth
    )
  ).toBe(true);
});

test('tag stories expose normalized routes, empty state, and wrapping labels', async ({
  page,
}, testInfo) => {
  await page.goto(
    '/iframe.html?id=components-tag-links--default&viewMode=story',
    {
      waitUntil: 'domcontentloaded',
    }
  );
  await expect(
    page.getByRole('link', { name: 'Weeknight meals' })
  ).toHaveAttribute('href', '/tags/weeknight%20meals');
  await page.goto('/iframe.html?id=components-tag-links--empty&viewMode=story');
  await expect(page.getByText('None', { exact: true })).toBeVisible();
  await expect(page.getByRole('link')).toHaveCount(0);
  await page.goto(
    '/iframe.html?id=components-tag-links--long-labels&viewMode=story'
  );
  await expect(page.getByRole('link')).toHaveCount(3);
  await expect(page.locator('#storybook-root')).toContainText(' · ');
  await page.screenshot({
    path: testInfo.outputPath('tags.png'),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth
    )
  ).toBe(true);
});
