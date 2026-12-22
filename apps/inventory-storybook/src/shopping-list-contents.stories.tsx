import { ShoppingListContents } from '@inventory/feature-recipes';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import {
  ingredientEntry,
  ingredients,
  recipe,
  recipeEntry,
  secondRecipe,
} from './product-fixtures';
import { currentText } from './story-text';

const editQuantity = fn().mockName('Edit ingredient purchase quantity');

const meta = {
  title: 'Components/Shopping list contents',
  component: ShoppingListContents,
  args: {
    entries: [recipeEntry],
    ingredients,
    recipes: [recipe],
    onEditIngredientQuantity: editQuantity,
  },
  decorators: [
    (Story) => (
      <div className="catalog-form-story">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ShoppingListContents>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MissingSupplies: Story = {};
export const SharedIngredients: Story = {
  args: {
    recipes: [recipe, secondRecipe],
    entries: [
      recipeEntry,
      {
        ...recipeEntry,
        id: 'meal-toast',
        itemId: secondRecipe.id,
        date: '2026-12-02',
      },
    ],
  },
};
export const AddedIngredient: Story = {
  args: { entries: [ingredientEntry] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The label starts with the current quantity, so match what follows it.
    const [, labelEnd] = currentText('recipes.mealPlan.setPurchaseQuantity', {
      quantity: '\u0000',
      name: 'Chickpeas',
    }).split('\u0000');
    await userEvent.click(
      canvas.getByRole('button', { name: (name) => name.endsWith(labelEnd) })
    );
    await expect(editQuantity).toHaveBeenCalledWith(
      ingredientEntry,
      'Chickpeas'
    );
  },
};
export const Empty: Story = { args: { entries: [] } };
