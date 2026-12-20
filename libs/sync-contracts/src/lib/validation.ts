import type {
  CookingTool,
  Ingredient,
  KitchenLocation,
  Leftover,
  MealPlanCandidate,
  MealPlanEntry,
  Recipe,
  RecipeBook,
  RecipeBookChapter,
  RecipeIngredientQuantity,
} from '@inventory/domain';

import {
  CURRENT_SYNC_SCHEMA_VERSION,
  MAXIMUM_SYNC_SCHEMA_VERSION,
  MINIMUM_SYNC_SCHEMA_VERSION,
  SYNC_ENTITY_TYPES,
  type ConfirmImportRequest,
  type ContractValidationResult,
  type CreateImportRequest,
  type DeleteAccountRequest,
  type LocalMutation,
  type PullRequest,
  type PullResponse,
  type PushRequest,
  type RegisterDeviceRequest,
  type RemoteRecord,
  type SyncEntityPayload,
  type SyncEntityCounts,
  type SyncEntityType,
} from './sync-contracts.js';

/** A plain object whose properties have not been checked yet. */
type UnknownRecord = Record<string, unknown>;
/** A type guard that checks whether a value is a valid `T` payload. */
type PayloadValidator<T> = (value: unknown) => value is T;

/** Returns whether a value is a non-null object that is not an array. */
function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Returns whether a value is a string, including the empty string. */
function isString(value: unknown): value is string {
  return typeof value === 'string';
}

/** Returns whether a value is a string with at least one character. */
function isNonEmptyString(value: unknown): value is string {
  return isString(value) && value.length > 0;
}

/** Returns whether a value is a boolean. */
function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

/** Returns whether a value is a finite number, excluding `NaN` and infinity. */
function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Returns whether a value is a finite number that is zero or more. */
function isNonNegativeNumber(value: unknown): value is number {
  return isNumber(value) && value >= 0;
}

/** Returns whether a value is a finite number greater than zero. */
function isPositiveNumber(value: unknown): value is number {
  return isNumber(value) && value > 0;
}

/** Returns whether a value is a safe integer greater than zero. */
function isPositiveInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) > 0;
}

/** Returns whether a value is `null` or passes a validator. */
function isNullable<T>(
  value: unknown,
  validator: (candidate: unknown) => candidate is T
): value is T | null {
  return value === null || validator(value);
}

/** Returns whether a value is an array whose items all pass a validator. */
function isArrayOf<T>(
  value: unknown,
  validator: (candidate: unknown) => candidate is T
): value is T[] {
  return Array.isArray(value) && value.every(validator);
}

/** Returns whether a value is one of a list of allowed strings. */
function isOneOf<T extends readonly string[]>(
  value: unknown,
  options: T
): value is T[number] {
  return isString(value) && options.includes(value);
}

/** Returns whether an object has a non-empty string `id`. */
function hasEntityId(value: UnknownRecord): boolean {
  return isNonEmptyString(value['id']);
}

/** Returns whether a value is a valid ingredient quantity for a recipe. */
function isRecipeIngredientQuantity(
  value: unknown
): value is RecipeIngredientQuantity {
  return (
    isRecord(value) &&
    isNonEmptyString(value['ingredientId']) &&
    isNonNegativeNumber(value['quantity']) &&
    isString(value['unit']) &&
    isNonNegativeNumber(value['estimatedCost'])
  );
}

/** Returns whether a value is a valid recipe book chapter. */
function isRecipeBookChapter(value: unknown): value is RecipeBookChapter {
  return (
    isRecord(value) &&
    isNonEmptyString(value['id']) &&
    isString(value['title']) &&
    isArrayOf(value['recipeIds'], isNonEmptyString) &&
    isRecord(value['pageNumbers']) &&
    Object.values(value['pageNumbers']).every(isNonNegativeNumber)
  );
}

/** Returns whether a value has the shape of an {@link Ingredient}. */
function isIngredient(value: unknown): value is Ingredient {
  return (
    isRecord(value) &&
    hasEntityId(value) &&
    isString(value['name']) &&
    isString(value['normalizedName']) &&
    isString(value['category']) &&
    isString(value['location']) &&
    isNullable(value['imageUrl'], isString) &&
    isArrayOf(value['tags'], isString) &&
    isOneOf(value['measurementSystem'], ['metric', 'imperial'] as const) &&
    isString(value['quantityUnit']) &&
    isNullable(value['quantity'], isNonNegativeNumber) &&
    isNullable(value['remainingQuantity'], isNonNegativeNumber) &&
    isNullable(value['defrostTimeMinutes'], isNonNegativeNumber) &&
    isString(value['notes']) &&
    isBoolean(value['inKitchen']) &&
    isBoolean(value['present']) &&
    isOneOf(value['source'], ['starter', 'custom'] as const) &&
    isString(value['updatedAt'])
  );
}

