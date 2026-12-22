import { expect, test, type Page } from '@playwright/test';
import {
  findPseudoLocaleProblems,
  type PseudoLocale,
} from './pseudo-locale-page';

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

// Both pseudo-locales, which the preview generates from the English catalog.
const locales: PseudoLocale[] = ['en-XA', 'en-Arab'];

/** Escapes a string for use inside a regular expression. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Dates as `Intl` writes them, such as "Dec 2" or "Wednesday, December 2,
 * 2026". The pseudo-locales are English to `Intl`, so their dates are English,
 * as in `apps/inventory-web-e2e/src/pseudo-locale.spec.ts`.
 */
const intlDates = (() => {
  const names = new Set<string>();
  for (const style of ['long', 'short'] as const) {
    for (let index = 0; index < 12; index += 1) {
      names.add(
        new Intl.DateTimeFormat('en', { month: style, timeZone: 'UTC' }).format(
          Date.UTC(2026, index, 1, 12)
        )
      );
    }
  }
  const weekdays = new Set<string>();
  for (const style of ['long', 'short'] as const) {
    for (let index = 0; index < 7; index += 1) {
      weekdays.add(
        new Intl.DateTimeFormat('en', {
          weekday: style,
          timeZone: 'UTC',
        }).format(Date.UTC(2026, 0, 4 + index, 12))
      );
    }
  }
  const space = '[\\s\\u00a0\\u202f\\u202a-\\u202e]+';
  const monthDay = `(?:${[...names].join('|')})${space}\\d{1,2}(?:,${space}\\d{4})?`;
  return new RegExp(
    `\\b(?:(?:${[...weekdays].join('|')}),${space})?${monthDay}\\b`,
    'g'
  );
})();

/**
 * Returns patterns for the user data the story marks `translate="no"`, which
 * may also appear inside a pseudo-localized attribute such as an `aria-label`.
 * Each matches only as a whole word inside the pseudo-locale's brackets.
 */
async function userDataPatterns(page: Page): Promise<RegExp[]> {
  const values = await page
    .locator('[translate="no"]')
    .evaluateAll((elements) =>
      elements.map((element) => element.textContent?.trim() ?? '')
    );
  return [...new Set(values.filter(Boolean))]
    .sort((left, right) => right.length - left.length)
    .map(
      (value) =>
        new RegExp(
          `(?<=\\[.*)(?<![A-Za-z])${escapeRegExp(value)}(?![A-Za-z])(?=.*\\])`,
          'gs'
        )
    );
}

/** What Storybook reported once the story rendered. */
interface StoryOutcome {
  /** Whether the story rendered and its play function, if any, passed. */
  rendered: boolean;
  /**
   * The axe violations the a11y addon found in a story whose
   * `parameters.a11y.test` is `error`, summarized for the failure message.
   */
  violations: { rule: string; impact?: string | null; targets: string[] }[];
}

/**
 * Waits until Storybook has rendered the story, run its play function and
 * the a11y addon's checks, and returns the outcome.
 */
async function storyOutcome(
  page: Page,
  storyId: string
): Promise<StoryOutcome> {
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
    if (finished?.storyId !== id) {
      return undefined;
    }
    const report = finished.reporters.find(({ type }) => type === 'a11y');
    return {
      rendered: finished.status === 'success',
      violations:
        report?.status === 'failed'
          ? (report.result.violations ?? []).map(
              ({ id: rule, impact, nodes }) => ({
                rule,
                impact,
                targets: nodes.map(({ target }) => target.join(' ')),
              })
            )
          : [],
    };
  }, storyId);
  return (await handle.jsonValue()) as StoryOutcome;
}

/**
 * Opens a story in a pseudo-locale and checks its text, layout and
 * accessibility once it has rendered.
 *
 * Vite reloads the preview the first time a story needs a dependency it
 * hasn't optimized yet, so a check that the reload interrupts starts again.
 */
async function checkStory(
  page: Page,
  storyId: string,
  locale: PseudoLocale
): Promise<StoryOutcome & { problems: string[] }> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      // `lng` picks the preview's starting locale, as `?lng=` does in the app.
      await page.goto(
        `/iframe.html?id=${storyId}&viewMode=story&lng=${locale}`,
        { waitUntil: 'domcontentloaded' }
      );
      const outcome = await storyOutcome(page, storyId);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const problems = await findPseudoLocaleProblems(page, {
        locale,
        allow: [
          ...(await userDataPatterns(page)),
          intlDates,
          // Storybook titles the preview frame with the story ID.
          new RegExp(`^${escapeRegExp(storyId)}$`),
        ],
      });
      return { ...outcome, problems };
    } catch (error) {
      if (
        attempt === 3 ||
        !/Execution context was destroyed|net::ERR_ABORTED/.test(String(error))
      ) {
        throw error;
      }
    }
  }
}

for (const locale of locales) {
  test(`every story is fully localized and fits in ${locale}`, async ({
    page,
    request,
  }) => {
    const index = (await (await request.get('/index.json')).json()) as {
      entries: Record<string, IndexEntry>;
    };
    const stories = Object.values(index.entries).filter(
      ({ type }) => type === 'story'
    );
    expect(stories.length).toBeGreaterThan(0);
    test.setTimeout(stories.length * 15_000);

    for (const story of stories) {
      const label = `${story.title} › ${story.name} (${story.id})`;
      const { rendered, violations, problems } = await checkStory(
        page,
        story.id,
        locale
      );
      expect.soft(rendered, `${label} rendered and played`).toBe(true);
      expect.soft(violations, `${label} axe violations`).toEqual([]);
      expect.soft(problems, label).toEqual([]);
    }
  });
}
