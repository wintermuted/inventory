import { Breadcrumbs } from '@inventory/ui';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Components/Breadcrumbs',
  component: Breadcrumbs,
  args: {
    items: [
      { label: 'My Kitchen', to: '/kitchen' },
      { label: 'Ingredients', to: '/ingredients' },
      { label: 'Chickpeas' },
    ],
  },
} satisfies Meta<typeof Breadcrumbs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Detail: Story = {};
export const Root: Story = {
  args: { items: [{ label: 'My Kitchen' }] },
};
