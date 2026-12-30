import { act, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { isIndexable, useSearchIndexing } from './search-indexing';

/** Calls the hook under test inside the router. */
function Probe() {
  useSearchIndexing();
  return null;
}

/** Returns the content of each robots `<meta>` in the document's head. */
function robots(): (string | null)[] {
  return [...document.head.querySelectorAll('meta[name="robots"]')].map(
    (meta) => meta.getAttribute('content')
  );
}

describe('isIndexable', () => {
  it('allows the pages the sitemap lists, with or without a trailing slash', () => {
    for (const path of [
      '/',
      '/cooking-actions',
      '/cooking-tools',
      '/download',
      '/download/',
    ]) {
      expect(isIndexable(path), path).toBe(true);
    }
  });

  it("refuses the reader's own data, forms and unknown paths", () => {
    for (const path of [
      '/settings',
      '/recipes',
      '/recipes/recipe-starter-vegetable-fried-rice',
      '/ingredients/ingredient-1/edit',
      '/download/more',
      '/not-a-page',
    ]) {
      expect(isIndexable(path), path).toBe(false);
    }
  });
});

describe('useSearchIndexing', () => {
  it('marks a left-out page noindex, once, and removes the mark on a listed one', async () => {
    const router = createMemoryRouter([{ path: '*', element: <Probe /> }], {
      initialEntries: ['/settings'],
    });
    const { unmount } = render(<RouterProvider router={router} />);
    expect(robots()).toEqual(['noindex']);

    await act(() => router.navigate('/recipes'));
    expect(robots()).toEqual(['noindex']);

    await act(() => router.navigate('/cooking-tools'));
    expect(robots()).toEqual([]);

    await act(() => router.navigate('/meal-plan'));
    expect(robots()).toEqual(['noindex']);

    unmount();
    expect(robots()).toEqual([]);
  });
});
