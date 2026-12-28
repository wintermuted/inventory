import {
  CookingTool,
  KitchenLocation,
  Leftover,
  LeftoverDraft,
  LeftoverStorage,
  isContainerCategory,
  normalizeName,
  storageLocation,
} from '@inventory/domain';
import { isolate, useFormatters } from '@inventory/i18n';
import { PageHeader, PreviewImage, useErrorMessage } from '@inventory/ui';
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
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { DefrostTimeField, formatDefrostTime } from './defrost-time';
import { revealDialogError } from './dialog-error';
import { FilterPanel } from './filter-panel';
import styles from './leftovers.module.css';
import { unitLabel } from './quantity-fields';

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

const quantityUnits = ['servings', 'portions', 'containers', 'cups'] as const;

/** A unit the leftover editor offers. */
type LeftoverUnit = (typeof quantityUnits)[number];

/** Returns whether a stored leftover unit is one the editor offers. */
function isLeftoverUnit(unit: string): unit is LeftoverUnit {
  return (quantityUnits as readonly string[]).includes(unit);
}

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

/** Parses a `YYYY-MM-DD` date as midnight local time. */
function dateFromKey(date: string): Date {
  return new Date(`${date}T00:00:00`);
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
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { formatDate, formatNumber } = useFormatters();
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<Leftover>();
  const [name, setName] = useState('');
  const [storage, setStorage] = useState<LeftoverStorage>('fridge');
  const [imageUrl, setImageUrl] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('servings');
  const [containerToolId, setContainerToolId] = useState('');
  const [cookedOn, setCookedOn] = useState(() => dateInputValue(new Date()));
  const [eatBy, setEatBy] = useState(() =>
    dateInputValue(addDays(new Date(), 4))
  );
  const [defrostTimeMinutes, setDefrostTimeMinutes] = useState('480');
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const containers = tools.filter(
    (tool) => tool.owned && isContainerCategory(tool.category)
  );
  const containerNames = new Map(tools.map((tool) => [tool.id, tool]));
  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  // Search matches the text the reader sees: the storage area's and unit's
  // labels and the dates as shown, in the active language.
  const filteredLeftovers = normalizedQuery
    ? leftovers.filter((leftover) => {
        const containerName = leftover.containerToolId
          ? (containerNames.get(leftover.containerToolId)?.name ?? '')
          : '';
        return [
          leftover.name,
          t(`inventory.leftovers.${leftover.storage}`),
          isLeftoverUnit(leftover.unit)
            ? t(`inventory.leftovers.amounts.${leftover.unit}`, {
                count: leftover.quantity,
              })
            : leftover.unit,
          displayDate(leftover.cookedOn),
          displayDate(leftover.eatBy),
          containerName,
        ].some((value) => value.toLocaleLowerCase().includes(normalizedQuery));
      })
    : leftovers;

  function displayDate(date: string): string {
    return formatDate(dateFromKey(date), {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function containerSummary(containerToolId: string) {
    const container = containerNames.get(containerToolId);
    if (!container) {
      return t('inventory.leftovers.unavailableContainer');
    }
    return typeof container.capacity === 'number' ? (
      <Trans
        i18nKey="inventory.leftovers.containerWithCapacity"
        values={{
          name: container.name,
          capacity: formatNumber(container.capacity),
          unit: unitLabel(container.capacityUnit ?? '', t),
        }}
        components={{ name: <span dir="auto" translate="no" /> }}
      />
    ) : (
      <Trans
        i18nKey="inventory.leftovers.container"
        values={{ name: container.name }}
        components={{ name: <span dir="auto" translate="no" /> }}
      />
    );
  }

  function amount(leftover: Leftover) {
    return isLeftoverUnit(leftover.unit) ? (
      t(`inventory.leftovers.amounts.${leftover.unit}`, {
        count: leftover.quantity,
      })
    ) : (
      <Trans
        i18nKey="inventory.leftovers.customAmount"
        values={{ quantity: leftover.quantity, unit: leftover.unit }}
        components={{ unit: <span dir="auto" translate="no" /> }}
      />
    );
  }

  function openEditor(leftover?: Leftover) {
    setEditing(leftover);
    setName(leftover?.name ?? '');
    setStorage(leftover?.storage ?? 'fridge');
    setImageUrl(leftover?.imageUrl ?? '');
    setQuantity(String(leftover?.quantity ?? 1));
    setUnit(leftover?.unit ?? 'servings');
    setContainerToolId(leftover?.containerToolId ?? '');
    setCookedOn(leftover?.cookedOn ?? dateInputValue(new Date()));
    setEatBy(leftover?.eatBy ?? dateInputValue(addDays(new Date(), 4)));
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
          defrostTimeMinutes:
            storage === 'freezer' ? Number(defrostTimeMinutes) : null,
        },
        editing?.id
      );
      dialog.current?.close();
    } catch (caught) {
      setError(errorMessage(caught, t('inventory.leftovers.saveError')));
    } finally {
      setSaving(false);
    }
  }

  async function remove(leftover: Leftover) {
    if (
      !window.confirm(
        t('inventory.leftovers.confirmDelete', {
          name: isolate(leftover.name),
        })
      )
    ) {
      return;
    }
    setActionError('');
    try {
      await onDelete(leftover.id);
    } catch (caught) {
      setActionError(
        errorMessage(caught, t('inventory.leftovers.deleteError'))
      );
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={t('inventory.leftovers.eyebrow')}
        title={t('inventory.leftovers.title')}
        description={t('inventory.leftovers.description')}
        navigationPath="/leftovers"
        action={
          <button
            aria-label={t('inventory.leftovers.add')}
            className="btn btn-sm btn-primary-neutral wm-mobile-icon-action"
            type="button"
            onClick={() => openEditor()}
          >
            <Plus aria-hidden="true" size={18} />
            <span className="wm-mobile-action-label">
              {t('inventory.leftovers.add')}
            </span>
          </button>
        }
      />

      <FilterPanel
        search={
          <label className={styles.search}>
            <Search aria-hidden="true" size={18} />
            <input
              dir="auto"
              aria-label={t('inventory.leftovers.search')}
              type="search"
              value={searchQuery}
              placeholder={t('inventory.leftovers.searchPlaceholder')}
              onChange={(event) => setSearchQuery(event.currentTarget.value)}
            />
          </label>
        }
      >
        <div
          aria-label={t('inventory.leftovers.viewOptions')}
          className={styles.viewOptions}
          role="group"
        >
          <button
            aria-label={t('inventory.views.grid')}
            aria-pressed={viewMode === 'grid'}
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            onClick={() => setViewMode('grid')}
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
        </div>
      </FilterPanel>

      {actionError ? (
        <p className={styles.error} role="alert">
          {actionError}
        </p>
      ) : null}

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
            storageArea === 'fridge'
              ? t('inventory.leftovers.inFridge')
              : t('inventory.leftovers.inFreezer');
          const managedLocation = locations.find(
            (location) =>
              location.normalizedName ===
              normalizeName(storageLocation(storageArea))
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
                            dir="auto"
                            translate="no"
                            to={`/leftovers/${encodeURIComponent(leftover.id)}`}
                          >
                            {leftover.name}
                          </Link>
                        </h3>
                        <p>{amount(leftover)}</p>
                        <p>
                          {t('inventory.leftovers.dates', {
                            cookedOn: displayDate(leftover.cookedOn),
                            eatBy: displayDate(leftover.eatBy),
                          })}
                        </p>
                        {leftover.storage === 'freezer' ? (
                          <p>
                            {t('inventory.defrost.summary', {
                              time: formatDefrostTime(
                                leftover.defrostTimeMinutes,
                                t
                              ),
                            })}
                          </p>
                        ) : null}
                        {leftover.containerToolId ? (
                          <p>{containerSummary(leftover.containerToolId)}</p>
                        ) : null}
                      </div>
                      <div className={styles.actions}>
                        <button
                          aria-label={t('inventory.leftovers.edit', {
                            name: leftover.name,
                          })}
                          className="btn btn-sm btn-secondary-neutral"
                          type="button"
                          onClick={() => openEditor(leftover)}
                        >
                          <Pencil aria-hidden="true" size={16} />
                        </button>
                        <button
                          aria-label={t('inventory.leftovers.delete', {
                            name: leftover.name,
                          })}
                          className="btn btn-sm btn-secondary-neutral"
                          type="button"
                          onClick={() => void remove(leftover)}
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
                      ? t('inventory.leftovers.noMatches')
                      : t('inventory.leftovers.empty')}
                  </h3>
                  <p>
                    {leftovers.some(
                      (leftover) => leftover.storage === storageArea
                    )
                      ? t('inventory.leftovers.noMatchesHelp')
                      : t('inventory.leftovers.emptyHelp')}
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
              {editing
                ? t('inventory.leftovers.editTitle')
                : t('inventory.leftovers.addTitle')}
            </h2>
            <p>{t('inventory.leftovers.dialogDescription')}</p>
          </div>
          <label>
            {t('inventory.leftovers.dishName')}
            <input
              dir="auto"
              autoFocus
              required
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
              placeholder={t('inventory.leftovers.dishNamePlaceholder')}
            />
          </label>
          <label>
            {t('inventory.leftovers.storedIn')}
            <select
              value={storage}
              onChange={(event) =>
                setStorage(event.currentTarget.value as LeftoverStorage)
              }
            >
              <option value="fridge">{t('inventory.leftovers.fridge')}</option>
              <option value="freezer">
                {t('inventory.leftovers.freezer')}
              </option>
            </select>
          </label>
          <label>
            {t('inventory.leftovers.imageUrl')}
            <input
              dir="auto"
              inputMode="url"
              placeholder={t('inventory.leftovers.imageUrlPlaceholder')}
              type="url"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.currentTarget.value)}
            />
          </label>
          <div className={styles.quantityFields}>
            <label>
              {t('inventory.leftovers.quantity')}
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
              {t('inventory.leftovers.unit')}
              <select
                value={unit}
                onChange={(event) => setUnit(event.currentTarget.value)}
              >
                {quantityUnits.map((quantityUnit) => (
                  <option key={quantityUnit} value={quantityUnit}>
                    {t(`inventory.leftovers.unitOptions.${quantityUnit}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className={styles.quantityFields}>
            <label>
              {t('inventory.leftovers.cookedOn')}
              <input
                max={eatBy}
                required
                type="date"
                value={cookedOn}
                onChange={(event) => setCookedOn(event.currentTarget.value)}
              />
            </label>
            <label>
              {t('inventory.leftovers.eatBy')}
              <input
                min={cookedOn}
                required
                type="date"
                value={eatBy}
                onChange={(event) => setEatBy(event.currentTarget.value)}
              />
            </label>
          </div>
          {storage === 'freezer' ? (
            <DefrostTimeField
              value={defrostTimeMinutes}
              onChange={setDefrostTimeMinutes}
            />
          ) : null}
          <label>
            {t('inventory.leftovers.containerLabel')}
            <select
              value={containerToolId}
              onChange={(event) =>
                setContainerToolId(event.currentTarget.value)
              }
            >
              <option value="">{t('inventory.leftovers.noContainer')}</option>
              {containers.map((container) => (
                <option
                  key={container.id}
                  dir="auto"
                  translate="no"
                  value={container.id}
                >
                  {typeof container.capacity === 'number'
                    ? t('inventory.leftovers.containerOption', {
                        name: isolate(container.name),
                        capacity: formatNumber(container.capacity),
                        unit: unitLabel(container.capacityUnit ?? '', t),
                      })
                    : container.name}
                </option>
              ))}
            </select>
          </label>
          {containers.length === 0 ? (
            <p>{t('inventory.leftovers.noContainersHelp')}</p>
          ) : null}
          {error ? (
            <p className={styles.error} ref={revealDialogError} role="alert">
              {error}
            </p>
          ) : null}
          <div className={styles.dialogActions}>
            <button
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => dialog.current?.close()}
            >
              {t('inventory.actions.cancel')}
            </button>
            <button
              className="btn btn-sm btn-primary-neutral"
              disabled={saving}
              type="submit"
            >
              {saving
                ? t('inventory.actions.saving')
                : editing
                  ? t('inventory.leftovers.update')
                  : t('inventory.leftovers.addTitle')}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
