import { RecipeBookMetadataFields } from '@inventory/feature-recipes';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useState, type ComponentProps } from 'react';
import { fn } from 'storybook/test';

const meta = {
  title: 'Components/Recipe book metadata fields',
  component: RecipeBookMetadataFields,
  decorators: [
    (Story) => (
      <div className="catalog-form-story">
        <Story />
      </div>
    ),
  ],
  args: {
    draft: {
      title: 'Weeknight favorites',
      description: '',
      coverImageUrl: null,
      category: 'Weeknight meals',
      tags: ['Family', 'Quick'],
      chapters: [],
      publication: null,
    },
    onChange: fn(),
  },
  argTypes: {
    draft: {
      description:
        'Initial draft. Form edits stay in memory; changing this control resets the draft.',
    },
  },
  render: function ControlledBookMetadata(
    args: ComponentProps<typeof RecipeBookMetadataFields>
  ) {
    const [draft, setDraft] = useState(args.draft);
    useEffect(() => setDraft(args.draft), [args.draft]);
    return (
      <RecipeBookMetadataFields
        {...args}
        draft={draft}
        onChange={(nextDraft) => {
          setDraft(nextDraft);
          args.onChange(nextDraft);
        }}
      />
    );
  },
} satisfies Meta<typeof RecipeBookMetadataFields>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Personal: Story = {};
export const Published: Story = {
  args: {
    draft: {
      ...meta.args.draft,
      publication: {
        author: 'Alex Cook',
        publisher: 'Kitchen Press',
        year: 2025,
      },
    },
  },
};
export const LongTags: Story = {
  args: {
    draft: {
      ...meta.args.draft,
      tags: [
        'Quick weekday dinners',
        'Plant-based pantry staples',
        'Family favorites',
      ],
    },
  },
};
