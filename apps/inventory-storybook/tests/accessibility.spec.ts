import { expect, test, type Page } from '@playwright/test';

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

/**
 * Opens a story in the preview iframe and returns the a11y addon's report.
 *
 * The addon runs axe after each story renders and reports the result on the
 * `storyFinished` channel event, which the channel keeps as its last value.
 */
async function readStoryOutcome(
  page: Page,
  storyId: string
): Promise<StoryA11yOutcome> {
  await page.goto(`/iframe.html?id=${storyId}&viewMode=story`, {
    waitUntil: 'domcontentloaded',
  });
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

test('every story passes the a11y addon checks', async ({ page, request }) => {
  const index = (await (await request.get('/index.json')).json()) as {
    entries: Record<string, IndexEntry>;
  };
  const stories = Object.values(index.entries).filter(
    ({ type }) => type === 'story'
  );
  expect(stories.length).toBeGreaterThan(0);
  test.setTimeout(stories.length * 15_000);

  for (const story of stories) {
    const outcome = await readStoryOutcome(page, story.id);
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