/** Returns whether a value has the shape of a {@link CookingTool}. */
function isCookingTool(value: unknown): value is CookingTool {
  return (
    isRecord(value) &&
    hasEntityId(value) &&
    isString(value['name']) &&
    isString(value['normalizedName']) &&
    isString(value['category']) &&
    isString(value['location']) &&
    isNullable(value['imageUrl'], isString) &&
    isNullable(value['capacityMeasurementSystem'], (candidate) =>
      isOneOf(candidate, ['metric', 'imperial'] as const)
    ) &&
    isNullable(value['capacityUnit'], isString) &&
    isNullable(value['capacity'], isNonNegativeNumber) &&
    isString(value['notes']) &&
    isBoolean(value['owned']) &&
    isOneOf(value['source'], ['starter', 'custom'] as const) &&
    isString(value['updatedAt'])
  );
}

/**
 * Returns whether a value has the shape of a {@link Recipe}. `inCollection`
 * may be missing.
 */
function isRecipe(value: unknown): value is Recipe {
  return (
    isRecord(value) &&
    hasEntityId(value) &&
    isString(value['title']) &&
    isString(value['category']) &&
    isString(value['description']) &&
    isNullable(value['imageUrl'], isString) &&
    isArrayOf(value['instructions'], isString) &&
    isPositiveNumber(value['servings']) &&
    isNonNegativeNumber(value['prepTimeMinutes']) &&
    isNonNegativeNumber(value['cookTimeMinutes']) &&
    isNonNegativeNumber(value['estimatedCostPerServing']) &&
    isBoolean(value['favorite']) &&
    (value['inCollection'] === undefined || isBoolean(value['inCollection'])) &&
    isArrayOf(value['bookIds'], isNonEmptyString) &&
    isArrayOf(value['requiredIngredientIds'], isNonEmptyString) &&
    isArrayOf(value['optionalIngredientIds'], isNonEmptyString) &&
    isArrayOf(value['ingredientQuantities'], isRecipeIngredientQuantity) &&
    isArrayOf(value['requiredToolIds'], isNonEmptyString) &&
    isArrayOf(value['tags'], isString) &&
    isString(value['createdAt']) &&
    isString(value['updatedAt'])
  );
}

/** Returns whether a value has the shape of a {@link RecipeBook}. */
function isRecipeBook(value: unknown): value is RecipeBook {
  const publication = value && isRecord(value) ? value['publication'] : null;

  return (
    isRecord(value) &&
    hasEntityId(value) &&
    isString(value['title']) &&
    isString(value['normalizedTitle']) &&
    isString(value['description']) &&
    isNullable(value['coverImageUrl'], isString) &&
    isString(value['category']) &&
    isArrayOf(value['tags'], isString) &&
    isArrayOf(value['chapters'], isRecipeBookChapter) &&
    (publication === null ||
      (isRecord(publication) &&
        isString(publication['author']) &&
        isString(publication['publisher']) &&
        isNumber(publication['year']))) &&
    isOneOf(value['source'], ['library', 'custom'] as const) &&
    isBoolean(value['inCollection']) &&
    isString(value['createdAt']) &&
    isString(value['updatedAt'])
  );
}

/** Returns whether a value has the shape of a {@link Leftover}. */
function isLeftover(value: unknown): value is Leftover {
  return (
    isRecord(value) &&
    hasEntityId(value) &&
    isString(value['name']) &&
    isOneOf(value['storage'], ['fridge', 'freezer'] as const) &&
    isNullable(value['imageUrl'], isString) &&
    isPositiveNumber(value['quantity']) &&
    isString(value['unit']) &&
    isNullable(value['containerToolId'], isNonEmptyString) &&
    isString(value['cookedOn']) &&
    isString(value['eatBy']) &&
    isNullable(value['defrostTimeMinutes'], isNonNegativeNumber) &&
    isString(value['createdAt']) &&
    isString(value['updatedAt'])
  );
}

/** Returns whether a value has the shape of a {@link KitchenLocation}. */
function isKitchenLocation(value: unknown): value is KitchenLocation {
  return (
    isRecord(value) &&
    hasEntityId(value) &&
    isString(value['name']) &&
    isString(value['normalizedName']) &&
    isString(value['room']) &&
    isOneOf(value['source'], ['starter', 'custom'] as const) &&
    isString(value['createdAt']) &&
    isString(value['updatedAt'])
  );
}

