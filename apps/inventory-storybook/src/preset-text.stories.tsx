import { presetValue } from '@inventory/domain';
import { PresetText } from '@inventory/ui';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Components/Preset text',
  component: PresetText,
  args: { value: presetValue('location', 'fridge') },
  argTypes: { value: { control: 'text' } },
} satisfies Meta<typeof PresetText>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Preset: Story = {};
export const TypedText: Story = { args: { value: 'Garage shelf' } };
