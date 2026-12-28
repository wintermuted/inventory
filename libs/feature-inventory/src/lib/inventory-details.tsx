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
  isContainerCategory,
  normalizeName,
  presetValueForText,
  storageLocation as locationOfStorage,
} from '@inventory/domain';
import {
  inlineArrowStep,
  isolate,
  useFormatters,
  type Formatters,
} from '@inventory/i18n';
import {
  Breadcrumbs,
  DocumentTitle,
  PageHeader,
  PresetText,
  PreviewImage,
  presetText,
  useErrorMessage,
  usePresetText,
  userTextProps,
} from '@inventory/ui';
import type { TFunction } from 'i18next';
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
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import styles from './inventory-details.module.css';
import {
  DefrostTimeField,
  formatDefrostTime,
  requiresDefrost,
} from './defrost-time';
import { QuantityFields, measurementUnits, unitLabel } from './quantity-fields';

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
  /**
   * The categories to show a tab for, as stored, with their item counts, in
   * the order to show them.
   */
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
 * `All` tab, which the arrow, `Home` and `End` keys move between. A preset
 * category shows its catalog text, and any other its name as typed.
 */
export function CategoryTabs({
  id,
  label,
  categories,
  selected,
  totalCount,
  onSelect,
}: CategoryTabsProps) {
  const { t } = useTranslation();
  const tabs = [
    {
      name: 'all',
      label: t('inventory.details.common.all'),
      isUserData: false,
      count: totalCount,
    },
    ...categories.map((category) => ({
      name: category.name,
      label: category.name,
      isUserData: true,
      count: category.count,
    })),
  ];

  function moveFocus(
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) {
    let nextIndex: number | undefined;
    const step = inlineArrowStep(event.key, event.currentTarget);
    if (step !== 0) {
      nextIndex = (currentIndex + step + tabs.length) % tabs.length;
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
          {tab.isUserData ? <PresetText value={tab.label} /> : tab.label}{' '}
          <span className="wm-badge">{tab.count}</span>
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

/** Props for {@link LocationSelect}. */
interface LocationSelectProps {
  /** The location name the item is stored in, as the form holds it. */
  value: string;
  /** All managed storage locations, offered as choices. */
  locations: KitchenLocation[];
  /** Called with the chosen location's name. */
  onChange: (value: string) => void;
}

/**
 * Shows a dropdown of the managed storage locations with the item's location
 * chosen. The item's location matches a managed location after normalizing,
 * as on the detail pages, and is offered first when no managed location has
 * its name, so the field never shows a location the item isn't stored in.
 */
function LocationSelect({ value, locations, onChange }: LocationSelectProps) {
  const presetText = usePresetText();
  const managed = locationForName(value, locations);
  return (
    <select
      required
      value={managed?.name ?? value}
      onChange={(event) => onChange(event.currentTarget.value)}
    >
      {managed || !value ? null : (
        <option {...userTextProps(value)} value={value}>
          {presetText(value)}
        </option>
      )}
      {locations.map((option) => (
        <option
          key={option.id}
          {...userTextProps(option.name)}
          value={option.name}
        >
          {presetText(option.name)}
        </option>
      ))}
    </select>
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
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { formatNumber } = useFormatters();
  const quantityDialog = useRef<HTMLDialogElement>(null);
  const [measurementSystem, setMeasurementSystem] =
    useState<MeasurementSystem>('metric');
  const [quantityUnit, setQuantityUnit] = useState('g');
  const [quantity, setQuantity] = useState('0');
  const [remainingQuantity, setRemainingQuantity] = useState('0');
  const [actionError, setActionError] = useState('');
  const [quantityError, setQuantityError] = useState('');
  const [addingToKitchen, setAddingToKitchen] = useState(false);
  const [addingToShoppingList, setAddingToShoppingList] = useState(false);
  const [addedToShoppingList, setAddedToShoppingList] = useState(false);
  const [savingQuantity, setSavingQuantity] = useState(false);

  if (!ingredient) {
    return (
      <>
        <DocumentTitle page={t('inventory.details.ingredient.notFoundTitle')} />
        <Breadcrumbs
          items={[
            {
              label: t('inventory.details.ingredient.breadcrumb'),
              to: '/ingredients',
            },
            { label: t('inventory.details.common.notFound') },
          ]}
        />
        <div className="wm-empty-state">
          <CookingPot aria-hidden="true" size={32} />
          <h1>{t('inventory.details.ingredient.notFoundTitle')}</h1>
          <p>{t('inventory.details.ingredient.notFoundMessage')}</p>
          <Link className="btn btn-sm btn-primary-neutral" to="/ingredients">
            {t('inventory.details.ingredient.backToList')}
          </Link>
        </div>
      </>
    );
  }

  const resolvedIngredient = ingredient;
  const location = locationForName(resolvedIngredient.location, locations);
  const contextBreadcrumb = resolvedIngredient.inKitchen
    ? {
        label: (
          <PresetText value={location?.name ?? resolvedIngredient.location} />
        ),
        to: location
          ? `/locations/${encodeURIComponent(location.id)}`
          : undefined,
      }
    : {
        label: <PresetText value={resolvedIngredient.category} />,
      };
  const quantityDescription =
    resolvedIngredient.quantity === null ||
    resolvedIngredient.remainingQuantity === null ? (
      t('inventory.details.common.notSet')
    ) : (
      <Trans
        components={{ unit: <span dir="auto" translate="no" /> }}
        i18nKey="inventory.details.ingredient.quantityRemaining"
        values={{
          remaining: formatNumber(resolvedIngredient.remainingQuantity),
          total: formatNumber(resolvedIngredient.quantity),
          unit: unitLabel(resolvedIngredient.quantityUnit, t),
        }}
      />
    );

  function openQuantityDialog() {
    setMeasurementSystem(resolvedIngredient.measurementSystem);
    setQuantityUnit(resolvedIngredient.quantityUnit);
    setQuantity(String(resolvedIngredient.quantity ?? 0));
    setRemainingQuantity(String(resolvedIngredient.remainingQuantity ?? 0));
    setQuantityError('');
    quantityDialog.current?.showModal();
  }

  async function addToKitchen() {
    setAddingToKitchen(true);
    setActionError('');
    try {
      await onAddToKitchen(resolvedIngredient.id);
    } catch (caught) {
      setActionError(
        errorMessage(
          caught,
          t('inventory.details.ingredient.addToKitchenError')
        )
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
        errorMessage(
          caught,
          t('inventory.details.ingredient.addToShoppingListError')
        )
      );
    } finally {
      setAddingToShoppingList(false);
    }
  }

  async function submitQuantity(event: FormEvent) {
    event.preventDefault();
    setSavingQuantity(true);
    setQuantityError('');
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
      setQuantityError(
        errorMessage(
          caught,
          t('inventory.details.ingredient.updateQuantityError')
        )
      );
    } finally {
      setSavingQuantity(false);
    }
  }

  return (
    <>
      <Breadcrumbs
        items={[
          {
            label: t('inventory.details.ingredient.breadcrumb'),
            to: '/ingredients',
          },
          contextBreadcrumb,
          {
            label: (
              <span dir="auto" translate="no">
                {ingredient.name}
              </span>
            ),
          },
        ]}
      />
      <PageHeader
        title={
          <span dir="auto" translate="no">
            {ingredient.name}
          </span>
        }
        documentTitle={ingredient.name}
        documentSection={t('inventory.details.ingredient.breadcrumb')}
        navigationPath="/ingredients"
        action={
          <div className={styles.headerActions}>
            {!ingredient.inKitchen ? (
              <button
                aria-label={
                  addingToKitchen
                    ? t('inventory.details.ingredient.addingToKitchen')
                    : t('inventory.details.ingredient.addToKitchen')
                }
                className="btn btn-sm btn-primary-neutral wm-mobile-icon-action"
                disabled={addingToKitchen}
                type="button"
                onClick={() => void addToKitchen()}
              >
                <Plus aria-hidden="true" size={16} />
                <span className="wm-mobile-action-label">
                  {addingToKitchen
                    ? t('inventory.details.ingredient.adding')
                    : t('inventory.details.ingredient.addToKitchen')}
                </span>
              </button>
            ) : (
              <button
                aria-label={t('inventory.details.ingredient.updateQuantity')}
                className="btn btn-sm btn-primary-neutral wm-mobile-icon-action"
                type="button"
                onClick={openQuantityDialog}
              >
                <Scale aria-hidden="true" size={16} />
                <span className="wm-mobile-action-label">
                  {t('inventory.details.ingredient.updateQuantity')}
                </span>
              </button>
            )}
            <button
              aria-label={
                addingToShoppingList
                  ? t('inventory.details.ingredient.addingToShoppingList')
                  : addedToShoppingList
                    ? t('inventory.details.ingredient.addedToShoppingList')
                    : t('inventory.details.ingredient.addToShoppingList')
              }
              className="btn btn-sm btn-secondary-neutral wm-mobile-icon-action"
              disabled={addingToShoppingList || addedToShoppingList}
              type="button"
              onClick={() => void addToShoppingList()}
            >
              <ShoppingCart aria-hidden="true" size={16} />
              <span className="wm-mobile-action-label">
                {addingToShoppingList
                  ? t('inventory.details.ingredient.adding')
                  : addedToShoppingList
                    ? t('inventory.details.ingredient.addedToShoppingList')
                    : t('inventory.details.ingredient.addToShoppingList')}
              </span>
            </button>
            <Link
              aria-label={t('inventory.details.common.edit')}
              className="btn btn-sm btn-secondary-neutral wm-mobile-icon-action"
              to={`/ingredients/${encodeURIComponent(ingredient.id)}/edit`}
            >
              <Pencil aria-hidden="true" size={16} />
              <span className="wm-mobile-action-label">
                {t('inventory.details.common.edit')}
              </span>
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
          <h2>{t('inventory.details.common.inventoryDetails')}</h2>
          <dl className={`${styles.details} ${styles.ingredientDetails}`}>
            <div>
              <dt>{t('inventory.details.common.status')}</dt>
              <dd>
                {ingredientIsInStock(ingredient)
                  ? t('inventory.details.ingredient.available')
                  : t('inventory.details.ingredient.notAvailable')}
              </dd>
            </div>
            <div>
              <dt>{t('inventory.details.common.category')}</dt>
              <dd>
                <PresetText value={ingredient.category} />
              </dd>
            </div>
            <div>
              <dt>{t('inventory.details.common.location')}</dt>
              <dd>
                {location ? (
                  <Link to={`/locations/${encodeURIComponent(location.id)}`}>
                    <PresetText value={location.name} />
                  </Link>
                ) : (
                  <PresetText value={ingredient.location} />
                )}
              </dd>
            </div>
            <div>
              <dt>{t('inventory.details.common.quantity')}</dt>
              <dd>{quantityDescription}</dd>
            </div>
            <div>
              <dt>{t('inventory.details.common.unitSystem')}</dt>
              <dd>
                {t(
                  `inventory.details.common.unitSystemValues.${ingredient.measurementSystem}`
                )}
              </dd>
            </div>
            {requiresDefrost(ingredient.location) ? (
              <div>
                <dt>{t('inventory.details.common.defrostTimeRequired')}</dt>
                <dd>{formatDefrostTime(ingredient.defrostTimeMinutes, t)}</dd>
              </div>
            ) : null}
            <div>
              <dt>{t('inventory.details.common.tags')}</dt>
              <dd>
                {ingredient.tags.length > 0
                  ? ingredient.tags.map((tag, index) => (
                      <span key={tag}>
                        {index > 0
                          ? t('inventory.details.common.listSeparator')
                          : null}
                        <Link
                          className="wm-badge"
                          to={`/tags/${encodeURIComponent(normalizeName(tag))}`}
                          dir="auto"
                          translate="no"
                        >
                          {tag}
                        </Link>
                      </span>
                    ))
                  : t('inventory.details.common.none')}
              </dd>
            </div>
          </dl>
        </section>
      </div>
      <dialog
        aria-labelledby="ingredient-quantity-dialog-title"
        className={styles.actionDialog}
        ref={quantityDialog}
        onClose={() => setQuantityError('')}
      >
        <form onSubmit={submitQuantity}>
          <div>
            <h2 id="ingredient-quantity-dialog-title">
              <Trans
                components={{ item: <span dir="auto" translate="no" /> }}
                i18nKey="inventory.details.ingredient.quantityDialogTitle"
                values={{ name: ingredient.name }}
              />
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
          {quantityError ? (
            <p className={styles.actionError} role="alert">
              {quantityError}
            </p>
          ) : null}
          <div className={styles.dialogActions}>
            <button
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => quantityDialog.current?.close()}
            >
              {t('inventory.details.common.cancel')}
            </button>
            <button
              className="btn btn-sm btn-primary-neutral"
              disabled={savingQuantity}
              type="submit"
            >
              {savingQuantity
                ? t('inventory.details.common.saving')
                : t('inventory.details.ingredient.saveQuantity')}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

/** Shows a cooking tool's details, with a link to its editor. */
export function ToolDetailPage({ tool, locations }: ToolDetailPageProps) {
  const { t } = useTranslation();
  const formatters = useFormatters();
  if (!tool) {
    return (
      <>
        <DocumentTitle page={t('inventory.details.tool.notFoundTitle')} />
        <Breadcrumbs
          items={[
            { label: t('inventory.details.tool.breadcrumb'), to: '/tools' },
            { label: t('inventory.details.common.notFound') },
          ]}
        />
        <div className="wm-empty-state">
          <Utensils aria-hidden="true" size={32} />
          <h1>{t('inventory.details.tool.notFoundTitle')}</h1>
          <p>{t('inventory.details.tool.notFoundMessage')}</p>
          <Link className="btn btn-sm btn-primary-neutral" to="/tools">
            {t('inventory.details.tool.backToList')}
          </Link>
        </div>
      </>
    );
  }

  return renderToolDetail(tool, locations, t, formatters);
}

/** Shows a leftover's details and lets the user edit them in place. */
export function LeftoverDetailPage({
  leftover,
  locations,
  tools,
  onSave,
}: LeftoverDetailPageProps) {
  const { t } = useTranslation();
  if (!leftover) {
    return (
      <>
        <DocumentTitle page={t('inventory.details.leftover.notFoundTitle')} />
        <Breadcrumbs
          items={[
            {
              label: t('inventory.details.leftover.breadcrumb'),
              to: '/leftovers',
            },
            { label: t('inventory.details.common.notFound') },
          ]}
        />
        <div className="wm-empty-state">
          <Snowflake aria-hidden="true" size={32} />
          <h1>{t('inventory.details.leftover.notFoundTitle')}</h1>
          <p>{t('inventory.details.leftover.notFoundMessage')}</p>
          <Link className="btn btn-sm btn-primary-neutral" to="/leftovers">
            {t('inventory.details.leftover.backToList')}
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

/** The `Intl.DateTimeFormat` options for a leftover's cooked-on and eat-by dates. */
const leftoverDateOptions: Intl.DateTimeFormatOptions = {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
};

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
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { formatDate, formatNumber } = useFormatters();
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
  const storageLocation = locationForName(
    locationOfStorage(leftover.storage),
    locations
  );
  const container = leftover.containerToolId
    ? tools.find((tool) => tool.id === leftover.containerToolId)
    : undefined;
  const containers = tools.filter(
    (tool) => tool.owned && isContainerCategory(tool.category)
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
          defrostTimeMinutes:
            storage === 'freezer' ? Number(defrostTimeMinutes) : null,
        },
        leftover.id
      );
      setIsEditing(false);
    } catch (caught) {
      setError(errorMessage(caught, t('inventory.details.leftover.saveError')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Breadcrumbs
        items={[
          {
            label: t('inventory.details.leftover.breadcrumb'),
            to: '/leftovers',
          },
          ...(storageLocation
            ? [
                {
                  label: <PresetText value={storageLocation.name} />,
                  to: `/locations/${encodeURIComponent(storageLocation.id)}`,
                },
              ]
            : []),
          {
            label: (
              <span dir="auto" translate="no">
                {leftover.name}
              </span>
            ),
          },
        ]}
      />
      <PageHeader
        eyebrow={t(
          `inventory.details.leftover.storageValues.${leftover.storage}`
        )}
        title={
          <span dir="auto" translate="no">
            {leftover.name}
          </span>
        }
        documentTitle={leftover.name}
        documentSection={t('inventory.details.leftover.breadcrumb')}
        description={
          <Trans
            components={{ unit: <span dir="auto" translate="no" /> }}
            i18nKey={
              leftover.storage === 'freezer'
                ? 'inventory.details.leftover.storedInFreezer'
                : 'inventory.details.leftover.storedInFridge'
            }
            values={{
              quantity: formatNumber(leftover.quantity),
              unit: unitLabel(leftover.unit, t),
            }}
          />
        }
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
              {isEditing
                ? t('inventory.details.leftover.editing')
                : t('inventory.details.leftover.editLeftover')}
            </button>
            <Link className="btn btn-sm btn-secondary-neutral" to="/leftovers">
              {t('inventory.details.leftover.manageLeftovers')}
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
          aria-label={t('inventory.details.leftover.detailsLabel')}
          className={`wm-card ${styles.leftoverDetailCard}`}
        >
          {isEditing ? (
            <form className={styles.inlineEditForm} onSubmit={submit}>
              <dl className={`${styles.details} ${styles.leftoverDetails}`}>
                <div>
                  <dt>
                    <label htmlFor="leftover-detail-name">
                      {t('inventory.details.leftover.dishName')}
                    </label>
                  </dt>
                  <dd>
                    <input
                      dir="auto"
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
                    <label htmlFor="leftover-detail-image">
                      {t('inventory.details.common.previewImageUrl')}
                    </label>
                  </dt>
                  <dd>
                    <input
                      dir="auto"
                      id="leftover-detail-image"
                      type="url"
                      value={imageUrl}
                      onChange={(event) =>
                        setImageUrl(event.currentTarget.value)
                      }
                    />
                  </dd>
                </div>
                <div className={styles.leftoverSummaryField}>
                  <dt>
                    <label htmlFor="leftover-detail-storage">
                      {t('inventory.details.leftover.storedIn')}
                    </label>
                  </dt>
                  <dd>
                    <select
                      id="leftover-detail-storage"
                      value={storage}
                      onChange={(event) =>
                        setStorage(event.currentTarget.value as LeftoverStorage)
                      }
                    >
                      <option value="fridge">
                        {t('inventory.details.leftover.storageOptions.fridge')}
                      </option>
                      <option value="freezer">
                        {t('inventory.details.leftover.storageOptions.freezer')}
                      </option>
                    </select>
                  </dd>
                </div>
                <div className={styles.leftoverSummaryField}>
                  <dt>
                    <label htmlFor="leftover-detail-container">
                      {t('inventory.details.leftover.container')}
                    </label>
                  </dt>
                  <dd>
                    <select
                      id="leftover-detail-container"
                      value={containerToolId}
                      onChange={(event) =>
                        setContainerToolId(event.currentTarget.value)
                      }
                    >
                      <option value="">
                        {t('inventory.details.leftover.noContainer')}
                      </option>
                      {containers.map((candidate) => (
                        <option
                          key={candidate.id}
                          dir="auto"
                          translate="no"
                          value={candidate.id}
                        >
                          {candidate.capacity !== null
                            ? t('inventory.details.leftover.containerOption', {
                                name: isolate(candidate.name),
                                capacity: formatNumber(candidate.capacity),
                                unit: unitLabel(
                                  candidate.capacityUnit ?? '',
                                  t
                                ),
                              })
                            : candidate.name}
                        </option>
                      ))}
                    </select>
                  </dd>
                </div>
                <div className={styles.leftoverSummaryField}>
                  <dt>
                    <label htmlFor="leftover-detail-quantity">
                      {t('inventory.details.common.quantity')}
                    </label>
                  </dt>
                  <dd className={styles.inlineFieldGroup}>
                    <input
                      id="leftover-detail-quantity"
                      min="0.01"
                      required
                      step="any"
                      type="number"
                      value={quantity}
                      onChange={(event) =>
                        setQuantity(event.currentTarget.value)
                      }
                    />
                    <label>
                      <span className="sr-only">
                        {t('inventory.details.common.unit')}
                      </span>
                      <input
                        dir="auto"
                        required
                        value={unit}
                        onChange={(event) => setUnit(event.currentTarget.value)}
                      />
                    </label>
                  </dd>
                </div>
                <div className={styles.leftoverDateField}>
                  <dt>
                    <label htmlFor="leftover-detail-cooked">
                      {t('inventory.details.leftover.cookedOn')}
                    </label>
                  </dt>
                  <dd>
                    <input
                      id="leftover-detail-cooked"
                      max={eatBy}
                      required
                      type="date"
                      value={cookedOn}
                      onChange={(event) =>
                        setCookedOn(event.currentTarget.value)
                      }
                    />
                  </dd>
                </div>
                <div className={styles.leftoverDateField}>
                  <dt>
                    <label htmlFor="leftover-detail-eat-by">
                      {t('inventory.details.leftover.eatBy')}
                    </label>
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
                {storage === 'freezer' ? (
                  <div>
                    <dt>{t('inventory.details.leftover.defrostTime')}</dt>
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
                  {t('inventory.details.common.cancel')}
                </button>
                <button
                  className="btn btn-sm btn-primary-neutral"
                  disabled={saving}
                  type="submit"
                >
                  {saving
                    ? t('inventory.details.common.saving')
                    : t('inventory.details.common.saveChanges')}
                </button>
              </div>
            </form>
          ) : (
            <dl className={`${styles.details} ${styles.leftoverDetails}`}>
              <div>
                <dt>{t('inventory.details.leftover.dishName')}</dt>
                <dd dir="auto" translate="no">
                  {leftover.name}
                </dd>
              </div>
              <div>
                <dt>{t('inventory.details.common.previewImageUrl')}</dt>
                <dd>
                  {leftover.imageUrl !== null ? (
                    <span dir="auto" translate="no">
                      {leftover.imageUrl}
                    </span>
                  ) : (
                    t('inventory.details.common.none')
                  )}
                </dd>
              </div>
              <div className={styles.leftoverSummaryField}>
                <dt>{t('inventory.details.leftover.storedIn')}</dt>
                <dd>
                  {storageLocation ? (
                    <Link
                      to={`/locations/${encodeURIComponent(storageLocation.id)}`}
                    >
                      <PresetText value={storageLocation.name} />
                    </Link>
                  ) : (
                    t(
                      `inventory.details.leftover.storageValues.${leftover.storage}`
                    )
                  )}
                </dd>
              </div>
              <div className={styles.leftoverSummaryField}>
                <dt>{t('inventory.details.leftover.container')}</dt>
                <dd>
                  {container ? (
                    <Link
                      to={`/tools/${encodeURIComponent(container.id)}`}
                      dir="auto"
                      translate="no"
                    >
                      {container.name}
                    </Link>
                  ) : (
                    t('inventory.details.common.none')
                  )}
                </dd>
              </div>
              <div className={styles.leftoverSummaryField}>
                <dt>{t('inventory.details.common.quantity')}</dt>
                <dd>
                  <Trans
                    components={{ unit: <span dir="auto" translate="no" /> }}
                    i18nKey="inventory.details.common.amount"
                    values={{
                      quantity: formatNumber(leftover.quantity),
                      unit: unitLabel(leftover.unit, t),
                    }}
                  />
                </dd>
              </div>
              <div className={styles.leftoverDateField}>
                <dt>{t('inventory.details.leftover.cookedOn')}</dt>
                <dd>
                  <time dateTime={leftover.cookedOn}>
                    {formatDate(
                      new Date(`${leftover.cookedOn}T00:00:00`),
                      leftoverDateOptions
                    )}
                  </time>
                </dd>
              </div>
              <div className={styles.leftoverDateField}>
                <dt>{t('inventory.details.leftover.eatBy')}</dt>
                <dd>
                  <time dateTime={leftover.eatBy}>
                    {formatDate(
                      new Date(`${leftover.eatBy}T00:00:00`),
                      leftoverDateOptions
                    )}
                  </time>
                </dd>
              </div>
              {leftover.storage === 'freezer' ? (
                <div>
                  <dt>{t('inventory.details.common.defrostTimeRequired')}</dt>
                  <dd>{formatDefrostTime(leftover.defrostTimeMinutes, t)}</dd>
                </div>
              ) : null}
            </dl>
          )}
        </section>
      </div>
      <Link className="btn btn-sm btn-secondary-neutral" to="/leftovers">
        {t('inventory.details.leftover.backToList')}
      </Link>
    </>
  );
}

/**
 * Renders the detail page of a cooking tool that exists.
 *
 * @param tool - The tool to show.
 * @param locations - All storage locations, used to link the tool's location.
 * @param t - Translates the page's text.
 * @param formatters - Formats the tool's capacity for the active language.
 */
function renderToolDetail(
  tool: CookingTool,
  locations: KitchenLocation[],
  t: TFunction,
  formatters: Formatters
) {
  const location = locationForName(tool.location, locations);

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t('inventory.details.tool.breadcrumb'), to: '/tools' },
          ...(location
            ? [
                {
                  label: <PresetText value={location.name} />,
                  to: `/locations/${encodeURIComponent(location.id)}`,
                },
              ]
            : []),
          {
            label: (
              <span dir="auto" translate="no">
                {tool.name}
              </span>
            ),
          },
        ]}
      />
      <PageHeader
        eyebrow={
          tool.owned
            ? t('inventory.details.tool.ownedTool')
            : t('inventory.details.tool.cookingTool')
        }
        title={
          <span dir="auto" translate="no">
            {tool.name}
          </span>
        }
        documentTitle={tool.name}
        documentSection={t('inventory.details.tool.breadcrumb')}
        description={
          <Trans
            components={{
              location: <span {...userTextProps(tool.location)} />,
            }}
            i18nKey="inventory.details.tool.storedIn"
            values={{ location: presetText(t, tool.location) }}
          />
        }
        navigationPath="/tools"
        action={
          <Link
            className="btn btn-sm btn-primary-neutral"
            to={`/tools/${encodeURIComponent(tool.id)}/edit`}
          >
            <Pencil aria-hidden="true" size={16} />
            {t('inventory.details.tool.editTool')}
          </Link>
        }
      />
      <PreviewImage
        imageUrl={tool.imageUrl}
        name={tool.name}
        variant="detail"
      />
      <div className={styles.detailLayout}>
        <section className="wm-card">
          <h2>{t('inventory.details.common.inventoryDetails')}</h2>
          <dl className={styles.details}>
            <div>
              <dt>{t('inventory.details.common.status')}</dt>
              <dd>
                {tool.owned
                  ? t('inventory.details.tool.owned')
                  : t('inventory.details.tool.notOwned')}
              </dd>
            </div>
            <div>
              <dt>{t('inventory.details.common.category')}</dt>
              <dd>
                <PresetText value={tool.category} />
              </dd>
            </div>
            <div>
              <dt>{t('inventory.details.common.location')}</dt>
              <dd>
                {location ? (
                  <Link to={`/locations/${encodeURIComponent(location.id)}`}>
                    <PresetText value={location.name} />
                  </Link>
                ) : (
                  <PresetText value={tool.location} />
                )}
              </dd>
            </div>
            <div>
              <dt>{t('inventory.details.tool.capacity')}</dt>
              <dd>
                {tool.capacity === null ? (
                  t('inventory.details.tool.notApplicable')
                ) : (
                  <Trans
                    components={{ unit: <span dir="auto" translate="no" /> }}
                    i18nKey="inventory.details.common.amount"
                    values={{
                      quantity: formatters.formatNumber(tool.capacity),
                      unit: unitLabel(tool.capacityUnit ?? '', t),
                    }}
                  />
                )}
              </dd>
            </div>
            {tool.capacityMeasurementSystem ? (
              <div>
                <dt>{t('inventory.details.tool.capacityUnitSystem')}</dt>
                <dd>
                  {t(
                    `inventory.details.common.unitSystemValues.${tool.capacityMeasurementSystem}`
                  )}
                </dd>
              </div>
            ) : null}
          </dl>
        </section>
      </div>
      <Link className="btn btn-sm btn-secondary-neutral" to="/tools">
        {t('inventory.details.tool.backToList')}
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
  const { t } = useTranslation();
  const formatters = useFormatters();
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
        <DocumentTitle page={t('inventory.details.location.notFoundTitle')} />
        <Breadcrumbs
          items={[
            {
              label: t('inventory.details.location.breadcrumb'),
              to: '/locations',
            },
            { label: t('inventory.details.common.notFound') },
          ]}
        />
        <div className="wm-empty-state">
          <MapPin aria-hidden="true" size={32} />
          <h1>{t('inventory.details.location.notFoundTitle')}</h1>
          <p>{t('inventory.details.location.notFoundMessage')}</p>
          <Link className="btn btn-sm btn-primary-neutral" to="/locations">
            {t('inventory.details.location.backToList')}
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
    setToolCategory,
    t,
    formatters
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
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const navigate = useNavigate();
  const presetText = usePresetText();
  const [name, setName] = useState(ingredient?.name ?? '');
  const [category, setCategory] = useState(() =>
    presetText(ingredient?.category ?? '')
  );
  const [location, setLocation] = useState(ingredient?.location ?? '');
  const [imageUrl, setImageUrl] = useState(ingredient?.imageUrl ?? '');
  const [tags, setTags] = useState(ingredient?.tags.join(', ') ?? '');
  const [measurementSystem, setMeasurementSystem] = useState<MeasurementSystem>(
    ingredient?.measurementSystem ?? 'metric'
  );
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
        category: presetValueForText(
          'ingredientCategory',
          category,
          presetText,
          ingredient?.category
        ),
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
        errorMessage(caught, t('inventory.details.ingredientEdit.error'))
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Breadcrumbs
        items={[
          {
            label: t('inventory.details.ingredient.breadcrumb'),
            to: '/ingredients',
          },
          {
            label: (
              <span dir="auto" translate="no">
                {ingredient.name}
              </span>
            ),
            to: `/ingredients/${encodeURIComponent(ingredient.id)}`,
          },
          { label: t('inventory.details.common.edit') },
        ]}
      />
      <PageHeader
        eyebrow={t('inventory.details.common.kitchenInventory')}
        title={
          <Trans
            components={{ name: <span dir="auto" translate="no" /> }}
            i18nKey="inventory.details.common.editTitle"
            values={{ name: ingredient.name }}
          />
        }
        documentTitle={t('inventory.details.common.editDocumentTitle', {
          name: isolate(ingredient.name),
        })}
        documentSection={t('inventory.details.ingredient.breadcrumb')}
        description={t('inventory.details.ingredientEdit.description')}
        navigationPath="/ingredients"
      />
      <form className={`${styles.editor} wm-card`} onSubmit={submit}>
        <div className={styles.formGrid}>
          <label>
            {t('inventory.details.common.name')}
            <input
              dir="auto"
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
            {t('inventory.details.common.category')}
            <input
              dir="auto"
              required
              value={category}
              onChange={(event) => setCategory(event.currentTarget.value)}
            />
          </label>
          <label>
            {t('inventory.details.common.location')}
            <LocationSelect
              value={location}
              locations={locations}
              onChange={setLocation}
            />
          </label>
          <label>
            {t('inventory.details.common.previewImageUrl')}
            <input
              dir="auto"
              type="url"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.currentTarget.value)}
            />
          </label>
          <label>
            {t('inventory.details.common.tags')}
            <input
              dir="auto"
              value={tags}
              onChange={(event) => setTags(event.currentTarget.value)}
              placeholder={t(
                'inventory.details.ingredientEdit.tagsPlaceholder'
              )}
            />
          </label>
          <label>
            {t('inventory.details.common.unitSystem')}
            <select
              value={measurementSystem}
              onChange={(event) =>
                setMeasurementSystem(
                  event.currentTarget.value as MeasurementSystem
                )
              }
            >
              <option value="metric">
                {t('inventory.details.common.unitSystemOptions.metric')}
              </option>
              <option value="imperial">
                {t('inventory.details.common.unitSystemOptions.imperial')}
              </option>
            </select>
          </label>
          <label>
            {t('inventory.details.common.unit')}
            <input
              dir="auto"
              required
              value={quantityUnit}
              onChange={(event) => setQuantityUnit(event.currentTarget.value)}
            />
          </label>
          <label>
            {t('inventory.details.ingredientEdit.totalQuantity')}
            <input
              min="0"
              step="any"
              type="number"
              value={quantity}
              onChange={(event) => setQuantity(event.currentTarget.value)}
            />
          </label>
          <label>
            {t('inventory.details.ingredientEdit.quantityRemaining')}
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
export function ToolEditPage({ tool, locations, onSave }: ToolEditPageProps) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const navigate = useNavigate();
  const presetText = usePresetText();
  const [name, setName] = useState(tool?.name ?? '');
  const [category, setCategory] = useState(() =>
    presetText(tool?.category ?? '')
  );
  const [location, setLocation] = useState(tool?.location ?? '');
  const [imageUrl, setImageUrl] = useState(tool?.imageUrl ?? '');
  const [measurementSystem, setMeasurementSystem] = useState<MeasurementSystem>(
    tool?.capacityMeasurementSystem ?? 'metric'
  );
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
  const storedCategory = presetValueForText(
    'toolCategory',
    category,
    presetText,
    tool.category
  );
  const isContainer = isContainerCategory(storedCategory);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSave(toolId, {
        name,
        category: storedCategory,
        location,
        imageUrl: imageUrl || null,
        capacityMeasurementSystem: isContainer ? measurementSystem : null,
        capacityUnit: isContainer ? capacityUnit : null,
        capacity: isContainer ? Number(capacity) : null,
      });
      navigate(`/tools/${encodeURIComponent(toolId)}`);
    } catch (caught) {
      setError(errorMessage(caught, t('inventory.details.toolEdit.error')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t('inventory.details.tool.breadcrumb'), to: '/tools' },
          ...(toolLocation
            ? [
                {
                  label: <PresetText value={toolLocation.name} />,
                  to: `/locations/${encodeURIComponent(toolLocation.id)}`,
                },
              ]
            : []),
          {
            label: (
              <span dir="auto" translate="no">
                {tool.name}
              </span>
            ),
            to: `/tools/${encodeURIComponent(tool.id)}`,
          },
          { label: t('inventory.details.common.edit') },
        ]}
      />
      <PageHeader
        eyebrow={t('inventory.details.common.kitchenInventory')}
        title={
          <Trans
            components={{ name: <span dir="auto" translate="no" /> }}
            i18nKey="inventory.details.common.editTitle"
            values={{ name: tool.name }}
          />
        }
        documentTitle={t('inventory.details.common.editDocumentTitle', {
          name: isolate(tool.name),
        })}
        documentSection={t('inventory.details.tool.breadcrumb')}
        description={t('inventory.details.toolEdit.description')}
        navigationPath="/tools"
      />
      <form className={`${styles.editor} wm-card`} onSubmit={submit}>
        <div className={styles.formGrid}>
          <label>
            {t('inventory.details.common.name')}
            <input
              dir="auto"
              required
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
            />
          </label>
          <label>
            {t('inventory.details.common.category')}
            <input
              dir="auto"
              required
              value={category}
              onChange={(event) => setCategory(event.currentTarget.value)}
            />
          </label>
          <label>
            {t('inventory.details.common.location')}
            <LocationSelect
              value={location}
              locations={locations}
              onChange={setLocation}
            />
          </label>
          <label>
            {t('inventory.details.common.previewImageUrl')}
            <input
              dir="auto"
              type="url"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.currentTarget.value)}
            />
          </label>
          {isContainer ? (
            <>
              <label>
                {t('inventory.details.tool.capacityUnitSystem')}
                <select
                  value={measurementSystem}
                  onChange={(event) =>
                    setMeasurementSystem(
                      event.currentTarget.value as MeasurementSystem
                    )
                  }
                >
                  <option value="metric">
                    {t('inventory.details.common.unitSystemOptions.metric')}
                  </option>
                  <option value="imperial">
                    {t('inventory.details.common.unitSystemOptions.imperial')}
                  </option>
                </select>
              </label>
              <label>
                {t('inventory.details.tool.capacityUnit')}
                <input
                  dir="auto"
                  required
                  value={capacityUnit}
                  onChange={(event) =>
                    setCapacityUnit(event.currentTarget.value)
                  }
                />
              </label>
              <label>
                {t('inventory.details.tool.capacity')}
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
export function LocationEditPage({ location, onSave }: LocationEditPageProps) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const navigate = useNavigate();
  const presetText = usePresetText();
  const [name, setName] = useState(() => presetText(location?.name ?? ''));
  const [room, setRoom] = useState(() => presetText(location?.room ?? ''));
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
      await onSave(
        {
          name: presetValueForText(
            'location',
            name,
            presetText,
            location?.name
          ),
          room: presetValueForText('room', room, presetText, location?.room),
        },
        locationId
      );
      navigate(`/locations/${encodeURIComponent(locationId)}`);
    } catch (caught) {
      setError(errorMessage(caught, t('inventory.details.locationEdit.error')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Breadcrumbs
        items={[
          {
            label: t('inventory.details.location.breadcrumb'),
            to: '/locations',
          },
          {
            label: <PresetText value={location.name} />,
            to: `/locations/${encodeURIComponent(location.id)}`,
          },
          { label: t('inventory.details.common.edit') },
        ]}
      />
      <PageHeader
        eyebrow={t('inventory.details.locationEdit.eyebrow')}
        title={
          <Trans
            components={{ name: <span {...userTextProps(location.name)} /> }}
            i18nKey="inventory.details.common.editTitle"
            values={{ name: presetText(location.name) }}
          />
        }
        documentTitle={t('inventory.details.common.editDocumentTitle', {
          name: isolate(presetText(location.name)),
        })}
        documentSection={t('inventory.details.location.breadcrumb')}
        description={t('inventory.details.locationEdit.description')}
        navigationPath="/locations"
      />
      <form className={`${styles.editor} wm-card`} onSubmit={submit}>
        <div className={styles.formGrid}>
          <label>
            {t('inventory.details.locationEdit.locationName')}
            <input
              dir="auto"
              required
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
            />
          </label>
          <label>
            {t('inventory.details.locationEdit.room')}
            <input
              dir="auto"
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
  const { t } = useTranslation();
  return (
    <>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <div className={styles.editorActions}>
        <button
          className="btn btn-sm btn-primary-neutral"
          disabled={saving}
          type="submit"
        >
          {saving
            ? t('inventory.details.common.saving')
            : t('inventory.details.common.saveChanges')}
        </button>
        <Link className="btn btn-sm btn-secondary-neutral" to={cancelTo}>
          {t('inventory.details.common.cancel')}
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
  const { t } = useTranslation();
  const plural =
    kind === 'ingredient'
      ? 'ingredients'
      : kind === 'tool'
        ? 'tools'
        : 'locations';
  return (
    <>
      <DocumentTitle page={t(`inventory.details.${kind}.notFoundTitle`)} />
      <Breadcrumbs
        items={[
          {
            label: t(`inventory.details.${kind}.breadcrumb`),
            to: `/${plural}`,
          },
          { label: t('inventory.details.common.notFound') },
        ]}
      />
      <div className="wm-empty-state">
        <h1>{t(`inventory.details.${kind}.notFoundTitle`)}</h1>
        <p>{t('inventory.details.common.itemNotFound')}</p>
        <Link className="btn btn-sm btn-primary-neutral" to={`/${plural}`}>
          {t(`inventory.details.${kind}.backToList`)}
        </Link>
      </div>
    </>
  );
}

/**
 * Renders the detail page of a storage location that exists. The view mode and
 * selected categories are owned by {@link LocationDetailPage} and passed in
 * with their setters, along with the translation function and formatters for
 * the active language.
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
  setToolCategory: (category: string) => void,
  t: TFunction,
  formatters: Formatters
) {
  const locationIngredients = ingredients.filter(
    (ingredient) =>
      normalizeName(ingredient.location) === location.normalizedName
  );
  const locationTools = tools.filter(
    (tool) => normalizeName(tool.location) === location.normalizedName
  );
  const compareShown = (left: string, right: string) =>
    formatters.compare(presetText(t, left), presetText(t, right));
  const ingredientCategories = [
    ...new Set(locationIngredients.map((ingredient) => ingredient.category)),
  ]
    .sort(compareShown)
    .map((category) => ({
      name: category,
      count: locationIngredients.filter(
        (ingredient) => ingredient.category === category
      ).length,
    }));
  const toolCategories = [
    ...new Set(locationTools.map((tool) => tool.category)),
  ]
    .sort(compareShown)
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
    (leftover) =>
      normalizeName(locationOfStorage(leftover.storage)) ===
      location.normalizedName
  );
  const containerNames = new Map(tools.map((tool) => [tool.id, tool.name]));
  const itemCount =
    locationIngredients.length +
    locationTools.length +
    locationLeftovers.length;

  return (
    <>
      <Breadcrumbs
        items={[
          {
            label: t('inventory.details.location.breadcrumb'),
            to: '/locations',
          },
          {
            label: <PresetText value={location.name} />,
          },
        ]}
      />
      <PageHeader
        eyebrow={<PresetText value={location.room} />}
        title={<PresetText value={location.name} />}
        documentTitle={presetText(t, location.name)}
        documentSection={t('inventory.details.location.breadcrumb')}
        description={t('inventory.details.location.itemsAssigned', {
          count: itemCount,
        })}
        navigationPath="/locations"
        action={
          <Link
            className="btn btn-sm btn-primary-neutral"
            to={`/locations/${encodeURIComponent(location.id)}/edit`}
          >
            <Pencil aria-hidden="true" size={16} />
            {t('inventory.details.location.editLocation')}
          </Link>
        }
      />
      <div
        aria-label={t('inventory.details.location.viewOptions')}
        className={styles.viewOptions}
        role="group"
      >
        <button
          aria-label={t('inventory.details.location.gridView')}
          aria-pressed={viewMode === 'grid'}
          className="btn btn-sm btn-secondary-neutral"
          type="button"
          onClick={() => setViewMode('grid')}
        >
          <LayoutGrid aria-hidden="true" size={18} />
        </button>
        <button
          aria-label={t('inventory.details.location.listView')}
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
            <h2>
              {t('inventory.details.location.ingredientsHeading', {
                count: filteredIngredients.length,
              })}
            </h2>
          </div>
          <CategoryTabs
            categories={ingredientCategories}
            id="location-ingredient-category"
            label={t('inventory.details.location.ingredientCategories')}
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
                        <strong dir="auto" translate="no">
                          {ingredient.name}
                        </strong>
                      </Link>
                      <small>
                        <PresetText value={ingredient.category} />
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{t('inventory.details.location.noIngredients')}</p>
            )}
          </div>
        </section>
        <section className="wm-card">
          <div className={styles.inventorySectionHeading}>
            <h2>
              {t('inventory.details.location.toolsHeading', {
                count: filteredTools.length,
              })}
            </h2>
          </div>
          <CategoryTabs
            categories={toolCategories}
            id="location-tool-category"
            label={t('inventory.details.location.toolCategories')}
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
                        <strong dir="auto" translate="no">
                          {tool.name}
                        </strong>
                      </Link>
                      <small>
                        <PresetText value={tool.category} />
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{t('inventory.details.location.noTools')}</p>
            )}
          </div>
        </section>
        <section className="wm-card">
          <h2>
            {t('inventory.details.location.leftoversHeading', {
              count: locationLeftovers.length,
            })}
          </h2>
          {locationLeftovers.length > 0 ? (
            <ul
              className={`${styles.inventoryItems} ${
                viewMode === 'list' ? styles.inventoryItemList : ''
              }`}
            >
              {locationLeftovers.map((leftover) => {
                const containerName = leftover.containerToolId
                  ? containerNames.get(leftover.containerToolId)
                  : undefined;
                return (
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
                        <strong dir="auto" translate="no">
                          {leftover.name}
                        </strong>
                      </Link>
                      <small>
                        <Trans
                          components={{
                            unit: <span dir="auto" translate="no" />,
                            container: <span dir="auto" translate="no" />,
                          }}
                          i18nKey={
                            !leftover.containerToolId
                              ? 'inventory.details.common.amount'
                              : containerName === undefined
                                ? 'inventory.details.location.leftoverInUnavailableContainer'
                                : 'inventory.details.location.leftoverInContainer'
                          }
                          values={{
                            quantity: formatters.formatNumber(
                              leftover.quantity
                            ),
                            unit: unitLabel(leftover.unit, t),
                            container: containerName,
                          }}
                        />
                      </small>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>{t('inventory.details.location.noLeftovers')}</p>
          )}
        </section>
      </div>
      <Link className="btn btn-sm btn-secondary-neutral" to="/locations">
        {t('inventory.details.location.backToList')}
      </Link>
    </>
  );
}
