import {
  CookingTool,
  KitchenLocation,
  Leftover,
  LeftoverDraft,
  LeftoverStorage,
  normalizeName,
} from '@inventory/domain';
import { PageHeader, PreviewImage } from '@inventory/ui';
import {
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Snowflake,
  Trash2,
} from 'lucide-react';
import { FormEvent, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DefrostTimeField,
  formatDefrostTime,
  requiresDefrost,
} from './defrost-time';
import { FilterPanel } from './filter-panel';
import styles from './leftovers.module.css';

/** Props for {@link LeftoversPage}. */
interface LeftoversPageProps {
  /** All stored leftovers. */
  leftovers: Leftover[];
  /**
   * All storage locations. The fridge and freezer headings link to the
   * locations with matching names, if there are any.
   */
  locations: KitchenLocation[];
  /** All cooking tools. Owned `Containers` tools can hold the leftover. */
  tools: CookingTool[];
  /**
   * Called when the user saves the editor, with the leftover and, when editing,
   * the id of the leftover to update. A rejection's message is shown in the
   * editor.
   */
  onSave: (draft: LeftoverDraft, existingId?: string) => Promise<void>;
  /** Called with a leftover's id when the user confirms deleting it. */
  onDelete: (id: string) => Promise<void>;
}

const quantityUnits = ['servings', 'portions', 'containers', 'cups'];

const leftoverDateFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

