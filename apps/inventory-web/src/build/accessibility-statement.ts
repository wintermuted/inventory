import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Marked, type Token } from 'marked';
import type { Plugin } from 'vite';

/** The statement page's HTML entry, relative to the app's root. */
export const STATEMENT_PAGE = 'accessibility/index.html';

/** The comment in the statement page that the rendered statement replaces. */
const PLACEHOLDER = '<!-- accessibility statement -->';

/** YAML front matter at the start of a Markdown file. */
const FRONT_MATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n/;

/** The files {@link accessibilityStatement} reads and links to. */
export interface AccessibilityStatementOptions {
  /** The path of the statement's Markdown file, `docs/accessibility.md`. */
  source: string;
  /**
   * The Markdown file's URL on GitHub, which its relative links resolve
   * against, so they point at the repository's files.
   */
  documentUrl: string;
}

/** Returns a heading's id the way GitHub makes it from the heading's text. */
function slug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
    .replace(/ /g, '-');
}

/** Returns the text of inline tokens without their markup. */
function plainText(tokens: Token[]): string {
  return tokens
    .map((token) =>
      'tokens' in token && token.tokens
        ? plainText(token.tokens)
        : 'text' in token
          ? String(token.text)
          : ''
    )
    .join('');
}

/** Returns whether a link is relative to the Markdown file. */
function isRelative(href: string): boolean {
  return !/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(href);
}

/**
 * Returns the accessibility statement's Markdown as HTML for the statement
 * page. It drops the front matter, gives each heading the id GitHub gives it,
 * so links to a section work on both, and points relative links at the
 * repository's files.
 *
 * @param markdown - The statement's Markdown, with or without front matter.
 * @param documentUrl - The Markdown file's URL on GitHub.
 */
export function renderStatement(markdown: string, documentUrl: string): string {
  const ids = new Map<string, number>();
  const marked = new Marked({
    gfm: true,
    walkTokens(token) {
      if (token.type === 'link' && isRelative(token.href)) {
        token.href = new URL(token.href, documentUrl).href;
      }
    },
    renderer: {
      heading({ tokens, depth }) {
        const base = slug(plainText(tokens));
        const count = ids.get(base) ?? 0;
        ids.set(base, count + 1);
        const id = count === 0 ? base : `${base}-${count}`;
        return `<h${depth} id="${id}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
      },
    },
  });
  return marked.parse(markdown.replace(FRONT_MATTER, ''), { async: false });
}

/**
 * Returns a Vite plugin that renders the accessibility statement into the
 * statement page, {@link STATEMENT_PAGE}, which the app publishes with the
 * site, so the statement can be read there as well as on GitHub. The dev
 * server reloads the page when the Markdown changes.
 *
 * @throws `Error` while building the statement page if it has no placeholder
 *   for the statement.
 */
export function accessibilityStatement({
  source,
  documentUrl,
}: AccessibilityStatementOptions): Plugin {
  let page = '';
  return {
    name: 'inventory-accessibility-statement',
    configResolved(config) {
      page = resolve(config.root, STATEMENT_PAGE);
    },
    configureServer(server) {
      server.watcher.add(source);
      server.watcher.on('change', (file) => {
        if (resolve(file) === resolve(source)) {
          server.ws.send({ type: 'full-reload' });
        }
      });
    },
    transformIndexHtml: {
      order: 'pre',
      async handler(html, { filename }) {
        if (resolve(filename) !== page) {
          return html;
        }
        if (!html.includes(PLACEHOLDER)) {
          throw new Error(`${STATEMENT_PAGE} has no '${PLACEHOLDER}'.`);
        }
        const statement = renderStatement(
          await readFile(source, 'utf8'),
          documentUrl
        );
        return html.replace(PLACEHOLDER, () => statement);
      },
    },
  };
}
