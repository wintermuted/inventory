import { IngredientRequirementPicker } from '@inventory/feature-recipes';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';
import { ingredients, recipe } from './product-fixtures';
import { catalogText } from './story-text';

const meta = {
  title: 'Components/Ingredient requirement picker',
  component: IngredientRequirementPicker,
  args: {
    title: catalogText('recipes.editor.requiredIngredients'),
    items: ingredients,
    selected: [],
    quantities: [],
    onToggle: fn(),
    onAmountChange: fn(),
  },
  render: function ControlledRequirements(
    args: ComponentProps<typeof IngredientRequirementPicker>
  ) {
    const [, updateArgs] = useArgs();
    return (
      <IngredientRequirementPicker
        {...args}
        onToggle={(id, checked) => {
          args.onToggle(id, checked);
          updateArgs({
            selected: checked
              ? [...args.selected, id]
              : args.selected.filter((selectedId) => selectedId !== id),
            quantities: checked
              ? args.quantities.some(({ ingredientId }) => ingredientId === id)
                ? args.quantities
                : [
                    ...args.quantities,
                    {
                      ingredientId: id,
                      quantity: 1,
                      unit: 'item',
                      estimatedCost: 0,
                    },
                  ]
              : args.quantities.filter(
                  ({ ingredientId }) => ingredientId !== id
                ),
          });
        }}
        onAmountChange={(ingredientId, field, value) => {
          args.onAmountChange(ingredientId, field, value);
          updateArgs({
            quantities: args.quantities.map((amount) =>
              amount.ingredientId === ingredientId
                ? {
                    ...amount,
                    [field]: field === 'unit' ? value : Number(value),
                  }
                : amount
            ),
          });
        }}
      />
    );
  },
} satisfies Meta<typeof IngredientRequirementPicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unselected: Story = {};
export const Selected: Story = {
  args: {
    selected: recipe.requiredIngredientIds,
    quantities: recipe.ingredientQuantities,
  },
};
export const Empty: Story = { args: { items: [] } };
