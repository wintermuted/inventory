import {
  CookingTool,
  Ingredient,
  Leftover,
  Recipe,
  RecipeDraft,
  estimatedRecipeCost,
  evaluateRecipe,
  ingredientQuantityStatus,
  normalizeName,
  scaleRecipeIngredient,
} from '@inventory/domain';
import {
  Breadcrumbs,
  PageHeader,
  PreviewImage,
  RecipePreviewImage,
} from '@inventory/ui';
import {
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  ChefHat,
  Heart,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { FormEvent, KeyboardEvent, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styles from './feature-recipes.module.css';

interface RecipeFeatureProps {
  ingredients: Ingredient[];
  leftovers: Leftover[];
  tools: CookingTool[];
  recipes: Recipe[];
}

interface RecipesPageProps {
  recipes: Recipe[];
  ingredients: Ingredient[];
  tools: CookingTool[];
  onDelete: (id: string) => Promise<void>;
}

interface RecipeEditorPageProps {
  ingredients: Ingredient[];
  tools: CookingTool[];
  recipe?: Recipe;
  onSave: (draft: RecipeDraft, existingId?: string) => Promise<void>;
}

function namesForIds(
  ids: string[],
  items: Array<{ id: string; name: string }>
): string[] {
  const lookup = new Map(items.map((item) => [item.id, item.name]));
  return ids.map((id) => lookup.get(id) ?? 'Deleted item');
}

const presetRecipeCategories = [
  'Breakfast',
  'Lunch',
  'Dinner',
  'Snack',
  'Dessert',
  'Side dish',
  'Beverage',
  'Other',
];
const customCategoryValue = '__custom-category__';
const currencyFormatter = new Intl.NumberFormat(undefined, {
  style: 'currency',
  currency: 'USD',
});

function recipeCost(
  recipe: Pick<Recipe, 'estimatedCostPerServing' | 'servings'>,
  servings = recipe.servings
) {
  return currencyFormatter.format(estimatedRecipeCost(recipe, servings));
}

function ingredientDescriptions(
  ids: string[],
  ingredients: Ingredient[],
  recipe: Recipe
): string[] {
  const ingredientNames = new Map(
    ingredients.map((ingredient) => [ingredient.id, ingredient.name])
  );
  const quantities = new Map(
    recipe.ingredientQuantities.map((amount) => [
      amount.ingredientId,
      amount,
    ])
  );
  return ids.map((id) => {
    const amount = quantities.get(id);
    const name = ingredientNames.get(id) ?? 'Deleted item';
    return amount ? `${amount.quantity} ${amount.unit} ${name}` : name;
  });
}

export function DiscoverPage({
  ingredients,
  leftovers,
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
        <article className="wm-stat-card">
          <strong>{leftovers.length}</strong>
          <span>leftovers stored</span>
        </article>
      </section>

      <section className={styles.leftoversSection} aria-labelledby="discover-leftovers">
        <div className={styles.sectionHeading}>
          <div>
            <h2 id="discover-leftovers">Leftovers</h2>
            <p>Prepared dishes ready for another meal.</p>
          </div>
          <span className="wm-badge">{leftovers.length}</span>
        </div>
        {leftovers.length ? (
          <div className={styles.leftoverGrid}>
            {leftovers.map((leftover) => (
              <article className={`${styles.leftoverCard} wm-card`} key={leftover.id}>
                <PreviewImage
                  className={styles.cookbookImage}
                  imageUrl={leftover.imageUrl}
                  name={leftover.name}
                />
                <h3>
                  <Link to={`/leftovers/${encodeURIComponent(leftover.id)}`}>
                    {leftover.name}
                  </Link>
                </h3>
                <p>
                  {leftover.quantity} {leftover.unit} in the {leftover.storage}
                </p>
              </article>
            ))}
          </div>
        ) : (
          <div className="wm-empty-state">
            <h3>No leftovers stored</h3>
            <p>Prepared dishes saved in the fridge or freezer will appear here.</p>
          </div>
        )}
      </section>

      <section className={styles.recipesSection}>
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
      <RecipePreviewImage
        className={styles.cookbookImage}
        recipe={recipe}
      />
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
          <dt>Category</dt>
          <dd>{recipe.category}</dd>
        </div>
        <div>
          <dt>Serves</dt>
          <dd>
            {recipe.servings} {recipe.servings === 1 ? 'person' : 'people'}
          </dd>
        </div>
        <div>
          <dt>Cook time</dt>
          <dd>{recipe.cookTimeMinutes} min</dd>
        </div>
        <div>
          <dt>Estimated cost</dt>
          <dd>{recipeCost(recipe)}</dd>
        </div>
        {!ready ? (
          <>
            <div>
              <dt>Ingredients</dt>
              <dd>
                {ingredientDescriptions(
                  recipe.requiredIngredientIds,
                  ingredients,
                  recipe
                ).join(', ') || 'None'}
              </dd>
            </div>
            <div>
              <dt>Tools</dt>
              <dd>
                {namesForIds(recipe.requiredToolIds, tools).join(', ') || 'None'}
              </dd>
            </div>
          </>
        ) : null}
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

interface RecipeDetailPageProps {
  recipe?: Recipe;
  ingredients: Ingredient[];
  tools: CookingTool[];
  onToggleFavorite?: (id: string, favorite: boolean) => Promise<void>;
}

export function RecipeDetailPage({
  recipe,
  ingredients,
  tools,
  onToggleFavorite,
}: RecipeDetailPageProps) {
  const [requestedServings, setRequestedServings] = useState(
    recipe?.servings ?? 1
  );

  useEffect(() => {
    setRequestedServings(recipe?.servings ?? 1);
  }, [recipe]);

  if (!recipe) {
    return (
      <>
        <Breadcrumbs
          items={[{ label: 'Recipes', to: '/recipes' }, { label: 'Not found' }]}
        />
        <div className="wm-empty-state">
          <BookOpen aria-hidden="true" size={32} />
          <h1>Recipe not found</h1>
          <p>This recipe may have been deleted.</p>
          <Link className="btn btn-sm btn-primary-neutral" to="/recipes">
            Back to recipes
          </Link>
        </div>
      </>
    );
  }

  const match = evaluateRecipe(recipe, ingredients, tools);
  const ingredientLookup = new Map(
    ingredients.map((ingredient) => [ingredient.id, ingredient])
  );
  const ingredientQuantityLookup = new Map(
    recipe.ingredientQuantities.map((amount) => [amount.ingredientId, amount])
  );
  const recipeIngredients = [
    ...recipe.requiredIngredientIds.map((ingredientId) => ({
      ingredientId,
      optional: false,
    })),
    ...recipe.optionalIngredientIds.map((ingredientId) => ({
      ingredientId,
      optional: true,
    })),
  ];
  const toolLookup = new Map(tools.map((tool) => [tool.id, tool]));

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Recipes', to: '/recipes' },
          { label: recipe.title },
        ]}
      />
      <PageHeader
        eyebrow={match.cookable ? 'Ready to cook' : 'Recipe'}
        title={recipe.title}
        description={
          recipe.description || 'Follow the steps below to prepare this recipe.'
        }
        action={
          <div className={styles.recipeHeaderActions}>
            <Link
              className="btn btn-sm btn-secondary-neutral"
              to={`/meal-plan?recipe=${encodeURIComponent(recipe.id)}`}
            >
              <CalendarPlus aria-hidden="true" size={16} />
              Add to meal plan
            </Link>
            <button
              aria-pressed={recipe.favorite}
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() =>
                void onToggleFavorite?.(recipe.id, !recipe.favorite)
              }
            >
              <Heart
                aria-hidden="true"
                fill={recipe.favorite ? 'currentColor' : 'none'}
                size={16}
              />
              {recipe.favorite ? 'Favorited' : 'Favorite'}
            </button>
            <Link
              className="btn btn-sm btn-primary-neutral"
              to={`/recipes/${encodeURIComponent(recipe.id)}/edit`}
            >
              <Pencil aria-hidden="true" size={16} />
              Edit recipe
            </Link>
            <span
              className={`${styles.recipeStatusBadge} ${
                match.cookable ? styles.recipeReady : styles.recipeBlocked
              }`}
              role="status"
            >
              {match.cookable ? (
                <CheckCircle2 aria-hidden="true" size={16} />
              ) : (
                <XCircle aria-hidden="true" size={16} />
              )}
              {match.cookable ? 'Ready to cook' : 'Not ready to cook'}
            </span>
          </div>
        }
      />
      <div className={styles.recipeHero}>
        <RecipePreviewImage
          className={styles.recipeHeroImage}
          recipe={recipe}
          variant="detail"
        />
        <section className={`${styles.recipeMetadata} wm-card`}>
          <h2>Recipe details</h2>
          <dl>
            <div>
              <dt>Category</dt>
              <dd>{recipe.category}</dd>
            </div>
            <div>
              <dt>Serves</dt>
              <dd>
                <label className={styles.servingControl}>
                  <span className="sr-only">Servings to make</span>
                  <input
                    aria-label="Servings to make"
                    min="1"
                    step="1"
                    type="number"
                    value={requestedServings}
                    onChange={(event) =>
                      setRequestedServings(
                        Math.max(1, Number(event.currentTarget.value))
                      )
                    }
                  />
                  {requestedServings === 1 ? 'person' : 'people'}
                </label>
              </dd>
            </div>
            <div>
              <dt>Cook time</dt>
              <dd>{recipe.cookTimeMinutes} min</dd>
            </div>
            <div>
              <dt>Estimated cost</dt>
              <dd>
                {recipeCost(recipe, requestedServings)} ({currencyFormatter.format(
                  recipe.estimatedCostPerServing
                )} per serving)
              </dd>
            </div>
            <div>
              <dt>Tags</dt>
              <dd>{recipe.tags.join(', ') || 'None'}</dd>
            </div>
          </dl>
        </section>
      </div>
      <div className={styles.recipeDetail}>
        <div className={styles.requirementsColumn}>
          <section
            aria-labelledby="recipe-ingredients"
            className={styles.requirementSection}
          >
            <h2 id="recipe-ingredients">Ingredients</h2>
            <ul className={styles.requirementList}>
              {recipeIngredients.map(({ ingredientId, optional }) => {
                const ingredient = ingredientLookup.get(ingredientId);
                const amount = ingredientQuantityLookup.get(ingredientId);
                const scaledAmount = amount
                  ? scaleRecipeIngredient(
                      amount,
                      recipe.servings,
                      requestedServings
                    )
                  : undefined;
                const name = ingredient?.name ?? 'Deleted item';
                const quantityStatus = ingredient
                  ? ingredientQuantityStatus(ingredient)
                  : 'unknown';
                return (
                  <li
                    aria-label={`${name} (${optional ? 'optional' : 'required'})`}
                    className={`${styles.ingredientCard} wm-card`}
                    key={`${optional ? 'optional' : 'required'}-${ingredientId}`}
                  >
                    <div className={styles.requirementHeading}>
                      <h3>
                        {ingredient ? (
                          <Link
                            to={`/ingredients/${encodeURIComponent(ingredient.id)}`}
                          >
                            {name}
                          </Link>
                        ) : (
                          name
                        )}
                      </h3>
                      <div className={styles.requirementBadges}>
                        <span className="wm-badge">
                          {optional ? 'Optional' : 'Required'}
                        </span>
                        <span
                          className={`${styles.availabilityBadge} ${
                            ingredient?.present
                              ? styles.available
                              : styles.unavailable
                          }`}
                        >
                          {ingredient?.present ? 'Available' : 'Not available'}
                        </span>
                        {quantityStatus !== 'known' ? (
                          <span
                            className={`${styles.quantityBadge} ${
                              quantityStatus === 'low'
                                ? styles.quantityLow
                                : styles.quantityUnknown
                            }`}
                          >
                            {quantityStatus === 'low'
                              ? 'Low quantity'
                              : 'Quantity unknown'}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <dl>
                      <div>
                        <dt>Quantity</dt>
                        <dd>
                          {scaledAmount
                            ? `${scaledAmount.quantity} ${scaledAmount.unit}`
                            : 'Not specified'}
                        </dd>
                      </div>
                      <div>
                        <dt>Estimated cost</dt>
                        <dd>
                          {scaledAmount
                            ? currencyFormatter.format(scaledAmount.estimatedCost)
                            : 'Not specified'}
                        </dd>
                      </div>
                    </dl>
                    {ingredient ? (
                      <Link
                        aria-label={`Add ${name} to shopping list`}
                        className="btn btn-sm btn-secondary-neutral"
                        to={`/meal-plan?ingredient=${encodeURIComponent(
                          ingredient.id
                        )}`}
                      >
                        <ShoppingCart aria-hidden="true" size={15} />
                        Add to shopping list
                      </Link>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>

          <section
            aria-labelledby="recipe-required-tools"
            className={styles.requirementSection}
          >
            <h2 id="recipe-required-tools">Required tools</h2>
            {recipe.requiredToolIds.length > 0 ? (
              <ul className={styles.requirementList}>
                {recipe.requiredToolIds.map((toolId) => {
                  const tool = toolLookup.get(toolId);
                  const name = tool?.name ?? 'Deleted item';
                  return (
                    <li
                      aria-label={name}
                      className={`${styles.toolCard} wm-card`}
                      key={toolId}
                    >
                      <div className={styles.requirementHeading}>
                        <h3>
                          {tool ? (
                            <Link to={`/tools/${encodeURIComponent(tool.id)}`}>
                              {name}
                            </Link>
                          ) : (
                            name
                          )}
                        </h3>
                        <span
                          className={`${styles.availabilityBadge} ${
                            tool?.owned ? styles.available : styles.unavailable
                          }`}
                        >
                          {tool?.owned ? 'Owned' : 'Not owned'}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p>No tools required.</p>
            )}
          </section>
        </div>
        <section className="wm-card">
          <h2>Instructions</h2>
          <ol>
            {recipe.instructions.map((instruction, index) => (
              <li key={`${recipe.id}-instruction-${index}`}>{instruction}</li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}

type RecipeGroupBy = 'none' | 'category' | 'tag';

function recipeGroupLabels(recipe: Recipe, groupBy: RecipeGroupBy): string[] {
  if (groupBy === 'category') {
    return [recipe.category];
  }
  if (groupBy === 'tag') {
    return recipe.tags.length > 0 ? recipe.tags : ['Untagged'];
  }
  return [];
}

function recipeTabId(groupBy: Exclude<RecipeGroupBy, 'none'>, value: string) {
  return `recipe-${groupBy}-tab-${normalizeName(value).replace(/\s+/g, '-')}`;
}

export function RecipesPage({
  recipes,
  ingredients,
  tools,
  onDelete,
}: RecipesPageProps) {
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'tiles' | 'list'>('tiles');
  const [groupBy, setGroupBy] = useState<RecipeGroupBy>('none');
  const [groupPresentation, setGroupPresentation] = useState<
    'sections' | 'tabs'
  >('sections');
  const [activeGroup, setActiveGroup] = useState('all');
  const ingredientNames = useMemo(
    () => new Map(ingredients.map((ingredient) => [ingredient.id, ingredient.name])),
    [ingredients]
  );
  const toolNames = useMemo(
    () => new Map(tools.map((tool) => [tool.id, tool.name])),
    [tools]
  );
  const filteredRecipes = useMemo(() => {
    const normalizedQuery = normalizeName(query);
    if (!normalizedQuery) {
      return recipes;
    }
    return recipes.filter((recipe) =>
      normalizeName(
        [
          recipe.title,
          recipe.description,
          recipe.category,
          ...recipe.tags,
          ...recipe.requiredIngredientIds.map(
            (id) => ingredientNames.get(id) ?? ''
          ),
          ...recipe.optionalIngredientIds.map(
            (id) => ingredientNames.get(id) ?? ''
          ),
          ...recipe.requiredToolIds.map((id) => toolNames.get(id) ?? ''),
        ].join(' ')
      ).includes(normalizedQuery)
    );
  }, [ingredientNames, query, recipes, toolNames]);
  const groupValues = useMemo(
    () =>
      groupBy === 'none'
        ? []
        : [
            ...new Set(
              recipes.flatMap((recipe) => recipeGroupLabels(recipe, groupBy))
            ),
          ].sort((left, right) => left.localeCompare(right)),
    [groupBy, recipes]
  );
  const tabGroups = useMemo(() => ['all', ...groupValues], [groupValues]);
  const recipeGroups = useMemo(() => {
    if (groupBy !== 'none' && groupPresentation === 'sections') {
      return groupValues
        .map((label) => ({
          label,
          recipes: filteredRecipes.filter((recipe) =>
            recipeGroupLabels(recipe, groupBy).includes(label)
          ),
        }))
        .filter((group) => group.recipes.length > 0);
    }
    if (
      groupBy !== 'none' &&
      groupPresentation === 'tabs' &&
      activeGroup !== 'all'
    ) {
      return [
        {
          label: '',
          recipes: filteredRecipes.filter((recipe) =>
            recipeGroupLabels(recipe, groupBy).includes(activeGroup)
          ),
        },
      ];
    }
    return [{ label: '', recipes: filteredRecipes }];
  }, [
    activeGroup,
    filteredRecipes,
    groupBy,
    groupPresentation,
    groupValues,
  ]);

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    tabGroup: string
  ) {
    if (groupBy === 'none') {
      return;
    }
    const currentIndex = tabGroups.indexOf(tabGroup);
    let nextIndex: number | undefined;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % tabGroups.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex =
        (currentIndex - 1 + tabGroups.length) % tabGroups.length;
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
    requestAnimationFrame(() =>
      document.getElementById(recipeTabId(groupBy, nextGroup))?.focus()
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Your cookbook"
        title="Recipes"
        description="Browse and manage recipes that use your kitchen inventory."
        action={
          <Link className="btn btn-sm btn-primary-neutral" to="/recipes/new">
            <Plus aria-hidden="true" size={18} />
            New recipe
          </Link>
        }
      />

      <div className={styles.recipeToolbar}>
        <label className={styles.recipeSearch}>
          <Search aria-hidden="true" size={18} />
          <span className="sr-only">Search recipes</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            placeholder="Search recipes"
          />
        </label>
        <span className="wm-badge">
          {filteredRecipes.length} of {recipes.length} recipes
        </span>
        <div
          aria-label="Recipe view options"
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
          <label className={styles.groupSelect}>
            Group by
            <select
              value={groupBy}
              onChange={(event) => {
                setActiveGroup('all');
                setGroupBy(event.currentTarget.value as RecipeGroupBy);
              }}
            >
              <option value="none">None</option>
              <option value="category">Category</option>
              <option value="tag">Tag</option>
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
                Grouped sections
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
                Tabs
              </button>
            </>
          ) : null}
        </div>
      </div>

      {groupBy !== 'none' && groupPresentation === 'tabs' ? (
        <div
          aria-label={`Recipe ${groupBy} groups`}
          className={styles.recipeTabs}
          role="tablist"
        >
          {tabGroups.map((tabGroup) => {
            const selected = activeGroup === tabGroup;
            const count =
              tabGroup === 'all'
                ? filteredRecipes.length
                : filteredRecipes.filter((recipe) =>
                    recipeGroupLabels(recipe, groupBy).includes(tabGroup)
                  ).length;
            return (
              <button
                aria-controls="recipe-group-panel"
                aria-selected={selected}
                className="btn btn-sm btn-secondary-neutral"
                id={recipeTabId(groupBy, tabGroup)}
                key={tabGroup}
                role="tab"
                type="button"
                onClick={() => setActiveGroup(tabGroup)}
                onKeyDown={(event) => handleTabKeyDown(event, tabGroup)}
              >
                {tabGroup === 'all' ? 'All' : tabGroup}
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
            ? recipeTabId(groupBy, activeGroup)
            : undefined
        }
        className={styles.recipeGroups}
        id={
          groupBy !== 'none' && groupPresentation === 'tabs'
            ? 'recipe-group-panel'
            : undefined
        }
        role={
          groupBy !== 'none' && groupPresentation === 'tabs'
            ? 'tabpanel'
            : undefined
        }
      >
        {recipeGroups.map((group) => (
          <section
            aria-labelledby={
              group.label
                ? `recipe-group-${normalizeName(group.label).replace(
                    /\s+/g,
                    '-'
                  )}`
                : undefined
            }
            className={styles.recipeGroup}
            key={group.label || 'all'}
          >
            {group.label ? (
              <div className={styles.recipeGroupHeading}>
                <h2
                  id={`recipe-group-${normalizeName(group.label).replace(
                    /\s+/g,
                    '-'
                  )}`}
                >
                  {group.label}
                </h2>
                <span className="wm-badge">{group.recipes.length}</span>
              </div>
            ) : null}
            <div
              className={`${styles.cookbookGrid} ${
                viewMode === 'list' ? styles.cookbookList : ''
              }`}
            >
              {group.recipes.map((recipe) => (
                <article className="wm-card" key={recipe.id}>
                  <RecipePreviewImage
                    className={styles.cookbookImage}
                    recipe={recipe}
                  />
                  <div>
                    <h3>
                      <Link to={`/recipes/${encodeURIComponent(recipe.id)}`}>
                        {recipe.title}
                      </Link>
                    </h3>
                    <p>
                      {recipe.category} · Serves {recipe.servings} ·{' '}
                      {recipeCost(recipe)} estimated ·{' '}
                      {recipe.requiredIngredientIds.length} required ingredients
                      {' · '}
                      {recipe.requiredToolIds.length} required tools
                    </p>
                    {recipe.tags.length > 0 ? (
                      <p className={styles.recipeTags}>
                        {recipe.tags.join(' · ')}
                      </p>
                    ) : null}
                  </div>
                  <div className={styles.listActions}>
                    <Link
                      className="btn btn-sm btn-secondary-neutral"
                      to={`/recipes/${encodeURIComponent(recipe.id)}/edit`}
                    >
                      <Pencil aria-hidden="true" size={16} /> Edit
                    </Link>
                    <button
                      className="btn btn-sm btn-secondary-neutral"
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
          </section>
        ))}
      </div>

      {filteredRecipes.length === 0 ? (
        <div className="wm-empty-state">
          <h2>No matching recipes</h2>
          <p>Try another search or add a new recipe.</p>
        </div>
      ) : null}
    </>
  );
}

const emptyDraft: RecipeDraft = {
  title: '',
  category: 'Dinner',
  description: '',
  imageUrl: null,
  instructions: [''],
  servings: 2,
  cookTimeMinutes: 30,
  estimatedCostPerServing: 2.5,
  requiredIngredientIds: [],
  optionalIngredientIds: [],
  ingredientQuantities: [],
  requiredToolIds: [],
  tags: [],
};

function draftForRecipe(recipe?: Recipe): RecipeDraft {
  return recipe
    ? {
        title: recipe.title,
        category: recipe.category,
        description: recipe.description,
        imageUrl: recipe.imageUrl,
        instructions: [...recipe.instructions],
        servings: recipe.servings,
        cookTimeMinutes: recipe.cookTimeMinutes,
        estimatedCostPerServing: recipe.estimatedCostPerServing,
        requiredIngredientIds: [...recipe.requiredIngredientIds],
        optionalIngredientIds: [...recipe.optionalIngredientIds],
        ingredientQuantities: recipe.ingredientQuantities.map((amount) => ({
          ...amount,
        })),
        requiredToolIds: [...recipe.requiredToolIds],
        tags: [...recipe.tags],
      }
    : emptyDraft;
}

export function RecipeEditorPage({
  ingredients,
  tools,
  recipe,
  onSave,
}: RecipeEditorPageProps) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<RecipeDraft>(() => draftForRecipe(recipe));
  const [categoryChoice, setCategoryChoice] = useState(
    !recipe || presetRecipeCategories.includes(recipe.category)
      ? recipe?.category ?? 'Dinner'
      : customCategoryValue
  );
  const [tagInput, setTagInput] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSave(draft, recipe?.id);
      navigate('/recipes');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save recipe.');
    } finally {
      setSaving(false);
    }
  }

  function addTag(value: string) {
    const tag = normalizeName(value.replace(/,$/, ''));
    if (tag && !draft.tags.includes(tag)) {
      setDraft((current) => ({ ...current, tags: [...current.tags, tag] }));
    }
    setTagInput('');
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addTag(tagInput);
    } else if (event.key === 'Backspace' && !tagInput && draft.tags.length > 0) {
      setDraft((current) => ({
        ...current,
        tags: current.tags.slice(0, -1),
      }));
    }
  }

  function toggleIngredient(
    field: 'requiredIngredientIds' | 'optionalIngredientIds',
    id: string,
    checked: boolean
  ) {
    setDraft((current) => {
      const requiredIngredientIds =
        field === 'requiredIngredientIds'
          ? checked
            ? [...current.requiredIngredientIds, id]
            : current.requiredIngredientIds.filter((value) => value !== id)
          : checked
          ? current.requiredIngredientIds.filter((value) => value !== id)
          : current.requiredIngredientIds;
      const optionalIngredientIds =
        field === 'optionalIngredientIds'
          ? checked
            ? [...current.optionalIngredientIds, id]
            : current.optionalIngredientIds.filter((value) => value !== id)
          : checked
          ? current.optionalIngredientIds.filter((value) => value !== id)
          : current.optionalIngredientIds;
      const selected =
        requiredIngredientIds.includes(id) || optionalIngredientIds.includes(id);
      const hasQuantity = current.ingredientQuantities.some(
        ({ ingredientId }) => ingredientId === id
      );
      return {
        ...current,
        requiredIngredientIds,
        optionalIngredientIds,
        ingredientQuantities: selected
          ? hasQuantity
            ? current.ingredientQuantities
            : [
                ...current.ingredientQuantities,
                {
                  ingredientId: id,
                  quantity: 1,
                  unit: 'item',
                  estimatedCost: 0,
                },
              ]
          : current.ingredientQuantities.filter(
              ({ ingredientId }) => ingredientId !== id
            ),
      };
    });
  }

  function setIngredientAmount(
    ingredientId: string,
    field: 'quantity' | 'unit' | 'estimatedCost',
    value: string
  ) {
    setDraft((current) => ({
      ...current,
      ingredientQuantities: current.ingredientQuantities.map((amount) =>
        amount.ingredientId === ingredientId
          ? {
              ...amount,
              [field]: field === 'unit' ? value : Number(value),
            }
          : amount
      ),
    }));
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Recipes', to: '/recipes' },
          ...(recipe
            ? [
                {
                  label: recipe.title,
                  to: `/recipes/${encodeURIComponent(recipe.id)}`,
                },
              ]
            : []),
          { label: recipe ? 'Edit' : 'New' },
        ]}
      />
      <PageHeader
        eyebrow="Your cookbook"
        title={recipe ? 'Edit recipe' : 'New recipe'}
        description="Author a recipe using the ingredients and tools in your inventory."
      />

      <form className={`${styles.editor} wm-card`} onSubmit={submit}>
        <div className={styles.editorHeading}>
          <div>
            <h2>{recipe ? 'Edit recipe' : 'Add a recipe'}</h2>
            <p>Required items determine whether this recipe is cookable.</p>
          </div>
          <BookOpen aria-hidden="true" size={24} />
        </div>
        <div className={`${styles.formGrid} ${styles.recipeMetrics}`}>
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
            Category
            <select
              value={categoryChoice}
              onChange={(event) => {
                const category = event.currentTarget.value;
                setCategoryChoice(category);
                setDraft((current) => ({
                  ...current,
                  category:
                    category === customCategoryValue ? '' : category,
                }));
              }}
            >
              {presetRecipeCategories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
              <option value={customCategoryValue}>
                Add a custom category...
              </option>
            </select>
          </label>
        </div>
        {categoryChoice === customCategoryValue ? (
          <label>
            Custom category
            <input
              required
              value={draft.category}
              onChange={(event) => {
                const category = event.currentTarget.value;
                setDraft((current) => ({ ...current, category }));
              }}
              placeholder="e.g. Brunch"
            />
          </label>
        ) : null}
        <div className={styles.formGrid}>
          <label>
            Serves
            <input
              min="1"
              required
              step="1"
              type="number"
              value={draft.servings}
              onChange={(event) => {
                const servings = Number(event.currentTarget.value);
                setDraft((current) => ({ ...current, servings }));
              }}
            />
          </label>
          <label>
            Cook time (minutes)
            <input
              min="1"
              required
              step="1"
              type="number"
              value={draft.cookTimeMinutes}
              onChange={(event) => {
                const cookTimeMinutes = Number(event.currentTarget.value);
                setDraft((current) => ({ ...current, cookTimeMinutes }));
              }}
            />
          </label>
          <label>
            Estimated cost per serving (USD)
            <input
              min="0.01"
              required
              step="0.01"
              type="number"
              value={draft.estimatedCostPerServing}
              onChange={(event) => {
                const estimatedCostPerServing = Number(event.currentTarget.value);
                setDraft((current) => ({
                  ...current,
                  estimatedCostPerServing,
                }));
              }}
            />
            <span className={styles.fieldHint} role="status">
              Estimated total for {draft.servings}{' '}
              {draft.servings === 1 ? 'serving' : 'servings'}:{' '}
              {currencyFormatter.format(
                Math.round(
                  draft.estimatedCostPerServing * draft.servings * 100
                ) / 100
              )}
            </span>
          </label>
          <div className={styles.tagsField}>
            <label htmlFor="recipe-tags">Tags</label>
            <div className={styles.tokenInput}>
              {draft.tags.map((tag) => (
                <span className={styles.token} key={tag}>
                  {tag}
                  <button
                    aria-label={`Remove ${tag} tag`}
                    type="button"
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        tags: current.tags.filter(
                          (currentTag) => currentTag !== tag
                        ),
                      }))
                    }
                  >
                    <X aria-hidden="true" size={14} />
                  </button>
                </span>
              ))}
              <input
                id="recipe-tags"
                value={tagInput}
                onBlur={() => addTag(tagInput)}
                onChange={(event) => setTagInput(event.currentTarget.value)}
                onKeyDown={handleTagKeyDown}
                placeholder={
                  draft.tags.length ? '' : 'Type a tag and press Enter'
                }
              />
            </div>
            <p className={styles.fieldHint}>
              Press Enter or comma to add each tag.
            </p>
          </div>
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
          Preview image URL
          <input
            type="url"
            value={draft.imageUrl ?? ''}
            onChange={(event) => {
              const imageUrl = event.currentTarget.value;
              setDraft((current) => ({
                ...current,
                imageUrl: imageUrl || null,
              }));
            }}
            placeholder="https://example.com/recipe.jpg"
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
          <IngredientRequirementPicker
            title="Required ingredients"
            items={ingredients}
            selected={draft.requiredIngredientIds}
            quantities={draft.ingredientQuantities}
            onToggle={(id, checked) =>
              toggleIngredient('requiredIngredientIds', id, checked)
            }
            onAmountChange={setIngredientAmount}
          />
          <IngredientRequirementPicker
            title="Optional ingredients"
            items={ingredients}
            selected={draft.optionalIngredientIds}
            quantities={draft.ingredientQuantities}
            onToggle={(id, checked) =>
              toggleIngredient('optionalIngredientIds', id, checked)
            }
            onAmountChange={setIngredientAmount}
          />
          <RequirementPicker
            title="Required tools"
            items={tools}
            selected={draft.requiredToolIds}
            onToggle={(id, checked) =>
              setDraft((current) => ({
                ...current,
                requiredToolIds: checked
                  ? [...current.requiredToolIds, id]
                  : current.requiredToolIds.filter((value) => value !== id),
              }))
            }
          />
        </div>

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.actions}>
          <button className="btn btn-sm btn-primary-neutral" type="submit" disabled={saving}>
            {saving ? 'Saving...' : recipe ? 'Update recipe' : 'Save recipe'}
          </button>
          <Link className="btn btn-sm btn-secondary-neutral" to="/recipes">
            Cancel
          </Link>
        </div>
      </form>
    </>
  );
}

interface IngredientRequirementPickerProps {
  title: string;
  items: Ingredient[];
  selected: string[];
  quantities: Recipe['ingredientQuantities'];
  onToggle: (id: string, checked: boolean) => void;
  onAmountChange: (
    ingredientId: string,
    field: 'quantity' | 'unit' | 'estimatedCost',
    value: string
  ) => void;
}

function IngredientRequirementPicker({
  title,
  items,
  selected,
  quantities,
  onToggle,
  onAmountChange,
}: IngredientRequirementPickerProps) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className={styles.picker}>
        {items.map((item) => {
          const isSelected = selected.includes(item.id);
          const amount = quantities.find(
            ({ ingredientId }) => ingredientId === item.id
          );
          return (
            <div className={styles.ingredientPickerRow} key={item.id}>
              <label className={styles.checkboxLabel}>
                <input
                  checked={isSelected}
                  type="checkbox"
                  onChange={(event) =>
                    onToggle(item.id, event.currentTarget.checked)
                  }
                />
                {item.name}
              </label>
              {isSelected ? (
                <div className={styles.amountFields}>
                  <label>
                    <span className="sr-only">{item.name} quantity</span>
                    <input
                      aria-label={`${item.name} quantity`}
                      min="0.01"
                      required
                      step="any"
                      type="number"
                      value={amount?.quantity ?? ''}
                      onChange={(event) =>
                        onAmountChange(
                          item.id,
                          'quantity',
                          event.currentTarget.value
                        )
                      }
                    />
                  </label>
                  <label>
                    <span className="sr-only">{item.name} unit</span>
                    <input
                      aria-label={`${item.name} unit`}
                      required
                      value={amount?.unit ?? ''}
                      onChange={(event) =>
                        onAmountChange(
                          item.id,
                          'unit',
                          event.currentTarget.value
                        )
                      }
                      placeholder="unit"
                    />
                  </label>
                  <label>
                    <span className="sr-only">
                      {item.name} estimated cost
                    </span>
                    <input
                      aria-label={`${item.name} estimated cost`}
                      min="0"
                      required
                      step="0.01"
                      type="number"
                      value={amount?.estimatedCost ?? ''}
                      onChange={(event) =>
                        onAmountChange(
                          item.id,
                          'estimatedCost',
                          event.currentTarget.value
                        )
                      }
                      placeholder="cost"
                    />
                  </label>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </fieldset>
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
