import { PageHeader } from '@inventory/ui-staging';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Staging/Headless page header',
  component: PageHeader,
  args: {
    title: 'Component staging',
    description:
      'Headless components accept consumer-owned content, icons, and class slots. This is not a second theme system.',
  },
  parameters: {
    docs: {
      description: {
        component:
          'The private staging library remains framework-independent beyond React. Compare this unstyled primitive with Components/Page header to see the Inventory adapter.',
      },
    },
  },
} satisfies Meta<typeof PageHeader>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Headless: Story = {};
