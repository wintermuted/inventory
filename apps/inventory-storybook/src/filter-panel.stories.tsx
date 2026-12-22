import { FilterPanel } from '@inventory/feature-inventory';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { useArgs } from 'storybook/preview-api';
import { catalogText, sampleText, useStoryText } from './story-text';

type FilterStoryArgs = ComponentProps<typeof FilterPanel> & {
  searchValue: string;
  availability: 'all' | 'in-stock' | 'missing';
};

const availabilityLabels = {
  all: 'All ingredients',
  'in-stock': 'In stock only',
  missing: 'Missing ingredients',
};

const meta = {
  title: 'Components/Filter panel',
  component: FilterPanel,
  args: {
    children: null,
    search: null,
    searchValue: '',
    availability: 'all',
  },
  argTypes: {
    children: { control: false },
    search: { control: false },
    summary: { control: 'text' },
    searchValue: { control: 'text' },
    availability: {
      control: 'select',
      options: ['all', 'in-stock', 'missing'],
    },
  },
  render: function ControlledFilters(args: FilterStoryArgs) {
    const [, updateArgs] = useArgs();
    const { t, sample } = useStoryText();
    const availability = sample(availabilityLabels[args.availability]);
    return (
      <FilterPanel
        summary={
          args.summary ??
          (args.searchValue ? (
            <>
              {sample('Search:')} <span translate="no">{args.searchValue}</span>
              {` · ${availability}`}
            </>
          ) : (
            availability
          ))
        }
        search={
          <label htmlFor="catalog-ingredient-search">
            {t('inventory.catalog.ingredient.search')}
            <input
              id="catalog-ingredient-search"
              type="search"
              value={args.searchValue}
              onChange={(event) =>
                updateArgs({ searchValue: event.currentTarget.value })
              }
            />
          </label>
        }
      >
        <label htmlFor="catalog-ingredient-availability">
          {sample('Availability')}
          <select
            id="catalog-ingredient-availability"
            value={args.availability}
            onChange={(event) =>
              updateArgs({ availability: event.currentTarget.value })
            }
          >
            {Object.entries(availabilityLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {sample(label)}
              </option>
            ))}
          </select>
        </label>
      </FilterPanel>
    );
  },
} satisfies Meta<FilterStoryArgs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const ActiveFilters: Story = {
  args: { searchValue: 'chick', availability: 'in-stock' },
};
export const LongSummary: Story = {
  args: {
    summary: sampleText(
      'In stock at home, including pantry staples and ingredients with quantities remaining'
    ),
  },
};
