import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';

/** A story entry in Storybook's `/index.json`. */
interface IndexEntry {
  /** The story ID used in iframe URLs. */
  id: string;
  /** The sidebar title, such as `Components/Page header`. */
  title: string;
  /** The story name. */
  name: string;
  /** Whether the entry is a story or a docs page. */
  type: 'story' | 'docs';
}

/** The parts of the a11y addon's report that the test checks. */
interface StoryA11yOutcome {
  /** Whether the story rendered and its play function, if any, passed. */
  storyStatus: 'success' | 'error';
  /**
   * The a11y addon's verdict. `failed` means axe found violations and the
   * story's `parameters.a11y.test` is `error`; `undefined` means the story
   * turned the test off.
   */
  a11yStatus?: 'passed' | 'warning' | 'failed';
  /** The axe violations, summarized for the failure message. */
  violations: { rule: string; impact?: string | null; targets: string[] }[];
}

/** The product themes: both color schemes with each flavor. */
const themes = (['light', 'dark'] as const).flatMap((theme) =>
  (['neutral', 'herb', 'citrus', 'tomato', 'oat'] as const).map((flavor) => ({
    theme,
    flavor,
  }))
);

/**
 * Waits for the a11y addon's report on the story's next render, and returns
 * it.
 *
 * The addon runs axe after each story renders and reports the result on the
 * `storyFinished` channel event, which the channel keeps as its last value.
 * The report {@link markStoryFinished} last marked is skipped.
 */
async function nextStoryOutcome(
  page: Page,
  storyId: string
): Promise<StoryA11yOutcome> {
  const handle = await page.waitForFunction((id) => {
    const channel = (
      window as unknown as {
        __STORYBOOK_ADDONS_CHANNEL__?: {
          last: (event: string) => unknown[] | undefined;
        };
      }
    ).__STORYBOOK_ADDONS_CHANNEL__;
    const finished = channel?.last('storyFinished')?.[0] as
      | {
          storyId: string;
          status: 'success' | 'error';
          reporters: {
            type: string;
            status: 'passed' | 'warning' | 'failed';
            result: {
              violations?: {
                id: string;
                impact?: string | null;
                nodes: { target: unknown[] }[];
              }[];
            };
          }[];
        }
      | undefined;
    const marked = (window as unknown as { __a11yMarked?: unknown })
      .__a11yMarked;
    if (finished?.storyId !== id || finished === marked) {
      return undefined;
    }
    const report = finished.reporters.find(({ type }) => type === 'a11y');
    return {
      storyStatus: finished.status,
      a11yStatus: report?.status,
      violations: (report?.result.violations ?? []).map(
        ({ id: rule, impact, nodes }) => ({
          rule,
          impact,
          targets: nodes.map(({ target }) => target.join(' ')),
        })
      ),
    };
  }, storyId);
  return (await handle.jsonValue()) as StoryA11yOutcome;
}

/**
 * Marks the page's last `storyFinished` event, so {@link nextStoryOutcome}
 * waits for a newer one.
 */
async function markStoryFinished(page: Page): Promise<void> {
  await page.evaluate(() => {
    const target = window as unknown as {
      __a11yMarked?: unknown;
      __STORYBOOK_ADDONS_CHANNEL__?: {
        last: (event: string) => unknown[] | undefined;
      };
    };
    target.__a11yMarked =
      target.__STORYBOOK_ADDONS_CHANNEL__?.last('storyFinished')?.[0];
  });
}

/** Opens a story in the preview iframe and returns the a11y addon's report. */
async function readStoryOutcome(
  page: Page,
  storyId: string
): Promise<StoryA11yOutcome> {
  await page.goto(`/iframe.html?id=${storyId}&viewMode=story`, {
    waitUntil: 'domcontentloaded',
  });
  return nextStoryOutcome(page, storyId);
}

/**
 * Runs a story check, and runs it again if a preview reload interrupts it.
 *
 * Vite reloads the preview the first time a story needs a dependency it
 * hasn't optimized yet.
 */
async function retryOnReload<T>(check: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await check();
    } catch (error) {
      if (
        attempt === 5 ||
        !/Execution context was destroyed|net::ERR_ABORTED|interrupted by another navigation/.test(
          String(error)
        )
      ) {
        throw error;
      }
    }
  }
}

/** Lists every story in the catalog. */
async function listStories(request: APIRequestContext): Promise<IndexEntry[]> {
  const index = (await (await request.get('/index.json')).json()) as {
    entries: Record<string, IndexEntry>;
  };
  return Object.values(index.entries).filter(({ type }) => type === 'story');
}

test('every story passes the a11y addon checks', async ({ page, request }) => {
  const stories = await listStories(request);
  expect(stories.length).toBeGreaterThan(0);
  test.setTimeout(stories.length * 15_000);

  for (const story of stories) {
    const outcome = await retryOnReload(() => readStoryOutcome(page, story.id));
    const label = `${story.title} › ${story.name} (${story.id})`;
    expect.soft(outcome.storyStatus, `${label} rendered`).toBe('success');
    expect
      .soft(
        outcome.a11yStatus === 'failed' ? outcome.violations : [],
        `${label} axe violations`
      )
      .toEqual([]);
  }
});

test('every story passes the a11y addon checks in every theme', async ({
  page,
  request,
}, testInfo) => {
  // Themes change colors, not layout, so the desktop project covers them.
  test.skip(testInfo.project.name !== 'chromium', 'Desktop only');
  const stories = await listStories(request);
  expect(stories.length).toBeGreaterThan(0);
  test.setTimeout(stories.length * 30_000);

  for (const story of stories) {
    const label = `${story.title} › ${story.name} (${story.id})`;
    const outcomes = await retryOnReload(async () => {
      let outcome = await readStoryOutcome(page, story.id);
      const results: { theme: string; outcome: StoryA11yOutcome }[] = [];
      for (const globals of themes) {
        const shown = await page.evaluate(() => ({
          theme: document.documentElement.dataset.theme,
          flavor: document.documentElement.dataset.flavor,
        }));
        // A story already in this theme doesn't re-render, so its last report
        // stands.
        if (shown.theme !== globals.theme || shown.flavor !== globals.flavor) {
          await markStoryFinished(page);
          // The toolbar sends the same event; the story re-renders and the
          // addon runs axe again without reloading the preview.
          await page.evaluate((next) => {
            (
              window as unknown as {
                __STORYBOOK_ADDONS_CHANNEL__: {
                  emit: (event: string, payload: unknown) => void;
                };
              }
            ).__STORYBOOK_ADDONS_CHANNEL__.emit('updateGlobals', {
              globals: next,
            });
          }, globals);
          outcome = await nextStoryOutcome(page, story.id);
        }
        results.push({ theme: `${globals.theme} ${globals.flavor}`, outcome });
      }
      return results;
    });
    for (const { theme, outcome } of outcomes) {
      expect
        .soft(outcome.storyStatus, `${label} rendered in ${theme}`)
        .toBe('success');
      expect
        .soft(
          outcome.a11yStatus === 'failed' ? outcome.violations : [],
          `${label} axe violations in ${theme}`
        )
        .toEqual([]);
    }
  }
});
