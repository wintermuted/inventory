import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  appRoutes,
  expectHeading,
  resolveRoutePath,
  type AppRoute,
} from './routes';
import { skipWithoutCloudSync } from './test-builds';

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

/** Opens a route from a fresh browser and waits for its heading. */
async function openRoute(page: Page, route: AppRoute): Promise<void> {
  await page.goto(await resolveRoutePath(page, route));
  await expectHeading(page, route.heading);
}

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

/**
 * Jumps finite animations and transitions, such as theme color fades, to their
 * end, so the checks that follow see the final colors.
 *
 * Waiting for them to finish instead hung until the test timed out on CI's
 * meal plan pages, where an animation sometimes never finishes.
 *
 * Finishing one transition can start another: a link whose color is inherited
 * also fades its own color, and when the page's fade is finished the link
 * starts a new fade from wherever it had got to. So this keeps finishing until
 * no finite animation is left, up to a few rounds.
 */
async function settleAnimations(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (let round = 0; round < 5; round++) {
      const finite = document
        .getAnimations()
        .filter(
          (animation) =>
            animation.effect?.getComputedTiming().endTime !== Infinity
        );
      if (finite.length === 0) {
        return;
      }
      for (const animation of finite) {
        animation.finish();
      }
    }
  });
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

/** The least contrast a field's boundary needs against what's around it, WCAG 1.4.11. */
const FIELD_BOUNDARY_CONTRAST = 3;

/**
 * Returns each visible, enabled field whose boundary contrasts with the color
 * around it by less than {@link FIELD_BOUNDARY_CONTRAST}, such as
 * `select "Sort by": border #e5e5e5 on #ffffff, 1.26:1`.
 *
 * A field's boundary is its border or its fill, whichever contrasts more. A
 * borderless, transparent input inside a small styled wrapper, such as a
 * search form or tag input, is drawn by the wrapper, so the wrapper is
 * measured instead.
 */
async function faintFieldBoundaries(page: Page): Promise<string[]> {
  await settleAnimations(page);
  return page.evaluate((minimum) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ink = canvas.getContext('2d', { willReadFrequently: true });
    if (!ink) {
      throw new Error('No 2D canvas context');
    }
    type Rgba = { r: number; g: number; b: number; a: number };
    // A canvas resolves any CSS color, including color-mix(), to sRGB.
    const parse = (value: string): Rgba => {
      ink.clearRect(0, 0, 1, 1);
      ink.fillStyle = 'rgba(0, 0, 0, 0)';
      ink.fillStyle = value;
      ink.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ink.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a: a / 255 };
    };
    const over = (top: Rgba, bottom: Rgba): Rgba => ({
      r: top.r * top.a + bottom.r * (1 - top.a),
      g: top.g * top.a + bottom.g * (1 - top.a),
      b: top.b * top.a + bottom.b * (1 - top.a),
      a: 1,
    });
    const linear = (value: number) => {
      const channel = value / 255;
      return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4;
    };
    const luminance = ({ r, g, b }: Rgba) =>
      0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    const contrast = (first: Rgba, second: Rgba) => {
      const [lighter, darker] = [luminance(first), luminance(second)].sort(
        (a, b) => b - a
      );
      return (lighter + 0.05) / (darker + 0.05);
    };
    const hex = ({ r, g, b }: Rgba) =>
      `#${[r, g, b]
        .map((value) => Math.round(value).toString(16).padStart(2, '0'))
        .join('')}`;
    // The color painted behind `element`: its ancestors' backgrounds, stacked.
    const behind = (element: Element): Rgba => {
      const layers: Rgba[] = [];
      for (let node = element.parentElement; node; node = node.parentElement) {
        const color = parse(getComputedStyle(node).backgroundColor);
        if (color.a > 0) {
          layers.push(color);
        }
        if (color.a >= 1) {
          break;
        }
      }
      let color: Rgba =
        layers.at(-1)?.a === 1
          ? (layers.pop() as Rgba)
          : { r: 255, g: 255, b: 255, a: 1 };
      for (let index = layers.length - 1; index >= 0; index -= 1) {
        color = over(layers[index], color);
      }
      return color;
    };
    // The border side or fill that contrasts most with what's around `node`.
    const boundary = (node: Element) => {
      const style = getComputedStyle(node);
      const around = behind(node);
      const fill = over(parse(style.backgroundColor), around);
      let best = { part: 'fill', color: fill, ratio: contrast(fill, around) };
      for (const [width, lineStyle, borderColor] of [
        ['borderTopWidth', 'borderTopStyle', 'borderTopColor'],
        ['borderRightWidth', 'borderRightStyle', 'borderRightColor'],
        ['borderBottomWidth', 'borderBottomStyle', 'borderBottomColor'],
        ['borderLeftWidth', 'borderLeftStyle', 'borderLeftColor'],
      ] as const) {
        if (
          parseFloat(style[width]) >= 1 &&
          !['none', 'hidden'].includes(style[lineStyle])
        ) {
          const color = over(parse(style[borderColor]), around);
          const ratio = contrast(color, around);
          if (ratio > best.ratio) {
            best = { part: 'border', color, ratio };
          }
        }
      }
      return { ...best, around };
    };
    const fields = document.querySelectorAll<HTMLElement>(
      [
        'input:not([type])',
        ...[
          'text',
          'search',
          'email',
          'url',
          'tel',
          'password',
          'number',
          'date',
          'time',
          'datetime-local',
        ].map((type) => `input[type=${type}]`),
        'textarea',
        'select',
      ].join(', ')
    );
    const faint: string[] = [];
    for (const field of Array.from(fields)) {
      if (
        (field as HTMLInputElement).disabled ||
        !field.checkVisibility({
          checkOpacity: true,
          visibilityProperty: true,
        }) ||
        !Array.from(field.getClientRects()).some(
          (rect) => rect.width > 0 && rect.height > 0
        )
      ) {
        continue;
      }
      let measured = boundary(field);
      if (measured.ratio < 1.05) {
        const box = field.getBoundingClientRect();
        for (
          let node = field.parentElement, depth = 0;
          node &&
          depth < 6 &&
          !node.matches('fieldset, section, article, main, body');
          node = node.parentElement, depth += 1
        ) {
          if (
            node.getBoundingClientRect().height > Math.max(box.height * 3, 96)
          ) {
            break;
          }
          const wrapper = boundary(node);
          if (wrapper.ratio >= 1.05) {
            measured = wrapper;
            break;
          }
        }
      }
      if (measured.ratio < minimum) {
        const name = (
          field.getAttribute('aria-label') ??
          (field as HTMLInputElement).labels?.[0]?.textContent ??
          field.getAttribute('placeholder') ??
          ''
        )
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 40);
        faint.push(
          `${field.tagName.toLowerCase()} "${name}": ${measured.part} ${hex(measured.color)} on ${hex(measured.around)}, ${measured.ratio.toFixed(2)}:1`
        );
      }
    }
    return [...new Set(faint)];
  }, FIELD_BOUNDARY_CONTRAST);
}

/** The least contrast small text needs against what's behind it, WCAG 1.4.3. */
const TEXT_CONTRAST = 4.5;

/**
 * Returns each "No preview image" placeholder in the window whose text
 * contrasts by less than {@link TEXT_CONTRAST} with some pixel behind it, such
 * as `"No preview image": #6e6e6e on #e7e7e7, 4.12:1`.
 *
 * The placeholder's text sits on a gradient, which axe can't measure, so it
 * only lists it for review. This screenshots the window with the text hidden
 * and compares the text color with every pixel behind it. Placeholders partly
 * outside the window or under another element, such as the fixed footer, are
 * skipped. When none is in the window, the page scrolls to the first one.
 */