/**
 * Returns whether a value has the shape of a {@link MealPlanEntry}.
 *
 * Ingredient entries need either both a positive `purchaseQuantity` and a
 * non-blank `purchaseUnit`, or neither. Recipe and leftover entries need a
 * `mealTime`, and leftover entries also a positive `portionQuantity`.
 */
function isMealPlanEntry(value: unknown): value is MealPlanEntry {
  if (
    !isRecord(value) ||
    !hasEntityId(value) ||
    !isString(value['date']) ||
    !isString(value['createdAt']) ||
    !isNonEmptyString(value['itemId'])
  ) {
    return false;
  }

  if (value['itemType'] === 'ingredient') {
    const purchaseQuantity = value['purchaseQuantity'];
    const purchaseUnit = value['purchaseUnit'];
    return (
      (purchaseQuantity === undefined && purchaseUnit === undefined) ||
      (purchaseQuantity === null && purchaseUnit === null) ||
      (isPositiveNumber(purchaseQuantity) &&
        isNonEmptyString(purchaseUnit) &&
        purchaseUnit.trim().length > 0)
    );
  }

  if (!isOneOf(value['mealTime'], ['breakfast', 'lunch', 'dinner'] as const)) {
    return false;
  }

  return (
    value['itemType'] === 'recipe' ||
    (value['itemType'] === 'leftover' &&
      isPositiveNumber(value['portionQuantity']))
  );
}

/**
 * Returns whether a value has the shape of a {@link MealPlanCandidate}.
 * Leftover candidates may have a `null` `portionQuantity`.
 */
function isMealPlanCandidate(value: unknown): value is MealPlanCandidate {
  if (
    !isRecord(value) ||
    !hasEntityId(value) ||
    !isString(value['createdAt']) ||
    !isNonEmptyString(value['itemId'])
  ) {
    return false;
  }

  return (
    value['itemType'] === 'recipe' ||
    (value['itemType'] === 'leftover' &&
      isNullable(value['portionQuantity'], isPositiveNumber))
  );
}

const payloadValidators: {
  [T in SyncEntityType]: PayloadValidator<SyncEntityPayload<T>>;
} = {
  ingredient: isIngredient,
  tool: isCookingTool,
  recipe: isRecipe,
  recipeBook: isRecipeBook,
  leftover: isLeftover,
  location: isKitchenLocation,
  mealPlanEntry: isMealPlanEntry,
  mealPlanCandidate: isMealPlanCandidate,
};

/** Returns whether a value is one of the {@link SYNC_ENTITY_TYPES}. */
export function isSyncEntityType(value: unknown): value is SyncEntityType {
  return isOneOf(value, SYNC_ENTITY_TYPES);
}

/**
 * Returns whether a value is an integer sync schema version between
 * {@link MINIMUM_SYNC_SCHEMA_VERSION} and {@link MAXIMUM_SYNC_SCHEMA_VERSION},
 * inclusive.
 */
export function isSupportedSyncSchemaVersion(value: unknown): value is number {
  return (
    Number.isSafeInteger(value) &&
    Number(value) >= MINIMUM_SYNC_SCHEMA_VERSION &&
    Number(value) <= MAXIMUM_SYNC_SCHEMA_VERSION
  );
}

/**
 * Checks that a value is a valid record of an entity type. It checks the
 * record's own fields only, not whether the IDs it refers to exist.
 */
export function validateSyncEntityPayload<T extends SyncEntityType>(
  entityType: T,
  value: unknown
): ContractValidationResult<SyncEntityPayload<T>> {
  if (!payloadValidators[entityType](value)) {
    return {
      valid: false,
      errors: [`payload is not a valid ${entityType} record`],
    };
  }

  return { valid: true, value };
}

/**
 * Checks that a value is a valid {@link LocalMutation}, collecting every
 * problem found. A `put` payload's `id` must equal the mutation's `entityId`.
 */
