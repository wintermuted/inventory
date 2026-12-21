import {
  CONTRACT_VALIDATION_ERROR_CODES,
  SYNC_ERROR_CODES,
  type ContractValidationError,
  type SyncErrorCode,
} from '@inventory/sync-contracts';
import type { TFunction } from 'i18next';
import {
  InventorySyncApiError,
  InventorySyncError,
  type InventorySyncErrorCode,
} from './sync-client';

/** The operation that failed, which picks the generic fallback message. */
export type SyncOperation = 'sync' | 'import';

/** Returns the message for an error code the Inventory API sent. */
function apiErrorMessage(
  t: TFunction<'translation'>,
  code: SyncErrorCode
): string {
  switch (code) {
    case 'authentication_required':
      return t('app.sync.errors.authentication_required');
    case 'forbidden':
      return t('app.sync.errors.forbidden');
    case 'validation_failed':
      return t('app.sync.errors.validation_failed');
    case 'unsupported_schema_version':
      return t('app.sync.errors.unsupported_schema_version');
    case 'batch_too_large':
      return t('app.sync.errors.batch_too_large');
    case 'rate_limited':
      return t('app.sync.errors.rate_limited');
    case 'service_unavailable':
      return t('app.sync.errors.service_unavailable');
    case 'internal_error':
      return t('app.sync.errors.internal_error');
  }
}

/** Returns the message for a sync failure found on this device. */
function clientErrorMessage(
  t: TFunction<'translation'>,
  code: InventorySyncErrorCode
): string {
  switch (code) {
    case 'missing-api-url':
      return t('app.sync.clientErrors.missingApiUrl');
    case 'missing-access-token':
      return t('app.sync.clientErrors.missingAccessToken');
    case 'account-not-connected':
      return t('app.sync.clientErrors.accountNotConnected');
    case 'partition-closed':
      return t('app.sync.clientErrors.partitionClosed');
  }
}

/**
 * Returns the message for one validation problem, without its location.
 * `expected` is a technical value, such as a schema version or record ID.
 */
function validationProblem(
  t: TFunction<'translation'>,
  { code, expected }: ContractValidationError
): string {
  const values = { expected: expected ?? '' };
  switch (code) {
    case 'object_required':
      return t('app.sync.validation.object_required');
    case 'array_required':
      return t('app.sync.validation.array_required');
    case 'string_required':
      return t('app.sync.validation.string_required');
    case 'non_empty_string_required':
      return t('app.sync.validation.non_empty_string_required');
    case 'string_or_null_required':
      return t('app.sync.validation.string_or_null_required');
    case 'boolean_required':
      return t('app.sync.validation.boolean_required');
    case 'positive_integer_required':
      return t('app.sync.validation.positive_integer_required');
    case 'positive_integer_string_required':
      return t('app.sync.validation.positive_integer_string_required');
    case 'non_negative_integer_required':
      return t('app.sync.validation.non_negative_integer_required');
    case 'unsupported_entity_type':
      return t('app.sync.validation.unsupported_entity_type');
    case 'unsupported_schema_version':
      return t('app.sync.validation.unsupported_schema_version', values);
    case 'invalid_operation':
      return t('app.sync.validation.invalid_operation');
    case 'invalid_payload':
      return t('app.sync.validation.invalid_payload', values);
    case 'null_payload_required':
      return t('app.sync.validation.null_payload_required');
    case 'entity_id_mismatch':
      return t('app.sync.validation.entity_id_mismatch');
    case 'device_id_mismatch':
      return t('app.sync.validation.device_id_mismatch');
    case 'missing_reference':
      return t('app.sync.validation.missing_reference', values);
  }
}

/**
 * Returns whether a value is a {@link ContractValidationError} with a code
 * this app knows.
 */
function isValidationError(value: unknown): value is ContractValidationError {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { code, path } = value as Partial<Record<string, unknown>>;
  return (
    typeof path === 'string' &&
    (CONTRACT_VALIDATION_ERROR_CODES as readonly unknown[]).includes(code)
  );
}

/**
 * Returns a message in the active language for an error thrown while
 * syncing or importing inventory.
 *
 * API errors get the message for their code; `validation_failed` errors
 * also list each problem with its property path. Errors found on this device
 * get the message for their code. Anything else, such as a network failure
 * or an API error code this app doesn't know, gets a generic message for the
 * operation. The API's own English `message`
 * is never shown.
 *
 * @param t - The translation function to use.
 * @param caught - The value that was thrown.
 * @param operation - The operation that failed, which picks the generic
 *   message.
 */
export function syncErrorMessage(
  t: TFunction<'translation'>,
  caught: unknown,
  operation: SyncOperation
): string {
  if (caught instanceof InventorySyncError) {
    return clientErrorMessage(t, caught.code);
  }
  if (
    !(caught instanceof InventorySyncApiError) ||
    !(SYNC_ERROR_CODES as readonly unknown[]).includes(caught.error.code)
  ) {
    return operation === 'sync'
      ? t('app.sync.syncFailed')
      : t('app.sync.importFailed');
  }

  let message = apiErrorMessage(t, caught.error.code);
  const problems = caught.error.details?.['errors'];
  if (caught.error.code === 'validation_failed' && Array.isArray(problems)) {
    for (const problem of problems.filter(isValidationError)) {
      const text = validationProblem(t, problem);
      message = t('app.sync.validation.appendProblem', {
        message,
        problem: problem.path
          ? t('app.sync.validation.atPath', {
              path: problem.path,
              problem: text,
            })
          : text,
      });
    }
  }
  return message;
}
