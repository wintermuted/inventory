import { AppShell, PageHeader, type ThemeFlavor } from '@inventory/ui';
import type { Meta, StoryContext, StoryObj } from '@storybook/react-vite';
import { useGlobals } from 'storybook/preview-api';
import { fn } from 'storybook/test';
import { useEffect, useRef, type ComponentProps } from 'react';
import { useStoryText } from './story-text';

/** Shows the My Kitchen page header inside the shell. */
function KitchenHeader() {
  const { t } = useStoryText();
  return (
    <PageHeader
      title={t('inventory.dashboard.title')}
      description={t('inventory.dashboard.description')}
      navigationPath="/kitchen"
    />
  );
}

const meta = {
  title: 'Product/App shell',
  component: AppShell,
  argTypes: {
    brandIconSrc: { control: false },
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
    brandIconSrc: './inventory-assets/icon.svg',
    theme: 'light',
    flavor: 'neutral',
    leftoverCount: 2,
    readyRecipeCount: 3,
    onToggleTheme: fn(),
    onFlavorChange: fn(),
    children: <KitchenHeader />,
  },
  render: function InteractiveShell(
    args: ComponentProps<typeof AppShell>,
    context: StoryContext<ComponentProps<typeof AppShell>>
  ) {
    const [globals, updateGlobals] = useGlobals();
    const initializedStory = useRef<string | null>(null);
    useEffect(() => {
      if (initializedStory.current === context.id) return;
      initializedStory.current = context.id;
      if (context.parameters.initializeTheme) {
        updateGlobals({ theme: args.theme, flavor: args.flavor });
      }
    }, [
      context.id,
      context.parameters.initializeTheme,
      args.theme,
      args.flavor,
      updateGlobals,
    ]);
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
  parameters: { initializeTheme: true },
};
