import { fireEvent, render, screen } from '@testing-library/react';
import { ChefHat, CookingPot } from 'lucide-react';
import { MemoryRouter } from 'react-router-dom';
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
    type: 'Recipe',
    icon: ChefHat,
    detail: 'Breakfast',
    to: '/recipes/recipe-eggs',
    keywords: ['quick skillet meal'],
  },
  {
    id: 'ingredient-butter',
    title: 'Butter',
    type: 'Ingredient',
    icon: CookingPot,
    detail: 'Dairy · Fridge',
    to: '/ingredients/ingredient-butter',
  },
];

describe('fuzzySearchItems', () => {
  it('ranks typo-tolerant title matches and records highlighted letters', () => {
    const [match] = fuzzySearchItems(searchItems, 'bter frid egs');

    expect(match.title).toBe('Butter-Fried Eggs');
    expect(
      match.titleMatches.map((index) => Array.from(match.title)[index]).join('')
    ).toBe('BterFridEgs');
  });

  it('matches visible details and searchable keywords', () => {
    expect(fuzzySearchItems(searchItems, 'dary')[0]).toMatchObject({
      title: 'Butter',
      context: 'Dairy · Fridge',
    });
    expect(fuzzySearchItems(searchItems, 'sklt')[0]).toMatchObject({
      title: 'Butter-Fried Eggs',
      context: 'quick skillet meal',
    });
  });

  it('groups ranked matches by object type without changing their order', () => {
    const groups = groupSearchMatches(fuzzySearchItems(searchItems, 'butter'));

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
    expect(suggestion.getAttribute('aria-selected')).toBe('true');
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
});
