import { SearchTypeahead, type SearchItem } from '@inventory/ui';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CookingPot, BookOpen } from 'lucide-react';
import { useArgs } from 'storybook/preview-api';
import { expect, fn, userEvent, within } from 'storybook/test';
import type { ComponentProps } from 'react';
import { catalogText, currentText, sampleText } from './story-text';

const items: SearchItem[] = [
  {
    id: 'ingredient-chickpeas',
    title: 'Chickpeas',
    type: 'ingredient',
    typeLabel: catalogText('recipes.tags.types.ingredient'),
    typeHeading: catalogText('ui.navigation.ingredients'),
    icon: CookingPot,
    detail: sampleText('Available in pantry'),
    to: '/ingredients/ingredient-chickpeas',
  },
  {
    id: 'recipe-chickpea-salad',
    title: 'Chickpea salad',
    type: 'recipe',
    typeLabel: catalogText('recipes.tags.types.recipe'),
    typeHeading: catalogText('ui.navigation.recipes'),
    icon: BookOpen,
    detail: catalogText('recipes.detail.readyToCook'),
    to: '/recipes/recipe-chickpea-salad',
  },
];

const meta = {
  title: 'Patterns/Search',
  component: SearchTypeahead,
  args: {
    items,
    value: '',
    formLabel: catalogText('ui.shell.searchInventory'),
    inputLabel: sampleText('Search ingredients and recipes'),
    onValueChange: fn(),
    onSubmit: fn(),
  },
  render: function ControlledSearch(
    args: ComponentProps<typeof SearchTypeahead>
  ) {
    const [, updateArgs] = useArgs();
    return (
      <SearchTypeahead
        {...args}
        onValueChange={(value) => {
          args.onValueChange(value);
          updateArgs({ value });
        }}
      />
    );
  },
} satisfies Meta<typeof SearchTypeahead>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Compact: Story = {};
export const Page: Story = { args: { variant: 'page' } };
export const Suggestions: Story = {
  args: { value: 'chick' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('combobox'));
    await expect(
      canvas.getByRole('listbox', {
        name: currentText('ui.search.suggestions'),
      })
    ).toBeVisible();
    await expect(canvas.getAllByRole('option')).toHaveLength(2);
  },
};
export const NoMatches: Story = {
  args: { value: 'zzzzzz' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('combobox'));
    await expect(
      canvas.getByText(currentText('ui.search.noMatches'))
    ).toBeVisible();
  },
};
