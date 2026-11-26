import { RequiredItemBadges } from '@inventory/feature-recipes';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ingredients,
  recipe,
  stockedIngredients,
  tools,
} from './product-fixtures';

const meta = {
  title: 'Components/Required item badges',
  component: RequiredItemBadges,
  args: { recipe, ingredients: stockedIngredients, tools },
} satisfies Meta<typeof RequiredItemBadges>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};
export const MissingIngredients: Story = { args: { ingredients } };
export const MissingTools: Story = { args: { tools: [] } };
export const NoRequirements: Story = {
  args: {
    recipe: { ...recipe, requiredIngredientIds: [], requiredToolIds: [] },
  },
};
