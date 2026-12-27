import { isolate } from '@inventory/i18n';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Names the page in the browser tab: the page's name and then the app's, such
 * as "Meal plan | Inventory", or an item's name, the section it belongs to and
 * the app's, such as "Garlic Butter Rice | Recipes | Inventory". The title
 * follows language changes, because the caller passes text translated on each
 * render. An item's name and its section, which can be a name too, such as a
 * chapter's cookbook, are isolated (U+2068 and U+2069), because the browser
 * draws the title as plain text.
 *
 * @param page - The page's or item's name, in plain text. When `undefined`,
 *   the title is left as it is. Without a section, it's the page's catalog
 *   name.
 * @param section - The section an item's page belongs to, such as Recipes.
 *   When omitted or empty, the title names only the page and the app.
 */
export function useDocumentTitle(
  page: string | undefined,
  section?: string
): void {
  const { t } = useTranslation();
  const app = t('ui.shell.brand');
  const title =
    page === undefined
      ? undefined
      : section
        ? t('ui.documentTitle.item', {
            item: isolate(page),
            section: isolate(section),
            app,
          })
        : t('ui.documentTitle.page', { page, app });

  useEffect(() => {
    if (title !== undefined) {
      document.title = title;
    }
  }, [title]);
}

/** Props for {@link DocumentTitle}. */
interface DocumentTitleProps {
  /** The page's or item's name, in plain text. */
  page: string;
  /**
   * The section an item's page belongs to, such as Recipes. When omitted, the
   * title names only the page and the app.
   */
  section?: string;
}

/**
 * Names the page in the browser tab, for a page without a `PageHeader`, such
 * as a not-found page. Shows nothing.
 */
export function DocumentTitle({ page, section }: DocumentTitleProps) {
  useDocumentTitle(page, section);
  return null;
}
