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

export const CURRENT_SYNC_SCHEMA_VERSION = 1;
export const MINIMUM_SYNC_SCHEMA_VERSION = CURRENT_SYNC_SCHEMA_VERSION;
export const MAXIMUM_SYNC_SCHEMA_VERSION = CURRENT_SYNC_SCHEMA_VERSION;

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

export type SyncEntityType = (typeof SYNC_ENTITY_TYPES)[number];

export interface SyncEntityPayloadMap {
  ingredient: Ingredient;
  tool: CookingTool;
  recipe: Recipe;
  recipeBook: RecipeBook;
  leftover: Leftover;
  location: KitchenLocation;
  mealPlanEntry: MealPlanEntry;
  mealPlanCandidate: MealPlanCandidate;
}

export type SyncEntityPayload<T extends SyncEntityType = SyncEntityType> =
  SyncEntityPayloadMap[T];

interface LocalMutationBase {
  mutationId: string;
  deviceId: string;
  entityId: string;
  clientSequence: number;
  schemaVersion: number;
}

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

interface RemoteRecordBase {
  entityId: string;
  serverVersion: string;
  serverUpdatedAt: string;
  schemaVersion: number;
}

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

export interface RegisterDeviceRequest {
  deviceId: string;
  displayName?: string;
}

export interface RegisterDeviceResponse {
  deviceId: string;
  accountId: string;
  cursor: string | null;
  schemaVersion: number;
}

export interface PushRequest {
  deviceId: string;
  mutations: LocalMutation[];
}

export interface MutationAcknowledgement {
  mutationId: string;
  entityType: SyncEntityType;
  entityId: string;
  serverVersion: string;
}

export interface PushResponse {
  acknowledgements: MutationAcknowledgement[];
  cursor: string | null;
}

export interface PullRequest {
  deviceId: string;
  cursor: string | null;
  limit?: number;
}

export interface PullResponse {
  records: RemoteRecord[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface SyncStatusResponse {
  accountId: string;
  deviceId: string;
  cursor: string | null;
  latestServerVersion: string;
  minimumSchemaVersion: number;
  maximumSchemaVersion: number;
}

export type SyncEntityCounts = Record<SyncEntityType, number>;

export const IMPORT_STATUSES = [
  'pending-confirmation',
  'complete',
  'cancelled',
] as const;

export type ImportStatus = (typeof IMPORT_STATUSES)[number];

export interface CreateImportRequest {
  deviceId: string;
  localCounts: SyncEntityCounts;
}

export interface ImportPreview {
  importId: string;
  status: ImportStatus;
  localCounts: SyncEntityCounts;
  cloudCounts: SyncEntityCounts;
}

export interface ConfirmImportRequest {
  deviceId: string;
  mutations: LocalMutation[];
}

export interface ConfirmImportResponse {
  importId: string;
  status: 'complete';
  push: PushResponse;
}

export interface AccountExportResponse {
  schemaVersion: number;
  exportedAt: string;
  records: RemoteRecord[];
}

export const ACCOUNT_DELETION_CONFIRMATION = 'DELETE MY INVENTORY';

export interface DeleteAccountRequest {
  confirmationToken: string;
}

export interface DeleteAccountResponse {
  status: 'deletion-requested';
  requestedAt: string;
}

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

export type SyncErrorCode = (typeof SYNC_ERROR_CODES)[number];

export interface SyncApiError {
  requestId: string;
  code: SyncErrorCode;
  message: string;
  retryable: boolean;
  details?: Record<
    string,
    string | number | boolean | null | string[] | number[]
  >;
}

export type ContractValidationResult<T> =
  | { valid: true; value: T }
  | { valid: false; errors: string[] };
