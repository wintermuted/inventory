import { Breadcrumbs } from '@inventory/ui';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { catalogText, sampleText } from './story-text';

const meta = {
  title: 'Components/Breadcrumbs',
  component: Breadcrumbs,
  args: {
    items: [
      { label: catalogText('ui.navigation.kitchen'), to: '/kitchen' },
      { label: catalogText('ui.navigation.ingredients'), to: '/ingredients' },
      { label: sampleText('Chickpeas') },
    ],
  },
} satisfies Meta<typeof Breadcrumbs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Detail: Story = {};
export const Root: Story = {
  args: { items: [{ label: catalogText('ui.navigation.kitchen') }] },
};
