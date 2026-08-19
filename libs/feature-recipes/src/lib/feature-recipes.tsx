import {
  CookingTool,
  Ingredient,
  Recipe,
  RecipeDraft,
  evaluateRecipe,
} from '@inventory/domain';
import { PageHeader } from '@inventory/ui';
import {
  BookOpen,
  CheckCircle2,
  ChefHat,
  Pencil,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import styles from './feature-recipes.module.css';

interface RecipeFeatureProps {
  ingredients: Ingredient[];
  tools: CookingTool[];
  recipes: Recipe[];
}

interface RecipesPageProps extends RecipeFeatureProps {
  onSave: (draft: RecipeDraft, existingId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

function namesForIds(
  ids: string[],
  items: Array<{ id: string; name: string }>
): string[] {
  const lookup = new Map(items.map((item) => [item.id, item.name]));
  return ids.map((id) => lookup.get(id) ?? 'Deleted item');
}

export function DiscoverPage({
  ingredients,
  tools,
  recipes,
}: RecipeFeatureProps) {
  const matches = useMemo(
    () =>
      recipes.map((recipe) => ({
        recipe,
        match: evaluateRecipe(recipe, ingredients, tools),
      })),
    [ingredients, recipes, tools]
  );
  const cookable = matches.filter(({ match }) => match.cookable);
  const blocked = matches.filter(({ match }) => !match.cookable);

  return (
    <>
      <PageHeader
        eyebrow="Ready when you are"
        title="What can I cook?"
        description="Recipes appear ready only when every required ingredient is available and every required tool is owned."
      />

      <section className={styles.stats} aria-label="Inventory summary">
        <article className="wm-stat-card">
          <strong>{cookable.length}</strong>
          <span>ready to cook</span>
        </article>
        <article className="wm-stat-card">
          <strong>{ingredients.filter(({ present }) => present).length}</strong>
          <span>ingredients available</span>
        </article>
        <article className="wm-stat-card">
          <strong>{tools.filter(({ owned }) => owned).length}</strong>
          <span>tools owned</span>
        </article>
        <article className="wm-stat-card">
          <strong>{recipes.length}</strong>
          <span>saved recipes</span>
        </article>
      </section>

      <section>
        <div className={styles.sectionHeading}>
          <div>
            <h2>Ready to cook</h2>
            <p>Every required item is in your inventory.</p>
          </div>
          <span className="wm-badge">{cookable.length}</span>
        </div>
        {cookable.length ? (
          <div className={styles.recipeGrid}>
            {cookable.map(({ recipe }) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                ingredients={ingredients}
                tools={tools}
                ready
              />
            ))}
          </div>
        ) : (
          <div className="wm-empty-state">
            <ChefHat aria-hidden="true" size={32} />
            <h3>No recipes are ready yet</h3>
            <p>
              Add a recipe, then mark all its required ingredients and tools in
              your inventory.
            </p>
          </div>
        )}
      </section>

      {blocked.length ? (
        <section className={styles.blockedSection}>
          <div className={styles.sectionHeading}>
            <div>
              <h2>Missing something</h2>
              <p>These recipes show the exact blockers.</p>
            </div>
            <span className="wm-badge">{blocked.length}</span>
          </div>
          <div className={styles.recipeGrid}>
            {blocked.map(({ recipe, match }) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                ingredients={ingredients}
                tools={tools}
                missingIngredients={namesForIds(
                  match.missingIngredientIds,
                  ingredients
                )}
                missingTools={namesForIds(match.missingToolIds, tools)}
              />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}

interface RecipeCardProps {
  recipe: Recipe;
  ingredients: Ingredient[];
  tools: CookingTool[];
  ready?: boolean;
  missingIngredients?: string[];
  missingTools?: string[];
}

function RecipeCard({
  recipe,
  ingredients,
  tools,
  ready = false,
  missingIngredients = [],
  missingTools = [],
}: RecipeCardProps) {
  return (
    <article className={`${styles.recipeCard} wm-card`}>
      <div className={styles.recipeStatus}>
        {ready ? (
          <>
            <CheckCircle2 aria-hidden="true" size={18} />
            Ready
          </>
        ) : (
          <>
            <XCircle aria-hidden="true" size={18} />
            Blocked
          </>
        )}
      </div>
      <h3>{recipe.title}</h3>
      {recipe.description ? <p>{recipe.description}</p> : null}
      <dl>
        <div>
          <dt>Ingredients</dt>
          <dd>{namesForIds(recipe.requiredIngredientIds, ingredients).join(', ') || 'None'}</dd>
        </div>
        <div>
          <dt>Tools</dt>
          <dd>{namesForIds(recipe.requiredToolIds, tools).join(', ') || 'None'}</dd>
        </div>
      </dl>
      {!ready ? (
        <div className={styles.missing}>
          {missingIngredients.length ? (
            <p>
              <strong>Missing ingredients:</strong>{' '}
              {missingIngredients.join(', ')}
            </p>
          ) : null}
          {missingTools.length ? (
            <p>
              <strong>Missing tools:</strong> {missingTools.join(', ')}
            </p>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

const emptyDraft: RecipeDraft = {
  title: '',
  description: '',
  instructions: [''],
  requiredIngredientIds: [],
  optionalIngredientIds: [],
  requiredToolIds: [],
  tags: [],
};

export function RecipesPage({
  ingredients,
  tools,
  recipes,
  onSave,
  onDelete,
}: RecipesPageProps) {
  const [editingId, setEditingId] = useState<string>();
  const [draft, setDraft] = useState<RecipeDraft>(emptyDraft);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function edit(recipe?: Recipe) {
    setEditingId(recipe?.id);
    setDraft(
      recipe
        ? {
            title: recipe.title,
            description: recipe.description,
            instructions: [...recipe.instructions],
            requiredIngredientIds: [...recipe.requiredIngredientIds],
            optionalIngredientIds: [...recipe.optionalIngredientIds],
            requiredToolIds: [...recipe.requiredToolIds],
            tags: [...recipe.tags],
          }
        : emptyDraft
    );
    setError('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSave(draft, editingId);
      setEditingId(undefined);
      setDraft(emptyDraft);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save recipe.');
    } finally {
      setSaving(false);
    }
  }

  function toggleId(
    field:
      | 'requiredIngredientIds'
      | 'optionalIngredientIds'
      | 'requiredToolIds',
    id: string,
    checked: boolean
  ) {
    setDraft((current) => ({
      ...current,
      [field]: checked
        ? [...current[field], id]
        : current[field].filter((value) => value !== id),
      ...(field === 'requiredIngredientIds' && checked
        ? {
            optionalIngredientIds: current.optionalIngredientIds.filter(
              (value) => value !== id
            ),
          }
        : {}),
      ...(field === 'optionalIngredientIds' && checked
        ? {
            requiredIngredientIds: current.requiredIngredientIds.filter(
              (value) => value !== id
            ),
          }
        : {}),
    }));
  }

  return (
    <>
      <PageHeader
        eyebrow="Your cookbook"
        title="Recipes"
        description="Author recipes using the ingredients and tools in your inventory."
        action={
          <button className="wm-button" type="button" onClick={() => edit()}>
            <Plus aria-hidden="true" size={18} />
            New recipe
          </button>
        }
      />

      <form className={`${styles.editor} wm-card`} onSubmit={submit}>
        <div className={styles.editorHeading}>
          <div>
            <h2>{editingId ? 'Edit recipe' : 'Add a recipe'}</h2>
            <p>Required items determine whether this recipe is cookable.</p>
          </div>
          <BookOpen aria-hidden="true" size={24} />
        </div>
        <div className={styles.formGrid}>
          <label>
            Recipe title
            <input
              required
              value={draft.title}
              onChange={(event) => {
                const title = event.currentTarget.value;
                setDraft((current) => ({
                  ...current,
                  title,
                }));
              }}
              placeholder="e.g. Garlic fried rice"
            />
          </label>
          <label>
            Tags
            <input
              value={draft.tags.join(', ')}
              onChange={(event) => {
                const tags = event.currentTarget.value.split(',');
                setDraft((current) => ({
                  ...current,
                  tags,
                }));
              }}
              placeholder="quick, dinner"
            />
          </label>
        </div>
        <label>
          Description
          <textarea
            value={draft.description}
            onChange={(event) => {
              const description = event.currentTarget.value;
              setDraft((current) => ({
                ...current,
                description,
              }));
            }}
            placeholder="What makes this recipe useful?"
            rows={2}
          />
        </label>
        <label>
          Instructions
          <textarea
            required
            value={draft.instructions.join('\n')}
            onChange={(event) => {
              const instructions = event.currentTarget.value.split('\n');
              setDraft((current) => ({
                ...current,
                instructions,
              }));
            }}
            placeholder={'One step per line\nPrepare ingredients\nCook and serve'}
            rows={5}
          />
        </label>

        <div className={styles.requirements}>
          <RequirementPicker
            title="Required ingredients"
            items={ingredients}
            selected={draft.requiredIngredientIds}
            onToggle={(id, checked) =>
              toggleId('requiredIngredientIds', id, checked)
            }
          />
          <RequirementPicker
            title="Optional ingredients"
            items={ingredients}
            selected={draft.optionalIngredientIds}
            onToggle={(id, checked) =>
              toggleId('optionalIngredientIds', id, checked)
            }
          />
          <RequirementPicker
            title="Required tools"
            items={tools}
            selected={draft.requiredToolIds}
            onToggle={(id, checked) => toggleId('requiredToolIds', id, checked)}
          />
        </div>

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.actions}>
          <button className="wm-button" type="submit" disabled={saving}>
            {saving ? 'Saving...' : editingId ? 'Update recipe' : 'Save recipe'}
          </button>
          {editingId ? (
            <button
              className="wm-button wm-button--ghost"
              type="button"
              onClick={() => edit()}
            >
              Cancel
            </button>
          ) : null}
        </div>
      </form>

      <div className={styles.recipeList}>
        {recipes.map((recipe) => (
          <article className="wm-card" key={recipe.id}>
            <div>
              <h3>{recipe.title}</h3>
              <p>
                {recipe.requiredIngredientIds.length} required ingredients ·{' '}
                {recipe.requiredToolIds.length} required tools
              </p>
            </div>
            <div className={styles.listActions}>
              <button
                className="wm-button wm-button--ghost"
                type="button"
                onClick={() => edit(recipe)}
              >
                <Pencil aria-hidden="true" size={16} /> Edit
              </button>
              <button
                className="wm-button wm-button--ghost"
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete "${recipe.title}"?`)) {
                    void onDelete(recipe.id);
                  }
                }}
              >
                <Trash2 aria-hidden="true" size={16} /> Delete
              </button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

interface RequirementPickerProps {
  title: string;
  items: Array<{ id: string; name: string }>;
  selected: string[];
  onToggle: (id: string, checked: boolean) => void;
}

function RequirementPicker({
  title,
  items,
  selected,
  onToggle,
}: RequirementPickerProps) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className={styles.picker}>
        {items.map((item) => (
          <label key={item.id}>
            <input
              type="checkbox"
              checked={selected.includes(item.id)}
              onChange={(event) => onToggle(item.id, event.currentTarget.checked)}
            />
            {item.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
