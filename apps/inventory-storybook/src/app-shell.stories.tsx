import { AppShell, PageHeader, type ThemeFlavor } from '@inventory/ui';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useGlobals } from 'storybook/preview-api';
import { fn } from 'storybook/test';
import type { ComponentProps } from 'react';

const meta = {
  title: 'Product/App shell',
  component: AppShell,
  argTypes: {
    theme: { control: false },
    flavor: { control: false },
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Product navigation, counts, mobile menus, and theme controls. Routes are in memory; this example does not boot the PWA or load user inventory.',
      },
    },
  },
  args: {
    theme: 'light',
    flavor: 'neutral',
    leftoverCount: 2,
    readyRecipeCount: 3,
    onToggleTheme: fn(),
    onFlavorChange: fn(),
    children: (
      <PageHeader
        title="My Kitchen"
        description="Manage ingredients, tools, and leftovers."
        navigationPath="/kitchen"
      />
    ),
  },
  render: function InteractiveShell(args: ComponentProps<typeof AppShell>) {
    const [globals, updateGlobals] = useGlobals();
    const theme = globals.theme === 'dark' ? 'dark' : 'light';
    const flavor: ThemeFlavor = ['herb', 'citrus', 'tomato', 'oat'].includes(
      globals.flavor
    )
      ? globals.flavor
      : 'neutral';
    return (
      <AppShell
        {...args}
        theme={theme}
        flavor={flavor}
        onToggleTheme={() => {
          args.onToggleTheme();
          updateGlobals({ theme: theme === 'light' ? 'dark' : 'light' });
        }}
        onFlavorChange={(nextFlavor) => {
          args.onFlavorChange(nextFlavor);
          updateGlobals({ flavor: nextFlavor });
        }}
      />
    );
  },
} satisfies Meta<typeof AppShell>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const EmptyKitchen: Story = {
  args: { leftoverCount: 0, readyRecipeCount: 0 },
};
export const DarkHerb: Story = {
  args: { theme: 'dark', flavor: 'herb' },
  globals: { theme: 'dark', flavor: 'herb' },
};
