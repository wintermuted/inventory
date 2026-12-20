import {
  CookingTool,
  Ingredient,
  IngredientUpdateDraft,
  KitchenLocation,
  KitchenLocationDraft,
  Leftover,
  LeftoverDraft,
  LeftoverStorage,
  MeasurementSystem,
  ToolUpdateDraft,
  ingredientIsInStock,
  normalizeName,
} from '@inventory/domain';
import { Breadcrumbs, PageHeader, PreviewImage } from '@inventory/ui';
import {
  CookingPot,
  LayoutGrid,
  List,
  MapPin,
  Pencil,
  Plus,
  Scale,
  ShoppingCart,
  Snowflake,
  Utensils,
} from 'lucide-react';
import {
  FormEvent,
  KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styles from './inventory-details.module.css';
import {
  DefrostTimeField,
  formatDefrostTime,
  requiresDefrost,
} from './defrost-time';
import { QuantityFields, measurementUnits } from './quantity-fields';

/** Props shared by the ingredient and tool detail pages. */
interface ItemDetailProps {
  /** All storage locations, used to link the item's location by name. */
  locations: KitchenLocation[];
}

/** Props for {@link IngredientDetailPage}. */
interface IngredientDetailPageProps extends ItemDetailProps {
  /** The ingredient to show. A not-found message is shown when omitted. */
  ingredient?: Ingredient;
  /** Called with the ingredient's id when the user adds it to the kitchen. */
  onAddToKitchen: (id: string) => Promise<void>;
  /**
   * Called with the ingredient's id when the user adds it to the shopping
   * list.
   */
  onAddToShoppingList: (id: string) => Promise<void>;
  /** Called when the user saves the quantity, in `quantityUnit`. */
  onSetQuantity: (
    id: string,
    measurementSystem: MeasurementSystem,
    quantityUnit: string,
    quantity: number,
    remainingQuantity: number
  ) => Promise<void>;
}

/** Props for {@link ToolDetailPage}. */
interface ToolDetailPageProps extends ItemDetailProps {
  /** The tool to show. A not-found message is shown when omitted. */
  tool?: CookingTool;
}

/** Props for {@link LocationDetailPage}. */
interface LocationDetailPageProps {
  /** The location to show. A not-found message is shown when omitted. */
  location?: KitchenLocation;
  /** All ingredients. Those whose location matches by name are shown. */
  ingredients: Ingredient[];
  /** All leftovers. Those whose storage matches by name are shown. */
  leftovers: Leftover[];
  /** All cooking tools. Those whose location matches by name are shown. */
  tools: CookingTool[];
}

/** Props for {@link LeftoverDetailPage}. */
interface LeftoverDetailPageProps {
  /** The leftover to show. A not-found message is shown when omitted. */
  leftover?: Leftover;
  /** All storage locations, used to link the leftover's storage by name. */
  locations: KitchenLocation[];
  /**
   * All cooking tools, used to show the leftover's container and to offer
   * owned containers when editing.
   */
  tools: CookingTool[];
  /**
   * Called with the edited leftover and its id when the user saves it. A
   * rejection's message is shown in the form.
   */
  onSave: (draft: LeftoverDraft, existingId?: string) => Promise<void>;
}

/** Props for {@link CategoryTabs}. */
interface CategoryTabsProps {
  /**
   * The prefix of the tab ids. The tabs control the element with the id
   * `${id}-panel`.
   */
  id: string;
  /** The accessible label of the tab list. */
  label: string;
  /** The categories to show a tab for, with their item counts. */
  categories: Array<{ name: string; count: number }>;
  /** The name of the selected category, or `all`. */
  selected: string;
  /** The item count shown on the `All` tab. */
  totalCount: number;
  /** Called with a category name, or `all`, when the user picks a tab. */
  onSelect: (category: string) => void;
}

/**
 * Lets the user filter items by category with a row of tabs, including an
 * `All` tab, which the arrow, `Home` and `End` keys move between.
 */
export function CategoryTabs({
  id,
  label,
  categories,
  selected,
  totalCount,
  onSelect,
}: CategoryTabsProps) {
  const tabs = [
    { name: 'all', label: 'All', count: totalCount },
    ...categories.map((category) => ({
      name: category.name,
      label: category.name,
      count: category.count,
    })),
  ];

  function moveFocus(
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) {
    let nextIndex: number | undefined;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    }
    if (nextIndex === undefined) {
      return;
    }
    event.preventDefault();
    onSelect(tabs[nextIndex].name);
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
      .item(nextIndex)
      ?.focus();
  }

  return (
    <div aria-label={label} className={styles.categoryTabs} role="tablist">
      {tabs.map((tab, index) => (
        <button
          aria-controls={`${id}-panel`}
          aria-selected={selected === tab.name}
          className="btn btn-sm btn-secondary-neutral"
          id={`${id}-${normalizeName(tab.name).replace(/\s+/g, '-')}`}
          key={tab.name}
          role="tab"
          tabIndex={selected === tab.name ? 0 : -1}
          type="button"
          onClick={() => onSelect(tab.name)}
          onKeyDown={(event) => moveFocus(event, index)}
        >
          {tab.label} <span className="wm-badge">{tab.count}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Returns the managed location whose name matches a location name, compared
 * after normalizing, or `undefined` when there is none.
 */
function locationForName(
  locationName: string,
  locations: KitchenLocation[]
): KitchenLocation | undefined {
  const normalizedLocation = normalizeName(locationName);
  return locations.find(
    (location) => location.normalizedName === normalizedLocation
  );
}

/**
 * Shows an ingredient's details and lets the user add it to the kitchen or the
 * shopping list, update its quantity, or open its editor.
 */
export function IngredientDetailPage({
  ingredient,
  locations,
  onAddToKitchen,
  onAddToShoppingList,
  onSetQuantity,
}: IngredientDetailPageProps) {
  const quantityDialog = useRef<HTMLDialogElement>(null);
  const [measurementSystem, setMeasurementSystem] =
    useState<MeasurementSystem>('metric');
  const [quantityUnit, setQuantityUnit] = useState('g');
  const [quantity, setQuantity] = useState('0');
  const [remainingQuantity, setRemainingQuantity] = useState('0');
  const [actionError, setActionError] = useState('');
  const [addingToKitchen, setAddingToKitchen] = useState(false);
  const [addingToShoppingList, setAddingToShoppingList] = useState(false);
  const [addedToShoppingList, setAddedToShoppingList] = useState(false);
  const [savingQuantity, setSavingQuantity] = useState(false);

  if (!ingredient) {
    return (
      <>
        <Breadcrumbs
          items={[{ label: 'Ingredients', to: '/ingredients' }, { label: 'Not found' }]}
        />
        <div className="wm-empty-state">
          <CookingPot aria-hidden="true" size={32} />
          <h1>Ingredient not found</h1>
          <p>This ingredient may have been removed.</p>
          <Link className="btn btn-sm btn-primary-neutral" to="/ingredients">
            Back to ingredients
          </Link>
        </div>
      </>
    );
  }

  const resolvedIngredient = ingredient;
  const location = locationForName(resolvedIngredient.location, locations);
  const contextBreadcrumb = resolvedIngredient.inKitchen
    ? {
        label: location?.name ?? resolvedIngredient.location,
        to: location
          ? `/locations/${encodeURIComponent(location.id)}`
          : undefined,
      }
    : { label: resolvedIngredient.category };
  const quantityDescription =
    resolvedIngredient.quantity === null ||
    resolvedIngredient.remainingQuantity === null
      ? 'Not set'
      : `${resolvedIngredient.remainingQuantity} of ${resolvedIngredient.quantity} ${resolvedIngredient.quantityUnit} remaining`;

  function openQuantityDialog() {
    setMeasurementSystem(resolvedIngredient.measurementSystem);
    setQuantityUnit(resolvedIngredient.quantityUnit);
    setQuantity(String(resolvedIngredient.quantity ?? 0));
    setRemainingQuantity(String(resolvedIngredient.remainingQuantity ?? 0));
    setActionError('');
    quantityDialog.current?.showModal();
  }

  async function addToKitchen() {
    setAddingToKitchen(true);
    setActionError('');
    try {
      await onAddToKitchen(resolvedIngredient.id);
    } catch (caught) {
      setActionError(
        caught instanceof Error
          ? caught.message
          : 'Unable to add ingredient to the kitchen.'
      );
    } finally {
      setAddingToKitchen(false);
    }
  }

  async function addToShoppingList() {
    setAddingToShoppingList(true);
    setActionError('');
    try {
      await onAddToShoppingList(resolvedIngredient.id);
      setAddedToShoppingList(true);
    } catch (caught) {
      setActionError(
        caught instanceof Error
          ? caught.message
          : 'Unable to add ingredient to the shopping list.'
      );
    } finally {
      setAddingToShoppingList(false);
    }
  }

  async function submitQuantity(event: FormEvent) {
    event.preventDefault();
    setSavingQuantity(true);
    setActionError('');
    try {
      await onSetQuantity(
        resolvedIngredient.id,
        measurementSystem,
        quantityUnit,
        Number(quantity),
        Number(remainingQuantity)
      );
      quantityDialog.current?.close();
    } catch (caught) {
      setActionError(
        caught instanceof Error ? caught.message : 'Unable to update quantity.'
      );
    } finally {
      setSavingQuantity(false);
    }
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Ingredients', to: '/ingredients' },
          contextBreadcrumb,
          { label: ingredient.name },
        ]}
      />
      <PageHeader
        title={ingredient.name}
        navigationPath="/ingredients"
        action={
          <div className={styles.headerActions}>
            {!ingredient.inKitchen ? (
              <button
                aria-label={
                  addingToKitchen ? 'Adding to kitchen' : 'Add to kitchen'
                }
                className="btn btn-sm btn-primary-neutral wm-mobile-icon-action"
                disabled={addingToKitchen}
                type="button"
                onClick={() => void addToKitchen()}
              >
                <Plus aria-hidden="true" size={16} />
                <span className="wm-mobile-action-label">
                  {addingToKitchen ? 'Adding...' : 'Add to kitchen'}
                </span>
              </button>
            ) : (
              <button
                aria-label="Update quantity"
                className="btn btn-sm btn-primary-neutral wm-mobile-icon-action"
                type="button"
                onClick={openQuantityDialog}
              >
                <Scale aria-hidden="true" size={16} />
                <span className="wm-mobile-action-label">Update quantity</span>
              </button>
            )}
            <button
              aria-label={
                addingToShoppingList
                  ? 'Adding to shopping list'
                  : addedToShoppingList
                  ? 'Added to shopping list'
                  : 'Add to shopping list'
              }
              className="btn btn-sm btn-secondary-neutral wm-mobile-icon-action"
              disabled={addingToShoppingList || addedToShoppingList}
              type="button"
              onClick={() => void addToShoppingList()}
            >
              <ShoppingCart aria-hidden="true" size={16} />
              <span className="wm-mobile-action-label">
                {addingToShoppingList
                  ? 'Adding...'
                  : addedToShoppingList
                  ? 'Added to shopping list'
                  : 'Add to shopping list'}
              </span>
            </button>
            <Link
              aria-label="Edit"
              className="btn btn-sm btn-secondary-neutral wm-mobile-icon-action"
              to={`/ingredients/${encodeURIComponent(ingredient.id)}/edit`}
            >
              <Pencil aria-hidden="true" size={16} />
              <span className="wm-mobile-action-label">Edit</span>
            </Link>
          </div>
        }
      />
      {actionError ? (
        <p className={styles.actionError} role="alert">
          {actionError}
        </p>
      ) : null}
      <div className={styles.detailLayout}>
        <PreviewImage
          imageUrl={ingredient.imageUrl}
          name={ingredient.name}
          variant="detail"
        />
        <section className="wm-card">
          <h2>Inventory details</h2>
          <dl className={`${styles.details} ${styles.ingredientDetails}`}>
            <div>
              <dt>Status</dt>
              <dd>{ingredientIsInStock(ingredient) ? 'Available' : 'Not available'}</dd>
            </div>
            <div>
              <dt>Category</dt>
              <dd>{ingredient.category}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>
                {location ? (
                  <Link to={`/locations/${encodeURIComponent(location.id)}`}>
                    {location.name}
                  </Link>
                ) : (
                  ingredient.location
                )}
              </dd>
            </div>
            <div>
              <dt>Quantity</dt>
              <dd>{quantityDescription}</dd>
            </div>
            <div>
              <dt>Unit system</dt>
              <dd>{ingredient.measurementSystem}</dd>
            </div>
            {requiresDefrost(ingredient.location) ? (
              <div>
                <dt>Defrost time required</dt>
                <dd>{formatDefrostTime(ingredient.defrostTimeMinutes)}</dd>
              </div>
            ) : null}
            <div>
              <dt>Tags</dt>
              <dd>
                {ingredient.tags.length > 0
                  ? ingredient.tags.map((tag, index) => (
                      <span key={tag}>
                        {index > 0 ? ', ' : null}
                        <Link
                          className="wm-badge"
                          to={`/tags/${encodeURIComponent(normalizeName(tag))}`}
                        >
                          {tag}
                        </Link>
                      </span>
                    ))
                  : 'None'}
              </dd>
            </div>
          </dl>
        </section>
      </div>
      <dialog
        aria-labelledby="ingredient-quantity-dialog-title"
        className={styles.actionDialog}
        ref={quantityDialog}
        onClose={() => setActionError('')}
      >
        <form onSubmit={submitQuantity}>
          <div>
            <h2 id="ingredient-quantity-dialog-title">
              Update {ingredient.name} quantity
            </h2>
          </div>
          <QuantityFields
            idPrefix="detail-ingredient"
            measurementSystem={measurementSystem}
            quantity={quantity}
            quantityUnit={quantityUnit}
            remainingQuantity={remainingQuantity}
            onMeasurementSystemChange={(system) => {
              setMeasurementSystem(system);
              setQuantityUnit(measurementUnits[system][0]);
            }}
            onQuantityChange={setQuantity}
            onQuantityUnitChange={setQuantityUnit}
            onRemainingQuantityChange={setRemainingQuantity}
          />
          {actionError ? (
            <p className={styles.actionError} role="alert">
              {actionError}
            </p>
          ) : null}
          <div className={styles.dialogActions}>
            <button
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => quantityDialog.current?.close()}
            >
              Cancel
            </button>
            <button
              className="btn btn-sm btn-primary-neutral"
              disabled={savingQuantity}
              type="submit"
            >
              {savingQuantity ? 'Saving...' : 'Save quantity'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

/** Shows a cooking tool's details, with a link to its editor. */
export function ToolDetailPage({ tool, locations }: ToolDetailPageProps) {
  if (!tool) {
    return (
      <>
        <Breadcrumbs
          items={[{ label: 'Tools', to: '/tools' }, { label: 'Not found' }]}
        />
        <div className="wm-empty-state">
          <Utensils aria-hidden="true" size={32} />
          <h1>Tool not found</h1>
          <p>This tool may have been removed.</p>
          <Link className="btn btn-sm btn-primary-neutral" to="/tools">
            Back to tools
          </Link>
        </div>
      </>
    );
  }

  return renderToolDetail(tool, locations);
}

/** Shows a leftover's details and lets the user edit them in place. */
export function LeftoverDetailPage({
  leftover,
  locations,
  tools,
  onSave,
}: LeftoverDetailPageProps) {
  if (!leftover) {
    return (
      <>
        <Breadcrumbs
          items={[{ label: 'Leftovers', to: '/leftovers' }, { label: 'Not found' }]}
        />
        <div className="wm-empty-state">
          <Snowflake aria-hidden="true" size={32} />
          <h1>Leftover not found</h1>
          <p>This leftover may have been removed.</p>
          <Link className="btn btn-sm btn-primary-neutral" to="/leftovers">
            Back to leftovers
          </Link>
        </div>
      </>
    );
  }

  return (
    <EditableLeftoverDetail
      leftover={leftover}
      locations={locations}
      tools={tools}
      onSave={onSave}
    />
  );
}

const leftoverDateFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});

/**
 * Shows a leftover's details and lets the user switch to a form that edits
 * them. Cancelling or starting a new edit discards unsaved changes.
 */
function EditableLeftoverDetail({
  leftover,
  locations,
  tools,
  onSave,
}: Required<Pick<LeftoverDetailPageProps, 'leftover'>> &
  Omit<LeftoverDetailPageProps, 'leftover'>) {
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(leftover.name);
  const [storage, setStorage] = useState<LeftoverStorage>(leftover.storage);
  const [imageUrl, setImageUrl] = useState(leftover.imageUrl ?? '');
  const [quantity, setQuantity] = useState(String(leftover.quantity));
  const [unit, setUnit] = useState(leftover.unit);
  const [containerToolId, setContainerToolId] = useState(
    leftover.containerToolId ?? ''
  );
  const [cookedOn, setCookedOn] = useState(leftover.cookedOn);
  const [eatBy, setEatBy] = useState(leftover.eatBy);
  const [defrostTimeMinutes, setDefrostTimeMinutes] = useState(
    leftover.defrostTimeMinutes === null
      ? ''
      : String(leftover.defrostTimeMinutes)
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const storageLocation = locationForName(leftover.storage, locations);
  const container = leftover.containerToolId
    ? tools.find((tool) => tool.id === leftover.containerToolId)
    : undefined;
  const containers = tools.filter(
    (tool) => tool.owned && normalizeName(tool.category) === 'containers'
  );

  function resetDraft() {
    setName(leftover.name);
    setStorage(leftover.storage);
    setImageUrl(leftover.imageUrl ?? '');
    setQuantity(String(leftover.quantity));
    setUnit(leftover.unit);
    setContainerToolId(leftover.containerToolId ?? '');
    setCookedOn(leftover.cookedOn);
    setEatBy(leftover.eatBy);
    setDefrostTimeMinutes(
      leftover.defrostTimeMinutes === null
        ? ''
        : String(leftover.defrostTimeMinutes)
    );
    setError('');
  }

  function startEditing() {
    resetDraft();
    setIsEditing(true);
  }

  function cancelEditing() {
    resetDraft();
    setIsEditing(false);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSave(
        {
          name,
          storage,
          imageUrl: imageUrl.trim() || null,
          quantity: Number(quantity),
          unit,
          containerToolId: containerToolId || null,
          cookedOn,
          eatBy,
          defrostTimeMinutes: requiresDefrost(storage)
            ? Number(defrostTimeMinutes)
            : null,
        },
        leftover.id
      );
      setIsEditing(false);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Unable to save leftovers.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Leftovers', to: '/leftovers' },
          ...(storageLocation
            ? [
                {
                  label: storageLocation.name,
                  to: `/locations/${encodeURIComponent(storageLocation.id)}`,
                },
              ]
            : []),
          { label: leftover.name },
        ]}
      />
      <PageHeader
        eyebrow={leftover.storage}
        title={leftover.name}
        description={`${leftover.quantity} ${leftover.unit} stored in the ${leftover.storage}.`}
        navigationPath="/leftovers"
        action={
          <div className={styles.headerActions}>
            <button
              className="btn btn-sm btn-primary-neutral"
              disabled={isEditing}
              type="button"
              onClick={startEditing}
            >
              <Pencil aria-hidden="true" size={16} />
              {isEditing ? 'Editing' : 'Edit leftover'}
            </button>
            <Link className="btn btn-sm btn-secondary-neutral" to="/leftovers">
              Manage leftovers
            </Link>
          </div>
        }
      />
      <div className={styles.detailLayout}>
        <PreviewImage
          imageUrl={isEditing ? imageUrl || null : leftover.imageUrl}
          name={isEditing ? name || leftover.name : leftover.name}
          variant="detail"
        />
        <section
          aria-label="Leftover details"
          className={`wm-card ${styles.leftoverDetailCard}`}
        >
          {isEditing ? (
            <form className={styles.inlineEditForm} onSubmit={submit}>
              <dl className={`${styles.details} ${styles.leftoverDetails}`}>
                <div>
                  <dt>
                    <label htmlFor="leftover-detail-name">Dish name</label>
                  </dt>
                  <dd>
                    <input
                      autoFocus
                      id="leftover-detail-name"
                      required
                      value={name}
                      onChange={(event) => setName(event.currentTarget.value)}
                    />
                  </dd>
                </div>
                <div>
                  <dt>
                    <label htmlFor="leftover-detail-image">Preview image URL</label>
                  </dt>
                  <dd>
                    <input
                      id="leftover-detail-image"
                      type="url"
                      value={imageUrl}
                      onChange={(event) => setImageUrl(event.currentTarget.value)}
                    />
                  </dd>
                </div>
                <div className={styles.leftoverSummaryField}>
                  <dt>
                    <label htmlFor="leftover-detail-storage">Stored in</label>
                  </dt>
                  <dd>
                    <select
                      id="leftover-detail-storage"
                      value={storage}
                      onChange={(event) =>
                        setStorage(event.currentTarget.value as LeftoverStorage)
                      }
                    >
                      <option value="fridge">Fridge</option>
                      <option value="freezer">Freezer</option>
                    </select>
                  </dd>
                </div>
                <div className={styles.leftoverSummaryField}>
                  <dt>
                    <label htmlFor="leftover-detail-container">Container</label>
                  </dt>
                  <dd>
                    <select
                      id="leftover-detail-container"
                      value={containerToolId}
                      onChange={(event) =>
                        setContainerToolId(event.currentTarget.value)
                      }
                    >
                      <option value="">No container selected</option>
                      {containers.map((candidate) => (
                        <option key={candidate.id} value={candidate.id}>
                          {candidate.name}
                          {candidate.capacity !== null
                            ? ` - ${candidate.capacity} ${candidate.capacityUnit}`
                            : ''}
                        </option>
                      ))}
                    </select>
                  </dd>
                </div>
                <div className={styles.leftoverSummaryField}>
                  <dt>
                    <label htmlFor="leftover-detail-quantity">Quantity</label>
                  </dt>
                  <dd className={styles.inlineFieldGroup}>
                    <input
                      id="leftover-detail-quantity"
                      min="0.01"
                      required
                      step="any"
                      type="number"
                      value={quantity}
                      onChange={(event) => setQuantity(event.currentTarget.value)}
                    />
                    <label>
                      <span className="sr-only">Unit</span>
                      <input
                        required
                        value={unit}
                        onChange={(event) => setUnit(event.currentTarget.value)}
                      />
                    </label>
                  </dd>
                </div>
                <div className={styles.leftoverDateField}>
                  <dt>
                    <label htmlFor="leftover-detail-cooked">Cooked on</label>
                  </dt>
                  <dd>
                    <input
                      id="leftover-detail-cooked"
                      max={eatBy}
                      required
                      type="date"
                      value={cookedOn}
                      onChange={(event) => setCookedOn(event.currentTarget.value)}
                    />
                  </dd>
                </div>
                <div className={styles.leftoverDateField}>
                  <dt>
                    <label htmlFor="leftover-detail-eat-by">Eat by</label>
                  </dt>
                  <dd>
                    <input
                      id="leftover-detail-eat-by"
                      min={cookedOn}
                      required
                      type="date"
                      value={eatBy}
                      onChange={(event) => setEatBy(event.currentTarget.value)}
                    />
                  </dd>
                </div>
                {requiresDefrost(storage) ? (
                  <div>
                    <dt>Defrost time</dt>
                    <dd>
                      <DefrostTimeField
                        value={defrostTimeMinutes}
                        onChange={setDefrostTimeMinutes}
                      />
                    </dd>
                  </div>
                ) : null}
              </dl>
              {error ? (
                <p className={styles.actionError} role="alert">
                  {error}
                </p>
              ) : null}
              <div className={styles.inlineEditActions}>
                <button
                  className="btn btn-sm btn-secondary-neutral"
                  disabled={saving}
                  type="button"
                  onClick={cancelEditing}
                >
                  Cancel
                </button>
                <button
                  className="btn btn-sm btn-primary-neutral"
                  disabled={saving}
                  type="submit"
                >
                  {saving ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          ) : (
            <dl className={`${styles.details} ${styles.leftoverDetails}`}>
              <div>
                <dt>Dish name</dt>
                <dd>{leftover.name}</dd>
              </div>
              <div>
                <dt>Preview image URL</dt>
                <dd>{leftover.imageUrl ?? 'None'}</dd>
              </div>
              <div className={styles.leftoverSummaryField}>
                <dt>Stored in</dt>
                <dd>
                  {storageLocation ? (
                    <Link
                      to={`/locations/${encodeURIComponent(storageLocation.id)}`}
                    >
                      {storageLocation.name}
                    </Link>
                  ) : (
                    leftover.storage
                  )}
                </dd>
              </div>
              <div className={styles.leftoverSummaryField}>
                <dt>Container</dt>
                <dd>
                  {container ? (
                    <Link to={`/tools/${encodeURIComponent(container.id)}`}>
                      {container.name}
                    </Link>
                  ) : (
                    'None'
                  )}
                </dd>
              </div>
              <div className={styles.leftoverSummaryField}>
                <dt>Quantity</dt>
                <dd>
                  {leftover.quantity} {leftover.unit}
                </dd>
              </div>
              <div className={styles.leftoverDateField}>
                <dt>Cooked on</dt>
                <dd>
                  <time dateTime={leftover.cookedOn}>
                    {leftoverDateFormatter.format(
                      new Date(`${leftover.cookedOn}T00:00:00`)
                    )}
                  </time>
                </dd>
              </div>
              <div className={styles.leftoverDateField}>
                <dt>Eat by</dt>
                <dd>
                  <time dateTime={leftover.eatBy}>
                    {leftoverDateFormatter.format(
                      new Date(`${leftover.eatBy}T00:00:00`)
                    )}
                  </time>
                </dd>
              </div>
              {requiresDefrost(leftover.storage) ? (
                <div>
                  <dt>Defrost time required</dt>
                  <dd>{formatDefrostTime(leftover.defrostTimeMinutes)}</dd>
                </div>
              ) : null}
            </dl>
          )}
        </section>
      </div>
      <Link className="btn btn-sm btn-secondary-neutral" to="/leftovers">
        Back to leftovers
      </Link>
    </>
  );
}

/** Renders the detail page of a cooking tool that exists. */
function renderToolDetail(
  tool: CookingTool,
  locations: KitchenLocation[]
) {
  const location = locationForName(tool.location, locations);

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Tools', to: '/tools' },
          ...(location
            ? [
                {
                  label: location.name,
                  to: `/locations/${encodeURIComponent(location.id)}`,
                },
              ]
            : []),
          { label: tool.name },
        ]}
      />
      <PageHeader
        eyebrow={tool.owned ? 'Owned tool' : 'Cooking tool'}
        title={tool.name}
        description={`Stored in ${tool.location}.`}
        navigationPath="/tools"
        action={
          <Link
            className="btn btn-sm btn-primary-neutral"
            to={`/tools/${encodeURIComponent(tool.id)}/edit`}
          >
            <Pencil aria-hidden="true" size={16} />
            Edit tool
          </Link>
        }
      />
      <PreviewImage imageUrl={tool.imageUrl} name={tool.name} variant="detail" />
      <div className={styles.detailLayout}>
        <section className="wm-card">
          <h2>Inventory details</h2>
          <dl className={styles.details}>
            <div>
              <dt>Status</dt>
              <dd>{tool.owned ? 'Owned' : 'Not owned'}</dd>
            </div>
            <div>
              <dt>Category</dt>
              <dd>{tool.category}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>
                {location ? (
                  <Link to={`/locations/${encodeURIComponent(location.id)}`}>
                    {location.name}
                  </Link>
                ) : (
                  tool.location
                )}
              </dd>
            </div>
            <div>
              <dt>Capacity</dt>
              <dd>
                {tool.capacity === null
                  ? 'Not applicable'
                  : `${tool.capacity} ${tool.capacityUnit}`}
              </dd>
            </div>
            {tool.capacityMeasurementSystem ? (
              <div>
                <dt>Capacity unit system</dt>
                <dd>{tool.capacityMeasurementSystem}</dd>
              </div>
            ) : null}
          </dl>
        </section>
      </div>
      <Link className="btn btn-sm btn-secondary-neutral" to="/tools">
        Back to tools
      </Link>
    </>
  );
}

