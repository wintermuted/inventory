import { render, screen } from '@testing-library/react';
import { DiscoverPage } from './feature-recipes';

describe('DiscoverPage', () => {
  it('shows an empty state without recipes', () => {
    render(<DiscoverPage ingredients={[]} tools={[]} recipes={[]} />);
    expect(screen.getByText('No recipes are ready yet')).toBeTruthy();
  });
});
