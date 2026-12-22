import type { InventoryErrorCode } from '@inventory/domain';
import { pseudoLocalize } from '@inventory/i18n';
import type { ErrorMessageCode } from '@inventory/ui';
import { act, render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import i18n from '../i18n/config';
import en from '../i18n/locales/en';
import App from './app';

vi.mock('@inventory/data-access', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@inventory/data-access')>()),
  loadInventory: vi
    .fn()
    .mockRejectedValue(
      new Error('IndexedDB: The database connection is closing.')
    ),
}));

/** Inventory error codes that have no catalog text under `ui.errors`. */
type UncataloguedCode = Exclude<InventoryErrorCode, ErrorMessageCode>;

describe('error messages', () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it('has catalog text for every inventory error code', () => {
    // Fails typecheck when a code in @inventory/domain has no ui.errors text.
    const uncatalogued: [UncataloguedCode] extends [never] ? true : false =
      true;
    expect(uncatalogued).toBe(true);
  });

  it('shows catalog text, not the error, when the database fails to load', async () => {
    await act(() => i18n.changeLanguage('en-XA'));
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>
    );

    expect(
      await screen.findByText(
        pseudoLocalize(en.app.errors.databaseUnavailable, 'en-XA')
      )
    ).toBeTruthy();
    expect(screen.queryByText(/database connection is closing/)).toBeNull();
  });
});