/** Formats a date as a local `YYYY-MM-DD` value for a date input. */
function dateInputValue(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

/** Returns midnight local time a number of days after a date. */
function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Formats a `YYYY-MM-DD` date for display, such as `Jan 5, 2026`. */
function displayDate(date: string): string {
  return leftoverDateFormatter.format(new Date(`${date}T00:00:00`));
}

/**
 * Lets the user search, add, edit and delete leftovers, grouped into the fridge
 * and the freezer and shown as a grid or a list.
 */
export function LeftoversPage({
  leftovers,
  locations,
  tools,
  onSave,
  onDelete,
}: LeftoversPageProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<Leftover>();
  const [name, setName] = useState('');
  const [storage, setStorage] = useState<LeftoverStorage>('fridge');
  const [imageUrl, setImageUrl] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('servings');
  const [containerToolId, setContainerToolId] = useState('');
  const [cookedOn, setCookedOn] = useState(() => dateInputValue(new Date()));
  const [eatBy, setEatBy] = useState(() => dateInputValue(addDays(new Date(), 4)));
  const [defrostTimeMinutes, setDefrostTimeMinutes] = useState('480');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const containers = tools.filter(
    (tool) =>
      tool.owned && tool.category.trim().toLocaleLowerCase() === 'containers'
  );
  const containerNames = new Map(tools.map((tool) => [tool.id, tool]));
  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  const filteredLeftovers = normalizedQuery
    ? leftovers.filter((leftover) => {
        const containerName = leftover.containerToolId
          ? containerNames.get(leftover.containerToolId)?.name ?? ''
          : '';
        return [
          leftover.name,
          leftover.storage,
          leftover.unit,
          leftover.cookedOn,
          leftover.eatBy,
          containerName,
        ].some((value) => value.toLocaleLowerCase().includes(normalizedQuery));
      })
    : leftovers;

  function openEditor(leftover?: Leftover) {
    setEditing(leftover);
    setName(leftover?.name ?? '');
    setStorage(leftover?.storage ?? 'fridge');
    setImageUrl(leftover?.imageUrl ?? '');
    setQuantity(String(leftover?.quantity ?? 1));
    setUnit(leftover?.unit ?? 'servings');
    setContainerToolId(leftover?.containerToolId ?? '');
    setCookedOn(leftover?.cookedOn ?? dateInputValue(new Date()));
    setEatBy(
      leftover?.eatBy ?? dateInputValue(addDays(new Date(), 4))
    );
    setDefrostTimeMinutes(
      leftover?.defrostTimeMinutes === null ||
        leftover?.defrostTimeMinutes === undefined
        ? '480'
        : String(leftover.defrostTimeMinutes)
    );
    setError('');
    dialog.current?.showModal();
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
        editing?.id
      );
      dialog.current?.close();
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
      <PageHeader
        eyebrow="Prepared food"
        title="Leftovers"
        description="Track prepared dishes stored in your fridge or freezer."
        navigationPath="/leftovers"
        action={
          <button
            aria-label="Add leftovers"
            className="btn btn-sm btn-primary-neutral wm-mobile-icon-action"
            type="button"
            onClick={() => openEditor()}
          >
            <Plus aria-hidden="true" size={18} />
            <span className="wm-mobile-action-label">Add leftovers</span>
          </button>
        }
      />

      <FilterPanel
        search={
          <label className={styles.search}>
            <Search aria-hidden="true" size={18} />
            <input
              aria-label="Search leftovers"
              type="search"
              value={searchQuery}
              placeholder="Search dishes, storage, units, or containers"
              onChange={(event) => setSearchQuery(event.currentTarget.value)}
            />
          </label>
        }
      >
        <div
          aria-label="Leftover view options"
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
      </FilterPanel>

      <div
        className={`${styles.storageGrid} ${
          viewMode === 'list' ? styles.storageList : ''
        }`}
      >
        {(['fridge', 'freezer'] as const).map((storageArea) => {
          const storedLeftovers = filteredLeftovers.filter(
            (leftover) => leftover.storage === storageArea
          );
          const title =
            storageArea === 'fridge' ? 'In the fridge' : 'In the freezer';
          const managedLocation = locations.find(
            (location) => location.normalizedName === normalizeName(storageArea)
          );

          return (
            <section
              aria-labelledby={`leftovers-${storageArea}`}
              className={styles.storageSection}
              key={storageArea}
            >
              <div className={styles.sectionHeading}>
                <h2 id={`leftovers-${storageArea}`}>
                  {managedLocation ? (
                    <Link
                      className={styles.locationLink}
                      to={`/locations/${encodeURIComponent(managedLocation.id)}`}
                    >
                      {title}
                    </Link>
                  ) : (
                    title
                  )}
                </h2>
                <span className="wm-badge">{storedLeftovers.length}</span>
              </div>
              {storedLeftovers.length > 0 ? (
                <div
                  className={`${styles.leftoverList} ${
                    viewMode === 'list' ? styles.leftoverListRows : ''
                  }`}
                >
                  {storedLeftovers.map((leftover) => (
                    <article className="wm-card" key={leftover.id}>
                      <PreviewImage
                        className={styles.previewImage}
                        imageUrl={leftover.imageUrl}
                        name={leftover.name}
                      />
                      <div>
                        <h3>
                          <Link
                            className={styles.leftoverLink}
                            to={`/leftovers/${encodeURIComponent(leftover.id)}`}
                          >
                            {leftover.name}
                          </Link>
                        </h3>
                        <p>
                          {leftover.quantity} {leftover.unit}
                        </p>
                        <p>
                          Cooked {displayDate(leftover.cookedOn)} · Eat by{' '}
                          {displayDate(leftover.eatBy)}
                        </p>
                        {requiresDefrost(leftover.storage) ? (
                          <p>
                            Defrost time:{' '}
                            {formatDefrostTime(leftover.defrostTimeMinutes)}
                          </p>
                        ) : null}
                        {leftover.containerToolId ? (
                          <p>
                            Container:{' '}
                            {containerNames.get(leftover.containerToolId)?.name ??
                              'Unavailable container'}
                            {typeof containerNames.get(leftover.containerToolId)
                              ?.capacity === 'number'
                              ? ` (${containerNames.get(leftover.containerToolId)?.capacity} ${containerNames.get(leftover.containerToolId)?.capacityUnit})`
                              : ''}
                          </p>
                        ) : null}
                      </div>
                      <div className={styles.actions}>
                        <button
                          aria-label={`Edit ${leftover.name}`}
                          className="btn btn-sm btn-secondary-neutral"
                          type="button"
                          onClick={() => openEditor(leftover)}
                        >
                          <Pencil aria-hidden="true" size={16} />
                        </button>
                        <button
                          aria-label={`Delete ${leftover.name}`}
                          className="btn btn-sm btn-secondary-neutral"
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(`Delete "${leftover.name}"?`)
                            ) {
                              void onDelete(leftover.id);
                            }
                          }}
                        >
                          <Trash2 aria-hidden="true" size={16} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="wm-empty-state">
                  <Snowflake aria-hidden="true" size={28} />
                  <h3>
                    {leftovers.some(
                      (leftover) => leftover.storage === storageArea
                    )
                      ? 'No matching leftovers'
                      : 'No leftovers here'}
                  </h3>
                  <p>
                    {leftovers.some(
                      (leftover) => leftover.storage === storageArea
                    )
                      ? 'Try a different dish, storage area, unit, or container.'
                      : 'Add a prepared dish when you store it.'}
                  </p>
                </div>
              )}
            </section>
          );
        })}
      </div>

      <dialog
        aria-labelledby="leftover-editor-title"
        className={styles.dialog}
        ref={dialog}
        onClose={() => {
          setEditing(undefined);
          setError('');
        }}
      >
        <form onSubmit={submit}>
          <div>
            <h2 id="leftover-editor-title">
              {editing ? 'Edit leftovers' : 'Add leftovers'}
            </h2>
            <p>Record the prepared dish, storage location, and amount.</p>
          </div>
          <label>
            Dish name
            <input
              autoFocus
              required
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
              placeholder="e.g. Vegetable curry"
            />
          </label>
          <label>
            Stored in
            <select
              value={storage}
              onChange={(event) =>
                setStorage(event.currentTarget.value as LeftoverStorage)
              }
            >
              <option value="fridge">Fridge</option>
              <option value="freezer">Freezer</option>
            </select>
          </label>
          <label>
            Preview image URL
            <input
              inputMode="url"
              placeholder="https://example.com/dish.jpg"
              type="url"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.currentTarget.value)}
            />
          </label>
          <div className={styles.quantityFields}>
            <label>
              Quantity
              <input
                min="0.01"
                required
                step="any"
                type="number"
                value={quantity}
                onChange={(event) => setQuantity(event.currentTarget.value)}
              />
            </label>
            <label>
              Unit
              <select
                value={unit}
                onChange={(event) => setUnit(event.currentTarget.value)}
              >
                {quantityUnits.map((quantityUnit) => (
                  <option key={quantityUnit} value={quantityUnit}>
                    {quantityUnit}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className={styles.quantityFields}>
            <label>
              Cooked on
              <input
                max={eatBy}
                required
                type="date"
                value={cookedOn}
                onChange={(event) => setCookedOn(event.currentTarget.value)}
              />
            </label>
            <label>
              Eat by
              <input
                min={cookedOn}
                required
                type="date"
                value={eatBy}
                onChange={(event) => setEatBy(event.currentTarget.value)}
              />
            </label>
          </div>
          {requiresDefrost(storage) ? (
            <DefrostTimeField
              value={defrostTimeMinutes}
              onChange={setDefrostTimeMinutes}
            />
          ) : null}
          <label>
            Container
            <select
              value={containerToolId}
              onChange={(event) =>
                setContainerToolId(event.currentTarget.value)
              }
            >
              <option value="">No container selected</option>
              {containers.map((container) => (
                <option key={container.id} value={container.id}>
                  {container.name}
                  {typeof container.capacity === 'number'
                    ? ` - ${container.capacity} ${container.capacityUnit}`
                    : ''}
                </option>
              ))}
            </select>
          </label>
          {containers.length === 0 ? (
            <p>
              Mark a Containers-category tool as owned to assign it here.
            </p>
          ) : null}
          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
          <div className={styles.dialogActions}>
            <button
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
            <button className="btn btn-sm btn-primary-neutral" disabled={saving} type="submit">
              {saving ? 'Saving...' : editing ? 'Update' : 'Add leftovers'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
