import {
  CookingTool,
  Ingredient,
  KitchenLocation,
  KitchenLocationDraft,
  normalizeName,
  presetValue,
  presetValueForText,
  presetValues,
} from '@inventory/domain';
import { isolate, useFormatters } from '@inventory/i18n';
import {
  PageHeader,
  PresetText,
  useErrorMessage,
  usePresetText,
  userTextProps,
} from '@inventory/ui';
import {
  LayoutGrid,
  List,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { FormEvent, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { revealDialogError } from './dialog-error';
import { FilterPanel } from './filter-panel';
import styles from './locations.module.css';

/** Props for {@link LocationsPage}. */
interface LocationsPageProps {
  /** All storage locations. */
  locations: KitchenLocation[];
  /** All ingredients, listed under the location whose name they match. */
  ingredients: Ingredient[];
  /** All cooking tools, listed under the location whose name they match. */
  tools: CookingTool[];
  /**
   * Called when the user saves the editor, with the location and, when
   * editing, the id of the location to update. A rejection's message is shown
   * in the editor.
   */
  onSave: (draft: KitchenLocationDraft, existingId?: string) => Promise<void>;
  /**
   * Called with a location's id when the user confirms deleting it. A
   * rejection's message is shown above the locations.
   */
  onDelete: (id: string) => Promise<void>;
}

// The rooms offered in the editor. Unclassified is only given to locations
// created from a name an item refers to.
const presetRooms = presetValues('room').filter(
  (room) => room !== presetValue('room', 'unclassified')
);
const defaultRoom = presetValue('room', 'kitchen');
const customRoomValue = '__custom-room__';

/**
 * Lets the user search, add, edit and delete storage locations, grouped by
 * room, with the ingredients and tools stored in each one.
 */
export function LocationsPage({
  locations,
  ingredients,
  tools,
  onSave,
  onDelete,
}: LocationsPageProps) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { compare } = useFormatters();
  const presetText = usePresetText();
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<KitchenLocation>();
  const [name, setName] = useState('');
  const [room, setRoom] = useState(defaultRoom);
  const [customRoom, setCustomRoom] = useState('');
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'tiles' | 'list'>('tiles');
  const filteredLocations = useMemo(() => {
    const query = normalizeName(searchQuery);
    if (!query) {
      return locations;
    }
    return locations.filter((location) => {
      const itemNames = [
        ...ingredients
          .filter(
            (ingredient) =>
              normalizeName(ingredient.location) === location.normalizedName
          )
          .map((ingredient) => ingredient.name),
        ...tools
          .filter(
            (tool) => normalizeName(tool.location) === location.normalizedName
          )
          .map((tool) => tool.name),
      ];
      return [
        presetText(location.name),
        presetText(location.room),
        ...itemNames,
      ].some((value) => normalizeName(value).includes(query));
    });
  }, [ingredients, locations, presetText, searchQuery, tools]);
  const roomGroups = useMemo(
    () =>
      [...new Set(filteredLocations.map((location) => location.room))]
        .sort((left, right) => compare(presetText(left), presetText(right)))
        .map((roomName) => ({
          room: roomName,
          locations: filteredLocations.filter(
            (location) => location.room === roomName
          ),
        })),
    [compare, filteredLocations, presetText]
  );

  function openEditor(location?: KitchenLocation) {
    const usesPresetRoom = location
      ? presetRooms.includes(location.room)
      : true;
    setEditing(location);
    setName(location ? presetText(location.name) : '');
    setRoom(usesPresetRoom ? (location?.room ?? defaultRoom) : customRoomValue);
    setCustomRoom(usesPresetRoom ? '' : presetText(location?.room ?? ''));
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
          name: presetValueForText('location', name, presetText, editing?.name),
          room:
            room === customRoomValue
              ? presetValueForText(
                  'room',
                  customRoom,
                  presetText,
                  editing?.room
                )
              : room,
        },
        editing?.id
      );
      dialog.current?.close();
    } catch (caught) {
      setError(errorMessage(caught, t('inventory.locations.saveError')));
    } finally {
      setSaving(false);
    }
  }

  async function remove(location: KitchenLocation) {
    if (
      !window.confirm(
        t('inventory.locations.confirmDelete', {
          name: isolate(presetText(location.name)),
        })
      )
    ) {
      return;
    }
    setActionError('');
    try {
      await onDelete(location.id);
    } catch (caught) {
      setActionError(
        errorMessage(caught, t('inventory.locations.deleteError'))
      );
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={t('inventory.locations.eyebrow')}
        title={t('inventory.locations.title')}
        description={t('inventory.locations.description')}
        navigationPath="/locations"
        action={
          <button
            aria-label={t('inventory.locations.add')}
            className="btn btn-sm btn-primary-neutral wm-mobile-icon-action"
            type="button"
            onClick={() => openEditor()}
          >
            <Plus aria-hidden="true" size={18} />
            <span className="wm-mobile-action-label">
              {t('inventory.locations.add')}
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
              aria-label={t('inventory.locations.search')}
              type="search"
              value={searchQuery}
              placeholder={t('inventory.locations.searchPlaceholder')}
              onChange={(event) => setSearchQuery(event.currentTarget.value)}
            />
          </label>
        }
      >
        <div
          aria-label={t('inventory.locations.viewOptions')}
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
        </div>
      </FilterPanel>

      {actionError ? (
        <p className={styles.error} role="alert">
          {actionError}
        </p>
      ) : null}

      {roomGroups.length > 0 ? (
        <div className={styles.roomGroups}>
          {roomGroups.map((group) => (
            <section
              aria-labelledby={`room-${normalizeName(group.room).replace(
                /\s+/g,
                '-'
              )}`}
              className={styles.roomGroup}
              key={group.room}
            >
              <div className={styles.groupHeading}>
                <h2
                  {...userTextProps(group.room)}
                  id={`room-${normalizeName(group.room).replace(/\s+/g, '-')}`}
                >
                  {presetText(group.room)}
                </h2>
                <span className="wm-badge">{group.locations.length}</span>
              </div>
              <div
                className={`${styles.locationGrid} ${
                  viewMode === 'list' ? styles.locationList : ''
                }`}
              >
                {group.locations.map((location) => {
                  const locationIngredients = ingredients.filter(
                    (ingredient) =>
                      normalizeName(ingredient.location) ===
                      location.normalizedName
                  );
                  const locationTools = tools.filter(
                    (tool) =>
                      normalizeName(tool.location) === location.normalizedName
                  );
                  return (
                    <article
                      className={`${styles.locationCard} wm-card`}
                      key={location.id}
                    >
                      <div className={styles.cardHeading}>
                        <div>
                          <h3>
                            <Link
                              className={styles.locationLink}
                              to={`/locations/${encodeURIComponent(location.id)}`}
                            >
                              <PresetText value={location.name} />
                            </Link>
                          </h3>
                          <p>
                            {t('inventory.locations.itemCount', {
                              count:
                                locationIngredients.length +
                                locationTools.length,
                            })}
                          </p>
                        </div>
                        <div className={styles.actions}>
                          <button
                            aria-label={t('inventory.locations.edit', {
                              name: presetText(location.name),
                            })}
                            className="btn btn-sm btn-secondary-neutral"
                            type="button"
                            onClick={() => openEditor(location)}
                          >
                            <Pencil aria-hidden="true" size={16} />
                          </button>
                          <button
                            aria-label={t('inventory.locations.delete', {
                              name: presetText(location.name),
                            })}
                            className="btn btn-sm btn-secondary-neutral"
                            type="button"
                            onClick={() => void remove(location)}
                          >
                            <Trash2 aria-hidden="true" size={16} />
                          </button>
                        </div>
                      </div>
                      <div className={styles.itemColumns}>
                        <div>
                          <h4>
                            {t('inventory.locations.ingredients', {
                              count: locationIngredients.length,
                            })}
                          </h4>
                          {locationIngredients.length > 0 ? (
                            <ul>
                              {locationIngredients.map((ingredient) => (
                                <li key={ingredient.id}>
                                  <Link
                                    dir="auto"
                                    translate="no"
                                    to={`/ingredients/${encodeURIComponent(
                                      ingredient.id
                                    )}`}
                                  >
                                    {ingredient.name}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p>{t('inventory.locations.none')}</p>
                          )}
                        </div>
                        <div>
                          <h4>
                            {t('inventory.locations.tools', {
                              count: locationTools.length,
                            })}
                          </h4>
                          {locationTools.length > 0 ? (
                            <ul>
                              {locationTools.map((tool) => (
                                <li key={tool.id}>
                                  <Link
                                    dir="auto"
                                    translate="no"
                                    to={`/tools/${encodeURIComponent(tool.id)}`}
                                  >
                                    {tool.name}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p>{t('inventory.locations.none')}</p>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="wm-empty-state">
          <MapPin aria-hidden="true" size={28} />
          <h2>
            {locations.length > 0
              ? t('inventory.locations.noMatches')
              : t('inventory.locations.empty')}
          </h2>
          <p>
            {locations.length > 0
              ? t('inventory.locations.noMatchesHelp')
              : t('inventory.locations.emptyHelp')}
          </p>
        </div>
      )}

      <dialog
        aria-labelledby="location-editor-title"
        className={styles.dialog}
        ref={dialog}
        onClose={() => {
          setEditing(undefined);
          setError('');
        }}
      >
        <form onSubmit={submit}>
          <div>
            <h2 id="location-editor-title">
              {editing
                ? t('inventory.locations.editTitle')
                : t('inventory.locations.addTitle')}
            </h2>
            <p>{t('inventory.locations.dialogDescription')}</p>
          </div>
          <label>
            {t('inventory.locations.name')}
            <input
              dir="auto"
              autoFocus
              required
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
              placeholder={t('inventory.locations.namePlaceholder')}
            />
          </label>
          <label>
            {t('inventory.locations.room')}
            <select
              value={room}
              onChange={(event) => setRoom(event.currentTarget.value)}
            >
              {presetRooms.map((presetRoom) => (
                <option key={presetRoom} value={presetRoom}>
                  {presetText(presetRoom)}
                </option>
              ))}
              <option value={customRoomValue}>
                {t('inventory.locations.addCustomRoom')}
              </option>
            </select>
          </label>
          {room === customRoomValue ? (
            <label>
              {t('inventory.locations.customRoom')}
              <input
                dir="auto"
                required
                value={customRoom}
                onChange={(event) => setCustomRoom(event.currentTarget.value)}
                placeholder={t('inventory.locations.customRoomPlaceholder')}
              />
            </label>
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
                : t('inventory.locations.save')}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
