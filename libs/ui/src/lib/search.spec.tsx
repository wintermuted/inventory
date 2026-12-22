import { createFormatters } from '@inventory/i18n';
import { fireEvent, render, screen } from '@testing-library/react';
import { ChefHat, CookingPot } from 'lucide-react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import {
  fuzzySearchItems,
  groupSearchMatches,
  SearchItem,
  SearchTypeahead,
} from './search';

const searchItems: SearchItem[] = [
  {
    id: 'recipe-eggs',
    title: 'Butter-Fried Eggs',
    type: 'recipe',
    typeLabel: 'Recipe',
    typeHeading: 'Recipes',
    icon: ChefHat,
    detail: 'Breakfast',
    to: '/recipes/recipe-eggs',
    keywords: ['quick skillet meal'],
  },
  {
    id: 'ingredient-butter',
    title: 'Butter',
    type: 'ingredient',
    typeLabel: 'Ingredient',
    typeHeading: 'Ingredients',
    icon: CookingPot,
    detail: 'Dairy · Fridge',
    to: '/ingredients/ingredient-butter',
  },
];

const { compare } = createFormatters('en');

/**
 * Search items whose best-ranked matches for "butter" alternate between
 * types, so the grouped list shows them in a different order.
 */
const interleavedItems: SearchItem[] = [
  ...searchItems,
  {
    id: 'ingredient-brown-butter',
    title: 'Brown Butter',
    type: 'ingredient',
    typeLabel: 'Ingredient',
    typeHeading: 'Ingredients',
    icon: CookingPot,
    detail: 'Dairy · Fridge',
    to: '/ingredients/ingredient-brown-butter',
  },
];

/** Shows the router's current path, so tests can see where a link went. */
function CurrentPath() {
  return <output aria-label="Current path">{useLocation().pathname}</output>;
}

/** Renders a typeahead for "butter" that can navigate to its suggestions. */
function renderButterTypeahead(onSubmit = vi.fn()) {
  render(
    <MemoryRouter>
      <SearchTypeahead
        formLabel="Global search"
        inputLabel="Global search"
        items={interleavedItems}
        value="butter"
        onSubmit={onSubmit}
        onValueChange={() => undefined}
      />
      <Routes>
        <Route path="*" element={<CurrentPath />} />
      </Routes>
    </MemoryRouter>
  );
  const input = screen.getByRole('combobox', { name: 'Global search' });
  fireEvent.focus(input);
  return input;
}

describe('fuzzySearchItems', () => {
  it('ranks typo-tolerant title matches and records highlighted letters', () => {
    const [match] = fuzzySearchItems(searchItems, 'bter frid egs', compare);

    expect(match.title).toBe('Butter-Fried Eggs');
    expect(
      match.titleMatches.map((index) => Array.from(match.title)[index]).join('')
    ).toBe('BterFridEgs');
  });

  it('matches visible details and searchable keywords', () => {
    expect(fuzzySearchItems(searchItems, 'dary', compare)[0]).toMatchObject({
      title: 'Butter',
      context: 'Dairy · Fridge',
    });
    expect(fuzzySearchItems(searchItems, 'sklt', compare)[0]).toMatchObject({
      title: 'Butter-Fried Eggs',
      context: 'quick skillet meal',
    });
  });

  it('groups ranked matches by object type without changing their order', () => {
    const groups = groupSearchMatches(
      fuzzySearchItems(searchItems, 'butter', compare)
    );

    expect(groups.map((group) => group.heading)).toEqual([
      'Ingredients',
      'Recipes',
    ]);
    expect(groups[0].matches.map((match) => match.title)).toEqual(['Butter']);
    expect(groups[1].matches.map((match) => match.title)).toEqual([
      'Butter-Fried Eggs',
    ]);
  });
});

describe('SearchTypeahead', () => {
  it('shows highlighted suggestions and submits the query on Enter', () => {
    const onSubmit = vi.fn();
    const onValueChange = vi.fn();
    render(
      <MemoryRouter>
        <SearchTypeahead
          formLabel="Global search"
          inputLabel="Global search"
          items={searchItems}
          value="bter frid egs"
          onSubmit={onSubmit}
          onValueChange={onValueChange}
        />
      </MemoryRouter>
    );

    const input = screen.getByRole('combobox', { name: 'Global search' });
    fireEvent.focus(input);
    const suggestion = screen.getByRole('option', {
      name: /Butter-Fried Eggs/,
    });
    expect(suggestion.getAttribute('aria-selected')).toBe('false');
    expect(input.getAttribute('aria-activedescendant')).toBeNull();
    expect(
      screen.getByRole('group', { name: 'Recipes' }).contains(suggestion)
    ).toBe(true);
    expect(suggestion.querySelector('.lucide-chef-hat')).toBeTruthy();
    expect(
      Array.from(suggestion.querySelectorAll('mark'))
        .map((mark) => mark.textContent)
        .join('')
    ).toBe('BterFridEgs');

    fireEvent.submit(screen.getByRole('search', { name: 'Global search' }));
    expect(onSubmit).toHaveBeenCalledWith('bter frid egs');
  });

  it('moves through suggestions with the arrow keys in the order shown', () => {
    const input = renderButterTypeahead();
    const options = screen.getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringContaining('Butter'),
      expect.stringContaining('Brown Butter'),
      expect.stringContaining('Butter-Fried Eggs'),
    ]);

    for (const option of [...options, options[0]]) {
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      expect(input.getAttribute('aria-activedescendant')).toBe(option.id);
      expect(
        options.filter(
          (candidate) => candidate.getAttribute('aria-selected') === 'true'
        )
      ).toEqual([option]);
    }

    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.getAttribute('aria-activedescendant')).toBe(options[2].id);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.getAttribute('aria-activedescendant')).toBe(options[1].id);
  });

  it('opens the highlighted suggestion on Enter', () => {
    const onSubmit = vi.fn();
    const input = renderButterTypeahead(onSubmit);

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(
      screen.getByRole('status', { name: 'Current path' }).textContent
    ).toBe('/ingredients/ingredient-brown-butter');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits the query on Enter after Escape clears the highlight', () => {
    const onSubmit = vi.fn();
    const input = renderButterTypeahead(onSubmit);

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(
      screen.getByRole('status', { name: 'Current path' }).textContent
    ).toBe('/');
    fireEvent.submit(screen.getByRole('search', { name: 'Global search' }));
    expect(onSubmit).toHaveBeenCalledWith('butter');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.getAttribute('aria-activedescendant')).toBe(
      screen.getAllByRole('option')[0].id
    );
  });
});
