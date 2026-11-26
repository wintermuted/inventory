import { TagLinks } from '@inventory/feature-recipes';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Components/Tag links',
  component: TagLinks,
  args: { tags: ['Weeknight meals', 'Vegetarian', 'Under 30 minutes'] },
  argTypes: {
    tags: { control: 'object' },
    separator: { control: 'text' },
  },
} satisfies Meta<typeof TagLinks>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { tags: [] } };
export const LongLabels: Story = {
  args: {
    tags: [
      'Quick weekday dinners',
      'Plant-based pantry staples',
      'Recipes to cook with friends',
    ],
    separator: ' · ',
  },
};
