import { expect, test } from '@playwright/test';

async function openInventory(page: import('@playwright/test').Page) {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: "Let's eat!" })).toBeVisible();
}

test('uses one captured browser prompt from the download page and Settings', async ({
  page,
}) => {
  await openInventory(page);
  await page.evaluate(() => {
    const state = window as typeof window & { installPromptCalls?: number };
    state.installPromptCalls = 0;
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.defineProperties(event, {
      prompt: {
        value: async () => {
          state.installPromptCalls = (state.installPromptCalls ?? 0) + 1;
        },
      },
      userChoice: {
        value: Promise.resolve({ outcome: 'accepted', platform: 'web' }),
      },
    });
    window.dispatchEvent(event);
  });

  await page.getByRole('link', { name: 'Install app' }).click();
  await page.getByRole('button', { name: 'Install Inventory' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Installation requested. Inventory will confirm when it is installed.'
  );
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(page.getByRole('status')).toHaveText(
    'Inventory is installed on this device.'
  );
  expect(
    await page.evaluate(
      () =>
        (window as typeof window & { installPromptCalls?: number })
          .installPromptCalls
    )
  ).toBe(1);

  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(
    page.getByRole('heading', { name: 'Install Inventory', level: 2 })
  ).toBeVisible();
  await expect(page.getByRole('status')).toHaveText(
    'Inventory is installed on this device.'
  );
});

test('shows iPhone and iPad Add to Home Screen guidance', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      userAgent: {
        value:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
        configurable: true,
      },
      platform: { value: 'iPhone', configurable: true },
      maxTouchPoints: { value: 5, configurable: true },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await openInventory(page);

  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('link', { name: 'Install app' }).click();

  await expect(
    page.getByText(/tap Share, then Add to Home Screen/i).first()
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Install Inventory' })
  ).toHaveCount(0);
});

test('recognizes an installed standalone session', async ({ page }) => {
  await page.addInitScript(() => {
    const originalMatchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      query === '(display-mode: standalone)'
        ? ({
            matches: true,
            media: query,
            onchange: null,
            addListener: () => undefined,
            removeListener: () => undefined,
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
            dispatchEvent: () => true,
          } as MediaQueryList)
        : originalMatchMedia(query);
  });
  await openInventory(page);

  await page.getByRole('link', { name: 'Install app' }).click();

  await expect(page.getByRole('status')).toHaveText(
    'Inventory is installed on this device.'
  );
  await expect(
    page.getByRole('button', { name: 'Install Inventory' })
  ).toHaveCount(0);
});

test('keeps the install link accessible at desktop and mobile widths', async ({
  page,
}) => {
  await openInventory(page);
  const installLink = page.getByRole('link', { name: 'Install app' });
  await expect(installLink).toBeVisible();

  await page.setViewportSize({ width: 375, height: 667 });
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(installLink).toBeVisible();
  await installLink.click();
  await expect(
    page.getByRole('heading', { name: 'Install Inventory', level: 1 })
  ).toBeVisible();
});