async function faintPlaceholderText(page: Page): Promise<string[]> {
  await settleAnimations(page);
  const texts = page.getByText('No preview image', { exact: true });
  const shown = await texts.evaluateAll((elements) => {
    const inWindow = (element: Element) => {
      const box = element.getBoundingClientRect();
      if (
        box.width === 0 ||
        box.top < 0 ||
        box.left < 0 ||
        box.bottom > window.innerHeight ||
        box.right > window.innerWidth
      ) {
        return false;
      }
      return [
        [box.left + 1, box.top + 1],
        [box.right - 1, box.top + 1],
        [box.left + 1, box.bottom - 1],
        [box.right - 1, box.bottom - 1],
      ].every(([x, y]) => element.contains(document.elementFromPoint(x, y)));
    };
    let visible = elements.filter(inWindow);
    const first = elements.find(
      (element) => element.getBoundingClientRect().width > 0
    );
    if (visible.length === 0 && first) {
      first.scrollIntoView({ block: 'center', behavior: 'instant' });
      visible = elements.filter(inWindow);
    }
    for (const element of visible) {
      (element as HTMLElement).style.visibility = 'hidden';
      element.setAttribute('data-contrast-hidden', '');
    }
    return visible.map((element) => {
      const box = element.getBoundingClientRect();
      return {
        color: getComputedStyle(element).color,
        x: Math.ceil(box.left),
        y: Math.ceil(box.top),
        right: Math.floor(box.right),
        bottom: Math.floor(box.bottom),
      };
    });
  });
  if (shown.length === 0) {
    return [];
  }
  const screenshot = await page.screenshot({
    animations: 'disabled',
    scale: 'css',
  });
  await page.evaluate(() => {
    for (const element of document.querySelectorAll<HTMLElement>(
      '[data-contrast-hidden]'
    )) {
      element.style.removeProperty('visibility');
      element.removeAttribute('data-contrast-hidden');
    }
  });
  return page.evaluate(
    async ([png, boxes, minimum]) => {
      const bytes = Uint8Array.from(atob(png), (char) => char.charCodeAt(0));
      const bitmap = await createImageBitmap(
        new Blob([bytes], { type: 'image/png' })
      );
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) {
        throw new Error('No 2D canvas context');
      }
      context.drawImage(bitmap, 0, 0);
      const pixels = context.getImageData(
        0,
        0,
        bitmap.width,
        bitmap.height
      ).data;
      // A canvas resolves any CSS color, including color-mix(), to sRGB.
      context.clearRect(0, 0, 1, 1);
      const parse = (value: string) => {
        context.fillStyle = value;
        context.fillRect(0, 0, 1, 1);
        const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
        context.clearRect(0, 0, 1, 1);
        return [r, g, b];
      };
      const linear = (value: number) => {
        const channel = value / 255;
        return channel <= 0.04045
          ? channel / 12.92
          : ((channel + 0.055) / 1.055) ** 2.4;
      };
      const luminance = ([r, g, b]: number[]) =>
        0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
      const hex = (rgb: number[]) =>
        `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
      const faint: string[] = [];
      for (const box of boxes) {
        const text = parse(box.color);
        const textLuminance = luminance(text);
        let lowest = { ratio: Infinity, behind: [0, 0, 0] };
        for (let y = box.y; y < box.bottom; y += 1) {
          for (let x = box.x; x < box.right; x += 1) {
            const index = (y * bitmap.width + x) * 4;
            const behind = [
              pixels[index],
              pixels[index + 1],
              pixels[index + 2],
            ];
            const [lighter, darker] = [textLuminance, luminance(behind)].sort(
              (a, b) => b - a
            );
            const ratio = (lighter + 0.05) / (darker + 0.05);
            if (ratio < lowest.ratio) {
              lowest = { ratio, behind };
            }
          }
        }
        if (lowest.ratio < minimum) {
          faint.push(
            `"No preview image": ${hex(text)} on ${hex(lowest.behind)}, ${lowest.ratio.toFixed(2)}:1`
          );
        }
      }
      return [...new Set(faint)];
    },
    [screenshot.toString('base64'), shown, TEXT_CONTRAST] as const
  );
}

/**
 * Scans the current page, and checks its field boundaries and placeholder
 * text, once per flavor of `scheme`.
 */
async function scanFlavors(
  page: Page,
  scheme: (typeof colorSchemes)[number]
): Promise<void> {
  await useColorScheme(page, scheme);
  for (const flavor of flavors) {
    await useFlavor(page, flavor);
    expect.soft(await scan(page), `${scheme} ${flavor.id} theme`).toEqual([]);
    // axe doesn't measure non-text contrast, so field boundaries are checked
    // separately (WCAG 1.4.11).
    expect
      .soft(
        await faintFieldBoundaries(page),
        `${scheme} ${flavor.id} field boundaries below ${FIELD_BOUNDARY_CONTRAST}:1`
      )
      .toEqual([]);
    expect
      .soft(
        await faintPlaceholderText(page),
        `${scheme} ${flavor.id} placeholder text below ${TEXT_CONTRAST}:1`
      )
      .toEqual([]);
  }
}

/**
 * Measures whether the page scrolls sideways, which WCAG 1.4.10 forbids at
 * 320 CSS pixels.
 *
 * @returns An empty list when the page fits, otherwise how far it scrolls and
 * up to five of the innermost elements that stick out of the window.
 */
async function sidewaysScroll(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const html = document.documentElement;
    const width = html.clientWidth;
    if (html.scrollWidth <= width) return [];
    const outside = [...document.body.querySelectorAll('*')].filter(
      (element) => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && (rect.right > width + 1 || rect.left < -1);
      }
    );
    const innermost = outside.filter(
      (element) =>
        !outside.some((other) => other !== element && element.contains(other))
    );
    return [
      `the page scrolls sideways by ${html.scrollWidth - width}px`,
      ...innermost.slice(0, 5).map((element) => {
        const text = (element.textContent ?? '').trim().slice(0, 40);
        return `<${element.localName}${
          element.className && typeof element.className === 'string'
            ? ` class="${element.className}"`
            : ''
        }>${text}`;
      }),
    ];
  });
}

for (const route of appRoutes) {
  for (const scheme of colorSchemes) {
    test(`${route.name} page has no WCAG 2.2 AA violations in ${scheme} themes`, async ({
      page,
    }) => {
      // One full axe scan per flavor.
      test.slow();
      await openRoute(page, route);
      await scanFlavors(page, scheme);
    });
  }

  test(`${route.name} page has no WCAG 2.2 AA violations and fits at 320px wide`, async ({
    page,
  }) => {
    await page.setViewportSize(NARROW_VIEWPORT);
    await openRoute(page, route);
    await page.waitForLoadState('networkidle');
    expect.soft(await sidewaysScroll(page), 'sideways scroll').toEqual([]);
    expect(await scan(page)).toEqual([]);
  });

  // WCAG 2.4.2: the tab names the page, so readers can tell tabs, windows and
  // history entries apart.
  test(`${route.name} page names itself in the browser tab`, async ({
    page,
  }) => {
    await openRoute(page, route);
    await expect(page).toHaveTitle(route.title);
  });
}

test('the browser tab follows the reader from a list page to a detail page and back', async ({
  page,
}) => {
  await page.goto('ingredients');
  await expectHeading(page, 'Ingredients');
  await expect(page).toHaveTitle('Ingredients | Inventory');

  await page
    .getByRole('main')
    .getByRole('link', { name: 'Butter', exact: true })
    .first()
    .click();
  await expectHeading(page, 'Butter');
  await expect(page).toHaveTitle(
    '\u2068Butter\u2069 | \u2068Ingredients\u2069 | Inventory'
  );

  await page.goBack();
  await expectHeading(page, 'Ingredients');
  await expect(page).toHaveTitle('Ingredients | Inventory');
});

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

/**
 * Answers the statement's badge images with a blank image, so its tests don't
 * wait on img.shields.io.
 */
async function stubBadges(page: Page): Promise<void> {
  await page.route('https://img.shields.io/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="20"/>',
    })
  );
}

// The repository is public, so the footer links to the accessibility statement
// on GitHub (corpo's accessibility standard).
test('the footer links to the accessibility statement on GitHub', async ({
  page,
}) => {
  await page.goto('/');
  await expectHeading(page, "Let's eat!");
  const link = page
    .getByRole('contentinfo')
    .getByRole('link', { name: 'Accessibility', exact: true });
  await expect(link).toHaveAttribute(
    'href',
    'https://github.com/wintermuted/inventory/blob/main/docs/accessibility.md'
  );
  await expect(link).toHaveAttribute('hreflang', 'en');
});

// The site also publishes the statement as a page of its own, outside the
// app's routes, that the build renders from docs/accessibility.md.
test('the site publishes the accessibility statement as a page', async ({
  page,
}) => {
  await stubBadges(page);
  await page.goto('accessibility/');

  await expect(page).toHaveTitle('Accessibility statement | Inventory');
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Accessibility statement for Inventory',
    })
  ).toBeVisible();
  // The checks badge links to the latest results, which say the result in
  // text, and reads its JSON from the site's address.
  const checksBadge = page.getByRole('link', { name: 'WCAG 2.2 AA checks' });
  await expect(checksBadge).toHaveAttribute(
    'href',
    'https://github.com/wintermuted/inventory/actions/workflows/ci.yml?query=branch%3Amain'
  );
  await expect(checksBadge.getByRole('img')).toHaveAttribute(
    'src',
    'https://img.shields.io/endpoint?url=https%3A%2F%2Finventory.jnyeholt.io%2Fbadges%2Faccessibility.json'
  );
  // Headings get GitHub's ids, so the manual check badge's link to its
  // section works here as it does on GitHub.
  await page
    .getByRole('link', { name: 'Manual accessibility check: not yet' })
    .click();
  await expect(page).toHaveURL(/#manual-checks$/);
  await expect(
    page.getByRole('heading', { level: 2, name: 'Manual checks' })
  ).toBeInViewport();

  await page.getByRole('link', { name: 'Back to Inventory' }).click();
  await expectHeading(page, "Let's eat!");
});

for (const scheme of colorSchemes) {
  test(`accessibility statement has no WCAG 2.2 AA violations and fits at 320px wide in ${scheme} themes`, async ({
    page,
  }) => {
    test.slow();
    await stubBadges(page);
    await page.goto('accessibility/');
    const heading = page.getByRole('heading', {
      level: 1,
      name: 'Accessibility statement for Inventory',
    });
    for (const viewport of [{ width: 1280, height: 720 }, NARROW_VIEWPORT]) {
      await page.setViewportSize(viewport);
      for (const flavor of flavors) {
        // The statement opens in the theme and flavor the app saved.
        await page.evaluate(
          ([theme, id]) => {
            localStorage.setItem('inventory-theme', theme);
            localStorage.setItem('inventory-theme-flavor', id);
          },
          [scheme, flavor.id] as const
        );
        await page.reload();
        await expect(heading).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute(
          'data-theme',
          scheme
        );
        await expect(page.locator('html')).toHaveAttribute(
          'data-flavor',
          flavor.id
        );
        const label = `${scheme} ${flavor.id} theme at ${viewport.width}px`;
        expect
          .soft(await sidewaysScroll(page), `${label}: sideways scroll`)
          .toEqual([]);
        expect.soft(await scan(page), label).toEqual([]);
      }
    }
  });
}

/** The least contrast the selected flavor's check mark needs, WCAG 1.4.11. */
const FLAVOR_CHECK_CONTRAST = 3;

// WCAG 1.4.1: the selected flavor is marked by a check mark, not only by
// color. The check stays at 320px, where the flavor labels are hidden.
for (const viewport of [{ width: 1280, height: 720 }, NARROW_VIEWPORT]) {
  test(`marks the selected theme flavor with a check mark at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expectHeading(page, "Let's eat!");
    const group = page
      .getByRole('contentinfo')
      .getByRole('group', { name: 'Theme flavor' });
    for (const scheme of colorSchemes) {
      await useColorScheme(page, scheme);
      for (const flavor of flavors) {
        await useFlavor(page, flavor);
        await page.mouse.move(0, 0);
        await settleAnimations(page);
        for (const other of flavors) {
          const button = group.getByRole('button', {
            name: other.label,
            exact: true,
          });
          await expect(
            button.locator('svg'),
            `${scheme} ${flavor.id}: check mark on ${other.label}`
          ).toHaveCount(other.id === flavor.id ? 1 : 0);
        }
        const check = group
          .getByRole('button', { name: flavor.label, exact: true })
          .locator('svg');
        await expect(check).toBeVisible();
        const ratio = await check.evaluate((icon) => {
          const ink = document
            .createElement('canvas')
            .getContext('2d', { willReadFrequently: true });
          if (!ink) {
            throw new Error('No 2D canvas context');
          }
          // A canvas resolves any CSS color, including color-mix(), to sRGB.
          const rgb = (value: string) => {
            ink.clearRect(0, 0, 1, 1);
            ink.fillStyle = value;
            ink.fillRect(0, 0, 1, 1);
            return Array.from(ink.getImageData(0, 0, 1, 1).data.slice(0, 3));
          };
          const linear = (value: number) => {
            const channel = value / 255;
            return channel <= 0.04045
              ? channel / 12.92
              : ((channel + 0.055) / 1.055) ** 2.4;
          };
          const luminance = ([r, g, b]: number[]) =>
            0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
          const button = icon.closest('button') as HTMLElement;
          const [lighter, darker] = [
            luminance(rgb(getComputedStyle(icon).color)),
            luminance(rgb(getComputedStyle(button).backgroundColor)),
          ].sort((a, b) => b - a);
          return (lighter + 0.05) / (darker + 0.05);
        });
        expect
          .soft(ratio, `${scheme} ${flavor.id} check mark contrast`)
          .toBeGreaterThanOrEqual(FLAVOR_CHECK_CONTRAST);
      }
    }
  });
}

