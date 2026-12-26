import { readFile } from 'node:fs/promises';
import { renderStatement } from './accessibility-statement';

const documentUrl =
  'https://github.com/wintermuted/inventory/blob/main/docs/accessibility.md';

describe('renderStatement', () => {
  it("drops the front matter and gives headings GitHub's ids", () => {
    const html = renderStatement(
      [
        '---',
        "title: 'Accessibility statement'",
        '---',
        '',
        '# Accessibility statement for Inventory',
        '',
        '## Run the checks `locally`',
        '',
        '## Tested with',
        '',
        '## Tested with',
      ].join('\n'),
      documentUrl
    );

    expect(html).not.toContain('title:');
    expect(html).toContain(
      '<h1 id="accessibility-statement-for-inventory">Accessibility statement for Inventory</h1>'
    );
    expect(html).toContain(
      '<h2 id="run-the-checks-locally">Run the checks <code>locally</code></h2>'
    );
    expect(html).toContain('<h2 id="tested-with">');
    expect(html).toContain('<h2 id="tested-with-1">');
  });

  it("points relative links at the repository's files", () => {
    const html = renderStatement(
      [
        '[rules](../AGENTS.md) [i18n](./internationalization.md#known-gaps)',
        '[checks](#manual-checks) [W3C](https://www.w3.org/TR/WCAG22/)',
      ].join('\n'),
      documentUrl
    );

    expect(html).toContain(
      'href="https://github.com/wintermuted/inventory/blob/main/AGENTS.md"'
    );
    expect(html).toContain(
      'href="https://github.com/wintermuted/inventory/blob/main/docs/internationalization.md#known-gaps"'
    );
    expect(html).toContain('href="#manual-checks"');
    expect(html).toContain('href="https://www.w3.org/TR/WCAG22/"');
  });

  it("keeps the standard's statement sections in order", async () => {
    const html = renderStatement(
      await readFile(
        `${import.meta.dirname}/../../../../docs/accessibility.md`,
        'utf8'
      ),
      documentUrl
    );

    expect(
      [...html.matchAll(/<h2 id="([^"]+)">/g)].map(([, id]) => id)
    ).toEqual([
      'target',
      'conformance-status',
      'automated-checks',
      'manual-checks',
      'known-limitations',
      'tested-with',
      'report-a-barrier',
      'for-contributors',
    ]);
  });
});
