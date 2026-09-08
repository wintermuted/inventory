import {
  CookingTool,
  Ingredient,
  Leftover,
  MealPlanEntry,
  Recipe,
  RecipeBook,
  RecipeBookDraft,
  RecipeDraft,
  buildMealPlanShoppingList,
  estimatedRecipeCost,
  evaluateRecipe,
  ingredientIsInStock,
  ingredientQuantityStatus,
  normalizeName,
  orderedChapterRecipeIds,
  recipeTotalTimeMinutes,
  scaleRecipeIngredient,
  summarizeTags,
} from '@inventory/domain';
import {
  Breadcrumbs,
  PageHeader,
  PreviewImage,
  RecipePreviewImage,
} from '@inventory/ui';
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  ChefHat,
  ChevronDown,
  ChevronUp,
  CalendarPlus,
  CheckCircle2,
  CookingPot,
  Heart,
  House,
  LayoutGrid,
  Library,
  List,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Snowflake,
  ShoppingCart,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  FormEvent,
  KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styles from './feature-recipes.module.css';
import { currentMealPlanDateKeys } from './meal-plan';

interface RecipeFeatureProps {
  ingredients: Ingredient[];
  leftovers: Leftover[];
  mealPlanEntries: MealPlanEntry[];
  tools: CookingTool[];
  recipes: Recipe[];
}

interface RecipesPageProps {
  recipes: Recipe[];
  recipeBooks: RecipeBook[];
  ingredients: Ingredient[];
  tools: CookingTool[];
  onDelete: (id: string) => Promise<void>;
  onAddLibraryBook: (id: string) => Promise<void>;
  onCreateBook: (draft: RecipeBookDraft) => Promise<void>;
  mode?: 'recipes' | 'cookbooks';
}

interface RecipeEditorPageProps {
  ingredients: Ingredient[];
  tools: CookingTool[];
  recipeBooks: RecipeBook[];
  recipe?: Recipe;
  onSave: (draft: RecipeDraft, existingId?: string) => Promise<void>;
}

const emptyRecipeBookDraft: RecipeBookDraft = {
  title: '',
  description: '',
  coverImageUrl: null,
  category: '',
  tags: [],
  chapters: [],
  publication: null,
};

function recipeBookDraftFor(book: RecipeBook): RecipeBookDraft {
  return {
    title: book.title,
    description: book.description,
    coverImageUrl: book.coverImageUrl,
    category: book.category,
    tags: [...book.tags],
    chapters: book.chapters.map((chapter) => ({
      ...chapter,
      recipeIds: [...chapter.recipeIds],
      pageNumbers: { ...chapter.pageNumbers },
    })),
    publication: book.publication ? { ...book.publication } : null,
  };
}

function RecipeBookMetadataFields({
  draft,
  onChange,
}: {
  draft: RecipeBookDraft;
  onChange: (draft: RecipeBookDraft) => void;
}) {
  return (
    <>
      <label>
        Category
        <input
          required
          value={draft.category}
          onChange={(event) =>
            onChange({ ...draft, category: event.currentTarget.value })
          }
        />
      </label>
      <label>
        Tags
        <input
          value={draft.tags.join(', ')}
          onChange={(event) =>
            onChange({
              ...draft,
              tags: event.currentTarget.value
                .split(',')
                .map((tag) => tag.trim())
                .filter(Boolean),
            })
          }
          placeholder="weeknight, family, baking"
        />
      </label>
      <label className={styles.checkboxLabel}>
        <input
          checked={draft.publication !== null}
          type="checkbox"
          onChange={(event) => {
            const published = event.currentTarget.checked;
            onChange({
              ...draft,
              publication: published
                ? {
                    author: '',
                    publisher: '',
                    year: new Date().getFullYear(),
                  }
                : null,
            });
          }}
        />
        Digital edition of a published cookbook
      </label>
      {draft.publication ? (
        <div className={styles.publicationFields}>
          <label>
            Author
            <input
              required
              value={draft.publication.author}
              onChange={(event) =>
                onChange({
                  ...draft,
                  publication: {
                    author: event.currentTarget.value,
                    publisher: draft.publication?.publisher ?? '',
                    year: draft.publication?.year ?? new Date().getFullYear(),
                  },
                })
              }
            />
          </label>
          <label>
            Publisher
            <input
              required
              value={draft.publication.publisher}
              onChange={(event) =>
                onChange({
                  ...draft,
                  publication: {
                    author: draft.publication?.author ?? '',
                    publisher: event.currentTarget.value,
                    year: draft.publication?.year ?? new Date().getFullYear(),
                  },
                })
              }
            />
          </label>
          <label>
            Publication year
            <input
              max={new Date().getFullYear()}
              min="1000"
              required
              type="number"
              value={draft.publication.year}
              onChange={(event) =>
                onChange({
                  ...draft,
                  publication: {
                    author: draft.publication?.author ?? '',
                    publisher: draft.publication?.publisher ?? '',
                    year: Number(event.currentTarget.value),
                  },
                })
              }
            />
          </label>
        </div>
      ) : null}
    </>
  );
}

