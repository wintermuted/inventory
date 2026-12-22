import { measurementUnits } from '@inventory/domain';
import { QuantityFields } from '@inventory/feature-inventory';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { useArgs } from 'storybook/preview-api';
import { expect, fn, userEvent, within } from 'storybook/test';
import { currentText } from './story-text';

const meta = {
  title: 'Components/Quantity fields',
  component: QuantityFields,
  args: {
    idPrefix: 'catalog-quantity',
    measurementSystem: 'metric',
    quantityUnit: 'g',
    quantity: '1000',
    remainingQuantity: '375',
    onMeasurementSystemChange: fn(),
    onQuantityUnitChange: fn(),
    onQuantityChange: fn(),
    onRemainingQuantityChange: fn(),
  },
  argTypes: {
    idPrefix: { control: false },
    measurementSystem: { control: false },
    quantityUnit: { control: false },
    quantity: { control: 'text' },
    remainingQuantity: { control: 'text' },
  },
  render: function ControlledQuantity(
    args: ComponentProps<typeof QuantityFields>
  ) {
    const [, updateArgs] = useArgs();
    return (
      <QuantityFields
        {...args}
        onMeasurementSystemChange={(measurementSystem) => {
          args.onMeasurementSystemChange(measurementSystem);
          updateArgs({
            measurementSystem,
            quantityUnit: measurementUnits[measurementSystem][0],
          });
        }}
        onQuantityUnitChange={(quantityUnit) => {
          args.onQuantityUnitChange(quantityUnit);
          updateArgs({ quantityUnit });
        }}
        onQuantityChange={(quantity) => {
          args.onQuantityChange(quantity);
          updateArgs({ quantity });
        }}
        onRemainingQuantityChange={(remainingQuantity) => {
          args.onRemainingQuantityChange(remainingQuantity);
          updateArgs({ remainingQuantity });
        }}
      />
    );
  },
} satisfies Meta<typeof QuantityFields>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Metric: Story = {};
export const Imperial: Story = {
  args: {
    measurementSystem: 'imperial',
    quantityUnit: 'oz',
    quantity: '16',
    remainingQuantity: '8',
  },
};
export const Count: Story = {
  args: { quantityUnit: 'units', quantity: '8', remainingQuantity: '3' },
};
export const Percentage: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('radio', {
        name: currentText('inventory.quantity.percentage'),
      })
    );
    await expect(canvas.getByRole('slider')).toHaveValue('37.5');
    await expect(
      canvas.getByText(
        currentText('inventory.quantity.estimated', {
          quantity: 375,
          unit: currentText('inventory.units.gram'),
        })
      )
    ).toBeVisible();
  },
};
