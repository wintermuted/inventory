import { PageHeader } from '@inventory/ui';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { CatalogText, catalogText, sampleText } from './story-text';

const meta = {
  title: 'Components/Page header',
  component: PageHeader,
  args: {
    title: catalogText('inventory.catalog.ingredient.title'),
    description: catalogText('inventory.catalog.ingredient.description'),
    navigationPath: '/ingredients',
  },
  parameters: {
    docs: {
      description: {
        component:
          'The product adapter supplies navigation icons and Inventory composition styles. Use an action for the primary page task.',
      },
    },
  },
} satisfies Meta<typeof PageHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithAction: Story = {
  args: {
    action: (
      <button className="btn btn-sm btn-primary-neutral" onClick={fn()}>
        <CatalogText messageKey="inventory.catalog.ingredient.add" />
      </button>
    ),
  },
};

export const LongContent: Story = {
  args: {
    title: sampleText(
      'Ingredients for the household kitchen and weekend cooking'
    ),
    description: sampleText(
      'Review available ingredients before choosing recipes, and update your kitchen inventory as you use them.'
    ),
  },
};
