import {
  CookingTool,
  Ingredient,
  IngredientUpdateDraft,
  KitchenLocation,
  KitchenLocationDraft,
  Leftover,
  MeasurementSystem,
  ToolUpdateDraft,
  normalizeName,
} from '@inventory/domain';
import { Breadcrumbs, PageHeader, PreviewImage } from '@inventory/ui';
import {
  CookingPot,
  LayoutGrid,
  List,
  MapPin,
  Pencil,
  Snowflake,
  Utensils,
} from 'lucide-react';
import { FormEvent, KeyboardEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styles from './inventory-details.module.css';

interface ItemDetailProps {
  locations: KitchenLocation[];
}

interface IngredientDetailPageProps extends ItemDetailProps {
  ingredient?: Ingredient;
}

interface ToolDetailPageProps extends ItemDetailProps {
  tool?: CookingTool;
}

interface LocationDetailPageProps {
  location?: KitchenLocation;
  ingredients: Ingredient[];
  leftovers: Leftover[];
  tools: CookingTool[];
}

interface LeftoverDetailPageProps {
  leftover?: Leftover;
  locations: KitchenLocation[];
  tools: CookingTool[];
}

interface CategoryTabsProps {
  id: string;
  label: string;
  categories: Array<{ name: string; count: number }>;
  selected: string;
  totalCount: number;
  onSelect: (category: string) => void;
}

function CategoryTabs({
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

function locationForName(
  locationName: string,
  locations: KitchenLocation[]
): KitchenLocation | undefined {
  const normalizedLocation = normalizeName(locationName);
  return locations.find(
    (location) => location.normalizedName === normalizedLocation
  );
}

export function IngredientDetailPage({
  ingredient,
  locations,
}: IngredientDetailPageProps) {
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

  const location = locationForName(ingredient.location, locations);
  const quantityDescription =
    ingredient.quantity === null || ingredient.remainingQuantity === null
      ? 'Not set'
      : `${ingredient.remainingQuantity} of ${ingredient.quantity} ${ingredient.quantityUnit} remaining`;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Ingredients', to: '/ingredients' },
          { label: ingredient.name },
        ]}
      />
      <PageHeader
        eyebrow={ingredient.present ? 'Available ingredient' : 'Ingredient'}
        title={ingredient.name}
        description={`Stored in ${ingredient.location}.`}
        action={
          <Link
            className="btn btn-sm btn-primary-neutral"
            to={`/ingredients/${encodeURIComponent(ingredient.id)}/edit`}
          >
            <Pencil aria-hidden="true" size={16} />
            Edit ingredient
          </Link>
        }
      />
      <PreviewImage
        imageUrl={ingredient.imageUrl}
        name={ingredient.name}
        variant="detail"
      />
      <div className={styles.detailLayout}>
        <section className="wm-card">
          <h2>Inventory details</h2>
          <dl className={styles.details}>
            <div>
              <dt>Status</dt>
              <dd>{ingredient.present ? 'Available' : 'Not available'}</dd>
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
            <div>
              <dt>Tags</dt>
              <dd>{ingredient.tags.join(', ') || 'None'}</dd>
            </div>
          </dl>
        </section>
      </div>
      <Link className="btn btn-sm btn-secondary-neutral" to="/ingredients">
        Back to ingredients
      </Link>
    </>
  );
}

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

export function LeftoverDetailPage({
    leftover,
    locations,
    tools,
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

    const storageLocation = locationForName(leftover.storage, locations);
    const container = leftover.containerToolId
      ? tools.find((tool) => tool.id === leftover.containerToolId)
      : undefined;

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
          action={
            <Link className="btn btn-sm btn-primary-neutral" to="/leftovers">
              <Pencil aria-hidden="true" size={16} />
              Manage leftovers
            </Link>
          }
        />
        <div className={styles.detailLayout}>
          <PreviewImage
            imageUrl={leftover.imageUrl}
            name={leftover.name}
            variant="detail"
          />
          <section className="wm-card">
            <h2>Leftover details</h2>
            <dl className={styles.details}>
              <div>
                <dt>Quantity</dt>
                <dd>
                  {leftover.quantity} {leftover.unit}
                </dd>
              </div>
              <div>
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
              <div>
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
            </dl>
          </section>
        </div>
        <Link className="btn btn-sm btn-secondary-neutral" to="/leftovers">
          Back to leftovers
        </Link>
      </>
    );
  }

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

interface IngredientEditPageProps {
    ingredient?: Ingredient;
    locations: KitchenLocation[];
    onSave: (id: string, draft: IngredientUpdateDraft) => Promise<void>;
  }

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

  interface ToolEditPageProps {
    tool?: CookingTool;
    locations: KitchenLocation[];
    onSave: (id: string, draft: ToolUpdateDraft) => Promise<void>;
  }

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

  interface LocationEditPageProps {
    location?: KitchenLocation;
    onSave: (draft: KitchenLocationDraft, id: string) => Promise<void>;
  }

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
