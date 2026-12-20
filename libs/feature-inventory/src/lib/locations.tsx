import {
  CookingTool,
  Ingredient,
  KitchenLocation,
  KitchenLocationDraft,
  normalizeName,
} from '@inventory/domain';
import { PageHeader } from '@inventory/ui';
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
import { Link } from 'react-router-dom';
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
  onSave: (
    draft: KitchenLocationDraft,
    existingId?: string
  ) => Promise<void>;
  /**
   * Called with a location's id when the user confirms deleting it. A
   * rejection's message is shown above the locations.
   */
  onDelete: (id: string) => Promise<void>;
}

const presetRooms = [
  'Kitchen',
  'Dining room',
  'Garage',
  'Basement',
  'Utility room',
  'Other',
];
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
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<KitchenLocation>();
  const [name, setName] = useState('');
  const [room, setRoom] = useState('Kitchen');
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
      return [location.name, location.room, ...itemNames].some((value) =>
        normalizeName(value).includes(query)
      );
    });
  }, [ingredients, locations, searchQuery, tools]);
  const roomGroups = useMemo(
    () =>
      [...new Set(filteredLocations.map((location) => location.room))]
        .sort((left, right) => left.localeCompare(right))
        .map((roomName) => ({
          room: roomName,
          locations: filteredLocations.filter(
            (location) => location.room === roomName
          ),
        })),
    [filteredLocations]
  );

  function openEditor(location?: KitchenLocation) {
    const usesPresetRoom = location
      ? presetRooms.includes(location.room)
      : true;
    setEditing(location);
    setName(location?.name ?? '');
    setRoom(usesPresetRoom ? location?.room ?? 'Kitchen' : customRoomValue);
    setCustomRoom(usesPresetRoom ? '' : location?.room ?? '');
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
          room: room === customRoomValue ? customRoom : room,
        },
        editing?.id
      );
      dialog.current?.close();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Unable to save location.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function remove(location: KitchenLocation) {
    if (!window.confirm(`Delete "${location.name}"?`)) {
      return;
    }
    setActionError('');
    try {
      await onDelete(location.id);
    } catch (caught) {
      setActionError(
        caught instanceof Error ? caught.message : 'Unable to delete location.'
      );
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Kitchen organization"
        title="Locations"
        description={
          'Manage storage locations, classify their rooms, and see what is stored in each one.'
        }
        navigationPath="/locations"
        action={
          <button
            aria-label="Add location"
            className="btn btn-sm btn-primary-neutral wm-mobile-icon-action"
            type="button"
            onClick={() => openEditor()}
          >
            <Plus aria-hidden="true" size={18} />
            <span className="wm-mobile-action-label">Add location</span>
          </button>
        }
      />

      <FilterPanel
        search={
          <label className={styles.search}>
            <Search aria-hidden="true" size={18} />
            <input
              aria-label="Search locations"
              type="search"
              value={searchQuery}
              placeholder="Search locations, rooms, or stored items"
              onChange={(event) => setSearchQuery(event.currentTarget.value)}
            />
          </label>
        }
      >
        <div
          aria-label="Location view options"
          className={styles.viewOptions}
          role="group"
        >
          <button
            aria-label="Grid view"
            aria-pressed={viewMode === 'tiles'}
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            onClick={() => setViewMode('tiles')}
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
                  id={`room-${normalizeName(group.room).replace(/\s+/g, '-')}`}
                >
                  {group.room}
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
                    <article className={`${styles.locationCard} wm-card`} key={location.id}>
                      <div className={styles.cardHeading}>
                        <div>
                          <h3>
                            <Link
                              className={styles.locationLink}
                              to={`/locations/${encodeURIComponent(location.id)}`}
                            >
                              {location.name}
                            </Link>
                          </h3>
                          <p>
                            {locationIngredients.length + locationTools.length}{' '}
                            {locationIngredients.length + locationTools.length === 1
                              ? 'item'
                              : 'items'}
                          </p>
                        </div>
                        <div className={styles.actions}>
                          <button
                            aria-label={`Edit ${location.name}`}
                            className="btn btn-sm btn-secondary-neutral"
                            type="button"
                            onClick={() => openEditor(location)}
                          >
                            <Pencil aria-hidden="true" size={16} />
                          </button>
                          <button
                            aria-label={`Delete ${location.name}`}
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
                          <h4>Ingredients ({locationIngredients.length})</h4>
                          {locationIngredients.length > 0 ? (
                            <ul>
                              {locationIngredients.map((ingredient) => (
                                <li key={ingredient.id}>
                                  <Link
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
                            <p>None</p>
                          )}
                        </div>
                        <div>
                          <h4>Tools ({locationTools.length})</h4>
                          {locationTools.length > 0 ? (
                            <ul>
                              {locationTools.map((tool) => (
                                <li key={tool.id}>
                                  <Link
                                    to={`/tools/${encodeURIComponent(tool.id)}`}
                                  >
                                    {tool.name}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p>None</p>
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
          <h2>{locations.length > 0 ? 'No matching locations' : 'No locations yet'}</h2>
          <p>
            {locations.length > 0
              ? 'Try a different location, room, ingredient, or tool.'
              : 'Add a location to start organizing your kitchen inventory.'}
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
              {editing ? 'Edit location' : 'Add location'}
            </h2>
            <p>Name the storage location and identify which room contains it.</p>
          </div>
          <label>
            Location name
            <input
              autoFocus
              required
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
              placeholder="e.g. Baking cabinet"
            />
          </label>
          <label>
            Room
            <select
              value={room}
              onChange={(event) => setRoom(event.currentTarget.value)}
            >
              {presetRooms.map((presetRoom) => (
                <option key={presetRoom} value={presetRoom}>
                  {presetRoom}
                </option>
              ))}
              <option value={customRoomValue}>Add a custom room...</option>
            </select>
          </label>
          {room === customRoomValue ? (
            <label>
              Custom room
              <input
                required
                value={customRoom}
                onChange={(event) => setCustomRoom(event.currentTarget.value)}
                placeholder="e.g. Mudroom"
              />
            </label>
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
              {saving ? 'Saving...' : 'Save location'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
