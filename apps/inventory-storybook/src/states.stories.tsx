import { ErrorState, LoadingState } from '@inventory/ui';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { sampleText } from './story-text';

const meta = {
  title: 'Components/States',
  component: ErrorState,
  args: {
    message: sampleText('The browser could not open your inventory database.'),
  },
  parameters: {
    docs: {
      description: {
        component:
          'Product loading and storage-error presentation, without opening IndexedDB or replacing user data.',
      },
    },
  },
} satisfies Meta<typeof ErrorState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unavailable: Story = {};
export const Loading: Story = { render: () => <LoadingState /> };
