import { normalizeName } from '@inventory/domain';
import { CategoryTabs } from '@inventory/feature-inventory';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';
import { catalogText, useStoryText } from './story-text';

const meta = {
  title: 'Components/Category tabs',
  component: CategoryTabs,
  args: {
    id: 'catalog-category',
    label: catalogText('inventory.details.location.ingredientCategories'),
    categories: [
      { name: 'Pantry', count: 2 },
      { name: 'Produce', count: 1 },
    ],
    selected: 'all',
    totalCount: 3,
    onSelect: fn(),
  },
  argTypes: { id: { control: false }, selected: { control: false } },
  render: function ControlledCategories(
    args: ComponentProps<typeof CategoryTabs>
  ) {
    const [, updateArgs] = useArgs();
    const { sample } = useStoryText();
    return (
      <>
        <CategoryTabs
          {...args}
          onSelect={(selected) => {
            args.onSelect(selected);
            updateArgs({ selected });
          }}
        />
        <div
          id={`${args.id}-panel`}
          role="tabpanel"
          aria-labelledby={`${args.id}-${normalizeName(args.selected).replace(/\s+/g, '-')}`}
        >
          {args.selected === 'all' ? (
            sample('Showing all items')
          ) : (
            <>
              {sample('Showing')} <span translate="no">{args.selected}</span>
            </>
          )}
        </div>
      </>
    );
  },
} satisfies Meta<typeof CategoryTabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { categories: [], totalCount: 0 } };
export const ManyCategories: Story = {
  args: {
    categories: [
      { name: 'Pantry staples', count: 8 },
      { name: 'Baking and desserts', count: 4 },
      { name: 'Fresh ingredients', count: 6 },
      { name: 'Seasonings and spices', count: 2 },
    ],
    totalCount: 20,
  },
};