function TagLinks({
  tags,
  separator = ', ',
}: {
  tags: string[];
  separator?: string;
}) {
  if (tags.length === 0) {
    return <>None</>;
  }
  return (
    <span className={styles.tagLinks}>
      {tags.map((tag, index) => (
        <span key={tag}>
          {index > 0 ? separator : null}
          <Link
            className="wm-badge"
            to={`/tags/${encodeURIComponent(normalizeName(tag))}`}
          >
            {tag}
          </Link>
        </span>
      ))}
    </span>
  );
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

function RequiredItemBadges({
  recipe,
  ingredients,
  tools,
}: {
  recipe: Recipe;
  ingredients: Ingredient[];
  tools: CookingTool[];
}) {
  const match = evaluateRecipe(recipe, ingredients, tools);
  const availableIngredientCount =
    recipe.requiredIngredientIds.length - match.missingIngredientIds.length;
  const ownedToolCount =
    recipe.requiredToolIds.length - match.missingToolIds.length;

  return (
    <div className={styles.bookBadges}>
      <span
        aria-label={`${availableIngredientCount} of ${recipe.requiredIngredientIds.length} required ingredients available`}
        className="wm-badge"
      >
        {`Ingredients ${availableIngredientCount}/${recipe.requiredIngredientIds.length}`}
      </span>
      <span
        aria-label={`${ownedToolCount} of ${recipe.requiredToolIds.length} required tools owned`}
        className="wm-badge"
      >
        Tools {ownedToolCount}/{recipe.requiredToolIds.length}
      </span>
    </div>
  );
}

export function HomePage({
  ingredients,
  leftovers,
  mealPlanEntries,
  tools,
  recipes,
}: RecipeFeatureProps) {
  const readyRecipeCount = useMemo(
    () =>
      recipes.filter(
        (recipe) => evaluateRecipe(recipe, ingredients, tools).cookable
      ).length,
    [ingredients, recipes, tools]
  );
  const currentDateKeys = useMemo(() => currentMealPlanDateKeys(), []);
  const currentEntries = useMemo(
    () => mealPlanEntries.filter((entry) => currentDateKeys.has(entry.date)),
    [currentDateKeys, mealPlanEntries]
  );
  const shoppingListItemCount = useMemo(
    () =>
      buildMealPlanShoppingList(currentEntries, recipes, ingredients).length,
    [currentEntries, ingredients, recipes]
  );
  const plannedMealCount = currentEntries.filter(
    (entry) => entry.itemType !== 'ingredient'
  ).length;
  const outOfStockIngredients = useMemo(
    () =>
      ingredients
        .filter(
          (ingredient) =>
            ingredient.inKitchen && !ingredientIsInStock(ingredient)
        )
        .sort((left, right) => left.name.localeCompare(right.name)),
    [ingredients]
  );
  const lowStockIngredientCount = useMemo(
    () =>
      ingredients.filter(
        (ingredient) =>
          ingredient.inKitchen &&
          ingredientIsInStock(ingredient) &&
          ingredientQuantityStatus(ingredient) === 'low'
      ).length,
    [ingredients]
  );

  return (
    <>
      <PageHeader title="Let's eat!" navigationPath="/" />

      <section className={styles.stats} aria-label="Cooking overview">
        <Link className={`${styles.summaryCard} wm-stat-card`} to="/leftovers">
          <span className={styles.summaryValue}>
            <Snowflake aria-hidden="true" size={22} />
            <strong>{leftovers.length}</strong>
          </span>
          <span>leftovers stored</span>
        </Link>
        <Link
          className={`${styles.summaryCard} wm-stat-card`}
          to="/recipes/my-recipes"
        >
          <span className={styles.summaryValue}>
            <CheckCircle2 aria-hidden="true" size={22} />
            <strong>{readyRecipeCount}</strong>
          </span>
          <span>ready to cook</span>
        </Link>
      </section>

      <section
        aria-labelledby="discover-meal-plan-title"
        className={styles.discoverSection}
      >
        <h2
          className={styles.discoverSectionHeading}
          id="discover-meal-plan-title"
        >
          <CalendarDays aria-hidden="true" size={22} />
          Meal plan
        </h2>
        <div className={styles.stats}>
          <Link
            className={`${styles.summaryCard} wm-stat-card`}
            to="/meal-plan"
          >
            <span className={styles.summaryValue}>
              <CalendarPlus aria-hidden="true" size={22} />
              <strong>{plannedMealCount}</strong>
            </span>
            <span>meals planned this week</span>
          </Link>
          <Link
            className={`${styles.summaryCard} wm-stat-card`}
            to="/meal-plan/shopping-list"
          >
            <span className={styles.summaryValue}>
              <ShoppingCart aria-hidden="true" size={22} />
              <strong>{shoppingListItemCount}</strong>
            </span>
            <span>shopping list items</span>
          </Link>
        </div>
      </section>

      <section
        aria-labelledby="discover-kitchen-title"
        className={styles.discoverSection}
      >
        <h2
          className={styles.discoverSectionHeading}
          id="discover-kitchen-title"
        >
          <House aria-hidden="true" size={22} />
          My kitchen
        </h2>
        <div className={styles.stats}>
          <Link
            className={`${styles.summaryCard} wm-stat-card`}
            to="/ingredients"
          >
            <span className={styles.summaryValue}>
              <XCircle aria-hidden="true" size={22} />
              <strong>{outOfStockIngredients.length}</strong>
            </span>
            <span>ingredients out of stock</span>
          </Link>
          <Link
            className={`${styles.summaryCard} wm-stat-card`}
            to="/ingredients"
          >
            <span className={styles.summaryValue}>
              <AlertCircle aria-hidden="true" size={22} />
              <strong>{lowStockIngredientCount}</strong>
            </span>
            <span>ingredients running low</span>
          </Link>
        </div>
      </section>
    </>
  );
}

interface RecipeDetailPageProps {
  recipe?: Recipe;
  ingredients: Ingredient[];
  tools: CookingTool[];
  recipes: Recipe[];
  recipeBooks: RecipeBook[];
  activeBookId?: string;
  onToggleFavorite?: (id: string, favorite: boolean) => Promise<void>;
}

export function DiscoveryPage({
  ingredients,
  recipes,
  recipeBooks,
}: Pick<RecipesPageProps, 'ingredients' | 'recipes' | 'recipeBooks'>) {
  const discoveryRecipes = useMemo(() => {
    const collectedBookIds = new Set(
      recipeBooks.filter((book) => book.inCollection).map((book) => book.id)
    );
    const availableBookIds = new Set(
      recipeBooks
        .filter((book) => book.source === 'library' && !book.inCollection)
        .map((book) => book.id)
    );

    return recipes.filter(
      (recipe) =>
        recipe.bookIds.some((bookId) => availableBookIds.has(bookId)) &&
        !recipe.bookIds.some((bookId) => collectedBookIds.has(bookId))
    );
  }, [recipeBooks, recipes]);
  const discoveryIngredients = useMemo(
    () => ingredients.filter((ingredient) => !ingredient.inKitchen),
    [ingredients]
  );

  return (
    <>
      <PageHeader title="Discovery" navigationPath="/discovery" />
      <section
        aria-labelledby="discovery-recipes-title"
        className={styles.discoverSection}
      >
        <h2
          className={styles.discoverSectionHeading}
          id="discovery-recipes-title"
        >
          <ChefHat aria-hidden="true" size={22} />
          Recipes to discover
        </h2>
        {discoveryRecipes.length > 0 ? (
          <div
            aria-label="Recipes outside your library"
            className={styles.discoveryScroller}
            role="region"
          >
            {discoveryRecipes.map((recipe) => (
              <Link
                className={`${styles.discoveryCard} wm-card`}
                key={recipe.id}
                to={`/recipes/${encodeURIComponent(recipe.id)}`}
              >
                <RecipePreviewImage
                  className={styles.discoveryImage}
                  recipe={recipe}
                />
                <div>
                  <h3>{recipe.title}</h3>
                  <p>
                    {recipe.category} · {recipeTotalTimeMinutes(recipe)} min
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="wm-empty-state">
            <h3>No new recipes to discover</h3>
            <p>Your recipe library already includes every available recipe.</p>
          </div>
        )}
      </section>
      <section
        aria-labelledby="discovery-ingredients-title"
        className={styles.discoverSection}
      >
        <h2
          className={styles.discoverSectionHeading}
          id="discovery-ingredients-title"
        >
          <CookingPot aria-hidden="true" size={22} />
          Ingredients to discover
        </h2>
        {discoveryIngredients.length > 0 ? (
          <div
            aria-label="Ingredients outside your kitchen"
            className={styles.discoveryScroller}
            role="region"
          >
            {discoveryIngredients.map((ingredient) => (
              <Link
                className={`${styles.discoveryCard} wm-card`}
                key={ingredient.id}
                to={`/ingredients/${encodeURIComponent(ingredient.id)}`}
              >
                <PreviewImage
                  className={styles.discoveryImage}
                  imageUrl={ingredient.imageUrl}
                  name={ingredient.name}
                />
                <div>
                  <h3>{ingredient.name}</h3>
                  <p>
                    {ingredient.category} · {ingredient.location}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="wm-empty-state">
            <h3>No new ingredients to discover</h3>
            <p>Your kitchen already includes every available ingredient.</p>
          </div>
        )}
      </section>
    </>
  );
}

export function RecipeDetailPage({
  recipe,
  ingredients,
  tools,
  recipes,
  recipeBooks,
  activeBookId,
  onToggleFavorite,
}: RecipeDetailPageProps) {
  const [requestedServings, setRequestedServings] = useState(
    recipe?.servings ?? 1
  );
  const [bookNavigationCollapsed, setBookNavigationCollapsed] = useState(false);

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
          <Link
            className="btn btn-sm btn-primary-neutral"
            to="/recipes/my-recipes"
          >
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
  const activeBook =
    recipeBooks.find(
      (book) =>
        book.id === activeBookId &&
        book.inCollection &&
        recipe.bookIds.includes(book.id)
    ) ??
    recipeBooks.find(
      (book) => book.inCollection && recipe.bookIds.includes(book.id)
    );
  const activeChapter = activeBook?.chapters.find((chapter) =>
    chapter.recipeIds.includes(recipe.id)
  );
  const breadcrumbItems = activeBook
    ? [
        { label: 'Recipes', to: '/recipes' },
        {
          label: activeBook.title,
          to: `/recipe-books/${encodeURIComponent(activeBook.id)}`,
        },
        ...(activeChapter
          ? [
              {
                label: activeChapter.title,
                to: `/recipe-books/${encodeURIComponent(
                  activeBook.id
                )}/chapters/${encodeURIComponent(activeChapter.id)}`,
              },
            ]
          : []),
        { label: recipe.title },
      ]
    : [{ label: 'Recipes', to: '/recipes' }, { label: recipe.title }];

  return (
    <>
      <Breadcrumbs items={breadcrumbItems} />
      <div
        className={
          activeBook
            ? `${styles.bookRecipeLayout} ${
                bookNavigationCollapsed ? styles.bookRecipeLayoutCollapsed : ''
              }`
            : undefined
        }
      >
        {activeBook ? (
          <aside
            className={`${styles.bookRecipeSidebar} ${
              bookNavigationCollapsed ? styles.bookRecipeSidebarCollapsed : ''
            } wm-card`}
          >
            {bookNavigationCollapsed ? (
              <button
                aria-label="Expand cookbook navigation"
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                onClick={() => setBookNavigationCollapsed(false)}
              >
                <PanelLeftOpen aria-hidden="true" size={18} />
              </button>
            ) : (
              <>
                <div className={styles.bookRecipeSidebarHeading}>
                  <strong>{activeBook.title}</strong>
                  <button
                    aria-label="Collapse cookbook navigation"
                    className="btn btn-sm btn-secondary-neutral"
                    type="button"
                    onClick={() => setBookNavigationCollapsed(true)}
                  >
                    <PanelLeftClose aria-hidden="true" size={18} />
                  </button>
                </div>
                <nav aria-label={`${activeBook.title} chapters and recipes`}>
                  {activeBook.chapters.map((chapter) => (
                    <section key={chapter.id}>
                      <h2>
                        <Link
                          to={`/recipe-books/${encodeURIComponent(
                            activeBook.id
                          )}/chapters/${encodeURIComponent(chapter.id)}`}
                        >
                          {chapter.title}
                        </Link>
                      </h2>
                      <ol>
                        {orderedChapterRecipeIds(chapter).map((recipeId) => {
                          const linkedRecipe = recipes.find(
                            (candidate) => candidate.id === recipeId
                          );
                          if (!linkedRecipe) {
                            return null;
                          }
                          return (
                            <li key={recipeId}>
                              <Link
                                aria-current={
                                  recipeId === recipe.id ? 'page' : undefined
                                }
                                to={`/recipes/${encodeURIComponent(
                                  recipeId
                                )}?book=${encodeURIComponent(activeBook.id)}`}
                              >
                                {linkedRecipe.title}
                                {chapter.pageNumbers[recipeId]
                                  ? ` (p. ${chapter.pageNumbers[recipeId]})`
                                  : ''}
                              </Link>
                            </li>
                          );
                        })}
                      </ol>
                    </section>
                  ))}
                </nav>
              </>
            )}
          </aside>
        ) : null}
        <div className={styles.bookRecipeContent}>
          <PageHeader
            eyebrow={match.cookable ? 'Ready to cook' : 'Recipe'}
            title={recipe.title}
            description={
              recipe.description ||
              'Follow the steps below to prepare this recipe.'
            }
            navigationPath="/recipes"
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
                  <dt>Prep time</dt>
                  <dd>{recipe.prepTimeMinutes} min</dd>
                </div>
                <div>
                  <dt>Cook time</dt>
                  <dd>{recipe.cookTimeMinutes} min</dd>
                </div>
                <div>
                  <dt>Total time</dt>
                  <dd>{recipeTotalTimeMinutes(recipe)} min</dd>
                </div>
                <div>
                  <dt>Estimated cost</dt>
                  <dd>
                    {recipeCost(recipe, requestedServings)} (
                    {currencyFormatter.format(recipe.estimatedCostPerServing)}{' '}
                    per serving)
                  </dd>
                </div>
                <div>
                  <dt>Tags</dt>
                  <dd>
                    <TagLinks tags={recipe.tags} />
                  </dd>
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
                        aria-label={`${name} (${
                          optional ? 'optional' : 'required'
                        })`}
                        className={`${styles.ingredientCard} wm-card`}
                        key={`${
                          optional ? 'optional' : 'required'
                        }-${ingredientId}`}
                      >
                        <div className={styles.requirementHeading}>
                          <h3>
                            {ingredient ? (
                              <Link
                                to={`/ingredients/${encodeURIComponent(
                                  ingredient.id
                                )}`}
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
                                ingredient && ingredientIsInStock(ingredient)
                                  ? styles.available
                                  : styles.unavailable
                              }`}
                            >
                              {ingredient && ingredientIsInStock(ingredient)
                                ? 'Available'
                                : 'Not available'}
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
                                ? currencyFormatter.format(
                                    scaledAmount.estimatedCost
                                  )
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
                                <Link
                                  to={`/tools/${encodeURIComponent(tool.id)}`}
                                >
                                  {name}
                                </Link>
                              ) : (
                                name
                              )}
                            </h3>
                            <span
                              className={`${styles.availabilityBadge} ${
                                tool?.owned
                                  ? styles.available
                                  : styles.unavailable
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
                  <li key={`${recipe.id}-instruction-${index}`}>
                    {instruction}
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

type RecipeGroupBy = 'none' | 'category' | 'tag';
type RecipeTimeFilter = 'prep' | 'cook' | 'total';
type RecipesPageTab = 'ready' | 'all' | 'favorites' | 'cookbooks' | 'library';

export function RecipesDashboard({
  recipes,
  recipeBooks,
  ingredients,
  tools,
}: Pick<
  RecipesPageProps,
  'recipes' | 'recipeBooks' | 'ingredients' | 'tools'
>) {
  const readyRecipeCount = recipes.filter(
    (recipe) => evaluateRecipe(recipe, ingredients, tools).cookable
  ).length;
  const favoriteRecipeCount = recipes.filter(
    (recipe) => recipe.favorite
  ).length;
  const cookbookCount = recipeBooks.filter(
    (book) => book.inCollection
  ).length;
  const libraryBookCount = recipeBooks.filter(
    (book) => book.source === 'library' && !book.inCollection
  ).length;

  return (
    <>
      <PageHeader title="Recipes" navigationPath="/recipes" />
      <section
        aria-label="Recipes overview"
        className={styles.recipeDashboard}
      >
        <Link className={`wm-card ${styles.recipeDashboardCard}`} to="/recipes/my-recipes">
          <div className={styles.recipeDashboardCardTitle}>
            <BookOpen aria-hidden="true" size={24} />
            <h2>My Recipes</h2>
          </div>
          <strong>{recipes.length}</strong>
          <span>{recipes.length === 1 ? 'recipe' : 'recipes'}</span>
          <div className={styles.recipeDashboardDetails}>
            <span>{readyRecipeCount} ready to cook</span>
            <span>{favoriteRecipeCount} favorites</span>
          </div>
        </Link>
        <Link className={`wm-card ${styles.recipeDashboardCard}`} to="/recipes/cookbooks">
          <div className={styles.recipeDashboardCardTitle}>
            <Library aria-hidden="true" size={24} />
            <h2>Cookbooks</h2>
          </div>
          <strong>{cookbookCount}</strong>
          <span>{cookbookCount === 1 ? 'cookbook' : 'cookbooks'}</span>
          <div className={styles.recipeDashboardDetails}>
            <span>{libraryBookCount} available in the library</span>
          </div>
        </Link>
      </section>
    </>
  );
}

const myRecipesPageTabs: Array<{ id: RecipesPageTab; label: string }> = [
  { id: 'ready', label: 'Ready to cook' },
  { id: 'all', label: 'All recipes' },
  { id: 'favorites', label: 'Favorites' },
];

const cookbookPageTabs: Array<{ id: RecipesPageTab; label: string }> = [
  { id: 'cookbooks', label: 'Cookbooks' },
  { id: 'library', label: 'Cookbook library' },
];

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
  recipeBooks,
  ingredients,
  tools,
  onDelete,
  onAddLibraryBook,
  onCreateBook,
  mode = 'recipes',
}: RecipesPageProps) {
  const [query, setQuery] = useState('');
  const [timeFilter, setTimeFilter] = useState<RecipeTimeFilter>('total');
  const [maximumTime, setMaximumTime] = useState('');
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [viewMode, setViewMode] = useState<'tiles' | 'list'>('tiles');
  const [groupBy, setGroupBy] = useState<RecipeGroupBy>('none');
  const [groupPresentation, setGroupPresentation] = useState<
    'sections' | 'tabs'
  >('sections');
  const [activePageTab, setActivePageTab] = useState<RecipesPageTab>(
    mode === 'cookbooks' ? 'cookbooks' : 'all'
  );
  const filterToggleRef = useRef<HTMLButtonElement>(null);
  const previousModeRef = useRef(mode);
  const [activeGroup, setActiveGroup] = useState('all');
  const [bookDialogOpen, setBookDialogOpen] = useState(false);
  const [bookDraft, setBookDraft] =
    useState<RecipeBookDraft>(emptyRecipeBookDraft);
  const [bookError, setBookError] = useState('');

  useEffect(() => {
    if (previousModeRef.current === mode) {
      return;
    }
    previousModeRef.current = mode;
    setActivePageTab(mode === 'cookbooks' ? 'cookbooks' : 'all');
    setActiveGroup('all');
    setFiltersExpanded(false);
    if (filtersExpanded) {
      requestAnimationFrame(() => filterToggleRef.current?.focus());
    }
  }, [filtersExpanded, mode]);

  useEffect(() => {
    if (!filtersExpanded) {
      return;
    }

    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setFiltersExpanded(false);
        filterToggleRef.current?.focus();
      }
    };

    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [filtersExpanded]);

  const collectedBooks = recipeBooks.filter((book) => book.inCollection);
  const libraryBooks = recipeBooks.filter(
    (book) => book.source === 'library' && !book.inCollection
  );
  const readyRecipes = useMemo(
    () =>
      recipes.filter(
        (recipe) => evaluateRecipe(recipe, ingredients, tools).cookable
      ),
    [ingredients, recipes, tools]
  );
  const displayedRecipes =
    activePageTab === 'ready'
      ? readyRecipes
      : activePageTab === 'favorites'
      ? recipes.filter((recipe) => recipe.favorite)
      : recipes;
  const isRecipeTab =
    activePageTab === 'ready' ||
    activePageTab === 'all' ||
    activePageTab === 'favorites';
  const pageTabCounts: Record<RecipesPageTab, number> = {
    ready: readyRecipes.length,
    all: recipes.length,
    favorites: recipes.filter((recipe) => recipe.favorite).length,
    cookbooks: collectedBooks.length,
    library: libraryBooks.length,
  };
  const recipesPageTabs =
    mode === 'cookbooks' ? cookbookPageTabs : myRecipesPageTabs;
  const ingredientNames = useMemo(
    () =>
      new Map(
        ingredients.map((ingredient) => [ingredient.id, ingredient.name])
      ),
    [ingredients]
  );
  const toolNames = useMemo(
    () => new Map(tools.map((tool) => [tool.id, tool.name])),
    [tools]
  );
  const filteredRecipes = useMemo(() => {
    const normalizedQuery = normalizeName(query);
    const parsedMaximumTime = Number(maximumTime);
    const hasMaximumTime =
      maximumTime.trim() !== '' &&
      Number.isFinite(parsedMaximumTime) &&
      parsedMaximumTime >= 0;
    return displayedRecipes.filter((recipe) => {
      const matchesQuery =
        !normalizedQuery ||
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
            `${recipe.prepTimeMinutes} min prep`,
            `${recipe.cookTimeMinutes} min cook`,
            `${recipeTotalTimeMinutes(recipe)} min total`,
          ].join(' ')
        ).includes(normalizedQuery);
      const recipeTime =
        timeFilter === 'prep'
          ? recipe.prepTimeMinutes
          : timeFilter === 'cook'
          ? recipe.cookTimeMinutes
          : recipeTotalTimeMinutes(recipe);
      return (
        matchesQuery && (!hasMaximumTime || recipeTime <= parsedMaximumTime)
      );
    });
  }, [
    displayedRecipes,
    ingredientNames,
    maximumTime,
    query,
    timeFilter,
    toolNames,
  ]);
  const groupValues = useMemo(
    () =>
      groupBy === 'none'
        ? []
        : [
            ...new Set(
              displayedRecipes.flatMap((recipe) =>
                recipeGroupLabels(recipe, groupBy)
              )
            ),
          ].sort((left, right) => left.localeCompare(right)),
    [displayedRecipes, groupBy]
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
  }, [activeGroup, filteredRecipes, groupBy, groupPresentation, groupValues]);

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
      nextIndex = (currentIndex - 1 + tabGroups.length) % tabGroups.length;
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
      <Breadcrumbs
        items={[
          { label: 'Recipes', to: '/recipes' },
          { label: mode === 'cookbooks' ? 'Cookbooks' : 'My Recipes' },
        ]}
      />
      <PageHeader
        title={mode === 'cookbooks' ? 'Cookbooks' : 'My Recipes'}
        navigationPath={
          mode === 'cookbooks' ? '/recipes/cookbooks' : '/recipes/my-recipes'
        }
        action={
          mode === 'recipes' ? (
            <Link
              aria-label="New recipe"
              className="btn btn-sm btn-primary-neutral wm-mobile-icon-action"
              to="/recipes/new"
            >
              <Plus aria-hidden="true" size={18} />
              <span className="wm-mobile-action-label">New recipe</span>
            </Link>
          ) : undefined
        }
      />

      <div className={styles.recipeToolbar}>
        {isRecipeTab ? (
          <label className={styles.recipeSearch}>
            <Search aria-hidden="true" size={18} />
            <span className="sr-only">Search recipes</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder="Search recipes"
            />
          </label>
        ) : null}
        <button
          ref={filterToggleRef}
          aria-label="Filters"
          aria-controls="recipe-filter-controls"
          aria-expanded={filtersExpanded}
          className={`btn btn-sm btn-secondary-neutral ${styles.filterToggle}`}
          type="button"
          onClick={() => setFiltersExpanded((current) => !current)}
        >
          <SlidersHorizontal aria-hidden="true" size={18} />
          <span className={styles.filterToggleLabel}>Filters</span>
        </button>
        {filtersExpanded ? (
          <button
            aria-label="Dismiss filters"
            className={styles.recipeFilterScrim}
            type="button"
            onClick={() => {
              setFiltersExpanded(false);
              filterToggleRef.current?.focus();
            }}
          />
        ) : null}
        <aside
          aria-label="Recipe filters"
          className={`${styles.recipeFilterControls} ${
            filtersExpanded ? styles.recipeFilterControlsOpen : ''
          }`}
          id="recipe-filter-controls"
        >
          <div className={styles.recipeFilterHeader}>
            <strong>Filters</strong>
            <button
              aria-label="Close filters"
              className={styles.recipeFilterClose}
              type="button"
              onClick={() => {
                setFiltersExpanded(false);
                filterToggleRef.current?.focus();
              }}
            >
              <X aria-hidden="true" size={20} />
            </button>
          </div>
          <div
            aria-label="Recipe sections"
            className={styles.pageTabs}
            role="tablist"
          >
            {recipesPageTabs.map((tab) => (
              <button
                aria-controls={`recipes-${tab.id}-panel`}
                aria-selected={activePageTab === tab.id}
                className="btn btn-sm btn-secondary-neutral"
                id={`recipes-${tab.id}-tab`}
                key={tab.id}
                role="tab"
                type="button"
                onClick={() => {
                  setActivePageTab(tab.id);
                  setActiveGroup('all');
                  setFiltersExpanded(false);
                }}
              >
                {tab.label}
                <span aria-hidden="true" className="wm-badge">
                  {pageTabCounts[tab.id]}
                </span>
              </button>
            ))}
          </div>
          {isRecipeTab ? (
            <div className={styles.recipeDetailedFilters}>
              <label className={styles.groupSelect}>
                Time
                <select
                  aria-label="Recipe time type"
                  value={timeFilter}
                  onChange={(event) =>
                    setTimeFilter(event.currentTarget.value as RecipeTimeFilter)
                  }
                >
                  <option value="prep">Prep time</option>
                  <option value="cook">Cook time</option>
                  <option value="total">Total time</option>
                </select>
              </label>
              <label className={styles.groupSelect}>
                Maximum minutes
                <input
                  className={styles.timeLimit}
                  min="0"
                  step="1"
                  type="number"
                  value={maximumTime}
                  onChange={(event) =>
                    setMaximumTime(event.currentTarget.value)
                  }
                />
              </label>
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
                <label
                  className={`${styles.groupSelect} ${styles.groupSelectButton}`}
                >
                  <span className="sr-only">Group by</span>
                  <select
                    aria-label="Group by"
                    value={groupBy}
                    onChange={(event) => {
                      setActiveGroup('all');
                      setGroupBy(event.currentTarget.value as RecipeGroupBy);
                    }}
                  >
                    <option value="none">Group by: None</option>
                    <option value="category">Group by: Category</option>
                    <option value="tag">Group by: Tag</option>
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
          ) : null}
        </aside>
        {isRecipeTab ? (
          <span className={`wm-badge ${styles.recipeResultCount}`}>
            {filteredRecipes.length} of {displayedRecipes.length} recipes
          </span>
        ) : null}
      </div>

      {activePageTab === 'cookbooks' ? (
        <section
          className={styles.bookSection}
          aria-labelledby="recipe-books-title"
          aria-live="polite"
          id="recipes-cookbooks-panel"
          role="tabpanel"
        >
          <div className={styles.sectionHeading}>
            <div>
              <p className="wm-eyebrow">Collections</p>
              <h2 id="recipe-books-title">Cookbooks</h2>
            </div>
            <div className={styles.headerActions}>
              <span className="wm-badge">{collectedBooks.length} books</span>
              <button
                className="btn btn-sm btn-primary-neutral"
                type="button"
                onClick={() => setBookDialogOpen(true)}
              >
                <Plus aria-hidden="true" size={18} />
                Create cookbook
              </button>
            </div>
          </div>
          {collectedBooks.length > 0 ? (
            <div className={styles.bookGrid}>
              {collectedBooks.map((book) => {
                const bookRecipes = recipes.filter((recipe) =>
                  recipe.bookIds.includes(book.id)
                );
                const readyRecipeCount = bookRecipes.filter((recipe) =>
                  readyRecipes.includes(recipe)
                ).length;
                return (
                  <article className="wm-card" key={book.id}>
                    <PreviewImage
                      className={styles.bookCover}
                      imageUrl={book.coverImageUrl}
                      name={`${book.title} cover`}
                    />
                    <p className="wm-eyebrow">
                      {book.source === 'library'
                        ? 'From the library'
                        : 'Your book'}
                    </p>
                    <h3>
                      <Link to={`/recipe-books/${encodeURIComponent(book.id)}`}>
                        {book.title}
                      </Link>
                    </h3>
                    <p>{book.description}</p>
                    <p>{book.category}</p>
                    <TagLinks tags={book.tags} />
                    {book.publication ? (
                      <p>
                        By {book.publication.author} · {book.publication.year}
                      </p>
                    ) : null}
                    <div className={styles.bookBadges}>
                      <span className="wm-badge">
                        {bookRecipes.length}{' '}
                        {bookRecipes.length === 1 ? 'recipe' : 'recipes'}
                      </span>
                      <span className="wm-badge">
                        {readyRecipeCount} ready to cook
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="wm-empty-state">
              <h2>No cookbooks in your collection</h2>
              <p>Create a cookbook or add one from the cookbook library.</p>
            </div>
          )}
        </section>
      ) : null}

      {activePageTab === 'library' ? (
        <section
          aria-labelledby="cookbook-library-title"
          id="recipes-library-panel"
          role="tabpanel"
        >
          <div className={styles.sectionHeading}>
            <div>
              <p className="wm-eyebrow">Discover collections</p>
              <h2 id="cookbook-library-title">Cookbook library</h2>
            </div>
            <span className="wm-badge">{libraryBooks.length} available</span>
          </div>
          <div className={styles.libraryList}>
            {libraryBooks.length > 0 ? (
              libraryBooks.map((book) => (
                <article className="wm-card" key={book.id}>
                  <PreviewImage
                    className={styles.libraryBookCover}
                    imageUrl={book.coverImageUrl}
                    name={`${book.title} cover`}
                  />
                  <div>
                    <h3>{book.title}</h3>
                    <p>{book.description}</p>
                    <p>{book.category}</p>
                    <TagLinks tags={book.tags} />
                    {book.publication ? (
                      <p>
                        By {book.publication.author} ·{' '}
                        {book.publication.publisher} · {book.publication.year}
                      </p>
                    ) : null}
                  </div>
                  <button
                    className="btn btn-sm btn-primary-neutral"
                    type="button"
                    onClick={() => void onAddLibraryBook(book.id)}
                  >
                    Add to collection
                  </button>
                </article>
              ))
            ) : (
              <div className="wm-empty-state">
                <h2>Library complete</h2>
                <p>Every cookbook is already in your collection.</p>
              </div>
            )}
          </div>
        </section>
      ) : null}

      {isRecipeTab ? (
        <section
          aria-labelledby={`recipes-${activePageTab}-tab`}
          id={`recipes-${activePageTab}-panel`}
          role="tabpanel"
        >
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
                          <Link
                            to={`/recipes/${encodeURIComponent(recipe.id)}`}
                          >
                            {recipe.title}
                          </Link>
                        </h3>
                        <p>
                          {recipe.category} · Serves {recipe.servings} ·{' '}
                          {recipe.prepTimeMinutes} min prep ·{' '}
                          {recipe.cookTimeMinutes} min cook ·{' '}
                          {recipeTotalTimeMinutes(recipe)} min total ·{' '}
                          {recipeCost(recipe)} estimated ·{' '}
                          {recipe.requiredIngredientIds.length} required
                          ingredients
                          {' · '}
                          {recipe.requiredToolIds.length} required tools
                        </p>
                        <RequiredItemBadges
                          ingredients={ingredients}
                          recipe={recipe}
                          tools={tools}
                        />
                        {recipe.tags.length > 0 ? (
                          <p className={styles.recipeTags}>
                            <TagLinks separator=" · " tags={recipe.tags} />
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
              <h2>
                {query
                  ? 'No matching recipes'
                  : activePageTab === 'favorites'
                  ? 'No favorite recipes yet'
                  : 'No recipes are ready to cook'}
              </h2>
              <p>
                {query
                  ? 'Try another search or add a new recipe.'
                  : activePageTab === 'favorites'
                  ? 'Favorite a recipe to keep it close at hand.'
                  : 'Add the required ingredients and tools to make a recipe ready.'}
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      {bookDialogOpen ? (
        <div className={styles.modalBackdrop}>
          <section
            aria-labelledby="recipe-book-dialog-title"
            aria-modal="true"
            className={styles.modal}
            role="dialog"
          >
            <div className={styles.modalHeader}>
              <div>
                <p className="wm-eyebrow">Build your collection</p>
                <h2 id="recipe-book-dialog-title">Create cookbook</h2>
              </div>
              <button
                aria-label="Close cookbook dialog"
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                onClick={() => setBookDialogOpen(false)}
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>
            <form
              className={styles.bookForm}
              onSubmit={(event) => {
                event.preventDefault();
                setBookError('');
                void onCreateBook(bookDraft)
                  .then(() => {
                    setBookDraft(emptyRecipeBookDraft);
                    setBookDialogOpen(false);
                  })
                  .catch((caught: unknown) =>
                    setBookError(
                      caught instanceof Error
                        ? caught.message
                        : 'Unable to create recipe book.'
                    )
                  );
              }}
            >
              <label>
                Title
                <input
                  required
                  value={bookDraft.title}
                  onChange={(event) => {
                    const title = event.currentTarget.value;
                    setBookDraft((current) => ({
                      ...current,
                      title,
                    }));
                  }}
                />
              </label>
              <label>
                Description
                <textarea
                  required
                  rows={4}
                  value={bookDraft.description}
                  onChange={(event) => {
                    const description = event.currentTarget.value;
                    setBookDraft((current) => ({
                      ...current,
                      description,
                    }));
                  }}
                />
              </label>
              <RecipeBookMetadataFields
                draft={bookDraft}
                onChange={setBookDraft}
              />
              <label>
                Cover image URL
                <input
                  required
                  type="url"
                  value={bookDraft.coverImageUrl ?? ''}
                  onChange={(event) => {
                    const coverImageUrl = event.currentTarget.value;
                    setBookDraft((current) => ({
                      ...current,
                      coverImageUrl: coverImageUrl || null,
                    }));
                  }}
                  placeholder="https://example.com/book-cover.jpg"
                />
              </label>
              {bookError ? <p role="alert">{bookError}</p> : null}
              <button className="btn btn-sm btn-primary-neutral" type="submit">
                Create recipe book
              </button>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}

interface RecipeBookDetailPageProps {
  book: RecipeBook;
  recipes: Recipe[];
  onRemove: (id: string) => Promise<void>;
  onSave: (id: string, draft: RecipeBookDraft) => Promise<void>;
}

interface RecipeBookChapterPageProps {
  book: RecipeBook;
  chapterId: string;
  recipes: Recipe[];
}

export function TagExplorerPage({
  ingredients,
  recipes,
  recipeBooks,
  selectedTag,
}: {
  ingredients: Ingredient[];
  recipes: Recipe[];
  recipeBooks: RecipeBook[];
  selectedTag: string | null;
}) {
  const taggedItems = [
    ...ingredients.map((ingredient) => ({
      id: `ingredient-${ingredient.id}`,
      name: ingredient.name,
      type: 'Ingredient',
      description: `${ingredient.category} · ${ingredient.location}`,
      tags: ingredient.tags,
      to: `/ingredients/${encodeURIComponent(ingredient.id)}`,
    })),
    ...recipes.map((recipe) => ({
      id: `recipe-${recipe.id}`,
      name: recipe.title,
      type: 'Recipe',
      description: `${recipe.category} · ${recipe.prepTimeMinutes} min prep · ${
        recipe.cookTimeMinutes
      } min cook · ${recipeTotalTimeMinutes(recipe)} min total`,
      tags: recipe.tags,
      to: `/recipes/${encodeURIComponent(recipe.id)}`,
    })),
    ...recipeBooks
      .filter((book) => book.inCollection)
      .map((book) => ({
        id: `recipe-book-${book.id}`,
        name: book.title,
        type: 'Cookbook',
        description: book.category,
        tags: book.tags,
        to: `/recipe-books/${encodeURIComponent(book.id)}`,
      })),
  ];
  const tagCloud = summarizeTags(taggedItems);
  const normalizedSelectedTag = selectedTag ? normalizeName(selectedTag) : null;
  const matchingItems = normalizedSelectedTag
    ? taggedItems.filter((item) =>
        item.tags.some((tag) => normalizeName(tag) === normalizedSelectedTag)
      )
    : [];
  const maxCount = Math.max(...tagCloud.map(({ count }) => count), 1);

  return (
    <>
      <Breadcrumbs items={[{ label: 'Tags' }]} />
      <PageHeader
        eyebrow="Explore your kitchen"
        title="Tags"
        description="Browse ingredients, recipes, and cookbooks by their shared tags."
      />
      <nav aria-label="Tag cloud" className={styles.tagCloud}>
        {tagCloud.map(({ tag, count }) => (
          <Link
            aria-current={tag === normalizedSelectedTag ? 'page' : undefined}
            aria-label={`${tag}, ${count} ${count === 1 ? 'item' : 'items'}`}
            key={tag}
            style={{ fontSize: `${0.9 + (count / maxCount) * 0.9}rem` }}
            to={`/tags/${encodeURIComponent(tag)}`}
          >
            {tag}
            <span aria-hidden="true">{count}</span>
          </Link>
        ))}
      </nav>
      {normalizedSelectedTag ? (
        <section
          aria-labelledby="tag-results-title"
          className={styles.tagResults}
        >
          <div className={styles.sectionHeading}>
            <div>
              <p className="wm-eyebrow">Selected tag</p>
              <h2 id="tag-results-title">{normalizedSelectedTag}</h2>
            </div>
            <span className="wm-badge">
              {matchingItems.length}{' '}
              {matchingItems.length === 1 ? 'item' : 'items'}
            </span>
          </div>
          {matchingItems.length > 0 ? (
            <div className={styles.tagResultGrid}>
              {matchingItems.map((item) => (
                <article className="wm-card" key={item.id}>
                  <span className="wm-badge">{item.type}</span>
                  <h3>
                    <Link to={item.to}>{item.name}</Link>
                  </h3>
                  <p>{item.description}</p>
                  <TagLinks tags={item.tags} />
                </article>
              ))}
            </div>
          ) : (
            <div className="wm-empty-state">
              <h2>No tagged items</h2>
              <p>No current items use this tag.</p>
            </div>
          )}
        </section>
      ) : (
        <div className="wm-empty-state">
          <h2>Choose a tag</h2>
          <p>Select a tag above to see every matching item.</p>
        </div>
      )}
    </>
  );
}

export function RecipeBookDetailPage({
  book,
  recipes,
  onRemove,
  onSave,
}: RecipeBookDetailPageProps) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<RecipeBookDraft>(() =>
    recipeBookDraftFor(book)
  );
  const [saveError, setSaveError] = useState('');
  const bookRecipes = recipes.filter((recipe) =>
    recipe.bookIds.includes(book.id)
  );
  const chapterRecipeIds = new Set(
    book.chapters.flatMap((chapter) => chapter.recipeIds)
  );
  const recipeSections =
    book.chapters.length > 0
      ? [
          ...book.chapters.map((chapter) => ({
            id: chapter.id,
            title: chapter.title,
            recipes: orderedChapterRecipeIds(chapter).flatMap(
              (id): Array<{ recipe: Recipe; pageNumber: number | null }> => {
                const recipe = bookRecipes.find(
                  (candidate) => candidate.id === id
                );
                return recipe
                  ? [
                      {
                        recipe,
                        pageNumber:
                          chapter.pageNumbers[id] !== undefined
                            ? chapter.pageNumbers[id]
                            : null,
                      },
                    ]
                  : [];
              }
            ),
          })),
          {
            id: 'unassigned',
            title: 'Other recipes',
            recipes: bookRecipes
              .filter((recipe) => !chapterRecipeIds.has(recipe.id))
              .map((recipe) => ({ recipe, pageNumber: null })),
          },
        ].filter((section) => section.recipes.length > 0)
      : [
          {
            id: 'all',
            title: '',
            recipes: bookRecipes.map((recipe) => ({
              recipe,
              pageNumber: null,
            })),
          },
        ];
  return (
    <>
      <Breadcrumbs
        items={[{ label: 'Recipes', to: '/recipes' }, { label: book.title }]}
      />
      <PageHeader
        eyebrow={
          book.source === 'library' ? 'Library recipe book' : 'Your recipe book'
        }
        title={book.title}
        description={book.description}
        navigationPath="/recipes"
        action={
          <div className={styles.headerActions}>
            <button
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => {
                setDraft(recipeBookDraftFor(book));
                setEditing(true);
              }}
            >
              <Pencil aria-hidden="true" size={18} />
              Edit cookbook
            </button>
            <button
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => {
                const verb = book.source === 'library' ? 'Remove' : 'Delete';
                if (window.confirm(`${verb} "${book.title}"?`)) {
                  void onRemove(book.id).then(() =>
                    navigate('/recipes/cookbooks')
                  );
                }
              }}
            >
              <Trash2 aria-hidden="true" size={18} />
              {book.source === 'library'
                ? 'Remove from collection'
                : 'Delete book'}
            </button>
          </div>
        }
      />
      <div className={styles.bookOverview}>
        <PreviewImage
          className={styles.bookDetailCover}
          imageUrl={book.coverImageUrl}
          name={`${book.title} cover`}
          variant="detail"
        />
        <dl className={`${styles.bookMetadata} wm-card`}>
          <div>
            <dt>Category</dt>
            <dd>{book.category}</dd>
          </div>
          <div>
            <dt>Tags</dt>
            <dd>
              <TagLinks tags={book.tags} />
            </dd>
          </div>
          {book.publication ? (
            <>
              <div>
                <dt>Author</dt>
                <dd>{book.publication.author}</dd>
              </div>
              <div>
                <dt>Publisher</dt>
                <dd>{book.publication.publisher}</dd>
              </div>
              <div>
                <dt>Publication year</dt>
                <dd>{book.publication.year}</dd>
              </div>
            </>
          ) : null}
        </dl>
      </div>
      <div className={styles.recipeBookSections}>
        {recipeSections.map((section) => (
          <section
            id={
              section.id === 'all' || section.id === 'unassigned'
                ? undefined
                : `chapter-${section.id}`
            }
            key={section.id}
          >
            {section.title ? (
              <h2>
                <Link
                  to={`/recipe-books/${encodeURIComponent(
                    book.id
                  )}/chapters/${encodeURIComponent(section.id)}`}
                >
                  {section.title}
                </Link>
              </h2>
            ) : null}
            <div className={styles.cookbookGrid}>
              {section.recipes.map(({ recipe, pageNumber }) => (
                <article className="wm-card" key={recipe.id}>
                  <RecipePreviewImage
                    className={styles.cookbookImage}
                    recipe={recipe}
                  />
                  <h3>
                    <Link
                      to={`/recipes/${encodeURIComponent(
                        recipe.id
                      )}?book=${encodeURIComponent(book.id)}`}
                    >
                      {recipe.title}
                    </Link>
                  </h3>
                  <p>
                    {recipe.category} · Serves {recipe.servings} ·{' '}
                    {recipe.prepTimeMinutes} min prep · {recipe.cookTimeMinutes}{' '}
                    min cook · {recipeTotalTimeMinutes(recipe)} min total
                  </p>
                  {pageNumber ? (
                    <span className="wm-badge">Page {pageNumber}</span>
                  ) : null}
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
      {bookRecipes.length === 0 ? (
        <div className="wm-empty-state">
          <h2>This recipe book is empty</h2>
          <p>Edit a recipe to add it to this book.</p>
        </div>
      ) : null}
      {editing ? (
        <div className={styles.modalBackdrop}>
          <section
            aria-labelledby="edit-recipe-book-dialog-title"
            aria-modal="true"
            className={styles.modal}
            role="dialog"
          >
            <div className={styles.modalHeader}>
              <h2 id="edit-recipe-book-dialog-title">Edit cookbook</h2>
              <button
                aria-label="Close cookbook dialog"
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                onClick={() => setEditing(false)}
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>
            <form
              className={styles.bookForm}
              onSubmit={(event) => {
                event.preventDefault();
                setSaveError('');
                void onSave(book.id, draft)
                  .then(() => setEditing(false))
                  .catch((caught: unknown) =>
                    setSaveError(
                      caught instanceof Error
                        ? caught.message
                        : 'Unable to update recipe book.'
                    )
                  );
              }}
            >
              <label>
                Title
                <input
                  required
                  value={draft.title}
                  onChange={(event) =>
                    setDraft({ ...draft, title: event.currentTarget.value })
                  }
                />
              </label>
              <label>
                Description
                <textarea
                  required
                  rows={4}
                  value={draft.description}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      description: event.currentTarget.value,
                    })
                  }
                />
              </label>
              <RecipeBookMetadataFields draft={draft} onChange={setDraft} />
              <label>
                Cover image URL
                <input
                  required
                  type="url"
                  value={draft.coverImageUrl ?? ''}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      coverImageUrl: event.currentTarget.value || null,
                    })
                  }
                />
              </label>
              <div className={styles.chapterEditor}>
                <div className={styles.sectionHeading}>
                  <div>
                    <h3>Chapters</h3>
                    <p>Organize this cookbook's recipes into sections.</p>
                  </div>
                  <button
                    className="btn btn-sm btn-secondary-neutral"
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        chapters: [
                          ...draft.chapters,
                          { title: '', recipeIds: [], pageNumbers: {} },
                        ],
                      })
                    }
                  >
                    <Plus aria-hidden="true" size={16} />
                    Add chapter
                  </button>
                </div>
                {draft.chapters.map((chapter, chapterIndex) => (
                  <fieldset key={chapter.id ?? `new-${chapterIndex}`}>
                    <div className={styles.chapterHeading}>
                      <label>
                        Chapter title
                        <input
                          required
                          value={chapter.title}
                          onChange={(event) => {
                            const title = event.currentTarget.value;
                            setDraft({
                              ...draft,
                              chapters: draft.chapters.map((candidate, index) =>
                                index === chapterIndex
                                  ? { ...candidate, title }
                                  : candidate
                              ),
                            });
                          }}
                        />
                      </label>
                      <button
                        aria-label={`Remove chapter ${
                          chapter.title || chapterIndex + 1
                        }`}
                        className="btn btn-sm btn-secondary-neutral"
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            chapters: draft.chapters.filter(
                              (_, index) => index !== chapterIndex
                            ),
                          })
                        }
                      >
                        <Trash2 aria-hidden="true" size={16} />
                      </button>
                    </div>
                    <div className={styles.chapterRecipes}>
                      {bookRecipes.map((recipe) => {
                        const recipeIndex = chapter.recipeIds.indexOf(
                          recipe.id
                        );
                        const selected = recipeIndex >= 0;
                        return (
                          <div
                            className={styles.chapterRecipeRow}
                            key={recipe.id}
                          >
                            <label className={styles.checkboxLabel}>
                              <input
                                checked={selected}
                                type="checkbox"
                                onChange={(event) => {
                                  const checked = event.currentTarget.checked;
                                  setDraft({
                                    ...draft,
                                    chapters: draft.chapters.map(
                                      (candidate, index) => ({
                                        ...candidate,
                                        recipeIds:
                                          index === chapterIndex && checked
                                            ? [
                                                ...candidate.recipeIds.filter(
                                                  (id) => id !== recipe.id
                                                ),
                                                recipe.id,
                                              ]
                                            : candidate.recipeIds.filter(
                                                (id) => id !== recipe.id
                                              ),
                                        pageNumbers: Object.fromEntries(
                                          Object.entries(
                                            candidate.pageNumbers
                                          ).filter(
                                            ([recipeId]) =>
                                              recipeId !== recipe.id
                                          )
                                        ),
                                      })
                                    ),
                                  });
                                }}
                              />
                              {recipe.title}
                            </label>
                            {selected ? (
                              <div className={styles.chapterRecipeControls}>
                                <label>
                                  Page
                                  <input
                                    aria-label={`${recipe.title} page number`}
                                    min="1"
                                    type="number"
                                    value={chapter.pageNumbers[recipe.id] ?? ''}
                                    onChange={(event) => {
                                      const value = event.currentTarget.value;
                                      setDraft({
                                        ...draft,
                                        chapters: draft.chapters.map(
                                          (candidate, index) =>
                                            index === chapterIndex
                                              ? {
                                                  ...candidate,
                                                  pageNumbers: {
                                                    ...Object.fromEntries(
                                                      Object.entries(
                                                        candidate.pageNumbers
                                                      ).filter(
                                                        ([recipeId]) =>
                                                          recipeId !== recipe.id
                                                      )
                                                    ),
                                                    ...(value
                                                      ? {
                                                          [recipe.id]:
                                                            Number(value),
                                                        }
                                                      : {}),
                                                  },
                                                }
                                              : candidate
                                        ),
                                      });
                                    }}
                                  />
                                </label>
                                <button
                                  aria-label={`Move ${recipe.title} up`}
                                  className="btn btn-sm btn-secondary-neutral"
                                  disabled={recipeIndex === 0}
                                  type="button"
                                  onClick={() => {
                                    const recipeIds = [...chapter.recipeIds];
                                    [
                                      recipeIds[recipeIndex - 1],
                                      recipeIds[recipeIndex],
                                    ] = [
                                      recipeIds[recipeIndex],
                                      recipeIds[recipeIndex - 1],
                                    ];
                                    setDraft({
                                      ...draft,
                                      chapters: draft.chapters.map(
                                        (candidate, index) =>
                                          index === chapterIndex
                                            ? { ...candidate, recipeIds }
                                            : candidate
                                      ),
                                    });
                                  }}
                                >
                                  <ChevronUp aria-hidden="true" size={16} />
                                </button>
                                <button
                                  aria-label={`Move ${recipe.title} down`}
                                  className="btn btn-sm btn-secondary-neutral"
                                  disabled={
                                    recipeIndex === chapter.recipeIds.length - 1
                                  }
                                  type="button"
                                  onClick={() => {
                                    const recipeIds = [...chapter.recipeIds];
                                    [
                                      recipeIds[recipeIndex],
                                      recipeIds[recipeIndex + 1],
                                    ] = [
                                      recipeIds[recipeIndex + 1],
                                      recipeIds[recipeIndex],
                                    ];
                                    setDraft({
                                      ...draft,
                                      chapters: draft.chapters.map(
                                        (candidate, index) =>
                                          index === chapterIndex
                                            ? { ...candidate, recipeIds }
                                            : candidate
                                      ),
                                    });
                                  }}
                                >
                                  <ChevronDown aria-hidden="true" size={16} />
                                </button>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </fieldset>
                ))}
              </div>
              {saveError ? <p role="alert">{saveError}</p> : null}
              <button className="btn btn-sm btn-primary-neutral" type="submit">
                Save cookbook
              </button>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}

export function RecipeBookChapterPage({
  book,
  chapterId,
  recipes,
}: RecipeBookChapterPageProps) {
  const chapter = book.chapters.find((candidate) => candidate.id === chapterId);

  if (!chapter) {
    return (
      <>
        <Breadcrumbs
          items={[
            { label: 'Recipes', to: '/recipes' },
            {
              label: book.title,
              to: `/recipe-books/${encodeURIComponent(book.id)}`,
            },
            { label: 'Chapter not found' },
          ]}
        />
        <div className="wm-empty-state">
          <h1>Chapter not found</h1>
          <p>This chapter is not part of {book.title}.</p>
          <Link to={`/recipe-books/${encodeURIComponent(book.id)}`}>
            Return to {book.title}
          </Link>
        </div>
      </>
    );
  }

  const chapterRecipes = orderedChapterRecipeIds(chapter).flatMap(
    (recipeId) => {
      const recipe = recipes.find(
        (candidate) =>
          candidate.id === recipeId && candidate.bookIds.includes(book.id)
      );
      return recipe ? [recipe] : [];
    }
  );

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Recipes', to: '/recipes' },
          {
            label: book.title,
            to: `/recipe-books/${encodeURIComponent(book.id)}`,
          },
          { label: chapter.title },
        ]}
      />
      <PageHeader
        eyebrow={book.title}
        title={chapter.title}
        description={`${chapterRecipes.length} ${
          chapterRecipes.length === 1 ? 'recipe' : 'recipes'
        } in this chapter.`}
        navigationPath="/recipes"
      />
      {chapterRecipes.length > 0 ? (
        <div className={styles.cookbookGrid}>
          {chapterRecipes.map((recipe) => {
            const pageNumber = chapter.pageNumbers[recipe.id];
            return (
              <article className="wm-card" key={recipe.id}>
                <RecipePreviewImage
                  className={styles.cookbookImage}
                  recipe={recipe}
                />
                <h2>
                  <Link
                    to={`/recipes/${encodeURIComponent(
                      recipe.id
                    )}?book=${encodeURIComponent(book.id)}`}
                  >
                    {recipe.title}
                  </Link>
                </h2>
                <p>
                  {recipe.category} · Serves {recipe.servings} ·{' '}
                  {recipe.prepTimeMinutes} min prep · {recipe.cookTimeMinutes}{' '}
                  min cook · {recipeTotalTimeMinutes(recipe)} min total
                </p>
                {pageNumber ? (
                  <span className="wm-badge">Page {pageNumber}</span>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="wm-empty-state">
          <h2>No recipes in this chapter</h2>
          <p>Add recipes to this chapter from the cookbook editor.</p>
        </div>
      )}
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
  prepTimeMinutes: 10,
  cookTimeMinutes: 30,
  estimatedCostPerServing: 2.5,
  requiredIngredientIds: [],
  optionalIngredientIds: [],
  ingredientQuantities: [],
  requiredToolIds: [],
  bookIds: [],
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
        prepTimeMinutes: recipe.prepTimeMinutes,
        cookTimeMinutes: recipe.cookTimeMinutes,
        estimatedCostPerServing: recipe.estimatedCostPerServing,
        requiredIngredientIds: [...recipe.requiredIngredientIds],
        optionalIngredientIds: [...recipe.optionalIngredientIds],
        ingredientQuantities: recipe.ingredientQuantities.map((amount) => ({
          ...amount,
        })),
        requiredToolIds: [...recipe.requiredToolIds],
        bookIds: [...recipe.bookIds],
        tags: [...recipe.tags],
      }
    : emptyDraft;
}

export function RecipeEditorPage({
  ingredients,
  tools,
  recipeBooks,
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
      navigate('/recipes/my-recipes');
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Unable to save recipe.'
      );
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
    } else if (
      event.key === 'Backspace' &&
      !tagInput &&
      draft.tags.length > 0
    ) {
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
        requiredIngredientIds.includes(id) ||
        optionalIngredientIds.includes(id);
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
        navigationPath="/recipes"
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
                  category: category === customCategoryValue ? '' : category,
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
            Prep time (minutes)
            <input
              min="1"
              required
              step="1"
              type="number"
              value={draft.prepTimeMinutes}
              onChange={(event) => {
                const prepTimeMinutes = Number(event.currentTarget.value);
                setDraft((current) => ({ ...current, prepTimeMinutes }));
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
                const estimatedCostPerServing = Number(
                  event.currentTarget.value
                );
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
            placeholder={
              'One step per line\nPrepare ingredients\nCook and serve'
            }
            rows={5}
          />
        </label>

        <div className={styles.requirements}>
          <fieldset className={styles.picker}>
            <legend>Recipe books</legend>
            {recipeBooks.length > 0 ? (
              recipeBooks.map((book) => (
                <label className={styles.checkboxLabel} key={book.id}>
                  <input
                    checked={draft.bookIds.includes(book.id)}
                    type="checkbox"
                    onChange={(event) => {
                      const checked = event.currentTarget.checked;
                      setDraft((current) => ({
                        ...current,
                        bookIds: checked
                          ? [...current.bookIds, book.id]
                          : current.bookIds.filter((id) => id !== book.id),
                      }));
                    }}
                  />
                  <span>{book.title}</span>
                </label>
              ))
            ) : (
              <p>Create or add a recipe book to organize this recipe.</p>
            )}
          </fieldset>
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
          <button
            className="btn btn-sm btn-primary-neutral"
            type="submit"
            disabled={saving}
          >
            {saving ? 'Saving...' : recipe ? 'Update recipe' : 'Save recipe'}
          </button>
          <Link
            className="btn btn-sm btn-secondary-neutral"
            to="/recipes/my-recipes"
          >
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
                    <span className="sr-only">{item.name} estimated cost</span>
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
              onChange={(event) =>
                onToggle(item.id, event.currentTarget.checked)
              }
            />
            {item.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
