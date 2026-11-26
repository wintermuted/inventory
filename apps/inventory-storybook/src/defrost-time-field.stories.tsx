import { DefrostTimeField } from '@inventory/feature-inventory';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';

const meta = {
  title: 'Components/Defrost time field',
  component: DefrostTimeField,
  decorators: [
    (Story) => (
      <div className="catalog-form-story">
        <Story />
      </div>
    ),
  ],
  args: { value: '480', onChange: fn() },
  render: function ControlledDefrost(
    args: ComponentProps<typeof DefrostTimeField>
  ) {
    const [, updateArgs] = useArgs();
    return (
      <DefrostTimeField
        {...args}
        onChange={(value) => {
          args.onChange(value);
          updateArgs({ value });
        }}
      />
    );
  },
} satisfies Meta<typeof DefrostTimeField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Overnight: Story = {};
export const Short: Story = { args: { value: '30' } };
export const Empty: Story = { args: { value: '' } };
