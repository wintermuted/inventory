import type {
  CookingTool,
  Ingredient,
  KitchenLocation,
  Leftover,
  MealPlanCandidate,
  MealPlanEntry,
  Recipe,
  RecipeBook,
} from '@inventory/domain';

/** The sync schema version this build writes into mutations and exports. */
export const CURRENT_SYNC_SCHEMA_VERSION = 1;
/** The oldest sync schema version that validation accepts, inclusive. */
export const MINIMUM_SYNC_SCHEMA_VERSION = CURRENT_SYNC_SCHEMA_VERSION;
/** The newest sync schema version that validation accepts, inclusive. */
export const MAXIMUM_SYNC_SCHEMA_VERSION = CURRENT_SYNC_SCHEMA_VERSION;
/**
 * The most mutations one push or import confirmation may carry. The API
 * rejects larger batches with `batch_too_large`, and clients split their
 * outbox into batches of this size.
 */
export const MAXIMUM_PUSH_BATCH_SIZE = 100;

/** The kinds of local records that can be synced with the backend. */
export const SYNC_ENTITY_TYPES = [
  'ingredient',
  'tool',
  'recipe',
  'recipeBook',
  'leftover',
  'location',
  'mealPlanEntry',
  'mealPlanCandidate',
] as const;

/** A kind of record that can be synced, from {@link SYNC_ENTITY_TYPES}. */
export type SyncEntityType = (typeof SYNC_ENTITY_TYPES)[number];

/** The domain record type carried for each {@link SyncEntityType}. */
export interface SyncEntityPayloadMap {
  /** An ingredient in the kitchen inventory. */
  ingredient: Ingredient;
  /** A cooking tool. */
  tool: CookingTool;
  /** A recipe. */
  recipe: Recipe;
  /** A recipe book. */
  recipeBook: RecipeBook;
  /** A leftover in the fridge or freezer. */
  leftover: Leftover;
  /** A kitchen storage location. */
  location: KitchenLocation;
  /** A dated meal-plan entry. */
  mealPlanEntry: MealPlanEntry;
  /** A meal-plan candidate that is not yet scheduled. */
  mealPlanCandidate: MealPlanCandidate;
}

/**
 * The domain record for an entity type, or the union of all of them when `T`
 * is left out.
 */
export type SyncEntityPayload<T extends SyncEntityType = SyncEntityType> =
  SyncEntityPayloadMap[T];

/** The fields shared by every {@link LocalMutation}. */
interface LocalMutationBase {
  /**
   * The client-generated ID of the mutation. The server treats a repeated ID
   * with the same content as a retry, and rejects one with different content.
   */
  mutationId: string;
  /** The ID of the device that made the change. */
  deviceId: string;
  /** The stable ID of the record that changed. */
  entityId: string;
  /**
   * The device's 1-based, gap-free counter for its mutations. The server
   * rejects a new mutation whose sequence isn't the next one it expects.
   */
  clientSequence: number;
  /** The sync schema version the mutation was written with. */
  schemaVersion: number;
}

/**
 * A change to one record made on a device, pushed to the server.
 *
 * A `put` carries the full record as `payload`, whose `id` must equal
 * `entityId`. A `delete` has a `null` payload.
 */
export type LocalMutation<T extends SyncEntityType = SyncEntityType> = {
  [K in T]: LocalMutationBase & { entityType: K } & (
      | {
          operation: 'put';
          payload: SyncEntityPayload<K>;
        }
      | {
          operation: 'delete';
          payload: null;
        }
    );
}[T];

/** The fields shared by every {@link RemoteRecord}. */
interface RemoteRecordBase {
  /** The stable ID of the record. */
  entityId: string;
  /**
   * The account-wide version the server assigned to the latest change, as a
   * positive integer in a decimal string. Later changes have higher versions.
   */
  serverVersion: string;
  /** When the server accepted the latest change, as an ISO 8601 timestamp. */
  serverUpdatedAt: string;
  /** The sync schema version the record was written with. */
  schemaVersion: number;
}

/**
 * The server's latest state of one record.
 *
 * A live record carries the full record as `payload`, whose `id` equals
 * `entityId`. A deleted record is a tombstone with a `null` payload.
 */
export type RemoteRecord<T extends SyncEntityType = SyncEntityType> = {
  [K in T]: RemoteRecordBase & { entityType: K } & (
      | {
          payload: SyncEntityPayload<K>;
          deleted: false;
        }
      | {
          payload: null;
          deleted: true;
        }
    );
}[T];

/** The body of a request that registers a device with the signed-in account. */
export interface RegisterDeviceRequest {
  /** The client-generated ID of the device. */
  deviceId: string;
  /**
   * A name for the device that people can read. When left out, the server
   * keeps the name the device was registered with before, if any.
   */
  displayName?: string;
}

