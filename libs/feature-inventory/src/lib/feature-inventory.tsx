import { CookingTool, Ingredient } from '@inventory/domain';
import { PageHeader } from '@inventory/ui';
import { Plus, Search } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import styles from './feature-inventory.module.css';

interface IngredientInventoryProps {
  ingredients: Ingredient[];
  onAdd: (name: string, category: string) => Promise<void>;
  onToggle: (id: string, present: boolean) => Promise<void>;
}

interface ToolInventoryProps {
  tools: CookingTool[];
  onAdd: (name: string, category: string) => Promise<void>;
  onToggle: (id: string, owned: boolean) => Promise<void>;
}

interface CatalogItem {
  id: string;
  name: string;
  category: string;
  selected: boolean;
  source: 'starter' | 'custom';
}

interface CatalogPageProps {
  noun: 'ingredient' | 'tool';
  title: string;
  description: string;
  items: CatalogItem[];
  onAdd: (name: string, category: string) => Promise<void>;
  onToggle: (id: string, selected: boolean) => Promise<void>;
}

function CatalogPage({
  noun,
  title,
  description,
  items,
  onAdd,
  onToggle,
}: CatalogPageProps) {
  const [query, setQuery] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingSelections, setPendingSelections] = useState<
    Record<string, boolean>
  >({});
  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return normalizedQuery
      ? items.filter(
          (item) =>
            item.name.toLocaleLowerCase().includes(normalizedQuery) ||
            item.category.toLocaleLowerCase().includes(normalizedQuery)
        )
      : items;
  }, [items, query]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onAdd(name, category);
      setName('');
      setCategory('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `Unable to add ${noun}.`);
    } finally {
      setSaving(false);
    }

    async function toggle(id: string, selected: boolean) {
      setError('');
      setPendingSelections((current) => ({ ...current, [id]: selected }));
      try {
        await onToggle(id, selected);
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : `Unable to update ${noun} inventory.`
        );
      } finally {
        setPendingSelections((current) => {
          const next = { ...current };
          delete next[id];
          return next;
        });
      }
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Kitchen inventory"
        title={title}
        description={description}
      />

      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Search aria-hidden="true" size={18} />
          <span className="sr-only">Search {title.toLocaleLowerCase()}</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${title.toLocaleLowerCase()}`}
          />
        </label>
        <span className="wm-badge">
          {
            items.filter(
              (item) => pendingSelections[item.id] ?? item.selected
            ).length
          }{' '}
          of {items.length}{' '}
          {noun === 'ingredient' ? 'available' : 'owned'}
        </span>
      </div>

      <form className={`${styles.addForm} wm-card`} onSubmit={submit}>
        <div>
          <h2>Add a custom {noun}</h2>
          <p>Custom items stay on this device with the rest of your inventory.</p>
        </div>
        <label>
          Name
          <input
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={noun === 'ingredient' ? 'e.g. Gochujang' : 'e.g. Wok'}
          />
        </label>
        <label>
          Category
          <input
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="Other"
          />
        </label>
        <button className="wm-button" type="submit" disabled={saving}>
          <Plus aria-hidden="true" size={18} />
          {saving ? 'Adding...' : `Add ${noun}`}
        </button>
        {error ? <p className={styles.error}>{error}</p> : null}
      </form>

      <div className={styles.catalog}>
        {filteredItems.map((item) => (
          <label className={`${styles.item} wm-card`} key={item.id}>
            <input
              type="checkbox"
              checked={pendingSelections[item.id] ?? item.selected}
              onChange={(event) =>
                void toggle(item.id, event.currentTarget.checked)
              }
            />
            <span>
              <strong>{item.name}</strong>
              <small>
                {item.category}
                {item.source === 'custom' ? ' · custom' : ''}
              </small>
            </span>
          </label>
        ))}
      </div>

      {filteredItems.length === 0 ? (
        <div className="wm-empty-state">
          <h2>No matching {title.toLocaleLowerCase()}</h2>
          <p>Try another search or add the item above.</p>
        </div>
      ) : null}
    </>
  );
}

export function IngredientInventory({
  ingredients,
  onAdd,
  onToggle,
}: IngredientInventoryProps) {
  return (
    <CatalogPage
      noun="ingredient"
      title="Ingredients"
      description="Mark the ingredients currently available in your kitchen."
      items={ingredients.map((ingredient) => ({
        ...ingredient,
        selected: ingredient.present,
      }))}
      onAdd={onAdd}
      onToggle={onToggle}
    />
  );
}

export function ToolInventory({ tools, onAdd, onToggle }: ToolInventoryProps) {
  return (
    <CatalogPage
      noun="tool"
      title="Cooking tools"
      description="Track the cookware, utensils, and appliances your recipes can rely on."
      items={tools.map((tool) => ({ ...tool, selected: tool.owned }))}
      onAdd={onAdd}
      onToggle={onToggle}
    />
  );
}
