import {
  CookingTool,
  Ingredient,
  KitchenLocation,
  MeasurementSystem,
  ingredientIsInStock,
  ingredientQuantityStatus,
  isContainerCategory,
  normalizeName,
  presetValue,
  presetValueForText,
  presetValues,
} from '@inventory/domain';
import { inlineArrowStep, useFormatters } from '@inventory/i18n';
import {
  PageHeader,
  PresetText,
  PreviewImage,
  useErrorMessage,
  usePresetText,
  userTextProps,
} from '@inventory/ui';
import {
  CircleOff,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  FormEvent,
  KeyboardEvent,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import styles from './feature-inventory.module.css';
import {
  DefrostTimeField,
  formatDefrostTime,
  requiresDefrost,
} from './defrost-time';
import { revealDialogError } from './dialog-error';
import { FilterPanel } from './filter-panel';
import { QuantityFields, measurementUnits, unitLabel } from './quantity-fields';

/** Props for {@link IngredientInventory}. */
interface IngredientInventoryProps {
  /** All ingredients, including starter ingredients not yet in the kitchen. */
  ingredients: Ingredient[];
  /** All storage locations, offered as ingredient locations. */
  locations: KitchenLocation[];
  /**
   * Called when the user adds a custom ingredient, with its details. The
   * quantities are in `quantityUnit`, and `defrostTimeMinutes` is `null` unless
   * the location is the freezer. A rejection's message is shown in the dialog.
   */
  onAdd: (
    name: string,
    category: string,
    location: string,
    imageUrl: string | null,
    tags: string[],
    measurementSystem: MeasurementSystem,
    quantityUnit: string,
    quantity: number,
    remainingQuantity: number,
    defrostTimeMinutes: number | null
  ) => Promise<void>;
  /**
   * Called with an ingredient's id when the user adds an ingredient that isn't
   * in the kitchen yet from the catalog.
   */
  onAddFromCatalog: (id: string) => Promise<void>;
  /**
   * Called when the user saves an ingredient's image URL, or `null` to remove
   * the image.
   */
  onSetImage: (id: string, imageUrl: string | null) => Promise<void>;
  /** Called when the user saves an ingredient's quantity, in `quantityUnit`. */
  onSetQuantity: (
    id: string,
    measurementSystem: MeasurementSystem,
    quantityUnit: string,
    quantity: number,
    remainingQuantity: number
  ) => Promise<void>;
  /** Called when the user marks an ingredient as in stock or out of stock. */
  onToggle: (id: string, present: boolean) => Promise<void>;
}

/** Props for {@link ToolInventory}. */
interface ToolInventoryProps {
  /** All cooking tools. */
  tools: CookingTool[];
  /** All storage locations, offered as tool locations. */
  locations: KitchenLocation[];
  /**
   * Called when the user adds a custom tool, with its details. The capacity
   * fields are `null` unless the category is `Containers`. A rejection's
   * message is shown in the dialog.
   */
  onAdd: (
    name: string,
    category: string,
    location: string,
    imageUrl: string | null,
    measurementSystem: MeasurementSystem | null,
    capacityUnit: string | null,
    capacity: number | null
  ) => Promise<void>;
  /**
   * Called when the user saves a tool's image URL, or `null` to remove the
   * image.
   */
  onSetImage: (id: string, imageUrl: string | null) => Promise<void>;
  /** Called when the user saves a container's capacity, in `capacityUnit`. */
  onSetCapacity: (
    id: string,
    measurementSystem: MeasurementSystem,
    capacityUnit: string,
    capacity: number
  ) => Promise<void>;
  /** Called when the user marks a tool as owned or not owned. */
  onToggle: (id: string, owned: boolean) => Promise<void>;
}

/**
 * An ingredient or tool as shown by {@link CatalogPage}. Fields that only
 * apply to the other kind of item are left out.
 */
interface CatalogItem {
  /** The ingredient or tool id. */
  id: string;
  /** The display name. */
  name: string;
  /** The category the item is grouped under. */
  category: string;
  /** The storage location name. The item is unassigned when omitted. */
  location?: string;
  /** The preview image URL. A placeholder is shown when omitted or `null`. */
  imageUrl?: string | null;
  /** The ingredient's normalized tags. */
  tags?: string[];
  /** The measurement system of the ingredient's quantity. */
  measurementSystem?: MeasurementSystem;
  /** The unit of the ingredient's quantities. */
  quantityUnit?: string;
  /** The ingredient's total quantity, or `null` when unknown. */
  quantity?: number | null;
  /** The ingredient's quantity left, or `null` when unknown. */
  remainingQuantity?: number | null;
  /** The ingredient's defrost time in minutes, or `null` when not set. */
  defrostTimeMinutes?: number | null;
  /**
   * Whether the ingredient is in the kitchen. Ingredients set to `false` are
   * only offered in the add dialog's catalog. Tools leave it out.
   */
  inKitchen?: boolean;
  /** The measurement system of a container's capacity. */
  capacityMeasurementSystem?: MeasurementSystem | null;
  /** The unit of a container's capacity. */
  capacityUnit?: string | null;
  /** A container's capacity, in `capacityUnit`. */
  capacity?: number | null;
  /** Whether the ingredient is in stock or the tool is owned. */
  selected: boolean;
  /** Whether the item came from the starter catalog or was added by a user. */
  source: 'starter' | 'custom';
}

/** Props for {@link CatalogPage}. */
interface CatalogPageProps {
  /** The kind of item the page manages, which sets its labels and fields. */
  noun: 'ingredient' | 'tool';
  /** The page title. */
  title: string;
  /** The text shown under the page title. */
  description: string;
  /** The items to show. */
  items: CatalogItem[];
  /** The storage locations that item locations link to when names match. */
  managedLocations: KitchenLocation[];
  /** The location names offered when adding an item. */
  locationOptions: string[];
  /** Whether to show the grid and list view buttons. Defaults to `false`. */
  viewOptions?: boolean;
  /**
   * Called when the user adds a custom item, with all of the add form's
   * fields. Ingredient and capacity fields are passed for both kinds of item;
   * `defrostTimeMinutes` is `null` unless the location is the freezer. A
   * rejection's message is shown in the dialog.
   */
  onAdd: (
    name: string,
    category: string,
    location: string,
    imageUrl: string | null,
    tags: string[],
    measurementSystem: MeasurementSystem,
    quantityUnit: string,
    quantity: number,
    remainingQuantity: number,
    defrostTimeMinutes: number | null,
    capacityMeasurementSystem: MeasurementSystem,
    capacityUnit: string,
    capacity: number
  ) => Promise<void>;
  /** Called when the user checks or unchecks an item's checkbox. */
  onToggle: (id: string, selected: boolean) => Promise<void>;
  /**
   * Called with an item's id when the user adds it from the catalog. Adding
   * from the catalog shows an error when omitted.
   */
  onAddExisting?: (id: string) => Promise<void>;
  /**
   * Called when the user saves an item's image URL, or `null` to remove the
   * image.
   */
  onSetImage: (id: string, imageUrl: string | null) => Promise<void>;
  /**
   * Called when the user asks to edit an ingredient's quantity. The quantity
   * buttons are hidden when omitted.
   */
  onEditQuantity?: (item: CatalogItem) => void;
  /**
   * Called when the user asks to edit a container's capacity. The capacity
   * button is hidden when omitted.
   */
  onEditCapacity?: (item: CatalogItem) => void;
}

const categoryFields = {
  ingredient: 'ingredientCategory',
  tool: 'toolCategory',
} as const;
const capacityUnits: Record<MeasurementSystem, string[]> = {
  metric: ['mL', 'L'],
  imperial: ['fl oz', 'cup'],
};
const customCategoryValue = '__custom__';
const customLocationValue = '__custom-location__';
/**
 * The field the catalog items are sorted by. `status` sorts by whether the
 * item is in stock or owned.
 */
type CatalogSort = 'name' | 'category' | 'location' | 'status';
/** The order the catalog items are sorted in. */
type SortDirection = 'ascending' | 'descending';

/** Returns the element id of a group tab, unique per noun and grouping. */
function groupTabId(
  noun: 'ingredient' | 'tool',
  groupBy: 'category' | 'location',
  value: string
): string {
  return `${noun}-${groupBy}-tab-${normalizeName(value).replace(/\s+/g, '-')}`;
}

/** Returns the app route of an ingredient's or tool's detail page. */
function itemDetailPath(noun: 'ingredient' | 'tool', id: string): string {
  const segment = noun === 'ingredient' ? 'ingredients' : 'tools';
  return `/${segment}/${encodeURIComponent(id)}`;
}

/**
 * Lets the user search, sort, group and view ingredients or tools, mark them
 * as in stock or owned, edit their images and add custom items or, for
 * ingredients, items from the catalog.
 */
function CatalogPage({
  noun,
  title,
  description,
  items,
  managedLocations,
  locationOptions,
  viewOptions = false,
  onAdd,
  onAddExisting,
  onToggle,
  onSetImage,
  onEditQuantity,
  onEditCapacity,
}: CatalogPageProps) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { compare, formatNumber } = useFormatters();
  const presetText = usePresetText();
  const unassigned = t('inventory.catalog.unassigned');
  const categoryField = categoryFields[noun];
  const defaultCategory = presetValue(categoryField, 'other');
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'tiles' | 'list'>('tiles');
  const [sortBy, setSortBy] = useState<CatalogSort>('name');
  const [sortDirection, setSortDirection] =
    useState<SortDirection>('ascending');
  const [groupBy, setGroupBy] = useState<'none' | 'category' | 'location'>(
    'none'
  );
  const [groupPresentation, setGroupPresentation] = useState<
    'sections' | 'tabs'
  >('sections');
  const [activeGroup, setActiveGroup] = useState('all');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>(defaultCategory);
  const [customCategory, setCustomCategory] = useState('');
  const defaultLocation = presetValue(
    'location',
    noun === 'ingredient' ? 'pantry' : 'cabinet'
  );
  const [location, setLocation] = useState<string>(defaultLocation);
  const [customLocation, setCustomLocation] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [measurementSystem, setMeasurementSystem] =
    useState<MeasurementSystem>('metric');
  const [quantityUnit, setQuantityUnit] = useState('g');
  const [quantity, setQuantity] = useState('1');
  const [remainingQuantity, setRemainingQuantity] = useState('1');
  const [defrostTimeMinutes, setDefrostTimeMinutes] = useState('30');
  const [capacityMeasurementSystem, setCapacityMeasurementSystem] =
    useState<MeasurementSystem>('metric');
  const [capacityUnit, setCapacityUnit] = useState('L');
  const [capacity, setCapacity] = useState('1');
  const [addError, setAddError] = useState('');
  const [toggleError, setToggleError] = useState('');
  const [saving, setSaving] = useState(false);
  const [addTab, setAddTab] = useState<'catalog' | 'custom'>('catalog');
  const [addingCatalogItemId, setAddingCatalogItemId] = useState<string>();
  const addDialog = useRef<HTMLDialogElement>(null);
  const imageDialog = useRef<HTMLDialogElement>(null);
  const [imageItem, setImageItem] = useState<CatalogItem>();
  const [editedImageUrl, setEditedImageUrl] = useState('');
  const [imageError, setImageError] = useState('');
  const [savingImage, setSavingImage] = useState(false);
  const [pendingSelections, setPendingSelections] = useState<
    Record<string, boolean>
  >({});
  const kitchenItems = useMemo(
    () =>
      noun === 'ingredient'
        ? items.filter((item) => item.inKitchen !== false)
        : items,
    [items, noun]
  );
  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return normalizedQuery
      ? kitchenItems.filter(
          (item) =>
            item.name.toLocaleLowerCase().includes(normalizedQuery) ||
            presetText(item.category)
              .toLocaleLowerCase()
              .includes(normalizedQuery) ||
            (item.location !== undefined &&
              presetText(item.location)
                .toLocaleLowerCase()
                .includes(normalizedQuery)) ||
            item.tags?.some((tag) => tag.includes(normalizedQuery))
        )
      : kitchenItems;
  }, [kitchenItems, presetText, query]);
  const sortedItems = useMemo(() => {
    const valueFor = (item: CatalogItem): string => {
      if (sortBy === 'status') {
        return String(Number(pendingSelections[item.id] ?? item.selected));
      }
      if (sortBy === 'location') {
        return normalizeName(presetText(item.location ?? ''));
      }
      if (sortBy === 'category') {
        return normalizeName(presetText(item.category));
      }
      return normalizeName(item[sortBy]);
    };

    return [...filteredItems].sort((left, right) => {
      const comparison = compare(valueFor(left), valueFor(right));
      if (comparison !== 0) {
        return sortDirection === 'ascending' ? comparison : -comparison;
      }
      return compare(normalizeName(left.name), normalizeName(right.name));
    });
  }, [
    compare,
    filteredItems,
    pendingSelections,
    presetText,
    sortBy,
    sortDirection,
  ]);
  const availableCatalogItems = items.filter(
    (item) => item.inKitchen === false && !(pendingSelections[item.id] ?? false)
  );
  // Lists and groups are keyed by the stored value and ordered by the text
  // the reader sees.
  const compareShown = useCallback(
    (left: string, right: string) =>
      compare(presetText(left), presetText(right)),
    [compare, presetText]
  );
  const categories = useMemo(
    () =>
      [
        ...new Set([
          ...presetValues(categoryField),
          ...items.map((item) => item.category),
        ]),
      ]
        .filter(Boolean)
        .sort(compareShown),
    [categoryField, compareShown, items]
  );
  const locations = useMemo(
    () =>
      [
        ...new Set([
          ...locationOptions,
          ...items
            .map((item) => item.location)
            .filter((itemLocation): itemLocation is string =>
              Boolean(itemLocation)
            ),
        ]),
      ].sort(compareShown),
    [compareShown, items, locationOptions]
  );
  const groupValues = useMemo(() => {
    if (groupBy === 'none') {
      return [];
    }
    return [
      ...new Set(
        kitchenItems.map((item) =>
          groupBy === 'category' ? item.category : item.location || unassigned
        )
      ),
    ]
      .filter(Boolean)
      .sort(compareShown);
  }, [compareShown, groupBy, kitchenItems, unassigned]);
  const tabGroups = useMemo(() => ['all', ...groupValues], [groupValues]);
  // The selected group tab is the list's only Tab stop. If its group has gone,
  // such as after moving the group's last item, All takes its place.
  const tabStopGroup = tabGroups.includes(activeGroup) ? activeGroup : 'all';
  const itemGroups = useMemo(() => {
    if (groupBy !== 'none' && groupPresentation === 'sections') {
      return [
        ...new Set(
          sortedItems.map((item) =>
            groupBy === 'category' ? item.category : item.location || unassigned
          )
        ),
      ]
        .sort(compareShown)
        .map((groupLabel) => ({
          label: groupLabel,
          items: sortedItems.filter(
            (item) =>
              (groupBy === 'category'
                ? item.category
                : item.location || unassigned) === groupLabel
          ),
        }));
    }
    if (
      groupBy !== 'none' &&
      groupPresentation === 'tabs' &&
      activeGroup !== 'all'
    ) {
      return [
        {
          label: '',
          items: sortedItems.filter(
            (item) =>
              (groupBy === 'category'
                ? item.category
                : item.location || unassigned) === activeGroup
          ),
        },
      ];
    }
    return [{ label: '', items: sortedItems }];
  }, [
    activeGroup,
    compareShown,
    groupBy,
    groupPresentation,
    sortedItems,
    unassigned,
  ]);

  function handleGroupTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    tabGroup: string
  ) {
    if (groupBy === 'none') {
      return;
    }
    const currentIndex = tabGroups.indexOf(tabGroup);
    let nextIndex: number | undefined;

    const step = inlineArrowStep(event.key, event.currentTarget);
    if (step !== 0) {
      nextIndex = (currentIndex + step + tabGroups.length) % tabGroups.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabGroups.length - 1;
    }

    if (nextIndex === undefined) {
      return;
    }

    event.preventDefault();
    const nextGroup = tabGroups[nextIndex];
    setActiveGroup(nextGroup);
    requestAnimationFrame(() => {
      const tab = document.getElementById(groupTabId(noun, groupBy, nextGroup));
      tab?.focus({ preventScroll: true });
      // Focusing doesn't scroll a tab that's partly in view, such as the
      // last one when ArrowLeft wraps to it.
      tab?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  function handleAddTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) {
    const tabs = ['catalog', 'custom'] as const;
    let nextIndex: number | undefined;
    const step = inlineArrowStep(event.key, event.currentTarget);
    if (step !== 0) {
      nextIndex = (index + step + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    }
    if (nextIndex === undefined) {
      return;
    }
    event.preventDefault();
    // Unlike a click on Custom ingredient, focus stays on the tab.
    setAddError('');
    setAddTab(tabs[nextIndex]);
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
      .item(nextIndex)
      ?.focus();
  }

  function addTag(value: string) {
    const normalizedTag = normalizeName(value.replace(/,$/, ''));
    if (normalizedTag && !tags.includes(normalizedTag)) {
      setTags((current) => [...current, normalizedTag]);
    }
    setTagInput('');
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addTag(tagInput);
    } else if (event.key === 'Backspace' && !tagInput && tags.length > 0) {
      setTags((current) => current.slice(0, -1));
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setAddError('');
    setSaving(true);
    try {
      const resolvedCategory =
        category === customCategoryValue
          ? presetValueForText(categoryField, customCategory, presetText)
          : category;
      const resolvedLocation =
        location === customLocationValue
          ? presetValueForText('location', customLocation, presetText)
          : location;
      await onAdd(
        name,
        resolvedCategory,
        resolvedLocation,
        imageUrl || null,
        tags,
        measurementSystem,
        quantityUnit,
        Number(quantity),
        Number(remainingQuantity),
        requiresDefrost(resolvedLocation) ? Number(defrostTimeMinutes) : null,
        capacityMeasurementSystem,
        capacityUnit,
        Number(capacity)
      );
      setName('');
      setCategory(defaultCategory);
      setCustomCategory('');
      setLocation(defaultLocation);
      setCustomLocation('');
      setImageUrl('');
      setTags([]);
      setTagInput('');
      setMeasurementSystem('metric');
      setQuantityUnit('g');
      setQuantity('1');
      setRemainingQuantity('1');
      setDefrostTimeMinutes('30');
      setCapacityMeasurementSystem('metric');
      setCapacityUnit('L');
      setCapacity('1');
      addDialog.current?.close();
    } catch (caught) {
      setAddError(
        errorMessage(caught, t(`inventory.catalog.${noun}.addError`))
      );
    } finally {
      setSaving(false);
    }
  }

  function openImageEditor(item: CatalogItem) {
    setImageItem(item);
    setEditedImageUrl(item.imageUrl ?? '');
    setImageError('');
    imageDialog.current?.showModal();
  }

  async function submitImage(event: FormEvent) {
    event.preventDefault();
    if (!imageItem) {
      setImageError(t(`inventory.catalog.${noun}.notFound`));
      return;
    }
    setSavingImage(true);
    setImageError('');
    try {
      await onSetImage(imageItem.id, editedImageUrl || null);
      imageDialog.current?.close();
    } catch (caught) {
      setImageError(
        errorMessage(caught, t(`inventory.catalog.${noun}.imageError`))
      );
    } finally {
      setSavingImage(false);
    }
  }

  async function toggle(id: string, selected: boolean) {
    setToggleError('');
    setPendingSelections((current) => ({ ...current, [id]: selected }));
    try {
      await onToggle(id, selected);
    } catch (caught) {
      setToggleError(
        errorMessage(caught, t(`inventory.catalog.${noun}.toggleError`))
      );
    } finally {
      setPendingSelections((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    }
  }

  async function addCatalogItem(id: string) {
    setAddError('');
    setAddingCatalogItemId(id);
    setPendingSelections((current) => ({ ...current, [id]: true }));
    try {
      if (!onAddExisting) {
        setAddError(t('inventory.catalog.addingFromCatalogNotConfigured'));
        return;
      }
      await onAddExisting(id);
    } catch (caught) {
      setAddError(
        errorMessage(caught, t('inventory.catalog.addFromCatalogError'))
      );
    } finally {
      setAddingCatalogItemId(undefined);
      setPendingSelections((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={t('inventory.catalog.eyebrow')}
        title={title}
        description={description}
        navigationPath={noun === 'ingredient' ? '/ingredients' : '/tools'}
        action={
          <button
            aria-label={t(`inventory.catalog.${noun}.add`)}
            className="btn btn-sm btn-primary-neutral wm-mobile-icon-action"
            type="button"
            onClick={() => {
              setAddError('');
              setAddTab('catalog');
              addDialog.current?.showModal();
            }}
          >
            <Plus aria-hidden="true" size={18} />
            <span className="wm-mobile-action-label">
              {t(`inventory.catalog.${noun}.add`)}
            </span>
          </button>
        }
      />

      <FilterPanel
        search={
          <label className={styles.search}>
            <Search aria-hidden="true" size={18} />
            <span className="sr-only">
              {t(`inventory.catalog.${noun}.search`)}
            </span>
            <input
              dir="auto"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t(`inventory.catalog.${noun}.search`)}
            />
          </label>
        }
        summary={
          <span className="wm-badge">
            {t(`inventory.catalog.${noun}.stockSummary`, {
              selected: kitchenItems.filter(
                (item) => pendingSelections[item.id] ?? item.selected
              ).length,
              total: kitchenItems.length,
            })}
          </span>
        }
      >
        {viewOptions ? (
          <div
            aria-label={t(`inventory.catalog.${noun}.viewOptions`)}
            className={styles.viewOptions}
            role="group"
          >
            <button
              aria-label={t('inventory.views.grid')}
              aria-pressed={viewMode === 'tiles'}
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => setViewMode('tiles')}
            >
              <LayoutGrid aria-hidden="true" size={18} />
            </button>
            <button
              aria-label={t('inventory.views.list')}
              aria-pressed={viewMode === 'list'}
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => setViewMode('list')}
            >
              <List aria-hidden="true" size={18} />
            </button>
            <label
              className={`${styles.groupSelect} ${styles.groupSelectButton}`}
            >
              <span className="sr-only">{t('inventory.catalog.sortBy')}</span>
              <select
                aria-label={t('inventory.catalog.sortBy')}
                value={sortBy}
                onChange={(event) =>
                  setSortBy(event.currentTarget.value as CatalogSort)
                }
              >
                <option value="name">
                  {t('inventory.catalog.sortByName')}
                </option>
                <option value="category">
                  {t('inventory.catalog.sortByCategory')}
                </option>
                <option value="location">
                  {t('inventory.catalog.sortByLocation')}
                </option>
                <option value="status">
                  {t(`inventory.catalog.${noun}.sortByStatus`)}
                </option>
              </select>
            </label>
            <label
              className={`${styles.groupSelect} ${styles.groupSelectButton}`}
            >
              <span className="sr-only">
                {t('inventory.catalog.sortDirection')}
              </span>
              <select
                aria-label={t('inventory.catalog.sortDirection')}
                value={sortDirection}
                onChange={(event) =>
                  setSortDirection(event.currentTarget.value as SortDirection)
                }
              >
                <option value="ascending">
                  {t('inventory.catalog.ascending')}
                </option>
                <option value="descending">
                  {t('inventory.catalog.descending')}
                </option>
              </select>
            </label>
            <label
              className={`${styles.groupSelect} ${styles.groupSelectButton}`}
            >
              <span className="sr-only">{t('inventory.catalog.groupBy')}</span>
              <select
                aria-label={t('inventory.catalog.groupBy')}
                value={groupBy}
                onChange={(event) => {
                  setActiveGroup('all');
                  setGroupBy(
                    event.currentTarget.value as
                      | 'none'
                      | 'category'
                      | 'location'
                  );
                }}
              >
                <option value="none">
                  {t('inventory.catalog.groupByNone')}
                </option>
                <option value="category">
                  {t('inventory.catalog.groupByCategory')}
                </option>
                <option value="location">
                  {t('inventory.catalog.groupByLocation')}
                </option>
              </select>
            </label>
            {groupBy !== 'none' ? (
              <>
                <button
                  aria-pressed={groupPresentation === 'sections'}
                  className="btn btn-sm btn-secondary-neutral"
                  type="button"
                  onClick={() => setGroupPresentation('sections')}
                >
                  {t('inventory.catalog.groupedSections')}
                </button>
                <button
                  aria-pressed={groupPresentation === 'tabs'}
                  className="btn btn-sm btn-secondary-neutral"
                  type="button"
                  onClick={() => {
                    setActiveGroup('all');
                    setGroupPresentation('tabs');
                  }}
                >
                  {t('inventory.catalog.tabs')}
                </button>
              </>
            ) : null}
          </div>
        ) : null}
      </FilterPanel>

      {toggleError ? (
        <p className={styles.error} role="alert">
          {toggleError}
        </p>
      ) : null}

      <dialog
        aria-labelledby={`add-${noun}-title`}
        className={styles.addDialog}
        ref={addDialog}
        onClose={() => {
          setName('');
          setCategory(defaultCategory);
          setCustomCategory('');
          setLocation(defaultLocation);
          setCustomLocation('');
          setImageUrl('');
          setTags([]);
          setTagInput('');
          setMeasurementSystem('metric');
          setQuantityUnit('g');
          setQuantity('1');
          setRemainingQuantity('1');
          setDefrostTimeMinutes('30');
          setCapacityMeasurementSystem('metric');
          setCapacityUnit('L');
          setCapacity('1');
          setAddError('');
          setAddTab('catalog');
        }}
      >
        <div>
          <h2 id={`add-${noun}-title`}>
            {t(`inventory.catalog.${noun}.dialogTitle`)}
          </h2>
          <p>{t(`inventory.catalog.${noun}.dialogDescription`)}</p>
        </div>
        {noun === 'ingredient' ? (
          <>
            <div
              aria-label={t('inventory.catalog.addOptions')}
              className={styles.addTabs}
              role="tablist"
            >
              <button
                aria-controls="ingredient-catalog-panel"
                aria-selected={addTab === 'catalog'}
                className={addTab === 'catalog' ? styles.activeAddTab : ''}
                id="ingredient-catalog-tab"
                role="tab"
                tabIndex={addTab === 'catalog' ? 0 : -1}
                type="button"
                onClick={() => {
                  setAddError('');
                  setAddTab('catalog');
                }}
                onKeyDown={(event) => handleAddTabKeyDown(event, 0)}
              >
                {t('inventory.catalog.catalogTab')}
              </button>
              <button
                aria-controls="custom-ingredient-panel"
                aria-selected={addTab === 'custom'}
                className={addTab === 'custom' ? styles.activeAddTab : ''}
                id="custom-ingredient-tab"
                role="tab"
                tabIndex={addTab === 'custom' ? 0 : -1}
                type="button"
                onClick={() => {
                  setAddError('');
                  setAddTab('custom');
                  requestAnimationFrame(() =>
                    document.getElementById('custom-ingredient-name')?.focus()
                  );
                }}
                onKeyDown={(event) => handleAddTabKeyDown(event, 1)}
              >
                {t('inventory.catalog.customTab')}
              </button>
            </div>
            <section
              aria-labelledby="ingredient-catalog-tab"
              className={styles.addCatalogPanel}
              hidden={addTab !== 'catalog'}
              id="ingredient-catalog-panel"
              role="tabpanel"
            >
              {availableCatalogItems.length ? (
                <ul className={styles.addCatalogList}>
                  {availableCatalogItems.map((item) => (
                    <li key={item.id}>
                      <div>
                        <strong>
                          <Link
                            dir="auto"
                            translate="no"
                            to={`/ingredients/${encodeURIComponent(item.id)}`}
                          >
                            {item.name}
                          </Link>
                        </strong>
                        <span>
                          <PresetText value={item.category} /> ·{' '}
                          <PresetText value={item.location ?? ''} />
                        </span>
                      </div>
                      <button
                        aria-label={t('inventory.catalog.addToKitchen', {
                          name: item.name,
                        })}
                        className="btn btn-sm btn-primary-neutral"
                        disabled={addingCatalogItemId === item.id}
                        type="button"
                        onClick={() => void addCatalogItem(item.id)}
                      >
                        <Plus aria-hidden="true" size={16} />
                        {addingCatalogItemId === item.id
                          ? t('inventory.actions.adding')
                          : t('inventory.catalog.addFromCatalog')}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="wm-empty-state">
                  <p>{t('inventory.catalog.allInKitchen')}</p>
                </div>
              )}
              {addError ? (
                <p
                  className={styles.error}
                  ref={revealDialogError}
                  role="alert"
                >
                  {addError}
                </p>
              ) : null}
              <div className={styles.dialogActions}>
                <button
                  className="btn btn-sm btn-secondary-neutral"
                  type="button"
                  onClick={() => addDialog.current?.close()}
                >
                  {t('inventory.catalog.done')}
                </button>
              </div>
            </section>
          </>
        ) : null}
        <form
          hidden={noun === 'ingredient' && addTab !== 'custom'}
          id={noun === 'ingredient' ? 'custom-ingredient-panel' : undefined}
          role={noun === 'ingredient' ? 'tabpanel' : undefined}
          aria-labelledby={
            noun === 'ingredient' ? 'custom-ingredient-tab' : undefined
          }
          onSubmit={submit}
        >
          <div>
            <h3>{t(`inventory.catalog.${noun}.defineCustom`)}</h3>
            <p>{t('inventory.catalog.customDescription')}</p>
          </div>
          <label>
            {t('inventory.catalog.name')}
            <input
              dir="auto"
              autoFocus={noun === 'tool'}
              id={`custom-${noun}-name`}
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t(`inventory.catalog.${noun}.namePlaceholder`)}
            />
          </label>
          <label>
            {t('inventory.catalog.category')}
            <select
              required
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {categories.map((option) => (
                <option key={option} {...userTextProps(option)} value={option}>
                  {presetText(option)}
                </option>
              ))}
              <option value={customCategoryValue}>
                {t('inventory.catalog.addCustomCategory')}
              </option>
            </select>
          </label>
          {category === customCategoryValue ? (
            <label>
              {t('inventory.catalog.customCategory')}
              <input
                dir="auto"
                required
                value={customCategory}
                onChange={(event) => setCustomCategory(event.target.value)}
                placeholder={t('inventory.catalog.customCategoryPlaceholder')}
              />
            </label>
          ) : null}
          <label>
            {t('inventory.catalog.location')}
            <select
              required
              value={location}
              onChange={(event) => setLocation(event.target.value)}
            >
              {locations.map((option) => (
                <option key={option} {...userTextProps(option)} value={option}>
                  {presetText(option)}
                </option>
              ))}
              <option value={customLocationValue}>
                {t('inventory.catalog.addCustomLocation')}
              </option>
            </select>
          </label>
          {location === customLocationValue ? (
            <label>
              {t('inventory.catalog.customLocation')}
              <input
                dir="auto"
                required
                value={customLocation}
                onChange={(event) => setCustomLocation(event.target.value)}
                placeholder={t('inventory.catalog.customLocationPlaceholder')}
              />
            </label>
          ) : null}
          <label>
            {t('inventory.catalog.imageUrl')}
            <input
              dir="auto"
              type="url"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.currentTarget.value)}
              placeholder={t('inventory.catalog.imageUrlPlaceholder')}
            />
          </label>
          {noun === 'tool' && isContainerCategory(category) ? (
            <CapacityFields
              idPrefix="new-container"
              measurementSystem={capacityMeasurementSystem}
              capacity={capacity}
              capacityUnit={capacityUnit}
              onMeasurementSystemChange={(system) => {
                setCapacityMeasurementSystem(system);
                setCapacityUnit(capacityUnits[system][0]);
              }}
              onCapacityChange={setCapacity}
              onCapacityUnitChange={setCapacityUnit}
            />
          ) : null}
          {noun === 'ingredient' ? (
            <QuantityFields
              idPrefix="new-ingredient"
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
          ) : null}
          {noun === 'ingredient' &&
          requiresDefrost(
            location === customLocationValue
              ? presetValueForText('location', customLocation, presetText)
              : location
          ) ? (
            <DefrostTimeField
              value={defrostTimeMinutes}
              onChange={setDefrostTimeMinutes}
            />
          ) : null}
          {noun === 'ingredient' ? (
            <div>
              <label htmlFor="ingredient-tags">
                {t('inventory.catalog.tags')}
              </label>
              <div className={styles.tokenInput}>
                {tags.map((tag) => (
                  <span className={styles.token} key={tag}>
                    <span dir="auto" translate="no">
                      {tag}
                    </span>
                    <button
                      aria-label={t('inventory.catalog.removeTag', { tag })}
                      type="button"
                      onClick={() =>
                        setTags((current) =>
                          current.filter((currentTag) => currentTag !== tag)
                        )
                      }
                    >
                      <X aria-hidden="true" size={14} />
                    </button>
                  </span>
                ))}
                <input
                  dir="auto"
                  id="ingredient-tags"
                  value={tagInput}
                  onBlur={() => addTag(tagInput)}
                  onChange={(event) => setTagInput(event.target.value)}
                  onKeyDown={handleTagKeyDown}
                  placeholder={
                    tags.length ? '' : t('inventory.catalog.tagPlaceholder')
                  }
                />
              </div>
              <p>{t('inventory.catalog.tagHelp')}</p>
            </div>
          ) : null}
          {addError ? (
            <p className={styles.error} ref={revealDialogError} role="alert">
              {addError}
            </p>
          ) : null}
          <div className={styles.dialogActions}>
            <button
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => addDialog.current?.close()}
            >
              {t('inventory.actions.cancel')}
            </button>
            <button
              className="btn btn-sm btn-primary-neutral"
              type="submit"
              disabled={saving}
            >
              <Plus aria-hidden="true" size={18} />
              {saving
                ? t('inventory.actions.adding')
                : t(`inventory.catalog.${noun}.add`)}
            </button>
          </div>
        </form>
      </dialog>

      <dialog
        aria-labelledby="catalog-image-editor-title"
        className={styles.addDialog}
        ref={imageDialog}
        onClose={() => {
          setImageItem(undefined);
          setImageError('');
        }}
      >
        <form onSubmit={submitImage}>
          <div>
            <h2 id="catalog-image-editor-title">
              {imageItem ? (
                <Trans
                  i18nKey="inventory.catalog.imageEditorTitle"
                  values={{ name: imageItem.name }}
                  components={{ name: <span dir="auto" translate="no" /> }}
                />
              ) : (
                t(`inventory.catalog.${noun}.imageEditorTitle`)
              )}
            </h2>
            <p>{t('inventory.catalog.imageHelp')}</p>
          </div>
          <label>
            {t('inventory.catalog.imageUrl')}
            <input
              dir="auto"
              autoFocus
              type="url"
              value={editedImageUrl}
              onChange={(event) => setEditedImageUrl(event.currentTarget.value)}
              placeholder={t('inventory.catalog.imageUrlPlaceholder')}
            />
          </label>
          {imageError ? (
            <p className={styles.error} ref={revealDialogError} role="alert">
              {imageError}
            </p>
          ) : null}
          <div className={styles.dialogActions}>
            <button
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => imageDialog.current?.close()}
            >
              {t('inventory.actions.cancel')}
            </button>
            <button
              className="btn btn-sm btn-primary-neutral"
              disabled={savingImage}
              type="submit"
            >
              {savingImage
                ? t('inventory.actions.saving')
                : t('inventory.catalog.saveImage')}
            </button>
          </div>
        </form>
      </dialog>

      {groupBy !== 'none' && groupPresentation === 'tabs' ? (
        <div
          aria-label={t(`inventory.catalog.${noun}.${groupBy}Groups`)}
          className={styles.categoryTabs}
          role="tablist"
        >
          {tabGroups.map((tabGroup) => {
            const tabId = groupTabId(noun, groupBy, tabGroup);
            const selected = activeGroup === tabGroup;
            const count =
              tabGroup === 'all'
                ? filteredItems.length
                : filteredItems.filter(
                    (item) =>
                      (groupBy === 'category'
                        ? item.category
                        : item.location || unassigned) === tabGroup
                  ).length;
            return (
              <button
                aria-controls={`${noun}-group-panel`}
                aria-selected={selected}
                className="btn btn-sm btn-secondary-neutral"
                id={tabId}
                key={tabGroup}
                role="tab"
                tabIndex={tabGroup === tabStopGroup ? 0 : -1}
                type="button"
                onClick={() => setActiveGroup(tabGroup)}
                onKeyDown={(event) => handleGroupTabKeyDown(event, tabGroup)}
              >
                {tabGroup === 'all' ? (
                  t('inventory.catalog.allGroups')
                ) : groupBy === 'location' && tabGroup === unassigned ? (
                  tabGroup
                ) : (
                  <PresetText value={tabGroup} />
                )}
                <span aria-hidden="true" className="wm-badge">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div
        aria-labelledby={
          groupBy !== 'none' && groupPresentation === 'tabs'
            ? groupTabId(noun, groupBy, activeGroup)
            : undefined
        }
        className={styles.catalogGroups}
        id={
          groupBy !== 'none' && groupPresentation === 'tabs'
            ? `${noun}-group-panel`
            : undefined
        }
        role={
          groupBy !== 'none' && groupPresentation === 'tabs'
            ? 'tabpanel'
            : undefined
        }
      >
        {itemGroups.map((group) => (
          <section
            aria-labelledby={
              group.label
                ? `${noun}-group-${normalizeName(group.label).replace(
                    /\s+/g,
                    '-'
                  )}`
                : undefined
            }
            className={styles.catalogGroup}
            key={group.label || 'all'}
          >
            {group.label ? (
              <div className={styles.groupHeading}>
                <h2
                  {...(groupBy === 'location' && group.label === unassigned
                    ? {}
                    : userTextProps(group.label))}
                  id={`${noun}-group-${normalizeName(group.label).replace(
                    /\s+/g,
                    '-'
                  )}`}
                >
                  {presetText(group.label)}
                </h2>
                <span className="wm-badge">{group.items.length}</span>
              </div>
            ) : null}
            <div
              className={`${styles.catalog} ${
                viewMode === 'list'
                  ? styles.catalogList
                  : noun === 'ingredient'
                    ? styles.ingredientCatalogTiles
                    : ''
              }`}
            >
              {group.items.map((item) => {
                const managedLocation = managedLocations.find(
                  (location) =>
                    location.normalizedName ===
                    normalizeName(item.location ?? '')
                );
                const stockStatus =
                  noun === 'ingredient'
                    ? ingredientQuantityStatus({
                        quantity: item.quantity ?? null,
                        remainingQuantity: item.remainingQuantity ?? null,
                      })
                    : 'known';
                const remainingQuantity =
                  item.remainingQuantity == null
                    ? null
                    : item.quantityUnit
                      ? t('inventory.catalog.amount', {
                          quantity: item.remainingQuantity,
                          unit: unitLabel(item.quantityUnit, t),
                        })
                      : String(item.remainingQuantity);
                const selected = pendingSelections[item.id] ?? item.selected;
                const outOfStock = noun === 'ingredient' && !selected;
                return (
                  <article
                    className={`${styles.itemCard} wm-card ${
                      stockStatus === 'low'
                        ? styles.itemLowQuantity
                        : stockStatus === 'unknown'
                          ? styles.itemUnknownQuantity
                          : ''
                    } ${outOfStock ? styles.itemOutOfStock : ''}`}
                    key={item.id}
                  >
                    <PreviewImage
                      className={styles.catalogImage}
                      imageUrl={item.imageUrl ?? null}
                      name={item.name}
                    />
                    {noun === 'ingredient' && onEditQuantity ? (
                      <button
                        aria-label={
                          outOfStock
                            ? t('inventory.catalog.setQuantityOutOfStock', {
                                name: item.name,
                              })
                            : remainingQuantity === null
                              ? t('inventory.catalog.setQuantityUnknown', {
                                  name: item.name,
                                })
                              : t('inventory.catalog.setQuantity', {
                                  name: item.name,
                                  quantity: remainingQuantity,
                                })
                        }
                        className={styles.mobileQuantityBadge}
                        type="button"
                        onClick={() => onEditQuantity(item)}
                      >
                        {outOfStock ? (
                          <CircleOff aria-hidden="true" size={18} />
                        ) : (
                          (remainingQuantity ??
                          t('inventory.catalog.unknownQuantityBadge'))
                        )}
                      </button>
                    ) : null}
                    <div className={styles.itemCardContent}>
                      <div className={styles.item}>
                        <input
                          aria-label={item.name}
                          translate="no"
                          type="checkbox"
                          checked={selected}
                          onChange={(event) =>
                            void toggle(item.id, event.currentTarget.checked)
                          }
                        />
                        <span>
                          <strong>
                            <Link
                              className={styles.itemNameLink}
                              dir="auto"
                              translate="no"
                              to={itemDetailPath(noun, item.id)}
                            >
                              {item.name}
                            </Link>
                          </strong>
                          <small className={styles.itemCategory}>
                            <PresetText value={item.category} />
                            {item.source === 'custom'
                              ? t('inventory.catalog.customSource')
                              : ''}
                          </small>
                          {item.location ? (
                            <small className={styles.itemLocation}>
                              <Trans
                                i18nKey="inventory.catalog.itemLocation"
                                values={{
                                  location: presetText(item.location),
                                }}
                                components={{
                                  strong: <strong />,
                                  location: managedLocation ? (
                                    <Link
                                      {...userTextProps(item.location)}
                                      to={`/locations/${encodeURIComponent(
                                        managedLocation.id
                                      )}`}
                                    />
                                  ) : (
                                    <span {...userTextProps(item.location)} />
                                  ),
                                }}
                              />
                            </small>
                          ) : null}
                          {item.tags?.length ? (
                            <small
                              className={styles.itemTags}
                              dir="auto"
                              translate="no"
                            >
                              {item.tags.join(' · ')}
                            </small>
                          ) : null}
                          {item.quantity !== undefined ? (
                            <>
                              <small className={styles.itemQuantity}>
                                {item.quantity === null ||
                                item.remainingQuantity === null
                                  ? t('inventory.catalog.quantityNotSet')
                                  : t('inventory.catalog.quantityRemaining', {
                                      remaining: item.remainingQuantity,
                                      total: item.quantity,
                                      unit: unitLabel(
                                        item.quantityUnit ?? '',
                                        t
                                      ),
                                    })}
                              </small>
                              {stockStatus !== 'known' ? (
                                <small
                                  className={`${styles.stockBadge} ${
                                    stockStatus === 'low'
                                      ? styles.stockLow
                                      : styles.stockUnknown
                                  }`}
                                >
                                  {stockStatus === 'low'
                                    ? t('inventory.catalog.lowQuantity')
                                    : t('inventory.catalog.quantityUnknown')}
                                </small>
                              ) : null}
                              {noun === 'ingredient' &&
                              requiresDefrost(item.location ?? '') ? (
                                <small className={styles.itemQuantity}>
                                  {t('inventory.defrost.summary', {
                                    time: formatDefrostTime(
                                      item.defrostTimeMinutes ?? null,
                                      t
                                    ),
                                  })}
                                </small>
                              ) : null}
                            </>
                          ) : null}
                          {item.capacity !== undefined &&
                          item.capacity !== null ? (
                            <small className={styles.itemQuantity}>
                              {t('inventory.catalog.capacitySummary', {
                                capacity: formatNumber(item.capacity),
                                unit: unitLabel(item.capacityUnit ?? '', t),
                              })}
                            </small>
                          ) : null}
                        </span>
                      </div>
                      <div className={styles.itemCardActions}>
                        <button
                          aria-label={t('inventory.catalog.editImage', {
                            name: item.name,
                          })}
                          className={`${styles.imageEditButton} btn btn-sm btn-secondary-neutral`}
                          type="button"
                          onClick={() => openImageEditor(item)}
                        >
                          <ImageIcon aria-hidden="true" size={16} />
                        </button>
                        {onEditQuantity ? (
                          <button
                            aria-label={t('inventory.catalog.editQuantity', {
                              name: item.name,
                            })}
                            className="btn btn-sm btn-secondary-neutral"
                            type="button"
                            onClick={() => onEditQuantity(item)}
                          >
                            <Pencil aria-hidden="true" size={16} />
                          </button>
                        ) : null}
                        {onEditCapacity &&
                        isContainerCategory(item.category) ? (
                          <button
                            aria-label={t('inventory.catalog.editCapacity', {
                              name: item.name,
                            })}
                            className="btn btn-sm btn-secondary-neutral"
                            type="button"
                            onClick={() => onEditCapacity(item)}
                          >
                            <Pencil aria-hidden="true" size={16} />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {filteredItems.length === 0 ? (
        <div className="wm-empty-state">
          <h2>{t(`inventory.catalog.${noun}.noMatches`)}</h2>
          <p>{t('inventory.catalog.noMatchesHelp')}</p>
        </div>
      ) : null}
    </>
  );
}

/** Props for {@link CapacityFields}. */
interface CapacityFieldsProps {
  /** A prefix for the ids of the inputs, unique on the page. */
  idPrefix: string;
  /** The measurement system whose units the unit picker offers. */
  measurementSystem: MeasurementSystem;
  /** The selected capacity unit. */
  capacityUnit: string;
  /** The capacity, as typed into the input. */
  capacity: string;
  /** Called when the user picks a measurement system. */
  onMeasurementSystemChange: (system: MeasurementSystem) => void;
  /** Called when the user picks a capacity unit. */
  onCapacityUnitChange: (unit: string) => void;
  /** Called when the user edits the capacity, with the raw input text. */
  onCapacityChange: (capacity: string) => void;
}

/** Lets the user enter a container's capacity, unit system and unit. */
function CapacityFields({
  idPrefix,
  measurementSystem,
  capacityUnit,
  capacity,
  onMeasurementSystemChange,
  onCapacityUnitChange,
  onCapacityChange,
}: CapacityFieldsProps) {
  const { t } = useTranslation();
  return (
    <fieldset className={styles.quantityFields}>
      <legend>{t('inventory.capacity.legend')}</legend>
      <label htmlFor={`${idPrefix}-system`}>
        {t('inventory.capacity.unitSystem')}
        <select
          id={`${idPrefix}-system`}
          value={measurementSystem}
          onChange={(event) =>
            onMeasurementSystemChange(
              event.currentTarget.value as MeasurementSystem
            )
          }
        >
          <option value="metric">{t('inventory.capacity.metric')}</option>
          <option value="imperial">{t('inventory.capacity.imperial')}</option>
        </select>
      </label>
      <label htmlFor={`${idPrefix}-unit`}>
        {t('inventory.capacity.unit')}
        <select
          id={`${idPrefix}-unit`}
          value={capacityUnit}
          onChange={(event) => onCapacityUnitChange(event.currentTarget.value)}
        >
          {capacityUnits[measurementSystem].map((unit) => (
            <option key={unit} value={unit}>
              {unitLabel(unit, t)}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor={`${idPrefix}-capacity`}>
        {t('inventory.capacity.capacity')}
        <input
          id={`${idPrefix}-capacity`}
          min="0.01"
          required
          step="any"
          type="number"
          value={capacity}
          onChange={(event) => onCapacityChange(event.currentTarget.value)}
        />
      </label>
    </fieldset>
  );
}

/**
 * Lets the user manage the ingredients in the kitchen: mark them as in stock,
 * add custom or catalog ingredients, and edit their images and quantities.
 */
export function IngredientInventory({
  ingredients,
  locations,
  onAdd,
  onAddFromCatalog,
  onSetImage,
  onSetQuantity,
  onToggle,
}: IngredientInventoryProps) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const quantityDialog = useRef<HTMLDialogElement>(null);
  const [quantityIngredient, setQuantityIngredient] = useState<Ingredient>();
  const [measurementSystem, setMeasurementSystem] =
    useState<MeasurementSystem>('metric');
  const [quantityUnit, setQuantityUnit] = useState('g');
  const [quantity, setQuantity] = useState('0');
  const [remainingQuantity, setRemainingQuantity] = useState('0');
  const [quantityError, setQuantityError] = useState('');
  const [savingQuantity, setSavingQuantity] = useState(false);

  function openQuantityEditor(item: CatalogItem) {
    const ingredient = ingredients.find(({ id }) => id === item.id);
    if (!ingredient) {
      setQuantityError(t('inventory.catalog.ingredient.notFound'));
      return;
    }
    setQuantityIngredient(ingredient);
    setMeasurementSystem(ingredient.measurementSystem);
    setQuantityUnit(ingredient.quantityUnit);
    setQuantity(String(ingredient.quantity ?? 0));
    setRemainingQuantity(String(ingredient.remainingQuantity ?? 0));
    setQuantityError('');
    quantityDialog.current?.showModal();
  }

  async function submitQuantity(event: FormEvent) {
    event.preventDefault();
    if (!quantityIngredient) {
      setQuantityError(t('inventory.catalog.ingredient.notFound'));
      return;
    }
    setSavingQuantity(true);
    setQuantityError('');
    try {
      await onSetQuantity(
        quantityIngredient.id,
        measurementSystem,
        quantityUnit,
        Number(quantity),
        Number(remainingQuantity)
      );
      quantityDialog.current?.close();
    } catch (caught) {
      setQuantityError(
        errorMessage(caught, t('inventory.catalog.ingredient.quantityError'))
      );
    } finally {
      setSavingQuantity(false);
    }
  }

  return (
    <>
      <CatalogPage
        noun="ingredient"
        viewOptions
        title={t('inventory.catalog.ingredient.title')}
        description={t('inventory.catalog.ingredient.description')}
        managedLocations={locations}
        locationOptions={locations.map((location) => location.name)}
        items={ingredients.map((ingredient) => ({
          ...ingredient,
          selected: ingredientIsInStock(ingredient),
        }))}
        onAdd={onAdd}
        onAddExisting={onAddFromCatalog}
        onSetImage={onSetImage}
        onEditQuantity={openQuantityEditor}
        onToggle={onToggle}
      />

      <dialog
        aria-labelledby="edit-quantity-title"
        className={styles.addDialog}
        ref={quantityDialog}
        onClose={() => {
          setQuantityIngredient(undefined);
          setQuantityError('');
        }}
      >
        <form onSubmit={submitQuantity}>
          <div>
            <h2 id="edit-quantity-title">
              {quantityIngredient ? (
                <Trans
                  i18nKey="inventory.catalog.ingredient.quantityEditorTitle"
                  values={{ name: quantityIngredient.name }}
                  components={{ name: <span dir="auto" translate="no" /> }}
                />
              ) : (
                t('inventory.catalog.ingredient.quantityEditorFallbackTitle')
              )}
            </h2>
          </div>
          <QuantityFields
            idPrefix="edit-ingredient"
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
            <p className={styles.error} ref={revealDialogError} role="alert">
              {quantityError}
            </p>
          ) : null}
          <div className={styles.dialogActions}>
            <button
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => quantityDialog.current?.close()}
            >
              {t('inventory.actions.cancel')}
            </button>
            <button
              className="btn btn-sm btn-primary-neutral"
              disabled={savingQuantity}
              type="submit"
            >
              {savingQuantity
                ? t('inventory.actions.saving')
                : t('inventory.catalog.ingredient.saveQuantity')}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

/**
 * Lets the user manage cooking tools: mark them as owned, add custom tools,
 * and edit their images and, for containers, their capacities.
 */
export function ToolInventory({
  tools,
  locations,
  onAdd,
  onSetImage,
  onSetCapacity,
  onToggle,
}: ToolInventoryProps) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const capacityDialog = useRef<HTMLDialogElement>(null);
  const [capacityTool, setCapacityTool] = useState<CookingTool>();
  const [measurementSystem, setMeasurementSystem] =
    useState<MeasurementSystem>('metric');
  const [capacityUnit, setCapacityUnit] = useState('L');
  const [capacity, setCapacity] = useState('1');
  const [capacityError, setCapacityError] = useState('');
  const [savingCapacity, setSavingCapacity] = useState(false);

  function openCapacityEditor(item: CatalogItem) {
    const tool = tools.find(({ id }) => id === item.id);
    if (!tool) {
      setCapacityError(t('inventory.catalog.tool.notFound'));
      return;
    }
    setCapacityTool(tool);
    setMeasurementSystem(tool.capacityMeasurementSystem ?? 'metric');
    setCapacityUnit(tool.capacityUnit ?? 'L');
    setCapacity(String(tool.capacity ?? 1));
    setCapacityError('');
    capacityDialog.current?.showModal();
  }

  async function submitCapacity(event: FormEvent) {
    event.preventDefault();
    if (!capacityTool) {
      setCapacityError(t('inventory.catalog.tool.notFound'));
      return;
    }
    setSavingCapacity(true);
    setCapacityError('');
    try {
      await onSetCapacity(
        capacityTool.id,
        measurementSystem,
        capacityUnit,
        Number(capacity)
      );
      capacityDialog.current?.close();
    } catch (caught) {
      setCapacityError(
        errorMessage(caught, t('inventory.catalog.tool.capacityError'))
      );
    } finally {
      setSavingCapacity(false);
    }
  }

  return (
    <>
      <CatalogPage
        noun="tool"
        title={t('inventory.catalog.tool.title')}
        description={t('inventory.catalog.tool.description')}
        managedLocations={locations}
        locationOptions={locations.map((location) => location.name)}
        items={tools.map((tool) => ({ ...tool, selected: tool.owned }))}
        viewOptions
        onAdd={(
          name,
          category,
          location,
          imageUrl,
          _tags,
          _measurementSystem,
          _quantityUnit,
          _quantity,
          _remainingQuantity,
          _defrostTimeMinutes,
          containerMeasurementSystem,
          containerCapacityUnit,
          containerCapacity
        ) =>
          onAdd(
            name,
            category,
            location,
            imageUrl,
            isContainerCategory(category) ? containerMeasurementSystem : null,
            isContainerCategory(category) ? containerCapacityUnit : null,
            isContainerCategory(category) ? containerCapacity : null
          )
        }
        onSetImage={onSetImage}
        onEditCapacity={openCapacityEditor}
        onToggle={onToggle}
      />
      <dialog
        aria-labelledby="edit-capacity-title"
        className={styles.addDialog}
        ref={capacityDialog}
        onClose={() => {
          setCapacityTool(undefined);
          setCapacityError('');
        }}
      >
        <form onSubmit={submitCapacity}>
          <div>
            <h2 id="edit-capacity-title">
              {capacityTool ? (
                <Trans
                  i18nKey="inventory.catalog.tool.capacityEditorTitle"
                  values={{ name: capacityTool.name }}
                  components={{ name: <span dir="auto" translate="no" /> }}
                />
              ) : (
                t('inventory.catalog.tool.capacityEditorFallbackTitle')
              )}
            </h2>
            <p>{t('inventory.catalog.tool.capacityEditorDescription')}</p>
          </div>
          <CapacityFields
            idPrefix="edit-container"
            measurementSystem={measurementSystem}
            capacity={capacity}
            capacityUnit={capacityUnit}
            onMeasurementSystemChange={(system) => {
              setMeasurementSystem(system);
              setCapacityUnit(capacityUnits[system][0]);
            }}
            onCapacityChange={setCapacity}
            onCapacityUnitChange={setCapacityUnit}
          />
          {capacityError ? (
            <p className={styles.error} ref={revealDialogError} role="alert">
              {capacityError}
            </p>
          ) : null}
          <div className={styles.dialogActions}>
            <button
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => capacityDialog.current?.close()}
            >
              {t('inventory.actions.cancel')}
            </button>
            <button
              className="btn btn-sm btn-primary-neutral"
              disabled={savingCapacity}
              type="submit"
            >
              {savingCapacity
                ? t('inventory.actions.saving')
                : t('inventory.catalog.tool.saveCapacity')}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