/** The server's answer to a {@link RegisterDeviceRequest}. */
export interface RegisterDeviceResponse {
  /** The ID of the registered device. */
  deviceId: string;
  /** The ID of the account the device belongs to. */
  accountId: string;
  /**
   * The opaque pull cursor to resume from, or `null` if the device has not
   * pulled any records yet.
   */
  cursor: string | null;
  /** The sync schema version the server writes. */
  schemaVersion: number;
}

/** The body of a request that sends a device's local changes to the server. */
export interface PushRequest {
  /** The ID of the pushing device. Every mutation must have the same ID. */
  deviceId: string;
  /** The changes to apply, in `clientSequence` order. */
  mutations: LocalMutation[];
}

/** The server's confirmation that it accepted a {@link LocalMutation}. */
export interface MutationAcknowledgement {
  /** The ID of the accepted mutation. */
  mutationId: string;
  /** The kind of record the mutation changed. */
  entityType: SyncEntityType;
  /** The stable ID of the record the mutation changed. */
  entityId: string;
  /** The account-wide version the server assigned to the change. */
  serverVersion: string;
}

/** The server's answer to a {@link PushRequest}. */
export interface PushResponse {
  /** One acknowledgement for each pushed mutation, in request order. */
  acknowledgements: MutationAcknowledgement[];
  /** The opaque cursor for the account's latest server version. */
  cursor: string | null;
}

/** The body of a request for server changes a device has not seen yet. */
export interface PullRequest {
  /** The ID of the pulling device. */
  deviceId: string;
  /**
   * The opaque cursor from an earlier response, or `null` to pull from the
   * start of the account's history.
   */
  cursor: string | null;
  /**
   * The most records to return, as a positive integer. Defaults to the
   * server's page size limit.
   */
  limit?: number;
}

/** The server's answer to a {@link PullRequest}. */
export interface PullResponse {
  /** The changed records, in ascending `serverVersion` order. */
  records: RemoteRecord[];
  /**
   * The cursor to send in the next pull, or `null` if there is still nothing
   * to resume from.
   */
  nextCursor: string | null;
  /** Whether more changed records are waiting after this page. */
  hasMore: boolean;
}

/** The sync state of a device and its account. */
export interface SyncStatusResponse {
  /** The ID of the account. */
  accountId: string;
  /** The ID of the device. */
  deviceId: string;
  /**
   * The cursor the device last pulled up to, or `null` if it has not pulled
   * any records yet.
   */
  cursor: string | null;
  /**
   * The account's most recent server version, as a decimal string. `"0"`
   * when the account has no changes.
   */
  latestServerVersion: string;
  /** The oldest sync schema version the server accepts. */
  minimumSchemaVersion: number;
  /** The newest sync schema version the server accepts. */
  maximumSchemaVersion: number;
}

/** The number of records of each entity type, as non-negative integers. */
export type SyncEntityCounts = Record<SyncEntityType, number>;

/** Every {@link ImportStatus}, in lifecycle order. */
export const IMPORT_STATUSES = [
  'pending-confirmation',
  'complete',
  'cancelled',
] as const;

/**
 * The state of an import of a device's local data into the cloud account.
 *
 * - `pending-confirmation`: created and waiting for the device to confirm it.
 * - `complete`: confirmed and its mutations applied.
 * - `cancelled`: cancelled before it was confirmed.
 */
export type ImportStatus = (typeof IMPORT_STATUSES)[number];

/**
 * The body of a request that starts importing a device's local data into the
 * cloud account.
 */
export interface CreateImportRequest {
  /** The ID of the importing device. */
  deviceId: string;
  /** The number of local records of each type the device plans to import. */
  localCounts: SyncEntityCounts;
}

/** A pending import, so the user can compare local and cloud data. */
export interface ImportPreview {
  /** The server-generated ID of the import. */
  importId: string;
  /** The state of the import. */
  status: ImportStatus;
  /** The number of local records of each type, as sent by the device. */
  localCounts: SyncEntityCounts;
  /** The number of live records of each type already in the account. */
  cloudCounts: SyncEntityCounts;
}

/**
 * The body of a request that confirms an import and sends the local records.
 * It is validated like a {@link PushRequest}.
 */
export interface ConfirmImportRequest {
  /** The ID of the device that created the import. */
  deviceId: string;
  /** The local records to import, as mutations in `clientSequence` order. */
  mutations: LocalMutation[];
}

/** The server's answer to a {@link ConfirmImportRequest}. */
export interface ConfirmImportResponse {
  /** The ID of the confirmed import. */
  importId: string;
  /** The state of the import, which is always `complete`. */
  status: 'complete';
  /** The result of applying the import's mutations. */
  push: PushResponse;
}

/** A copy of every live record in the account. */
export interface AccountExportResponse {
  /** The sync schema version of the export. */
  schemaVersion: number;
  /** When the export was made, as an ISO 8601 timestamp. */
  exportedAt: string;
  /** The live records in ascending `serverVersion` order, with no deletions. */
  records: RemoteRecord[];
}

/** The text a user must send to confirm deleting their account. */
export const ACCOUNT_DELETION_CONFIRMATION = 'DELETE MY INVENTORY';

