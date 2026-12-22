import { PreviewImage } from '@inventory/ui';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { sampleText } from './story-text';

const meta = {
  title: 'Components/Preview image',
  component: PreviewImage,
  args: { name: sampleText('Chickpea salad'), imageUrl: null },
  parameters: {
    docs: {
      description: {
        component:
          'Missing and failed images show the same accessible fallback. The sample image is an inline fixture; stories never require an external image host.',
      },
    },
  },
} satisfies Meta<typeof PreviewImage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Missing: Story = {};
export const Detail: Story = { args: { variant: 'detail' } };
export const Failed: Story = {
  args: { imageUrl: 'data:image/png;base64,invalid' },
};
export const Available: Story = {
  args: {
    imageUrl: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#eaffed"/><circle cx="320" cy="180" r="130" fill="#f8fff9" stroke="#9fd5ad" stroke-width="12"/><circle cx="275" cy="145" r="30" fill="#d8c470"/><circle cx="350" cy="160" r="30" fill="#d8c470"/><circle cx="300" cy="220" r="30" fill="#d8c470"/><circle cx="380" cy="225" r="20" fill="#137a36"/></svg>')}`,
  },
};