/**
 * Shows a storage location with the ingredients, tools and leftovers stored
 * there, filterable by category and shown as a grid or a list.
 */
export function LocationDetailPage({
  location,
  ingredients,
  leftovers,
  tools,
}: LocationDetailPageProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [ingredientCategory, setIngredientCategory] = useState('all');
  const [toolCategory, setToolCategory] = useState('all');
  useEffect(() => {
    setIngredientCategory('all');
    setToolCategory('all');
  }, [location?.id]);
  if (!location) {
    return (
      <>
        <Breadcrumbs
          items={[{ label: 'Locations', to: '/locations' }, { label: 'Not found' }]}
        />
        <div className="wm-empty-state">
          <MapPin aria-hidden="true" size={32} />
          <h1>Location not found</h1>
          <p>This location may have been removed.</p>
          <Link className="btn btn-sm btn-primary-neutral" to="/locations">
            Back to locations
          </Link>
        </div>
      </>
    );
  }

  return renderLocationDetail(
    location,
    ingredients,
    leftovers,
    tools,
    viewMode,
    setViewMode,
    ingredientCategory,
    setIngredientCategory,
    toolCategory,
    setToolCategory
  );
}

/** Props for {@link IngredientEditPage}. */
interface IngredientEditPageProps {
    /** The ingredient to edit. A not-found message is shown when omitted. */
    ingredient?: Ingredient;
    /** All storage locations, offered as the ingredient's location. */
    locations: KitchenLocation[];
    /**
     * Called with the ingredient's id and its edited fields when the user
     * saves. On success the page navigates to the ingredient; a rejection's
     * message is shown in the form.
     */
    onSave: (id: string, draft: IngredientUpdateDraft) => Promise<void>;
  }

  /** Lets the user edit an ingredient's details, keeping its id. */
  export function IngredientEditPage({
    ingredient,
    locations,
    onSave,
  }: IngredientEditPageProps) {
    const navigate = useNavigate();
    const [name, setName] = useState(ingredient?.name ?? '');
    const [category, setCategory] = useState(ingredient?.category ?? '');
    const [location, setLocation] = useState(ingredient?.location ?? '');
    const [imageUrl, setImageUrl] = useState(ingredient?.imageUrl ?? '');
    const [tags, setTags] = useState(ingredient?.tags.join(', ') ?? '');
    const [measurementSystem, setMeasurementSystem] =
      useState<MeasurementSystem>(ingredient?.measurementSystem ?? 'metric');
    const [quantityUnit, setQuantityUnit] = useState(
      ingredient?.quantityUnit ?? 'g'
    );
    const [quantity, setQuantity] = useState(
      ingredient?.quantity === null || ingredient?.quantity === undefined
        ? ''
        : String(ingredient.quantity)
    );
    const [remainingQuantity, setRemainingQuantity] = useState(
      ingredient?.remainingQuantity === null ||
        ingredient?.remainingQuantity === undefined
        ? ''
        : String(ingredient.remainingQuantity)
    );
    const [defrostTimeMinutes, setDefrostTimeMinutes] = useState(
      ingredient?.defrostTimeMinutes === null ||
        ingredient?.defrostTimeMinutes === undefined
        ? ''
        : String(ingredient.defrostTimeMinutes)
    );
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    if (!ingredient) {
      return <EditorNotFound kind="ingredient" />;
    }
    const ingredientId = ingredient.id;

    async function submit(event: FormEvent) {
      event.preventDefault();
      setSaving(true);
      setError('');
      try {
        await onSave(ingredientId, {
          name,
          category,
          location,
          imageUrl: imageUrl || null,
          tags: tags.split(','),
          measurementSystem,
          quantityUnit,
          quantity: quantity === '' ? null : Number(quantity),
          remainingQuantity:
            remainingQuantity === '' ? null : Number(remainingQuantity),
          defrostTimeMinutes: requiresDefrost(location)
            ? Number(defrostTimeMinutes)
            : null,
        });
        navigate(`/ingredients/${encodeURIComponent(ingredientId)}`);
      } catch (caught) {
        setError(
          caught instanceof Error ? caught.message : 'Unable to update ingredient.'
        );
      } finally {
        setSaving(false);
      }
    }

    return (
      <>
        <Breadcrumbs
          items={[
            { label: 'Ingredients', to: '/ingredients' },
            {
              label: ingredient.name,
              to: `/ingredients/${encodeURIComponent(ingredient.id)}`,
            },
            { label: 'Edit' },
          ]}
        />
        <PageHeader
          eyebrow="Kitchen inventory"
          title={`Edit ${ingredient.name}`}
          description="Update this ingredient while preserving its stable inventory ID."
          navigationPath="/ingredients"
        />
        <form className={`${styles.editor} wm-card`} onSubmit={submit}>
          <div className={styles.formGrid}>
            <label>
              Name
              <input
                required
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
              />
            </label>
            {requiresDefrost(location) ? (
              <DefrostTimeField
                value={defrostTimeMinutes}
                onChange={setDefrostTimeMinutes}
              />
            ) : null}
            <label>
              Category
              <input
                required
                value={category}
                onChange={(event) => setCategory(event.currentTarget.value)}
              />
            </label>
            <label>
              Location
              <select
                required
                value={location}
                onChange={(event) => setLocation(event.currentTarget.value)}
              >
                {locations.map((option) => (
                  <option key={option.id} value={option.name}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Preview image URL
              <input
                type="url"
                value={imageUrl}
                onChange={(event) => setImageUrl(event.currentTarget.value)}
              />
            </label>
            <label>
              Tags
              <input
                value={tags}
                onChange={(event) => setTags(event.currentTarget.value)}
                placeholder="fresh, baking"
              />
            </label>
            <label>
              Unit system
              <select
                value={measurementSystem}
                onChange={(event) =>
                  setMeasurementSystem(
                    event.currentTarget.value as MeasurementSystem
                  )
                }
              >
                <option value="metric">Metric</option>
                <option value="imperial">Imperial</option>
              </select>
            </label>
            <label>
              Unit
              <input
                required
                value={quantityUnit}
                onChange={(event) => setQuantityUnit(event.currentTarget.value)}
              />
            </label>
            <label>
              Total quantity
              <input
                min="0"
                step="any"
                type="number"
                value={quantity}
                onChange={(event) => setQuantity(event.currentTarget.value)}
              />
            </label>
            <label>
              Quantity remaining
              <input
                min="0"
                step="any"
                type="number"
                value={remainingQuantity}
                onChange={(event) =>
                  setRemainingQuantity(event.currentTarget.value)
                }
              />
            </label>
          </div>
          <EditorActions
            cancelTo={`/ingredients/${encodeURIComponent(ingredient.id)}`}
            error={error}
            saving={saving}
          />
        </form>
      </>
    );
  }

  /** Props for {@link ToolEditPage}. */
  interface ToolEditPageProps {
    /** The tool to edit. A not-found message is shown when omitted. */
    tool?: CookingTool;
    /**
     * All storage locations, offered as the tool's location and used to link
     * its current location by name.
     */
    locations: KitchenLocation[];
    /**
     * Called with the tool's id and its edited fields when the user saves. The
     * capacity fields are `null` unless the category is `Containers`. On
     * success the page navigates to the tool; a rejection's message is shown in
     * the form.
     */
    onSave: (id: string, draft: ToolUpdateDraft) => Promise<void>;
  }

  /** Lets the user edit a cooking tool's details, keeping its id. */
  export function ToolEditPage({
    tool,
    locations,
    onSave,
  }: ToolEditPageProps) {
    const navigate = useNavigate();
    const [name, setName] = useState(tool?.name ?? '');
    const [category, setCategory] = useState(tool?.category ?? '');
    const [location, setLocation] = useState(tool?.location ?? '');
    const [imageUrl, setImageUrl] = useState(tool?.imageUrl ?? '');
    const [measurementSystem, setMeasurementSystem] =
      useState<MeasurementSystem>(tool?.capacityMeasurementSystem ?? 'metric');
    const [capacityUnit, setCapacityUnit] = useState(tool?.capacityUnit ?? 'L');
    const [capacity, setCapacity] = useState(
      tool?.capacity === null || tool?.capacity === undefined
        ? '1'
        : String(tool.capacity)
    );
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    if (!tool) {
      return <EditorNotFound kind="tool" />;
    }
    const toolId = tool.id;
    const toolLocation = locationForName(tool.location, locations);
    const isContainer = normalizeName(category) === 'containers';

    async function submit(event: FormEvent) {
      event.preventDefault();
      setSaving(true);
      setError('');
      try {
        await onSave(toolId, {
          name,
          category,
          location,
          imageUrl: imageUrl || null,
          capacityMeasurementSystem: isContainer ? measurementSystem : null,
          capacityUnit: isContainer ? capacityUnit : null,
          capacity: isContainer ? Number(capacity) : null,
        });
        navigate(`/tools/${encodeURIComponent(toolId)}`);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Unable to update tool.');
      } finally {
        setSaving(false);
      }
    }

    return (
      <>
        <Breadcrumbs
          items={[
            { label: 'Tools', to: '/tools' },
            ...(toolLocation
              ? [
                  {
                    label: toolLocation.name,
                    to: `/locations/${encodeURIComponent(toolLocation.id)}`,
                  },
                ]
              : []),
            {
              label: tool.name,
              to: `/tools/${encodeURIComponent(tool.id)}`,
            },
            { label: 'Edit' },
          ]}
        />
        <PageHeader
          eyebrow="Kitchen inventory"
          title={`Edit ${tool.name}`}
          description="Update this tool while preserving its stable inventory ID."
          navigationPath="/tools"
        />
        <form className={`${styles.editor} wm-card`} onSubmit={submit}>
          <div className={styles.formGrid}>
            <label>
              Name
              <input
                required
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
              />
            </label>
            <label>
              Category
              <input
                required
                value={category}
                onChange={(event) => setCategory(event.currentTarget.value)}
              />
            </label>
            <label>
              Location
              <select
                required
                value={location}
                onChange={(event) => setLocation(event.currentTarget.value)}
              >
                {locations.map((option) => (
                  <option key={option.id} value={option.name}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Preview image URL
              <input
                type="url"
                value={imageUrl}
                onChange={(event) => setImageUrl(event.currentTarget.value)}
              />
            </label>
            {isContainer ? (
              <>
                <label>
                  Capacity unit system
                  <select
                    value={measurementSystem}
                    onChange={(event) =>
                      setMeasurementSystem(
                        event.currentTarget.value as MeasurementSystem
                      )
                    }
                  >
                    <option value="metric">Metric</option>
                    <option value="imperial">Imperial</option>
                  </select>
                </label>
                <label>
                  Capacity unit
                  <input
                    required
                    value={capacityUnit}
                    onChange={(event) =>
                      setCapacityUnit(event.currentTarget.value)
                    }
                  />
                </label>
                <label>
                  Capacity
                  <input
                    min="0.01"
                    required
                    step="any"
                    type="number"
                    value={capacity}
                    onChange={(event) => setCapacity(event.currentTarget.value)}
                  />
                </label>
              </>
            ) : null}
          </div>
          <EditorActions
            cancelTo={`/tools/${encodeURIComponent(tool.id)}`}
            error={error}
            saving={saving}
          />
        </form>
      </>
    );
  }

  /** Props for {@link LocationEditPage}. */
  interface LocationEditPageProps {
    /** The location to edit. A not-found message is shown when omitted. */
    location?: KitchenLocation;
    /**
     * Called with the edited name and room and the location's id when the user
     * saves. On success the page navigates to the location; a rejection's
     * message is shown in the form.
     */
    onSave: (draft: KitchenLocationDraft, id: string) => Promise<void>;
  }

  /** Lets the user edit a storage location's name and room, keeping its id. */
  export function LocationEditPage({
    location,
    onSave,
  }: LocationEditPageProps) {
    const navigate = useNavigate();
    const [name, setName] = useState(location?.name ?? '');
    const [room, setRoom] = useState(location?.room ?? '');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    if (!location) {
      return <EditorNotFound kind="location" />;
    }
    const locationId = location.id;

    async function submit(event: FormEvent) {
      event.preventDefault();
      setSaving(true);
      setError('');
      try {
        await onSave({ name, room }, locationId);
        navigate(`/locations/${encodeURIComponent(locationId)}`);
      } catch (caught) {
        setError(
          caught instanceof Error ? caught.message : 'Unable to update location.'
        );
      } finally {
        setSaving(false);
      }
    }

    return (
      <>
        <Breadcrumbs
          items={[
            { label: 'Locations', to: '/locations' },
            {
              label: location.name,
              to: `/locations/${encodeURIComponent(location.id)}`,
            },
            { label: 'Edit' },
          ]}
        />
        <PageHeader
          eyebrow="Kitchen organization"
          title={`Edit ${location.name}`}
          description="Update this location and its room classification."
          navigationPath="/locations"
        />
        <form className={`${styles.editor} wm-card`} onSubmit={submit}>
          <div className={styles.formGrid}>
            <label>
              Location name
              <input
                required
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
              />
            </label>
            <label>
              Room
              <input
                required
                value={room}
                onChange={(event) => setRoom(event.currentTarget.value)}
              />
            </label>
          </div>
          <EditorActions
            cancelTo={`/locations/${encodeURIComponent(location.id)}`}
            error={error}
            saving={saving}
          />
        </form>
      </>
    );
  }

  /**
   * Shows an editor form's error, if any, and its save and cancel buttons.
   * Cancel links to `cancelTo`, and save is disabled while `saving` is `true`.
   */
  function EditorActions({
    cancelTo,
    error,
    saving,
  }: {
    cancelTo: string;
    error: string;
    saving: boolean;
  }) {
    return (
      <>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.editorActions}>
          <button className="btn btn-sm btn-primary-neutral" disabled={saving} type="submit">
            {saving ? 'Saving...' : 'Save changes'}
          </button>
          <Link className="btn btn-sm btn-secondary-neutral" to={cancelTo}>
            Cancel
          </Link>
        </div>
      </>
    );
  }

  /**
   * Shows that the ingredient, tool or location to edit doesn't exist, with a
   * link back to its list page.
   */
  function EditorNotFound({
    kind,
  }: {
    kind: 'ingredient' | 'tool' | 'location';
  }) {
    const plural =
      kind === 'ingredient' ? 'ingredients' : kind === 'tool' ? 'tools' : 'locations';
    return (
      <>
        <Breadcrumbs
          items={[{ label: plural[0].toUpperCase() + plural.slice(1), to: `/${plural}` }, { label: 'Not found' }]}
        />
        <div className="wm-empty-state">
          <h1>{kind[0].toUpperCase() + kind.slice(1)} not found</h1>
          <p>This item may have been removed.</p>
          <Link className="btn btn-sm btn-primary-neutral" to={`/${plural}`}>
            Back to {plural}
          </Link>
        </div>
      </>
    );
  }

/**
 * Renders the detail page of a storage location that exists. The view mode and
 * selected categories are owned by {@link LocationDetailPage} and passed in
 * with their setters.
 */
function renderLocationDetail(
  location: KitchenLocation,
  ingredients: Ingredient[],
  leftovers: Leftover[],
  tools: CookingTool[],
  viewMode: 'grid' | 'list',
  setViewMode: (viewMode: 'grid' | 'list') => void,
  ingredientCategory: string,
  setIngredientCategory: (category: string) => void,
  toolCategory: string,
  setToolCategory: (category: string) => void
) {
  const locationIngredients = ingredients.filter(
    (ingredient) =>
      normalizeName(ingredient.location) === location.normalizedName
  );
  const locationTools = tools.filter(
    (tool) => normalizeName(tool.location) === location.normalizedName
  );
  const ingredientCategories = [
    ...new Set(locationIngredients.map((ingredient) => ingredient.category)),
  ]
    .sort((left, right) => left.localeCompare(right))
    .map((category) => ({
      name: category,
      count: locationIngredients.filter(
        (ingredient) => ingredient.category === category
      ).length,
    }));
  const toolCategories = [
    ...new Set(locationTools.map((tool) => tool.category)),
  ]
    .sort((left, right) => left.localeCompare(right))
    .map((category) => ({
      name: category,
      count: locationTools.filter((tool) => tool.category === category).length,
    }));
  const filteredIngredients =
    ingredientCategory === 'all'
      ? locationIngredients
      : locationIngredients.filter(
          (ingredient) => ingredient.category === ingredientCategory
        );
  const filteredTools =
    toolCategory === 'all'
      ? locationTools
      : locationTools.filter((tool) => tool.category === toolCategory);
  const locationLeftovers = leftovers.filter(
    (leftover) => normalizeName(leftover.storage) === location.normalizedName
  );
  const containerNames = new Map(tools.map((tool) => [tool.id, tool.name]));
  const itemCount =
    locationIngredients.length + locationTools.length + locationLeftovers.length;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Locations', to: '/locations' },
          { label: location.name },
        ]}
      />
      <PageHeader
        eyebrow={location.room}
        title={location.name}
        description={`${itemCount} ${
          itemCount === 1 ? 'item is' : 'items are'
        } assigned to this location.`}
        navigationPath="/locations"
        action={
          <Link
            className="btn btn-sm btn-primary-neutral"
            to={`/locations/${encodeURIComponent(location.id)}/edit`}
          >
            <Pencil aria-hidden="true" size={16} />
            Edit location
          </Link>
        }
      />
      <div
        aria-label="Location inventory view options"
        className={styles.viewOptions}
        role="group"
      >
        <button
          aria-label="Grid view"
          aria-pressed={viewMode === 'grid'}
          className="btn btn-sm btn-secondary-neutral"
          type="button"
          onClick={() => setViewMode('grid')}
        >
          <LayoutGrid aria-hidden="true" size={18} />
        </button>
        <button
          aria-label="List view"
          aria-pressed={viewMode === 'list'}
          className="btn btn-sm btn-secondary-neutral"
          type="button"
          onClick={() => setViewMode('list')}
        >
          <List aria-hidden="true" size={18} />
        </button>
      </div>
      <div className={styles.locationInventory}>
        <section className="wm-card">
          <div className={styles.inventorySectionHeading}>
            <h2>Ingredients ({filteredIngredients.length})</h2>
          </div>
          <CategoryTabs
            categories={ingredientCategories}
            id="location-ingredient-category"
            label="Ingredient categories"
            selected={ingredientCategory}
            totalCount={locationIngredients.length}
            onSelect={setIngredientCategory}
          />
          <div
            aria-labelledby={`location-ingredient-category-${normalizeName(
              ingredientCategory
            ).replace(/\s+/g, '-')}`}
            id="location-ingredient-category-panel"
            role="tabpanel"
          >
            {filteredIngredients.length > 0 ? (
            <ul
              className={`${styles.inventoryItems} ${
                viewMode === 'list' ? styles.inventoryItemList : ''
              }`}
            >
              {filteredIngredients.map((ingredient) => (
                <li className="wm-card" key={ingredient.id}>
                  <PreviewImage
                    className={styles.inventoryImage}
                    imageUrl={ingredient.imageUrl}
                    name={ingredient.name}
                  />
                  <div>
                    <Link
                      to={`/ingredients/${encodeURIComponent(ingredient.id)}`}
                    >
                      <strong>{ingredient.name}</strong>
                    </Link>
                    <small>{ingredient.category}</small>
                  </div>
                </li>
              ))}
            </ul>
            ) : (
              <p>No ingredients are assigned here.</p>
            )}
          </div>
        </section>
        <section className="wm-card">
          <div className={styles.inventorySectionHeading}>
            <h2>Tools ({filteredTools.length})</h2>
          </div>
          <CategoryTabs
            categories={toolCategories}
            id="location-tool-category"
            label="Tool categories"
            selected={toolCategory}
            totalCount={locationTools.length}
            onSelect={setToolCategory}
          />
          <div
            aria-labelledby={`location-tool-category-${normalizeName(
              toolCategory
            ).replace(/\s+/g, '-')}`}
            id="location-tool-category-panel"
            role="tabpanel"
          >
            {filteredTools.length > 0 ? (
            <ul
              className={`${styles.inventoryItems} ${
                viewMode === 'list' ? styles.inventoryItemList : ''
              }`}
            >
              {filteredTools.map((tool) => (
                <li className="wm-card" key={tool.id}>
                  <PreviewImage
                    className={styles.inventoryImage}
                    imageUrl={tool.imageUrl}
                    name={tool.name}
                  />
                  <div>
                    <Link to={`/tools/${encodeURIComponent(tool.id)}`}>
                      <strong>{tool.name}</strong>
                    </Link>
                    <small>{tool.category}</small>
                  </div>
                </li>
              ))}
            </ul>
            ) : (
              <p>No tools are assigned here.</p>
            )}
          </div>
        </section>
        <section className="wm-card">
          <h2>Leftovers ({locationLeftovers.length})</h2>
          {locationLeftovers.length > 0 ? (
            <ul
              className={`${styles.inventoryItems} ${
                viewMode === 'list' ? styles.inventoryItemList : ''
              }`}
            >
              {locationLeftovers.map((leftover) => (
                <li className="wm-card" key={leftover.id}>
                  <PreviewImage
                    className={styles.inventoryImage}
                    imageUrl={leftover.imageUrl}
                    name={leftover.name}
                  />
                  <div>
                    <Link
                      to={`/leftovers/${encodeURIComponent(leftover.id)}`}
                    >
                      <strong>{leftover.name}</strong>
                    </Link>
                    <small>
                      {leftover.quantity} {leftover.unit}
                      {leftover.containerToolId
                        ? ` in ${
                            containerNames.get(leftover.containerToolId) ??
                            'an unavailable container'
                          }`
                        : ''}
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p>No leftovers are stored here.</p>
          )}
        </section>
      </div>
      <Link className="btn btn-sm btn-secondary-neutral" to="/locations">
        Back to locations
      </Link>
    </>
  );
}