/** The lowest contrast {@link lowestCardTitleContrast} has seen so far, kept in the page. */
type ContrastRecord = { ratio: number; detail: string; done: boolean };

/**
 * Switches the app to `scheme` and returns the lowest contrast any discovery
 * card title had against its card on any frame, from the switch until the
 * theme's fades end.
 *
 * A card's fill is translucent, so it's measured over the theme's page
 * background.
 *
 * @returns The lowest ratio and what it was measured between, such as
 * `#0d0d0d on #1b1b1b, 1.06:1`.
 */
async function lowestCardTitleContrast(
  page: Page,
  scheme: (typeof colorSchemes)[number]
): Promise<ContrastRecord> {
  await page.evaluate((target) => {
    const ink = document
      .createElement('canvas')
      .getContext('2d', { willReadFrequently: true });
    if (!ink) {
      throw new Error('No 2D canvas context');
    }
    type Rgba = { r: number; g: number; b: number; a: number };
    // A canvas resolves any CSS color, including color-mix(), to sRGB.
    const parse = (value: string): Rgba => {
      ink.clearRect(0, 0, 1, 1);
      ink.fillStyle = 'rgba(0, 0, 0, 0)';
      ink.fillStyle = value;
      ink.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ink.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a: a / 255 };
    };
    const over = (top: Rgba, bottom: Rgba): Rgba => ({
      r: top.r * top.a + bottom.r * (1 - top.a),
      g: top.g * top.a + bottom.g * (1 - top.a),
      b: top.b * top.a + bottom.b * (1 - top.a),
      a: 1,
    });
    const linear = (value: number) => {
      const channel = value / 255;
      return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4;
    };
    const luminance = ({ r, g, b }: Rgba) =>
      0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    const hex = ({ r, g, b }: Rgba) =>
      `#${[r, g, b]
        .map((value) => Math.round(value).toString(16).padStart(2, '0'))
        .join('')}`;
    const record: ContrastRecord = { ratio: Infinity, detail: '', done: false };
    (
      window as unknown as { cardTitleContrast: ContrastRecord }
    ).cardTitleContrast = record;
    let quietFrames = 0;
    const sample = () => {
      const backdrop = parse(
        getComputedStyle(document.documentElement).getPropertyValue(
          '--wm-color-bg'
        )
      );
      const titles = document.querySelectorAll('main article > a h3');
      if (titles.length === 0) {
        throw new Error('No discovery card titles');
      }
      for (const title of titles) {
        const card = title.closest('article') as HTMLElement;
        const fill = over(
          parse(getComputedStyle(card).backgroundColor),
          backdrop
        );
        const text = parse(getComputedStyle(title).color);
        const [lighter, darker] = [luminance(text), luminance(fill)].sort(
          (a, b) => b - a
        );
        const ratio = (lighter + 0.05) / (darker + 0.05);
        if (ratio < record.ratio) {
          record.ratio = ratio;
          record.detail = `${hex(text)} on ${hex(fill)}, ${ratio.toFixed(2)}:1`;
        }
      }
      const fading = document
        .getAnimations()
        .some(
          (animation) =>
            animation.effect?.getComputedTiming().endTime !== Infinity
        );
      quietFrames =
        document.documentElement.dataset['theme'] === target && !fading
          ? quietFrames + 1
          : 0;
      if (quietFrames >= 3) {
        record.done = true;
      } else {
        requestAnimationFrame(sample);
      }
    };
    requestAnimationFrame(sample);
  }, scheme);
  await useColorScheme(page, scheme);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { cardTitleContrast: ContrastRecord })
            .cardTitleContrast.done
      )
    )
    .toBe(true);
  return page.evaluate(
    () =>
      (window as unknown as { cardTitleContrast: ContrastRecord })
        .cardTitleContrast
  );
}

