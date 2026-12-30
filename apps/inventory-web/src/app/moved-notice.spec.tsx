import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MovedNotice } from './moved-notice';

describe('MovedNotice', () => {
  it('links to the new address and to Backup, and says when this address stops', () => {
    render(
      <MemoryRouter>
        <MovedNotice
          to="https://inventory.jnyeholt.io/"
          stopDate="2027-03-29"
        />
      </MemoryRouter>
    );

    const notice = screen.getByRole('complementary', {
      name: 'Inventory has moved to inventory.jnyeholt.io.',
    });
    expect(notice.textContent).toContain(
      'Your inventory stays in this browser, at this address. To keep it, back it up here and restore it at the new address. This address stops serving the app on March 29, 2027.'
    );
    const address = within(notice).getByRole('link', {
      name: 'inventory.jnyeholt.io',
    });
    expect(address.getAttribute('href')).toBe('https://inventory.jnyeholt.io/');
    expect(address.getAttribute('dir')).toBe('ltr');
    expect(address.getAttribute('translate')).toBe('no');
    expect(
      within(notice)
        .getByRole('link', { name: 'back it up here' })
        .getAttribute('href')
    ).toBe('/settings#backup');
    expect(notice.querySelector('bdi')?.textContent).toBe('March 29, 2027');
  });
});