export function validateLocalMutation(
  value: unknown
): ContractValidationResult<LocalMutation> {
  const errors: string[] = [];

  if (!isRecord(value)) {
    return { valid: false, errors: ['mutation must be an object'] };
  }

  if (!isNonEmptyString(value['mutationId'])) {
    errors.push('mutationId must be a non-empty string');
  }
  if (!isNonEmptyString(value['deviceId'])) {
    errors.push('deviceId must be a non-empty string');
  }
  if (!isSyncEntityType(value['entityType'])) {
    errors.push('entityType is not supported');
  }
  if (!isNonEmptyString(value['entityId'])) {
    errors.push('entityId must be a non-empty string');
  }
  if (!isPositiveInteger(value['clientSequence'])) {
    errors.push('clientSequence must be a positive safe integer');
  }
  if (!isSupportedSyncSchemaVersion(value['schemaVersion'])) {
    errors.push(
      `schemaVersion must be ${CURRENT_SYNC_SCHEMA_VERSION.toString()}`
    );
  }

  if (value['operation'] === 'delete') {
    if (value['payload'] !== null) {
      errors.push('delete mutations must have a null payload');
    }
  } else if (value['operation'] === 'put') {
    if (isSyncEntityType(value['entityType'])) {
      const payloadResult = validateSyncEntityPayload(
        value['entityType'],
        value['payload']
      );
      if (!payloadResult.valid) {
        errors.push(...payloadResult.errors);
      } else if (payloadResult.value.id !== value['entityId']) {
        errors.push('entityId must match payload.id');
      }
    }
  } else {
    errors.push('operation must be put or delete');
  }

  return errors.length > 0
    ? { valid: false, errors }
    : { valid: true, value: value as unknown as LocalMutation };
}

/**
 * Checks that a value is a valid {@link RemoteRecord}, collecting every
 * problem found. A live record's payload `id` must equal its `entityId`.
 */
export function validateRemoteRecord(
  value: unknown
): ContractValidationResult<RemoteRecord> {
  const errors: string[] = [];

  if (!isRecord(value)) {
    return { valid: false, errors: ['record must be an object'] };
  }

  if (!isSyncEntityType(value['entityType'])) {
    errors.push('entityType is not supported');
  }
  if (!isNonEmptyString(value['entityId'])) {
    errors.push('entityId must be a non-empty string');
  }
  if (
    !/^[1-9]\d*$/.test(
      isString(value['serverVersion']) ? value['serverVersion'] : ''
    )
  ) {
    errors.push('serverVersion must be a positive integer string');
  }
  if (!isString(value['serverUpdatedAt'])) {
    errors.push('serverUpdatedAt must be a string');
  }
  if (!isSupportedSyncSchemaVersion(value['schemaVersion'])) {
    errors.push(
      `schemaVersion must be ${CURRENT_SYNC_SCHEMA_VERSION.toString()}`
    );
  }
  if (!isBoolean(value['deleted'])) {
    errors.push('deleted must be a boolean');
  } else if (value['deleted']) {
    if (value['payload'] !== null) {
      errors.push('deleted records must have a null payload');
    }
  } else if (isSyncEntityType(value['entityType'])) {
    const payloadResult = validateSyncEntityPayload(
      value['entityType'],
      value['payload']
    );
    if (!payloadResult.valid) {
      errors.push(...payloadResult.errors);
    } else if (payloadResult.value.id !== value['entityId']) {
      errors.push('entityId must match payload.id');
    }
  }

  return errors.length > 0
    ? { valid: false, errors }
    : { valid: true, value: value as unknown as RemoteRecord };
}

/**
 * Checks that a value is a valid {@link PushRequest}. Errors for a mutation
 * start with its index, such as `mutations[2]: `, and every mutation must
 * have the request's `deviceId`.
 */
export function validatePushRequest(
  value: unknown
): ContractValidationResult<PushRequest> {
  if (!isRecord(value)) {
    return { valid: false, errors: ['push request must be an object'] };
  }

  const errors: string[] = [];
  if (!isNonEmptyString(value['deviceId'])) {
    errors.push('deviceId must be a non-empty string');
  }
  if (!Array.isArray(value['mutations'])) {
    errors.push('mutations must be an array');
  } else {
    value['mutations'].forEach((mutation, index) => {
      const result = validateLocalMutation(mutation);
      if (!result.valid) {
        errors.push(
          ...result.errors.map(
            (error) => `mutations[${index.toString()}]: ${error}`
          )
        );
      } else if (result.value.deviceId !== value['deviceId']) {
        errors.push(
          `mutations[${index.toString()}]: deviceId must match the request`
        );
      }
    });
  }

  return errors.length > 0
    ? { valid: false, errors }
    : { valid: true, value: value as unknown as PushRequest };
}

/** Checks that a value is a valid {@link RegisterDeviceRequest}. */
export function validateRegisterDeviceRequest(
  value: unknown
): ContractValidationResult<RegisterDeviceRequest> {
  if (!isRecord(value)) {
    return {
      valid: false,
      errors: ['device registration request must be an object'],
    };
  }

  const errors: string[] = [];
  if (!isNonEmptyString(value['deviceId'])) {
    errors.push('deviceId must be a non-empty string');
  }
  if (
    value['displayName'] !== undefined &&
    !isNonEmptyString(value['displayName'])
  ) {
    errors.push('displayName must be a non-empty string when provided');
  }

  return errors.length > 0
    ? { valid: false, errors }
    : { valid: true, value: value as unknown as RegisterDeviceRequest };
}