/** The body of a request to delete the signed-in account. */
export interface DeleteAccountRequest {
  /** Must equal {@link ACCOUNT_DELETION_CONFIRMATION}. */
  confirmationToken: string;
}

/** The server's answer to a {@link DeleteAccountRequest}. */
export interface DeleteAccountResponse {
  /** The state of the account, which is always `deletion-requested`. */
  status: 'deletion-requested';
  /**
   * When deletion was first requested, as an ISO 8601 timestamp. Repeated
   * requests return the original time.
   */
  requestedAt: string;
}

/** Every {@link SyncErrorCode} the sync API can return. */
export const SYNC_ERROR_CODES = [
  'authentication_required',
  'forbidden',
  'validation_failed',
  'unsupported_schema_version',
  'batch_too_large',
  'rate_limited',
  'service_unavailable',
  'internal_error',
] as const;

/**
 * The reason a sync API request failed.
 *
 * - `authentication_required`: no valid access token was sent (HTTP 401).
 * - `forbidden`: the caller may not use the resource, such as an
 *   unregistered device, an account pending deletion or an access token
 *   without a required scope (HTTP 403).
 * - `validation_failed`: the request was malformed or not allowed (HTTP 400,
 *   or 404 for an unknown route and 405 for an unsupported method).
 * - `unsupported_schema_version`: the sync schema version is not supported
 *   (HTTP 400).
 * - `batch_too_large`: too many mutations or records were asked for
 *   (HTTP 413).
 * - `rate_limited`: too many requests were sent (HTTP 429).
 * - `service_unavailable`: the service can't handle requests right now
 *   (HTTP 503).
 * - `internal_error`: an unexpected server error (HTTP 500).
 */
export type SyncErrorCode = (typeof SYNC_ERROR_CODES)[number];

/** The JSON body the sync API sends when a request fails. */
export interface SyncApiError {
  /** The ID of the failed request, also sent in the `x-request-id` header. */
  requestId: string;
  /** The reason the request failed. */
  code: SyncErrorCode;
  /** A description of the failure that people can read. */
  message: string;
  /** Whether sending the same request again later might succeed. */
  retryable: boolean;
  /**
   * Extra facts about the failure, such as the validation `errors`. Omitted
   * when there are none.
   */
  details?: Record<
    string,
    | string
    | number
    | boolean
    | null
    | string[]
    | number[]
    | ContractValidationError[]
  >;
}

/** Every {@link ContractValidationErrorCode} a contract validator can return. */
export const CONTRACT_VALIDATION_ERROR_CODES = [
  'object_required',
  'array_required',
  'string_required',
  'non_empty_string_required',
  'string_or_null_required',
  'boolean_required',
  'positive_integer_required',
  'positive_integer_string_required',
  'non_negative_integer_required',
  'unsupported_entity_type',
  'unsupported_schema_version',
  'invalid_operation',
  'invalid_payload',
  'null_payload_required',
  'entity_id_mismatch',
  'device_id_mismatch',
  'missing_reference',
] as const;

/**
 * Why a field failed contract validation. Clients turn the code into a
 * message in the reader's language.
 *
 * - `object_required`, `array_required`, `string_required`,
 *   `non_empty_string_required`, `string_or_null_required`,
 *   `boolean_required`, `positive_integer_required`,
 *   `positive_integer_string_required` and `non_negative_integer_required`:
 *   the field has the wrong type or is out of range.
 * - `unsupported_entity_type`: the entity type isn't one of
 *   {@link SYNC_ENTITY_TYPES}.
 * - `unsupported_schema_version`: the schema version isn't supported;
 *   `expected` is the current version.
 * - `invalid_operation`: the operation isn't `put` or `delete`.
 * - `invalid_payload`: the payload isn't a valid record; `expected` is the
 *   entity type.
 * - `null_payload_required`: a delete or deleted record has a payload.
 * - `entity_id_mismatch`: `entityId` doesn't match `payload.id`.
 * - `device_id_mismatch`: a mutation's `deviceId` doesn't match the
 *   request's.
 * - `missing_reference`: a record refers to a record that doesn't exist;
 *   `path` is the referring field, such as `recipe:recipe-1.bookIds`, and
 *   `expected` is the missing record, such as `recipeBook:book-2`.
 */
export type ContractValidationErrorCode =
  (typeof CONTRACT_VALIDATION_ERROR_CODES)[number];

/** One problem a contract validator found, as data rather than English. */
export interface ContractValidationError {
  /** What is wrong. */
  code: ContractValidationErrorCode;
  /**
   * Where it is, as a property path such as `mutations[2].deviceId`. Empty
   * for the value itself.
   */
  path: string;
  /** The value the field should have, when the code has one. */
  expected?: string | number;
}

/**
 * The result of validating an unknown value against a contract: either the
 * value typed as `T`, or the problems that make it invalid.
 */
export type ContractValidationResult<T> =
  | { valid: true; value: T }
  | { valid: false; errors: ContractValidationError[] };