// WCAG 1.4.3: a card's fill switches at once when the theme changes, so its
// title has to switch with it, not fade in after it. The scans only see the
// colors once the fades end.
test('discovery card titles keep their contrast while the theme changes', async ({
  page,
}) => {
  await page.goto('discovery');
  await expectHeading(page, 'Discovery');
  await expect(page.locator('main article > a h3').first()).toBeVisible();
  for (const scheme of ['dark', 'light'] as const) {
    const lowest = await lowestCardTitleContrast(page, scheme);
    expect
      .soft(lowest.ratio, `switching to ${scheme}: ${lowest.detail}`)
      .toBeGreaterThanOrEqual(TEXT_CONTRAST);
  }
});

/** The least contrast the checked quantity option's ring needs, WCAG 1.4.11. */
const CHECKED_OPTION_CONTRAST = 3;

/**
 * Measures how the checked option of a segmented radio group, such as Quantity
 * type, stands out: the lowest contrast its border has against the group's
 * fill, its own fill and an unchecked option's border.
 *
 * @returns The lowest ratio and what it was measured between, such as
 * `border #d8d8d8 against the group's fill #f7f7f7, 1.33:1`.
 */
async function checkedOptionContrast(
  group: Locator
): Promise<{ ratio: number; detail: string }> {
  await settleAnimations(group.page());
  return group.evaluate((fieldset) => {
    const ink = document
      .createElement('canvas')
      .getContext('2d', { willReadFrequently: true });
    if (!ink) {
      throw new Error('No 2D canvas context');
    }
    type Rgb = [number, number, number];
    // Painting a color over what's behind it resolves any CSS color to sRGB
    // and blends in its transparency.
    const paint = (value: string, behind: Rgb): Rgb => {
      ink.fillStyle = `rgb(${behind.join(' ')})`;
      ink.fillRect(0, 0, 1, 1);
      ink.fillStyle = value;
      ink.fillRect(0, 0, 1, 1);
      const [r, g, b] = ink.getImageData(0, 0, 1, 1).data;
      return [r, g, b];
    };
    const linear = (value: number) => {
      const channel = value / 255;
      return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4;
    };
    const luminance = ([r, g, b]: Rgb) =>
      0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    const contrast = (one: Rgb, other: Rgb) => {
      const [lighter, darker] = [luminance(one), luminance(other)].sort(
        (a, b) => b - a
      );
      return (lighter + 0.05) / (darker + 0.05);
    };
    const hex = (color: Rgb) =>
      `#${color.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
    const radios = [
      ...fieldset.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
    ];
    const checked = radios.find((radio) => radio.checked);
    const unchecked = radios.find((radio) => !radio.checked);
    const options = checked?.closest('label')?.parentElement;
    if (!checked || !unchecked || !options) {
      throw new Error('Expected a checked and an unchecked option');
    }
    const groupFill = paint(
      getComputedStyle(options).backgroundColor,
      [255, 255, 255]
    );
    const edge = (radio: HTMLInputElement) => {
      const style = getComputedStyle(radio.nextElementSibling as Element);
      const fill = paint(style.backgroundColor, groupFill);
      return {
        fill,
        border: paint(style.borderTopColor, fill),
        width: Number.parseFloat(style.borderTopWidth),
      };
    };
    const on = edge(checked);
    const off = edge(unchecked);
    if (!on.width) {
      return { ratio: 1, detail: 'the checked option has no border' };
    }
    return [
      { against: "the group's fill", color: groupFill },
      { against: 'its own fill', color: on.fill },
      { against: "an unchecked option's border", color: off.border },
    ]
      .map(({ against, color }) => {
        const ratio = contrast(on.border, color);
        return {
          ratio,
          detail: `border ${hex(on.border)} against ${against} ${hex(color)}, ${ratio.toFixed(2)}:1`,
        };
      })
      .reduce((lowest, next) => (next.ratio < lowest.ratio ? next : lowest));
  });
}

// WCAG 1.4.11: the checked options of the quantity dialogs' segmented groups
// are marked by a ring that meets 3:1 in every theme and in forced colors,
// not by a fill and hue that sit close to the group's own.
for (const { name, open, groupNames } of [
  {
    name: 'quantity',
    open: openButterQuantity,
    groupNames: ['Quantity type', 'Enter remaining as'],
  },
  {
    name: 'purchase quantity',
    open: openShoppingQuantity,
    groupNames: ['Quantity type'],
  },
]) {
  test(`marks the checked ${name} options with a 3:1 ring in every theme`, async ({
    page,
  }) => {
    const dialog = await open(page);
    const expectRings = async (theme: string) => {
      for (const groupName of groupNames) {
        const { ratio, detail } = await checkedOptionContrast(
          dialog.getByRole('group', { name: groupName })
        );
        expect
          .soft(ratio, `${theme}, ${groupName}: ${detail}`)
          .toBeGreaterThanOrEqual(CHECKED_OPTION_CONTRAST);
      }
    };
    for (const scheme of colorSchemes) {
      for (const flavor of flavors) {
        // The open dialog makes the footer's theme buttons inert, and the app
        // applies a theme only as these attributes, so set them directly.
        await page.evaluate(
          ([theme, id]) => {
            document.documentElement.dataset.theme = theme;
            document.documentElement.dataset.flavor = id;
          },
          [scheme, flavor.id] as const
        );
        await expectRings(`${scheme} ${flavor.id}`);
      }
    }
    for (const scheme of colorSchemes) {
      await page.emulateMedia({ forcedColors: 'active', colorScheme: scheme });
      await expectRings(`forced colors, ${scheme}`);
    }
  });
}

/**
 * The window sizes for the footer focus check: one where the fixed footer
 * fits on one line, and one where it wraps to two.
 */
const FIXED_FOOTER_VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 800, height: 600 },
];

/**
 * Waits for the images the reader can see to finish loading. A cover image
 * with no set size moves the content under it when it loads. Images clipped
 * out of view, such as lazy ones further along a card row, don't count.
 */
async function waitForVisibleImages(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(() =>
        Promise.all(
          Array.from(
            document.images,
            (image) =>
              new Promise<boolean>((resolve) => {
                const observer = new IntersectionObserver((entries) => {
                  observer.disconnect();
                  resolve(
                    entries.some((entry) => entry.isIntersecting) &&
                      !image.complete
                  );
                });
                observer.observe(image);
              })
          )
        ).then((loading) => loading.filter(Boolean).length)
      )
    )
    .toBe(0);
}

/**
 * Presses Tab from the top of the page until focus reaches the footer.
 *
 * @returns Each focused element that the footer overlaps, and by how many
 * pixels.
 * @throws `Error` if focus doesn't reach the footer within 300 presses.
 */
async function focusStopsUnderFooter(page: Page): Promise<string[]> {
  const covered: string[] = [];
  for (let press = 0; press < 300; press++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const footer = document.querySelector('footer');
      const focused = document.activeElement;
      if (!footer || !focused || footer.contains(focused)) {
        return undefined;
      }
      if (focused === document.body) {
        return { label: 'body', overlap: 0 };
      }
      const name =
        focused.getAttribute('aria-label') ??
        focused.textContent?.trim().replace(/\s+/g, ' ').slice(0, 40);
      return {
        label: `${focused.tagName.toLowerCase()} "${name}"`,
        overlap:
          focused.getBoundingClientRect().bottom -
          footer.getBoundingClientRect().top,
      };
    });
    if (!stop) {
      return covered;
    }
    if (stop.overlap > 0.5) {
      covered.push(`${stop.label}: ${Math.round(stop.overlap)}px`);
    }
  }
  throw new Error('focus did not reach the footer within 300 Tab presses');
}

for (const route of appRoutes) {
  test(`${route.name} page keeps keyboard focus clear of the fixed footer`, async ({
    page,
  }) => {
    const path = await resolveRoutePath(page, route);
    for (const viewport of FIXED_FOOTER_VIEWPORTS) {
      await page.setViewportSize(viewport);
      await page.goto(path);
      await expectHeading(page, route.heading);
      await waitForVisibleImages(page);
      await expect(page.getByRole('contentinfo')).toHaveCSS(
        'position',
        'fixed'
      );
      expect
        .soft(
          await focusStopsUnderFooter(page),
          `focus under the footer at ${viewport.width}×${viewport.height}`
        )
        .toEqual([]);
    }
  });
}

/**
 * Returns how many pixels of the focused element's height don't show, two
 * frames after focus moved: under the fixed footer, or past the edge of a
 * scrolling ancestor that clips it.
 */
function hiddenFocusPixels(page: Page): Promise<number> {
  return page.evaluate(async () => {
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    );
    const focused = document.activeElement;
    const footer = document.querySelector('footer');
    if (!focused || !footer) {
      throw new Error('Nothing is focused, or the page has no footer');
    }
    const rect = focused.getBoundingClientRect();
    let top = rect.top;
    let bottom = Math.min(rect.bottom, footer.getBoundingClientRect().top);
    for (
      let ancestor = focused.parentElement;
      ancestor && ancestor !== document.body;
      ancestor = ancestor.parentElement
    ) {
      if (getComputedStyle(ancestor).overflowY !== 'visible') {
        const clip = ancestor.getBoundingClientRect();
        top = Math.max(top, clip.top);
        bottom = Math.min(bottom, clip.bottom);
      }
    }
    return Math.round(rect.height - Math.max(0, bottom - top));
  });
}

// Focus can jump far into the meal ideas, as Shift+Tab from the footer or a
// screen reader does. Every idea must already have its real height when it
// does, or the ideas around the focused one grow a frame later and can push
// it out of view (WCAG 2.4.11).
test('the meal ideas keep their height when focus jumps into them', async ({
  page,
}) => {
  for (const viewport of FIXED_FOOTER_VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.goto('meal-plan');
    await expectHeading(page, 'Meal plan');
    await waitForVisibleImages(page);
    const ideas = page
      .getByRole('complementary')
      .getByRole('tabpanel', { name: 'Meal ideas' })
      .getByRole('article');
    const heights = () =>
      ideas.evaluateAll((articles) =>
        articles.map((article) =>
          Math.round(article.getBoundingClientRect().height)
        )
      );
    const before = await heights();
    await ideas.last().getByRole('link').focus();
    const hidden = await hiddenFocusPixels(page);
    const size = `${viewport.width}×${viewport.height}`;
    expect.soft(await heights(), `idea heights at ${size}`).toEqual(before);
    expect.soft(hidden, `pixels of the focused idea hidden at ${size}`).toBe(0);
  }
});

/**
 * The window sizes for the header focus check: a phone, where the menu
 * replaces the navigation, and a window where the header shows it.
 */
const STICKY_HEADER_VIEWPORTS = [
  { width: 375, height: 667 },
  { width: 800, height: 600 },
];

/**
 * Presses Shift+Tab from the footer's last control until focus reaches the
 * header.
 *
 * @returns Each focused element that the header overlaps, and by how many
 * pixels.
 * @throws `Error` if focus doesn't reach the header within 300 presses.
 */
async function focusStopsUnderHeader(page: Page): Promise<string[]> {
  await page.locator('footer').locator('a, button').last().focus();
  const covered: string[] = [];
  for (let press = 0; press < 300; press++) {
    await page.keyboard.press('Shift+Tab');
    const stop = await page.evaluate(() => {
      const header = document.querySelector('header');
      const focused = document.activeElement;
      if (!header || !focused || header.contains(focused)) {
        return undefined;
      }
      if (focused === document.body) {
        return { label: 'body', overlap: 0 };
      }
      const name =
        focused.getAttribute('aria-label') ??
        focused.textContent?.trim().replace(/\s+/g, ' ').slice(0, 40);
      return {
        label: `${focused.tagName.toLowerCase()} "${name}"`,
        overlap:
          header.getBoundingClientRect().bottom -
          focused.getBoundingClientRect().top,
      };
    });
    if (!stop) {
      return covered;
    }
    if (stop.overlap > 0.5) {
      covered.push(`${stop.label}: ${Math.round(stop.overlap)}px`);
    }
  }
  throw new Error(
    'focus did not reach the header within 300 Shift+Tab presses'
  );
}

for (const route of appRoutes) {
  test(`${route.name} page keeps keyboard focus clear of the sticky header`, async ({
    page,
  }) => {
    const path = await resolveRoutePath(page, route);
    for (const viewport of STICKY_HEADER_VIEWPORTS) {
      await page.setViewportSize(viewport);
      await page.goto(path);
      await expectHeading(page, route.heading);
      await waitForVisibleImages(page);
      await expect(page.getByRole('banner')).toHaveCSS('position', 'sticky');
      expect
        .soft(
          await focusStopsUnderHeader(page),
          `focus under the header at ${viewport.width}×${viewport.height}`
        )
        .toEqual([]);
    }
  });
}

/**
 * A state a page reaches only after interaction, such as an open dialog, and
 * how to reach it from a fresh browser.
 */
interface InteractiveState {
  /** The name shown in test titles. */
  name: string;
  /** Opens the state and waits until it shows. */
  open: (page: Page) => Promise<void>;
  /**
   * The control the state focuses with the keyboard, when the state is about
   * its focus indicator, and the box the indicator is drawn around, such as a
   * search field's form. The box defaults to the control.
   */
  focused?: (page: Page) => { control: Locator; box?: Locator };
  /**
   * The control the state hovers with the pointer, when the state is about a
   * hover style. The pointer stays on it while every flavor is scanned.
   */
  hovered?: (page: Page) => Locator;
}

/** The least contrast a focus indicator needs against what it covers, WCAG 1.4.11. */
const FOCUS_INDICATOR_CONTRAST = 3;

/**
 * Returns the edges of `box`'s focus outline that an ancestor which scrolls or
 * hides its overflow cuts off, such as "top of div._pageTabs_1a2b3_755".
 */
async function clippedFocusOutlineEdges(box: Locator): Promise<string[]> {
  return box.evaluate((element) => {
    const style = getComputedStyle(element);
    const reach =
      parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    const outline = element.getBoundingClientRect();
    const edges: string[] = [];
    for (
      let ancestor = element.parentElement;
      ancestor && ancestor !== document.body;
      ancestor = ancestor.parentElement
    ) {
      const { overflowX, overflowY } = getComputedStyle(ancestor);
      if (overflowX === 'visible' && overflowY === 'visible') {
        continue;
      }
      const frame = ancestor.getBoundingClientRect();
      const top = frame.top + ancestor.clientTop;
      const start = frame.left + ancestor.clientLeft;
      const name = `${ancestor.tagName.toLowerCase()}.${ancestor.classList[0] ?? ''}`;
      if (outline.top - reach < top - 0.5) {
        edges.push(`top of ${name}`);
      }
      if (outline.bottom + reach > top + ancestor.clientHeight + 0.5) {
        edges.push(`bottom of ${name}`);
      }
      if (outline.left - reach < start - 0.5) {
        edges.push(`left of ${name}`);
      }
      if (outline.right + reach > start + ancestor.clientWidth + 0.5) {
        edges.push(`right of ${name}`);
      }
    }
    return edges;
  });
}

/** Moves focus to `control` with Tab and Shift+Tab, as a keyboard user would. */
async function focusWithKeyboard(page: Page, control: Locator): Promise<void> {
  await control.scrollIntoViewIfNeeded();
  await control.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(control).toBeFocused();
  expect(
    await control.evaluate((element) => element.matches(':focus-visible'))
  ).toBe(true);
}

/**
 * Screenshots `box` and the 8px around it with `control` focused and then
 * unfocused, counts the pixels whose color changes by at least
 * {@link FOCUS_INDICATOR_CONTRAST}, and focuses `control` again.
 *
 * @returns The focused screenshot, the count, and the box's perimeter in
 *   pixels: the area of a 1px ring around it.
 */
async function measureFocusIndicator(
  page: Page,
  control: Locator,
  box: Locator
): Promise<{ screenshot: Buffer; changed: number; perimeter: number }> {
  await settleAnimations(page);
  const bounds = await box.boundingBox();
  if (!bounds) {
    throw new Error('The focused control has no box');
  }
  const x = Math.max(0, bounds.x - 8);
  const y = Math.max(0, bounds.y - 8);
  const clip = {
    x,
    y,
    width: bounds.x + bounds.width + 8 - x,
    height: bounds.y + bounds.height + 8 - y,
  };
  const screenshot = await page.screenshot({ clip, animations: 'disabled' });
  await control.blur();
  await settleAnimations(page);
  const unfocused = await page.screenshot({ clip, animations: 'disabled' });
  await focusWithKeyboard(page, control);
  const changed = await page.evaluate(
    async ([focusedPng, unfocusedPng, minimum]) => {
      const pixels = async (base64: string) => {
        const bytes = Uint8Array.from(atob(base64), (char) =>
          char.charCodeAt(0)
        );
        const bitmap = await createImageBitmap(
          new Blob([bytes], { type: 'image/png' })
        );
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext('2d');
        if (!context) {
          throw new Error('No 2D canvas context');
        }
        context.drawImage(bitmap, 0, 0);
        return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
      };
      const [focused, unfocused] = await Promise.all([
        pixels(focusedPng),
        pixels(unfocusedPng),
      ]);
      const linear = (value: number) => {
        const channel = value / 255;
        return channel <= 0.04045
          ? channel / 12.92
          : ((channel + 0.055) / 1.055) ** 2.4;
      };
      const luminance = (data: Uint8ClampedArray, index: number) =>
        0.2126 * linear(data[index]) +
        0.7152 * linear(data[index + 1]) +
        0.0722 * linear(data[index + 2]);
      let count = 0;
      for (let index = 0; index < focused.length; index += 4) {
        const [lighter, darker] = [
          luminance(focused, index),
          luminance(unfocused, index),
        ].sort((a, b) => b - a);
        if ((lighter + 0.05) / (darker + 0.05) >= minimum) {
          count += 1;
        }
      }
      return count;
    },
    [
      screenshot.toString('base64'),
      unfocused.toString('base64'),
      FOCUS_INDICATOR_CONTRAST,
    ] as const
  );
  return {
    screenshot,
    changed,
    perimeter: Math.round(2 * (bounds.width + bounds.height)),
  };
}

/** The time the meal-plan states use, matching the meal-plan flow tests. */
const MEAL_PLAN_TIME = new Date('2026-04-02T15:30:00');

/** Opens a page from a fresh browser and waits for its heading. */
async function openPage(page: Page, path: string, heading: string) {
  await page.goto(path);
  await expectHeading(page, heading);
}

/** Opens the meal plan at {@link MEAL_PLAN_TIME}. */
async function openMealPlan(page: Page): Promise<void> {
  await page.clock.setFixedTime(MEAL_PLAN_TIME);
  await openPage(page, 'meal-plan', 'Meal plan');
}

/** Opens the meal chooser for the first day's breakfast. */
async function openMealChooser(page: Page) {
  await openMealPlan(page);
  await page
    .getByRole('region', { name: 'Seven day meal calendar' })
    .getByRole('article')
    .first()
    .getByRole('region', { name: 'Breakfast' })
    .getByRole('button', { name: 'Add' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Add to Breakfast' });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Chooses a leftover in the meal chooser and returns its portion dialog. */
async function openPortionDialog(page: Page, leftover: string) {
  const chooser = await openMealChooser(page);
  await chooser.getByPlaceholder('Search leftovers and recipes').fill(leftover);
  await chooser.getByRole('button', { name: `Add ${leftover}` }).click();
  const dialog = page.getByRole('dialog', { name: leftover });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Opens the out-of-stock Eggs purchase quantity dialog. */
async function openShoppingQuantity(page: Page) {
  await openPage(page, 'meal-plan/shopping-list', 'Shopping list');
  const addEggs = page
    .getByRole('region', { name: 'Out-of-stock suggestions' })
    .getByRole('button', { name: 'Add Eggs to shopping list' });
  if (await addEggs.isVisible()) {
    await addEggs.click();
  }
  await page
    .getByRole('region', { name: 'Shopping list' })
    .getByRole('button', { name: 'Set purchase quantity for Eggs' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'How much Eggs?' });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Opens a button's dialog on a page and waits for it. */
async function openDialog(
  page: Page,
  path: string,
  heading: string,
  button: string,
  dialog: string
) {
  await openPage(page, path, heading);
  await page.getByRole('button', { name: button, exact: true }).click();
  const opened = page.getByRole('dialog', { name: dialog });
  await expect(opened).toBeVisible();
  return opened;
}

/** Opens the Butter quantity dialog on the ingredients page. */
function openButterQuantity(page: Page) {
  return openDialog(
    page,
    'ingredients',
    'Ingredients',
    'Edit quantity for Butter',
    'Edit Butter quantity'
  );
}

/**
 * Dialogs, popovers, the search typeahead, validation errors and saved edits:
 * every state the page scans can't reach on load.
 */
const interactiveStates: InteractiveState[] = [
  {
    name: 'global search typeahead',
    open: async (page) => {
      // Reached with the keyboard: typing opens the suggestions and the arrow
      // keys highlight one, so the scan sees the highlighted option too.
      await openPage(page, './', "Let's eat!");
      const input = page
        .getByRole('search', { name: 'Global search' })
        .getByRole('combobox', { name: 'Global search' });
      await input.focus();
      await page.keyboard.type('Butter');
      const options = page
        .getByRole('listbox', { name: 'Search suggestions' })
        .getByRole('option');
      await expect(options.nth(1)).toBeVisible();
      await input.press('ArrowDown');
      await input.press('ArrowDown');
      await expect(input).toHaveAttribute(
        'aria-activedescendant',
        (await options.nth(1).getAttribute('id')) ?? ''
      );
    },
  },
  {
    name: 'add ingredient dialog',
    open: async (page) => {
      await openDialog(
        page,
        'ingredients',
        'Ingredients',
        'Add ingredient',
        'Add ingredient'
      );
    },
  },
  {
    name: 'custom ingredient form',
    open: async (page) => {
      const dialog = await openDialog(
        page,
        'ingredients',
        'Ingredients',
        'Add ingredient',
        'Add ingredient'
      );
      await dialog.getByRole('tab', { name: 'Custom ingredient' }).click();
      await expect(dialog.getByLabel('Name')).toBeVisible();
    },
  },
  {
    name: 'ingredient quantity dialog',
    open: async (page) => {
      await openButterQuantity(page);
    },
  },
  {
    name: 'ingredient quantity validation error',
    open: async (page) => {
      const dialog = await openButterQuantity(page);
      await dialog.getByLabel('Total quantity').fill('1');
      await dialog.getByLabel('Quantity remaining').fill('5');
      await dialog.getByRole('button', { name: 'Save quantity' }).click();
      await expect(dialog.getByRole('alert')).toBeVisible();
    },
  },
  {
    name: 'ingredients after a saved quantity',
    open: async (page) => {
      const dialog = await openButterQuantity(page);
      await dialog.getByLabel('Total quantity').fill('4');
      await dialog.getByLabel('Quantity remaining').fill('3');
      await dialog.getByRole('button', { name: 'Save quantity' }).click();
      await expect(dialog).toBeHidden();
      await expect(
        page.getByRole('checkbox', { name: /^Butter/ }).locator('..')
      ).toContainText('3 of 4');
    },
  },
  {
    name: 'preview image dialog',
    open: async (page) => {
      await openDialog(
        page,
        'ingredients',
        'Ingredients',
        'Edit image for Butter',
        'Edit Butter preview image'
      );
    },
  },
  {
    name: 'add tool dialog',
    open: async (page) => {
      await openDialog(
        page,
        'tools',
        'Cooking tools',
        'Add tool',
        'Add a custom tool'
      );
    },
  },
  {
    name: 'tool capacity dialog',
    open: async (page) => {
      await openPage(page, 'tools', 'Cooking tools');
      await page
        .getByRole('checkbox', { name: 'Food storage container', exact: true })
        .check();
      await page
        .getByRole('button', {
          name: 'Edit capacity for Food storage container',
        })
        .click();
      await expect(
        page.getByRole('dialog', {
          name: 'Edit Food storage container capacity',
        })
      ).toBeVisible();
    },
  },
  {
    name: 'ingredient detail quantity dialog',
    open: async (page) => {
      await openPage(page, 'ingredients', 'Ingredients');
      await page
        .getByRole('main')
        .getByRole('link', { name: 'Butter', exact: true })
        .first()
        .click();
      await expectHeading(page, 'Butter');
      await page.getByRole('button', { name: 'Update quantity' }).click();
      await expect(
        page.getByRole('dialog', { name: 'Update Butter quantity' })
      ).toBeVisible();
    },
  },
  {
    name: 'ingredient detail after a saved edit',
    open: async (page) => {
      await openPage(page, 'ingredients', 'Ingredients');
      await page
        .getByRole('main')
        .getByRole('link', { name: 'Butter', exact: true })
        .first()
        .click();
      await expectHeading(page, 'Butter');
      await page.getByRole('link', { name: 'Edit', exact: true }).click();
      await page.getByLabel('Tags').fill('dairy, favorite');
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expectHeading(page, 'Butter');
      await expect(page.getByText('dairy, favorite')).toBeVisible();
    },
  },
  {
    name: 'add location dialog',
    open: async (page) => {
      await openDialog(
        page,
        'locations',
        'Locations',
        'Add location',
        'Add location'
      );
    },
  },
  {
    name: 'location validation error',
    open: async (page) => {
      const dialog = await openDialog(
        page,
        'locations',
        'Locations',
        'Add location',
        'Add location'
      );
      await dialog.getByLabel('Location name').fill('Pantry');
      await dialog.getByRole('button', { name: 'Save location' }).click();
      await expect(dialog.getByRole('alert')).toBeVisible();
    },
  },
  {
    name: 'edit location dialog',
    open: async (page) => {
      await openDialog(
        page,
        'locations',
        'Locations',
        'Edit Pantry',
        'Edit location'
      );
    },
  },
  {
    name: 'add leftovers dialog',
    open: async (page) => {
      await openDialog(
        page,
        'leftovers',
        'Leftovers',
        'Add leftovers',
        'Add leftovers'
      );
    },
  },
  {
    name: 'edit leftovers dialog',
    open: async (page) => {
      await openDialog(
        page,
        'leftovers',
        'Leftovers',
        'Edit Garlic Butter Rice',
        'Edit leftovers'
      );
    },
  },
  {
    name: 'meal chooser dialog',
    open: async (page) => {
      await openMealChooser(page);
    },
  },
  {
    name: 'missing supplies popover',
    open: async (page) => {
      const chooser = await openMealChooser(page);
      await chooser
        .getByPlaceholder('Search leftovers and recipes')
        .fill('Fluffy Milk Pancakes');
      await chooser
        .getByRole('button', { name: 'Add Fluffy Milk Pancakes' })
        .click();
      await expect(chooser).toBeHidden();
      await page
        .getByRole('region', { name: 'Seven day meal calendar' })
        .getByRole('listitem')
        .filter({ hasText: 'Fluffy Milk Pancakes' })
        .getByRole('button', { name: 'Needs supplies' })
        .first()
        .click();
      await expect(
        page.getByRole('dialog', {
          name: 'Missing supplies for Fluffy Milk Pancakes',
        })
      ).toBeVisible();
    },
  },
  {
    name: 'meal idea preview dialog',
    open: async (page) => {
      await openMealPlan(page);
      await page
        .getByRole('complementary')
        .getByRole('tabpanel', { name: 'Meal ideas' })
        .getByRole('link', { name: 'Vegetable Soup', exact: true })
        .click();
      await expect(
        page.getByRole('dialog', { name: 'Vegetable Soup' })
      ).toBeVisible();
    },
  },
  {
    name: 'leftover portion dialog',
    open: async (page) => {
      await openPortionDialog(page, 'Vegetable Soup');
    },
  },
  {
    name: 'meal move dialog',
    open: async (page) => {
      // Reached with the keyboard: a planned meal's Move button opens it.
      const chooser = await openMealChooser(page);
      await chooser
        .getByPlaceholder('Search leftovers and recipes')
        .fill('Fluffy Milk Pancakes');
      await chooser
        .getByRole('button', { name: 'Add Fluffy Milk Pancakes' })
        .click();
      await expect(chooser).toBeHidden();
      await page
        .getByRole('region', { name: 'Seven day meal calendar' })
        .getByRole('button', { name: /^Move Fluffy Milk Pancakes from/ })
        .press('Enter');
      await expect(
        page
          .getByRole('dialog', { name: 'Move Fluffy Milk Pancakes' })
          .getByLabel('Day')
      ).toBeFocused();
    },
  },
  {
    name: 'leftover allocation dialog',
    open: async (page) => {
      // The editor opens on a leftover candidate whose portions are all
      // planned, so plan it and then move it back to the candidates.
      await openMealPlan(page);
      const candidates = page.getByRole('region', {
        name: 'Meal plan candidates',
      });
      const lunch = page
        .getByRole('region', { name: 'Seven day meal calendar' })
        .getByRole('article')
        .first()
        .getByRole('region', { name: 'Lunch' });
      await page
        .getByRole('complementary')
        .getByRole('tabpanel', { name: 'Meal ideas' })
        .getByRole('button', {
          name: 'Add Easy Butter Cookies leftover to meal plan candidates',
        })
        .click();
      await candidates
        .getByRole('button', {
          name: 'Plan Easy Butter Cookies leftover for a day and meal time',
        })
        .click();
      const plan = page.getByRole('dialog', {
        name: 'Plan Easy Butter Cookies',
      });
      await plan.getByLabel('Meal time').selectOption('lunch');
      await plan.getByRole('button', { name: 'Plan meal' }).click();
      const portions = page.getByRole('dialog', {
        name: 'Easy Butter Cookies',
      });
      const amount = portions.getByLabel('portions to use');
      await amount.fill((await amount.getAttribute('max')) ?? '6');
      await portions.getByRole('button', { name: 'Add to meal plan' }).click();
      await lunch
        .getByRole('button', { name: /^Move Easy Butter Cookies from Lunch/ })
        .click();
      await page
        .getByRole('dialog', { name: 'Move Easy Butter Cookies' })
        .getByRole('button', { name: 'Move to candidates' })
        .click();
      await candidates
        .getByRole('button', {
          name: 'Edit allocations for Easy Butter Cookies',
        })
        .click();
      await expect(
        page.getByRole('dialog', {
          name: 'Edit allocations for Easy Butter Cookies',
        })
      ).toBeVisible();
    },
  },
  {
    name: 'shopping quantity dialog',
    open: async (page) => {
      await openShoppingQuantity(page);
    },
  },
  {
    name: 'create cookbook dialog',
    open: async (page) => {
      await openDialog(
        page,
        'recipes/cookbooks',
        'Cookbooks',
        'Create cookbook',
        'Create cookbook'
      );
    },
  },
  {
    name: 'edit cookbook dialog',
    open: async (page) => {
      const create = await openDialog(
        page,
        'recipes/cookbooks',
        'Cookbooks',
        'Create cookbook',
        'Create cookbook'
      );
      await create.getByLabel('Title').fill('Weeknight Wins');
      await create
        .getByLabel('Description')
        .fill('Favorite recipes for busy weeknights.');
      await create
        .getByLabel('Cover image URL')
        .fill('https://example.com/weeknight-wins.png');
      await create.getByLabel('Category').fill('Dinner');
      await create.getByRole('button', { name: 'Create recipe book' }).click();
      await expect(create).toBeHidden();
      await page.getByRole('link', { name: 'Weeknight Wins' }).first().click();
      await expectHeading(page, 'Weeknight Wins');
      await page.getByRole('button', { name: 'Edit cookbook' }).click();
      await expect(
        page.getByRole('dialog', { name: 'Edit cookbook' })
      ).toBeVisible();
    },
  },
  {
    name: 'recipe validation error',
    open: async (page) => {
      await openPage(page, 'recipes/new', 'New recipe');
      await page.getByRole('textbox', { name: 'Recipe title' }).fill('Toast');
      await page.getByLabel('Instructions').fill('Toast the bread.');
      // The app accepts only http and https image URLs.
      await page
        .getByLabel('Preview image URL')
        .fill('ftp://example.com/toast.png');
      await page.getByRole('button', { name: 'Save recipe' }).click();
      await expect(page.getByRole('alert')).toBeVisible();
    },
  },
  {
    name: 'focused ingredient checkbox',
    open: (page) => openPage(page, 'ingredients', 'Ingredients'),
    focused: (page) => ({
      control: page.getByRole('checkbox', { name: /^Butter/ }),
    }),
  },
  {
    name: 'focused sort select',
    open: (page) => openPage(page, 'ingredients', 'Ingredients'),
    focused: (page) => ({
      control: page.getByRole('combobox', { name: 'Sort by' }),
    }),
  },
  {
    name: 'focused header search',
    open: (page) => openPage(page, './', "Let's eat!"),
    focused: (page) => {
      const box = page.getByRole('search', { name: 'Global search' });
      return {
        control: box.getByRole('combobox', { name: 'Global search' }),
        box,
      };
    },
  },
  {
    name: 'focused selected tab',
    open: (page) => openPage(page, 'recipes/cookbooks', 'Cookbooks'),
    focused: (page) => ({
      control: page
        .getByRole('tablist', { name: 'Recipe sections' })
        .getByRole('tab', { name: 'Cookbooks' }),
    }),
  },
  {
    name: 'focused Primary Neutral button',
    open: (page) => openPage(page, 'ingredients', 'Ingredients'),
    focused: (page) => ({
      control: page.getByRole('button', { name: 'Add ingredient' }),
    }),
  },
  {
    name: 'hovered shopping suggestion Add button',
    open: (page) => openPage(page, 'meal-plan/shopping-list', 'Shopping list'),
    hovered: (page) =>
      page.getByRole('button', { name: 'Add Butter to shopping list' }),
  },
  {
    name: 'hovered meal time label',
    open: openMealPlan,
    hovered: (page) =>
      page
        .getByRole('region', { name: 'Seven day meal calendar' })
        .getByRole('button', { name: /^Collapse Lunch .+ swim lane$/ }),
  },
  {
    name: 'hovered Primary button',
    open: async (page) => {
      await openPage(page, 'settings', 'Settings');
      // Cloud sync has the page's only primary buttons.
      await skipWithoutCloudSync(page);
    },
    hovered: (page) => page.getByRole('button', { name: 'Connect and sync' }),
  },
  {
    name: 'backup restore review',
    open: async (page) => {
      await openPage(page, 'settings', 'Settings');
      const section = page.getByRole('region', { name: 'Back up and restore' });
      const download = page.waitForEvent('download');
      await section.getByRole('button', { name: 'Back up all data' }).click();
      const backup = await (await download).path();
      const chooser = page.waitForEvent('filechooser');
      await section
        .getByRole('button', { name: 'Restore from backup' })
        .click();
      await (await chooser).setFiles(backup);
      await expect(
        section.getByRole('group', { name: 'Replace your inventory?' })
      ).toBeVisible();
    },
  },
];

for (const state of interactiveStates) {
  for (const scheme of colorSchemes) {
    test(`${state.name} has no WCAG 2.2 AA violations${state.focused ? ' and a visible focus indicator' : ''} in ${scheme} themes`, async ({
      page,
    }, testInfo) => {
      // One full axe scan per flavor; the meal plan states take over 30
      // seconds on an idle machine.
      test.setTimeout(180_000);
      await page.addInitScript(
        (saved) => localStorage.setItem('inventory-theme', saved),
        scheme
      );
      await state.open(page);
      await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
      const focus = state.focused?.(page);
      if (focus) {
        await focusWithKeyboard(page, focus.control);
        expect
          .soft(
            await clippedFocusOutlineEdges(focus.box ?? focus.control),
            'focus outline edges cut off by a scrolling or clipping ancestor'
          )
          .toEqual([]);
      }
      await state.hovered?.(page).hover();
      for (const flavor of flavors) {
        // A modal dialog makes the footer's flavor buttons inert, and the app
        // applies a flavor only as this attribute, so set it directly.
        await page.evaluate((id) => {
          document.documentElement.dataset.flavor = id;
        }, flavor.id);
        expect
          .soft(await scan(page), `${scheme} ${flavor.id} theme`)
          .toEqual([]);
        expect
          .soft(
            await faintFieldBoundaries(page),
            `${scheme} ${flavor.id} field boundaries below ${FIELD_BOUNDARY_CONTRAST}:1`
          )
          .toEqual([]);
        if (focus) {
          const { screenshot, changed, perimeter } =
            await measureFocusIndicator(
              page,
              focus.control,
              focus.box ?? focus.control
            );
          await testInfo.attach(`${scheme} ${flavor.id} focused`, {
            body: screenshot,
            contentType: 'image/png',
          });
          // At least a 1px ring around the box must change by 3:1.
          expect
            .soft(
              changed,
              `${scheme} ${flavor.id} pixels changed by ${FOCUS_INDICATOR_CONTRAST}:1 on focus`
            )
            .toBeGreaterThanOrEqual(perimeter);
        }
      }
    });
  }
}

/**
 * Short windows, where the header and footer scroll with the page: a phone in
 * landscape, and a 1280 × 900 window at 200% zoom.
 */
const SHORT_VIEWPORTS = [
  { width: 915, height: 412 },
  { width: 640, height: 450 },
];

/**
 * Scrolls the main region to the top of the window, or as far as the page
 * scrolls, and measures how much of the window the header and footer still
 * take.
 *
 * @returns The header's and footer's height on screen in pixels, and `spare`,
 * the room the main region leaves in the window, which they may fill without
 * covering it.
 */
async function barsOverContent(
  page: Page
): Promise<{ shown: number; spare: number }> {
  return page.evaluate(() => {
    const main = document.querySelector('main');
    const header = document.querySelector('header');
    const footer = document.querySelector('footer');
    if (!main || !header || !footer) {
      throw new Error('Expected a header, main region and footer');
    }
    main.scrollIntoView({ block: 'start' });
    const shown = (element: Element) => {
      const box = element.getBoundingClientRect();
      return Math.max(
        0,
        Math.min(box.bottom, innerHeight) - Math.max(box.top, 0)
      );
    };
    return {
      shown: shown(header) + shown(footer),
      spare: innerHeight - main.getBoundingClientRect().height,
    };
  });
}

// WCAG 1.4.10: in a short window the header and footer scroll away with the
// page, so the content gets the window rather than a strip between them.
for (const route of appRoutes) {
  test(`${route.name} page gives its content the whole of a short window`, async ({
    page,
  }) => {
    const path = await resolveRoutePath(page, route);
    for (const viewport of SHORT_VIEWPORTS) {
      await page.setViewportSize(viewport);
      await page.goto(path);
      await expectHeading(page, route.heading);
      await waitForVisibleImages(page);
      const { shown, spare } = await barsOverContent(page);
      expect
        .soft(
          shown,
          `header and footer over the content at ${viewport.width}×${viewport.height}`
        )
        .toBeLessThanOrEqual(Math.max(0, spare) + 1);
    }
  });
}

test('the meal plan calendar gets at least half of a short window', async ({
  page,
}) => {
  for (const viewport of [
    { width: 915, height: 412 },
    { width: 1280, height: 450 },
  ]) {
    await page.setViewportSize(viewport);
    await openMealPlan(page);
    const calendar = page.getByRole('region', {
      name: 'Seven day meal calendar',
    });
    await calendar.scrollIntoViewIfNeeded();
    const box = await calendar.boundingBox();
    expect
      .soft(
        box?.height ?? 0,
        `calendar height at ${viewport.width}×${viewport.height}`
      )
      .toBeGreaterThanOrEqual(viewport.height / 2);
  }
});
