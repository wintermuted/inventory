import { RecipeCard, TagLinks } from '@inventory/feature-recipes';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Link } from 'react-router-dom';
import { expect, fn, userEvent, within } from 'storybook/test';
import {
  CatalogText,
  currentSample,
  SampleText,
  sampleText,
} from './story-text';

const addRecipe = fn().mockName('Add recipe');

const meta = {
  title: 'Components/Recipe card',
  component: RecipeCard,
  decorators: [
    (Story) => (
      <div className="catalog-card-story">
        <Story />
      </div>
    ),
  ],
  args: {
    recipe: {
      id: 'recipe-chickpea-salad',
      title: 'Chickpea salad',
      imageUrl: null,
      category: 'Lunch',
      servings: 2,
      prepTimeMinutes: 10,
      cookTimeMinutes: 5,
    },
    variant: 'catalog',
    metadataSuffix: sampleText(
      ' · $4.00 estimated · 2 required ingredients · 1 required tool'
    ),
    children: <TagLinks tags={['Weeknight meals', 'Vegetarian']} />,
    actions: (
      <Link
        className="btn btn-sm btn-secondary-neutral"
        to="/recipes/recipe-chickpea-salad/edit"
      >
        <CatalogText messageKey="recipes.detail.editRecipe" />
      </Link>
    ),
  },
  argTypes: {
    recipe: { control: 'object' },
    variant: { control: 'select', options: ['catalog', 'discovery', 'book'] },
    headingLevel: { control: 'select', options: [2, 3] },
    metadataSuffix: { control: 'text' },
    className: { control: false },
    children: { control: false },
    actions: { control: false },
  },
} satisfies Meta<typeof RecipeCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Catalog: Story = {};
export const Discovery: Story = {
  args: {
    variant: 'discovery',
    metadataSuffix: undefined,
    children: undefined,
    actions: (
      <button
        className="btn btn-sm btn-primary-neutral"
        type="button"
        onClick={addRecipe}
      >
        <SampleText english="Add recipe" />
      </button>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', {
        name: currentSample('Add recipe'),
      })
    );
    await expect(addRecipe).toHaveBeenCalledOnce();
  },
};
export const Cookbook: Story = {
  args: {
    variant: 'book',
    to: '/recipes/recipe-chickpea-salad?book=book-weeknight',
    metadataSuffix: undefined,
    children: (
      <span className="wm-badge">
        <CatalogText messageKey="recipes.common.page" values={{ page: 24 }} />
      </span>
    ),
    actions: undefined,
  },
};
export const Chapter: Story = {
  args: { ...Cookbook.args, headingLevel: 2 },
};
export const Adding: Story = {
  args: {
    ...Discovery.args,
    actions: (
      <button className="btn btn-sm btn-primary-neutral" disabled type="button">
        <CatalogText messageKey="recipes.discovery.adding" />
      </button>
    ),
  },
};
export const LongTitle: Story = {
  args: {
    recipe: {
      ...meta.args.recipe,
      title:
        'Roasted chickpea and seasonal vegetable salad for the whole family',
    },
  },
};