/**
 * Checks that a value is a valid {@link PullRequest}. It doesn't check the
 * cursor's format, which only the server understands.
 */
export function validatePullRequest(
  value: unknown
): ContractValidationResult<PullRequest> {
  if (!isRecord(value)) {
    return { valid: false, errors: ['pull request must be an object'] };
  }

  const errors: string[] = [];
  if (!isNonEmptyString(value['deviceId'])) {
    errors.push('deviceId must be a non-empty string');
  }
  if (!isNullable(value['cursor'], isString)) {
    errors.push('cursor must be a string or null');
  }
  if (value['limit'] !== undefined && !isPositiveInteger(value['limit'])) {
    errors.push('limit must be a positive safe integer when provided');
  }

  return errors.length > 0
    ? { valid: false, errors }
    : { valid: true, value: value as unknown as PullRequest };
}

/**
 * Checks that a value is a valid {@link PullResponse}. Errors for a record
 * start with its index, such as `records[2]: `.
 */
export function validatePullResponse(
  value: unknown
): ContractValidationResult<PullResponse> {
  if (!isRecord(value)) {
    return { valid: false, errors: ['pull response must be an object'] };
  }

  const errors: string[] = [];
  if (!Array.isArray(value['records'])) {
    errors.push('records must be an array');
  } else {
    value['records'].forEach((record, index) => {
      const result = validateRemoteRecord(record);
      if (!result.valid) {
        errors.push(
          ...result.errors.map(
            (error) => `records[${index.toString()}]: ${error}`
          )
        );
      }
    });
  }
  if (!isNullable(value['nextCursor'], isString)) {
    errors.push('nextCursor must be a string or null');
  }
  if (!isBoolean(value['hasMore'])) {
    errors.push('hasMore must be a boolean');
  }

  return errors.length > 0
    ? { valid: false, errors }
    : { valid: true, value: value as unknown as PullResponse };
}

/**
 * Checks that a value has a non-negative integer count for every entity type.
 *
 * @param value - The value to check.
 * @param label - The field name to start each error message with.
 * @returns The typed counts, or one error for each missing or invalid count.
 */
function validateSyncEntityCounts(
  value: unknown,
  label: string
): ContractValidationResult<SyncEntityCounts> {
  if (!isRecord(value)) {
    return { valid: false, errors: [`${label} must be an object`] };
  }
  const errors = SYNC_ENTITY_TYPES.flatMap((entityType) =>
    Number.isSafeInteger(value[entityType]) && Number(value[entityType]) >= 0
      ? []
      : [`${label}.${entityType} must be a non-negative safe integer`]
  );
  return errors.length > 0
    ? { valid: false, errors }
    : { valid: true, value: value as unknown as SyncEntityCounts };
}

/** Checks that a value is a valid {@link CreateImportRequest}. */
export function validateCreateImportRequest(
  value: unknown
): ContractValidationResult<CreateImportRequest> {
  if (!isRecord(value)) {
    return { valid: false, errors: ['import request must be an object'] };
  }
  const errors: string[] = [];
  if (!isNonEmptyString(value['deviceId'])) {
    errors.push('deviceId must be a non-empty string');
  }
  const counts = validateSyncEntityCounts(value['localCounts'], 'localCounts');
  if (!counts.valid) {
    errors.push(...counts.errors);
  }
  return errors.length > 0
    ? { valid: false, errors }
    : { valid: true, value: value as unknown as CreateImportRequest };
}

/**
 * Checks that a value is a valid {@link ConfirmImportRequest}, using the same
 * rules as {@link validatePushRequest}.
 */
export function validateConfirmImportRequest(
  value: unknown
): ContractValidationResult<ConfirmImportRequest> {
  return validatePushRequest(value);
}

/**
 * Checks that a value is a {@link DeleteAccountRequest} with a non-empty
 * token. It doesn't check that the token equals the expected confirmation
 * text; the API does that.
 */
export function validateDeleteAccountRequest(
  value: unknown
): ContractValidationResult<DeleteAccountRequest> {
  if (!isRecord(value)) {
    return {
      valid: false,
      errors: ['account deletion request must be an object'],
    };
  }
  return isNonEmptyString(value['confirmationToken'])
    ? {
        valid: true,
        value: value as unknown as DeleteAccountRequest,
      }
    : {
        valid: false,
        errors: ['confirmationToken must be a non-empty string'],
      };
}
