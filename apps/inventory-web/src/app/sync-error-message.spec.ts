import i18n from '../i18n/config';
import { InventorySyncApiError, InventorySyncError } from './sync-client';
import { syncErrorMessage } from './sync-error-message';

const t = i18n.t.bind(i18n);

describe('syncErrorMessage', () => {
  it('shows the message for an API error code, not the server message', () => {
    const error = new InventorySyncApiError(429, {
      requestId: 'request-1',
      code: 'rate_limited',
      message: 'Rate limit exceeded for bucket push.',
      retryable: true,
    });

    expect(syncErrorMessage(t, error, 'sync')).toBe(
      'Too many sync requests. Wait a moment and try again.'
    );
  });

  it('lists each validation problem with its path and expected value', () => {
    const error = new InventorySyncApiError(400, {
      requestId: 'request-2',
      code: 'validation_failed',
      message: 'Request validation failed.',
      retryable: false,
      details: {
        errors: [
          { code: 'non_empty_string_required', path: 'mutations[0].deviceId' },
          {
            code: 'missing_reference',
            path: 'recipe:recipe-1.bookIds',
            expected: 'recipeBook:book-2',
          },
          { code: 'object_required', path: '' },
        ],
      },
    });

    expect(syncErrorMessage(t, error, 'import')).toBe(
      'The Inventory API rejected the sync request. ' +
        "mutations[0].deviceId: Expected text that isn't empty. " +
        "recipe:recipe-1.bookIds: Refers to recipeBook:book-2, which doesn't exist. " +
        'Expected an object.'
    );
  });

  it('shows the message for an error found on this device', () => {
    expect(
      syncErrorMessage(
        t,
        new InventorySyncError('missing-access-token', 'No token.'),
        'sync'
      )
    ).toBe('Enter an access token before syncing.');
  });

  it('falls back to a generic message for other failures', () => {
    const unknownCode = new InventorySyncApiError(418, {
      requestId: 'request-3',
      code: 'teapot' as never,
      message: 'I am a teapot.',
      retryable: false,
    });

    expect(syncErrorMessage(t, new TypeError('Failed to fetch'), 'sync')).toBe(
      'Inventory sync failed.'
    );
    expect(syncErrorMessage(t, unknownCode, 'import')).toBe(
      'Inventory import failed.'
    );
  });
});
