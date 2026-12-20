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
  Info,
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
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import styles from './feature-recipes.module.css';
import { currentMealPlanDateKeys } from './meal-plan';
import { RecipeCard } from './recipe-card';
import { TagLinks } from './tag-links';

/** Props for {@link HomePage}. */
interface RecipeFeatureProps {
  /** All ingredients, used for readiness, stock and shopping counts. */
  ingredients: Ingredient[];
  /** The stored leftovers, shown as a count. */
  leftovers: Leftover[];
  /** All meal plan entries; only those in the current week are counted. */
  mealPlanEntries: MealPlanEntry[];
  /** All cooking tools, used to work out which recipes are ready to cook. */
  tools: CookingTool[];
  /** All recipes. */
  recipes: Recipe[];
}

/** Props for {@link RecipesPage}. */
interface RecipesPageProps {
  /** All recipes. */
  recipes: Recipe[];
  /** All recipe books, both collected and in the library. */
  recipeBooks: RecipeBook[];
  /** All ingredients, used for readiness, search and requirement badges. */
  ingredients: Ingredient[];
  /** All tools, used for readiness, search and requirement badges. */
  tools: CookingTool[];
  /** Called when the user confirms deleting a recipe, with its ID. */
  onDelete: (id: string) => Promise<void>;
  /** Called when the user adds a library cookbook to their collection. */
  onAddLibraryBook: (id: string) => Promise<void>;
  /**
   * Called when the user submits the new cookbook form. A rejection is shown
   * in the form.
   */
  onCreateBook: (draft: RecipeBookDraft) => Promise<void>;
  /**
   * Which page to show: the user's recipes or their cookbooks and the
   * cookbook library. Defaults to `'recipes'`.
   */
  mode?: 'recipes' | 'cookbooks';
}

/** Props for {@link RecipeEditorPage}. */
interface RecipeEditorPageProps {
  /** All ingredients the recipe can require or use optionally. */
  ingredients: Ingredient[];
  /** All tools the recipe can require. */
  tools: CookingTool[];
  /** All recipe books the recipe can be added to. */
  recipeBooks: RecipeBook[];
  /** The recipe to edit. When omitted, the page creates a new recipe. */
  recipe?: Recipe;
  /**
   * Called when the user saves, with the draft and the ID of the recipe being
   * edited, or `undefined` for a new recipe. On success the page navigates to
   * the recipe list; a rejection is shown on the page.
   */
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

/** Returns an editable copy of a recipe book, with nested values copied. */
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

/**
 * Lets the user edit a recipe book's category, tags and, for a digital
 * edition of a published cookbook, its author, publisher and year.
 *
 * Each edit calls `onChange` with an updated copy of `draft`.
 */
export function RecipeBookMetadataFields({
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

/**
 * Returns a recipe's estimated cost formatted as US dollars.
 *
 * @param recipe - The recipe to price.
 * @param servings - The number of servings to price. Defaults to the
 *   recipe's own `servings`.
 */
function recipeCost(
  recipe: Pick<Recipe, 'estimatedCostPerServing' | 'servings'>,
  servings = recipe.servings
) {
  return currencyFormatter.format(estimatedRecipeCost(recipe, servings));
}

/**
 * Shows how many of a recipe's required ingredients are available and how
 * many of its required tools are owned.
 */
export function RequiredItemBadges({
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

/**
 * Shows the home overview: counts of leftovers, recipes ready to cook, meals
 * planned this week, shopping list items and out-of-stock or low ingredients,
 * each linking to its page.
 */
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
          </span>{' '}
          <span>leftovers stored</span>
        </Link>
        <Link className={`${styles.summaryCard} wm-stat-card`} to="/recipes">
          <span className={styles.summaryValue}>
            <CheckCircle2 aria-hidden="true" size={22} />
            <strong>{readyRecipeCount}</strong>
          </span>{' '}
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
            </span>{' '}
            <span>meals planned this week</span>
          </Link>
          <Link
            className={`${styles.summaryCard} wm-stat-card`}
            to="/meal-plan/shopping-list"
          >
            <span className={styles.summaryValue}>
              <ShoppingCart aria-hidden="true" size={22} />
              <strong>{shoppingListItemCount}</strong>
            </span>{' '}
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
            </span>{' '}
            <span>ingredients out of stock</span>
          </Link>
          <Link
            className={`${styles.summaryCard} wm-stat-card`}
            to="/ingredients"
          >
            <span className={styles.summaryValue}>
              <AlertCircle aria-hidden="true" size={22} />
              <strong>{lowStockIngredientCount}</strong>
            </span>{' '}
            <span>ingredients running low</span>
          </Link>
        </div>
      </section>
    </>
  );
}

/** Props for {@link RecipeDetailPage}. */
interface RecipeDetailPageProps {
  /** The recipe to show. When `undefined`, a "not found" message is shown. */
  recipe?: Recipe;
  /** All ingredients, used for readiness, names and instruction links. */
  ingredients: Ingredient[];
  /** All tools, used for readiness, names and instruction links. */
  tools: CookingTool[];
  /** All recipes, used to list the recipes in the cookbook navigation. */
  recipes: Recipe[];
  /** All recipe books, used to find the cookbook to navigate within. */
  recipeBooks: RecipeBook[];
  /**
   * The ID of the cookbook the user came from. When omitted or not a
   * collected book containing the recipe, the first collected book containing
   * it is used, if any.
   */
  activeBookId?: string;
  /**
   * Called when the user toggles the favorite button, with the recipe ID and
   * the new favorite state. When omitted, the button does nothing.
   */
  onToggleFavorite?: (id: string, favorite: boolean) => Promise<void>;
}

/** A cooking technique described on the cooking action wiki. */
interface CookingAction {
  /** The stable ID, also used as the action's anchor on the wiki page. */
  id: string;
  /** The display name. */
  title: string;
  /**
   * The words, matched case-insensitively, that link to this action in recipe
   * instructions.
   */
  aliases: string[];
  /** A short explanation of the technique. */
  description: string;
}

const cookingActions: CookingAction[] = [
  {
    id: 'bake',
    title: 'Bake',
    aliases: ['bake', 'bakes', 'baked', 'baking'],
    description:
      'Cook food with dry, enclosed heat in an oven. Preheat the oven before timing begins.',
  },
  {
    id: 'boil',
    title: 'Boil',
    aliases: ['boil', 'boils', 'boiled', 'boiling'],
    description:
      'Heat a liquid until large bubbles continuously rise and break at the surface.',
  },
  {
    id: 'braise',
    title: 'Braise',
    aliases: ['braise', 'braises', 'braised', 'braising'],
    description:
      'Brown food first, then cook it slowly in a covered pot with a small amount of liquid.',
  },
  {
    id: 'brown',
    title: 'Brown',
    aliases: ['brown', 'browns', 'browned', 'browning'],
    description:
      'Cook the surface until it develops a deeper color and richer flavor without burning.',
  },
  {
    id: 'chop',
    title: 'Chop',
    aliases: ['chop', 'chops', 'chopped', 'chopping'],
    description:
      'Cut an ingredient into pieces of roughly the requested size; uniformity matters more than exact shape.',
  },
  {
    id: 'coat',
    title: 'Coat',
    aliases: ['coat', 'coats', 'coated', 'coating'],
    description:
      'Cover the surface of an ingredient evenly with oil, seasoning, sauce, or another mixture.',
  },
  {
    id: 'cook',
    title: 'Cook',
    aliases: ['cook', 'cooks', 'cooked', 'cooking'],
    description:
      'Apply heat until the food reaches the texture, temperature, or doneness described by the recipe.',
  },
  {
    id: 'cover',
    title: 'Cover',
    aliases: ['cover', 'covers', 'covered', 'covering'],
    description:
      'Place a lid over the cookware to retain heat and moisture while food cooks.',
  },
  {
    id: 'crack',
    title: 'Crack',
    aliases: ['crack', 'cracks', 'cracked', 'cracking'],
    description:
      'Break an eggshell cleanly and open it without dropping shell fragments into the food.',
  },
  {
    id: 'cream',
    title: 'Cream',
    aliases: ['cream', 'creams', 'creamed', 'creaming'],
    description:
      'Beat softened fat and sugar together until the mixture becomes pale, smooth, and airy.',
  },
  {
    id: 'cut',
    title: 'Cut',
    aliases: ['cut', 'cuts', 'cutting'],
    description:
      'Divide an ingredient with a knife using the size and shape requested by the recipe.',
  },
  {
    id: 'dice',
    title: 'Dice',
    aliases: ['dice', 'dices', 'diced', 'dicing'],
    description:
      'Cut an ingredient into small, evenly sized cubes so the pieces cook at a similar rate.',
  },
  {
    id: 'drain',
    title: 'Drain',
    aliases: ['drain', 'drains', 'drained', 'draining'],
    description:
      'Remove unwanted liquid from food using a colander, sieve, or carefully tilted pan.',
  },
  {
    id: 'flip',
    title: 'Flip',
    aliases: ['flip', 'flips', 'flipped', 'flipping'],
    description:
      'Turn food over so its other side contacts the cooking surface and cooks evenly.',
  },
  {
    id: 'fluff',
    title: 'Fluff',
    aliases: ['fluff', 'fluffs', 'fluffed', 'fluffing'],
    description:
      'Gently separate cooked grains with a fork so steam escapes without crushing them.',
  },
  {
    id: 'fold',
    title: 'Fold',
    aliases: ['fold', 'folds', 'folded', 'folding'],
    description:
      'Combine a light mixture with a heavier one using broad, gentle turns that preserve trapped air.',
  },
  {
    id: 'fry',
    title: 'Fry',
    aliases: ['fry', 'fries', 'fried', 'frying'],
    description:
      'Cook food in hot fat or oil until the surface browns and the center reaches the desired doneness.',
  },
  {
    id: 'heat',
    title: 'Heat',
    aliases: ['heat', 'heats', 'heated', 'heating'],
    description:
      'Raise the temperature of food or cookware to the level specified before continuing.',
  },
  {
    id: 'knead',
    title: 'Knead',
    aliases: ['knead', 'kneads', 'kneaded', 'kneading'],
    description:
      'Work dough by pressing, stretching, and folding it until it becomes smooth and elastic.',
  },
  {
    id: 'melt',
    title: 'Melt',
    aliases: ['melt', 'melts', 'melted', 'melting'],
    description:
      'Warm a solid fat or ingredient gently until it becomes liquid without browning or burning.',
  },
  {
    id: 'mince',
    title: 'Mince',
    aliases: ['mince', 'minces', 'minced', 'mincing'],
    description:
      'Cut an ingredient into very fine pieces so its flavor disperses throughout the dish.',
  },
  {
    id: 'mix',
    title: 'Mix',
    aliases: ['mix', 'mixes', 'mixed', 'mixing'],
    description:
      'Combine ingredients until they are distributed as evenly as the recipe requires.',
  },
  {
    id: 'preheat',
    title: 'Preheat',
    aliases: ['preheat', 'preheats', 'preheated', 'preheating'],
    description:
      'Bring an oven or piece of cookware to the requested temperature before adding food.',
  },
  {
    id: 'reduce',
    title: 'Reduce',
    aliases: ['reduce', 'reduces', 'reduced', 'reducing'],
    description:
      'Simmer a liquid so water evaporates and the flavor and consistency become more concentrated.',
  },
  {
    id: 'rest',
    title: 'Rest',
    aliases: ['rest', 'rests', 'rested', 'resting'],
    description:
      'Leave food or dough undisturbed for the specified time so moisture, heat, or structure can settle.',
  },
  {
    id: 'rise',
    title: 'Rise',
    aliases: ['rise', 'rises', 'rose', 'risen', 'rising'],
    description:
      'Let yeast dough expand in a warm, draft-free place until it reaches the requested size.',
  },
  {
    id: 'roast',
    title: 'Roast',
    aliases: ['roast', 'roasts', 'roasted', 'roasting'],
    description:
      'Cook uncovered with dry oven heat, usually at a higher temperature to encourage browning.',
  },
  {
    id: 'scramble',
    title: 'Scramble',
    aliases: ['scramble', 'scrambles', 'scrambled', 'scrambling'],
    description:
      'Cook beaten eggs while stirring and folding them into soft curds.',
  },
  {
    id: 'season',
    title: 'Season',
    aliases: ['season', 'seasons', 'seasoned', 'seasoning'],
    description:
      'Add salt, pepper, herbs, or spices gradually, tasting when it is safe to do so.',
  },
  {
    id: 'sear',
    title: 'Sear',
    aliases: ['sear', 'sears', 'seared', 'searing'],
    description:
      'Brown the surface quickly in a very hot pan before continuing with another cooking method.',
  },
  {
    id: 'simmer',
    title: 'Simmer',
    aliases: ['simmer', 'simmers', 'simmered', 'simmering'],
    description:
      'Keep liquid just below a boil, with small bubbles rising gently rather than rolling vigorously.',
  },
  {
    id: 'shape',
    title: 'Shape',
    aliases: ['shape', 'shapes', 'shaped', 'shaping'],
    description:
      'Form food or dough into the size and outline requested while handling it as gently as practical.',
  },
  {
    id: 'shred',
    title: 'Shred',
    aliases: ['shred', 'shreds', 'shredded', 'shredding'],
    description:
      'Pull or cut cooked food into narrow strands using forks, fingers, or a grater as appropriate.',
  },
  {
    id: 'slice',
    title: 'Slice',
    aliases: ['slice', 'slices', 'sliced', 'slicing'],
    description:
      'Cut an ingredient into broad, flat pieces of a consistent thickness.',
  },
  {
    id: 'stir',
    title: 'Stir',
    aliases: ['stir', 'stirs', 'stirred', 'stirring'],
    description:
      'Move a spoon or utensil through a mixture to combine it and distribute heat evenly.',
  },
  {
    id: 'stir-fry',
    title: 'Stir-fry',
    aliases: ['stir-fry', 'stir-fries', 'stir-fried', 'stir-frying'],
    description:
      'Cook small pieces quickly over high heat while continuously moving them through a lightly oiled pan or wok.',
  },
  {
    id: 'toss',
    title: 'Toss',
    aliases: ['toss', 'tosses', 'tossed', 'tossing'],
    description:
      'Lift and turn ingredients together gently so a sauce or seasoning coats them evenly.',
  },
  {
    id: 'warm',
    title: 'Warm',
    aliases: ['warm', 'warms', 'warmed', 'warming'],
    description:
      'Heat food gently until it is pleasantly hot without substantially cooking or browning it.',
  },
  {
    id: 'whisk',
    title: 'Whisk',
    aliases: ['whisk', 'whisks', 'whisked', 'whisking'],
    description:
      'Beat ingredients rapidly to combine them, smooth lumps, or incorporate air.',
  },
];

const cookingActionSections = [
  {
    id: 'preparation',
    title: 'Preparation',
    description:
      'Knife work and ingredient preparation before heat or mixing begins.',
    image: {
      src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Chopping%20vegetables%20Our%20Community%20Place%20Harrisonburg%20VA%20April%202008.jpg?width=960',
      alt: 'A cook chopping fresh vegetables on a cutting board.',
      creator: 'Artaxerxes',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:Chopping_vegetables_Our_Community_Place_Harrisonburg_VA_April_2008.jpg',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    },
    actionIds: [
      'chop',
      'coat',
      'crack',
      'cut',
      'dice',
      'drain',
      'mince',
      'shape',
      'shred',
      'slice',
    ],
  },
  {
    id: 'mixing-and-dough',
    title: 'Mixing & dough',
    description:
      'Ways to combine ingredients and build batters, mixtures, and doughs.',
    image: {
      src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Kids%20Cooking%20%28Team%20Nutrition%29%20%2820210820-FNS-UNC-0026%29.jpg?width=960',
      alt: 'A close-up view of eggs being whisked in a mixing bowl.',
      creator: 'USDAgov',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:Kids_Cooking_(Team_Nutrition)_(20210820-FNS-UNC-0026).jpg',
      license: 'Public domain',
      licenseUrl: 'https://commons.wikimedia.org/wiki/Commons:Public_domain',
    },
    actionIds: [
      'cream',
      'fold',
      'knead',
      'mix',
      'rest',
      'rise',
      'stir',
      'toss',
      'whisk',
    ],
  },
  {
    id: 'stovetop-cooking',
    title: 'Stovetop cooking',
    description:
      'Techniques that cook food directly on the hob, usually in a pan or pot.',
    image: {
      src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Cooking%20with%20a%20wok%20on%20an%20outdoor%20stove%205.jpg?width=960',
      alt: 'Tomato and eggs cooking in a wok over an outdoor stove.',
      creator: 'Mx. Granger',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:Cooking_with_a_wok_on_an_outdoor_stove_5.jpg',
      license: 'CC0 1.0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0',
    },
    actionIds: [
      'boil',
      'braise',
      'brown',
      'cook',
      'cover',
      'flip',
      'fry',
      'heat',
      'melt',
      'reduce',
      'scramble',
      'sear',
      'simmer',
      'stir-fry',
      'warm',
    ],
  },
  {
    id: 'oven-cooking',
    title: 'Oven cooking',
    description:
      'Methods and setup steps for cooking with enclosed, indirect heat.',
    image: {
      src: 'https://commons.wikimedia.org/wiki/Special:FilePath/A%20man%20baking%20bread%2001.jpg?width=960',
      alt: 'A baker placing shaped bread into an oven.',
      creator: 'Creative Gurus',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:A_man_baking_bread_01.jpg',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    },
    actionIds: ['bake', 'preheat', 'roast'],
  },
  {
    id: 'finishing',
    title: 'Finishing',
    description:
      'Final handling, seasoning, and resting steps that complete a dish.',
    image: {
      src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Man%20seasoning%20fried%20seafood.jpg?width=960',
      alt: 'A cook seasoning freshly fried seafood.',
      creator: 'Ladislau Karèn Voutcaris',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:Man_seasoning_fried_seafood.jpg',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    },
    actionIds: ['fluff', 'season'],
  },
] as const;

const cookingToolDescriptions: Record<string, string> = {
  "chef's knife":
    'A versatile, broad-bladed knife for chopping, slicing, dicing, and mincing.',
  'cutting board':
    'A stable work surface that protects counters and knife edges while preparing ingredients.',
  'dutch oven':
    'A heavy, lidded pot that retains heat well for braising, stewing, baking, and slow cooking.',
  'food storage container':
    'A sealable container for safely storing prepared ingredients, leftovers, and make-ahead meals.',
  'frying pan':
    'A shallow, wide pan for frying, searing, browning, and reducing liquids.',
  'mixing bowl':
    'A deep bowl with room to combine, whisk, fold, or toss ingredients without spilling.',
  oven: 'An enclosed appliance that cooks food with controlled, indirect heat for baking and roasting.',
  saucepan:
    'A deep, handled pan for boiling, simmering, reheating, and making sauces.',
  'slow cooker':
    'A countertop appliance that cooks food gently over several hours with minimal attention.',
  spatula:
    'A flat utensil for lifting, turning, folding, scraping, and spreading food.',
  whisk:
    'A looped-wire utensil for beating air into ingredients and combining liquids smoothly.',
  wok: 'A deep, rounded pan that concentrates heat for fast stir-frying, tossing, steaming, and frying.',
};

const cookingToolSectionOrder = [
  'Preparation',
  'Cookware',
  'Appliances',
  'Utensils',
  'Containers',
] as const;

/**
 * Returns the wiki description of a tool: the curated description for its
 * name, else its notes, else a generic sentence naming its category.
 */
function cookingToolDescription(tool: CookingTool): string {
  const curatedDescription = cookingToolDescriptions[normalizeName(tool.name)];
  if (curatedDescription) {
    return curatedDescription;
  }
  if (tool.notes.trim()) {
    return tool.notes;
  }
  return `A ${tool.category.toLocaleLowerCase()} tool in your cooking inventory.`;
}

/** Returns the element ID of a tool's entry on the cooking tools wiki. */
function cookingToolAnchor(toolId: string): string {
  return `tool-${toolId}`;
}

/**
 * Returns the cooking action with an ID.
 *
 * @throws `Error` if no cooking action has the ID.
 */
function cookingActionForId(id: string): CookingAction {
  const action = cookingActions.find((candidate) => candidate.id === id);
  if (!action) {
    throw new Error(`Unknown cooking action: ${id}`);
  }
  return action;
}

/** Returns a string with regular expression special characters escaped. */
function escapeRegularExpression(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Splits a recipe instruction into text and links for the recipe's
 * ingredients, its required tools and cooking actions mentioned in it.
 *
 * Matches are whole words, case-insensitive, and prefer the longest phrase.
 * When a phrase names several targets, an ingredient wins; otherwise a tool
 * wins after words such as "a", "the" or "using", and an action wins
 * elsewhere.
 *
 * @param instruction - The instruction text.
 * @param recipe - The recipe, whose required and optional ingredients and
 *   required tools can be linked.
 * @param ingredients - All ingredients, used to look up names.
 * @param tools - All tools, used to look up names.
 * @returns The instruction as text pieces and `Link` elements, in order.
 */
function instructionWithLinks(
  instruction: string,
  recipe: Recipe,
  ingredients: Ingredient[],
  tools: CookingTool[]
): ReactNode[] {
  const targets = new Map<
    string,
    { action?: string; ingredient?: string; tool?: string }
  >();
  const ingredientIds = new Set([
    ...recipe.requiredIngredientIds,
    ...recipe.optionalIngredientIds,
  ]);
  const toolIds = new Set(recipe.requiredToolIds);

  for (const ingredient of ingredients.filter(({ id }) =>
    ingredientIds.has(id)
  )) {
    const phrase = ingredient.name.toLocaleLowerCase();
    targets.set(phrase, {
      ...targets.get(phrase),
      ingredient: `/ingredients/${encodeURIComponent(ingredient.id)}`,
    });
  }
  for (const tool of tools.filter(({ id }) => toolIds.has(id))) {
    const phrase = tool.name.toLocaleLowerCase();
    targets.set(phrase, {
      ...targets.get(phrase),
      tool: `/cooking-tools#${cookingToolAnchor(tool.id)}`,
    });
  }
  for (const action of cookingActions) {
    for (const alias of action.aliases) {
      const normalizedAlias = alias.toLocaleLowerCase();
      targets.set(normalizedAlias, {
        ...targets.get(normalizedAlias),
        action: `/cooking-actions#${action.id}`,
      });
    }
  }

  const phrases = [...targets.keys()].sort((left, right) => {
    return right.length - left.length;
  });
  if (phrases.length === 0) {
    return [instruction];
  }
  const pattern = new RegExp(
    `\\b(${phrases.map(escapeRegularExpression).join('|')})\\b`,
    'gi'
  );

  const parts: ReactNode[] = [];
  let previousIndex = 0;
  let match = pattern.exec(instruction);
  while (match) {
    if (match.index > previousIndex) {
      parts.push(instruction.slice(previousIndex, match.index));
    }
    const text = match[0];
    const candidates = targets.get(text.toLocaleLowerCase());
    const toolContext = /\b(?:a|an|the|use|using|with)\s+$/i.test(
      instruction.slice(0, match.index)
    );
    const target =
      candidates?.ingredient ??
      (toolContext ? candidates?.tool : candidates?.action) ??
      candidates?.tool ??
      candidates?.action;
    parts.push(
      target ? (
        <Link key={`${text}-${match.index}`} to={target}>
          {text}
        </Link>
      ) : (
        text
      )
    );
    previousIndex = pattern.lastIndex;
    match = pattern.exec(instruction);
  }
  if (previousIndex < instruction.length) {
    parts.push(instruction.slice(previousIndex));
  }
  return parts;
}

/**
 * Returns whether a wiki page's index is open, and a setter for it.
 *
 * The index starts open on screens wider than `52rem` and follows that media
 * query as it changes. When the URL hash changes, the element with that ID is
 * focused and scrolled into view on the next animation frame.
 */
function useCookingWikiNavigation() {
  const { hash } = useLocation();
  const [indexOpen, setIndexOpen] = useState(
    () =>
      typeof window.matchMedia !== 'function' ||
      !window.matchMedia('(max-width: 52rem)').matches
  );

  useEffect(() => {
    if (!hash) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(hash.slice(1));
      target?.focus();
      target?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia('(max-width: 52rem)');
    const updateIndex = () => setIndexOpen(!mediaQuery.matches);
    mediaQuery.addEventListener('change', updateIndex);
    return () => mediaQuery.removeEventListener('change', updateIndex);
  }, []);

  return { indexOpen, setIndexOpen };
}

/**
 * Shows the cooking action wiki: each technique, grouped into illustrated
 * sections, with an index.
 */
export function CookingActionsPage() {
  const { indexOpen, setIndexOpen } = useCookingWikiNavigation();

  return (
    <>
      <PageHeader
        title="Cooking action wiki"
        navigationPath="/cooking-actions"
      />
      <p className={styles.cookingActionsIntro}>
        A quick reference for the techniques linked from recipe instructions.
      </p>
      <div className={styles.cookingActionsLayout}>
        <aside className={styles.cookingActionsIndex}>
          <details
            className={styles.cookingActionsIndexDetails}
            open={indexOpen}
            onToggle={(event) => setIndexOpen(event.currentTarget.open)}
          >
            <summary>Cooking action index</summary>
            <nav aria-label="Cooking action index">
              <h2>On this page</h2>
              {cookingActionSections.map((section) => (
                <section key={section.id}>
                  <h3>
                    <Link to={`/cooking-actions#${section.id}`}>
                      {section.title}
                    </Link>
                  </h3>
                  <ul>
                    {section.actionIds.map((actionId) => {
                      const action = cookingActionForId(actionId);
                      return (
                        <li key={action.id}>
                          <Link to={`/cooking-actions#${action.id}`}>
                            {action.title}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </nav>
          </details>
        </aside>
        <div className={styles.cookingActionsList}>
          {cookingActionSections.map((section) => (
            <section
              aria-labelledby={`${section.id}-title`}
              className={styles.cookingActionSection}
              id={section.id}
              key={section.id}
              tabIndex={-1}
            >
              <h2 id={`${section.id}-title`}>{section.title}</h2>
              <p className={styles.cookingActionSectionDescription}>
                {section.description}
              </p>
              <figure className={styles.cookingActionFigure}>
                <img
                  alt={section.image.alt}
                  loading="lazy"
                  src={section.image.src}
                />
                <figcaption>
                  Photo by{' '}
                  <a
                    href={section.image.sourceUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {section.image.creator}
                  </a>{' '}
                  via Wikimedia Commons ·{' '}
                  <a
                    href={section.image.licenseUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {section.image.license}
                  </a>
                </figcaption>
              </figure>
              <div className={styles.cookingActionItems}>
                {section.actionIds.map((actionId) => {
                  const action = cookingActionForId(actionId);
                  return (
                    <section
                      aria-labelledby={action.id}
                      className={styles.cookingAction}
                      key={action.id}
                    >
                      <h3 id={action.id} tabIndex={-1}>
                        {action.title}
                      </h3>
                      <p>{action.description}</p>
                    </section>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}

/** Props for {@link CookingToolsWikiPage}. */
interface CookingToolsWikiPageProps {
  /** The tools to describe. */
  tools: CookingTool[];
}

/**
 * Shows the cooking tools wiki: each tool's description, grouped by category,
 * with an index.
 */
export function CookingToolsWikiPage({ tools }: CookingToolsWikiPageProps) {
  const { indexOpen, setIndexOpen } = useCookingWikiNavigation();
  const sections = useMemo(() => {
    const byCategory = new Map<string, CookingTool[]>();
    for (const tool of tools) {
      const categoryTools = byCategory.get(tool.category) ?? [];
      categoryTools.push(tool);
      byCategory.set(tool.category, categoryTools);
    }
    const sectionRank = (title: string) => {
      const index = cookingToolSectionOrder.findIndex(
        (category) => category === title
      );
      return index === -1 ? cookingToolSectionOrder.length : index;
    };

    return [...byCategory.entries()]
      .map(([title, categoryTools]) => ({
        id: `tool-section-${normalizeName(title).replace(/\s+/g, '-')}`,
        title,
        tools: [...categoryTools].sort((left, right) =>
          left.name.localeCompare(right.name)
        ),
      }))
      .sort(
        (left, right) =>
          sectionRank(left.title) - sectionRank(right.title) ||
          left.title.localeCompare(right.title)
      );
  }, [tools]);

  return (
    <>
      <PageHeader title="Cooking tools wiki" navigationPath="/cooking-tools" />
      <p className={styles.cookingActionsIntro}>
        A quick reference for the equipment linked from recipe instructions.
      </p>
      <div className={styles.cookingActionsLayout}>
        <aside className={styles.cookingActionsIndex}>
          <details
            className={styles.cookingActionsIndexDetails}
            open={indexOpen}
            onToggle={(event) => setIndexOpen(event.currentTarget.open)}
          >
            <summary>Cooking tools index</summary>
            <nav aria-label="Cooking tools index">
              <h2>On this page</h2>
              {sections.map((section) => (
                <section key={section.id}>
                  <h3>
                    <Link to={`/cooking-tools#${section.id}`}>
                      {section.title}
                    </Link>
                  </h3>
                  <ul>
                    {section.tools.map((tool) => (
                      <li key={tool.id}>
                        <Link
                          to={`/cooking-tools#${cookingToolAnchor(tool.id)}`}
                        >
                          {tool.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </nav>
          </details>
        </aside>
        <div className={styles.cookingActionsList}>
          {sections.map((section) => (
            <section
              aria-labelledby={`${section.id}-title`}
              className={styles.cookingActionSection}
              id={section.id}
              key={section.id}
              tabIndex={-1}
            >
              <h2 id={`${section.id}-title`}>{section.title}</h2>
              <div className={styles.cookingActionItems}>
                {section.tools.map((tool) => (
                  <section
                    aria-labelledby={cookingToolAnchor(tool.id)}
                    className={styles.cookingAction}
                    key={tool.id}
                  >
                    <h3 id={cookingToolAnchor(tool.id)} tabIndex={-1}>
                      {tool.name}
                    </h3>
                    <p>{cookingToolDescription(tool)}</p>
                  </section>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}

/** Props for {@link DiscoveryPage}. */
interface DiscoveryPageProps
  extends Pick<RecipesPageProps, 'ingredients' | 'recipes' | 'recipeBooks'> {
  /** Called when the user adds an ingredient to their kitchen, with its ID. */
  onAddIngredient: (id: string) => Promise<void>;
  /** Called when the user adds a library recipe, with the recipe's ID. */
  onAddRecipe: (id: string) => Promise<void>;
}

/**
 * Lets the user add library recipes they haven't collected and ingredients
 * that aren't in their kitchen.
 *
 * Added items are hidden from the page. A rejected add is shown as an error.
 */
export function DiscoveryPage({
  ingredients,
  recipes,
  recipeBooks,
  onAddIngredient,
  onAddRecipe,
}: DiscoveryPageProps) {
  const [addingIngredientId, setAddingIngredientId] = useState<string>();
  const [addingRecipeId, setAddingRecipeId] = useState<string>();
  const [hiddenIngredientIds, setHiddenIngredientIds] = useState<string[]>([]);
  const [hiddenRecipeIds, setHiddenRecipeIds] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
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
        !(
          recipe.inCollection ??
          recipe.bookIds.some((bookId) => collectedBookIds.has(bookId))
        ) &&
        !hiddenRecipeIds.includes(recipe.id)
    );
  }, [hiddenRecipeIds, recipeBooks, recipes]);
  const discoveryIngredients = useMemo(
    () =>
      ingredients.filter(
        (ingredient) =>
          !ingredient.inKitchen && !hiddenIngredientIds.includes(ingredient.id)
      ),
    [hiddenIngredientIds, ingredients]
  );

  async function addRecipe(recipe: Recipe): Promise<void> {
    setAddingRecipeId(recipe.id);
    setError('');
    try {
      await onAddRecipe(recipe.id);
      setHiddenRecipeIds((current) => [...current, recipe.id]);
      setSuccessMessage(`${recipe.title} was added to your recipes.`);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Unable to add the recipe.'
      );
    } finally {
      setAddingRecipeId(undefined);
    }
  }

  async function addIngredient(ingredient: Ingredient): Promise<void> {
    setAddingIngredientId(ingredient.id);
    setError('');
    try {
      await onAddIngredient(ingredient.id);
      setHiddenIngredientIds((current) => [...current, ingredient.id]);
      setSuccessMessage(`${ingredient.name} was added to your kitchen.`);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Unable to add the ingredient.'
      );
    } finally {
      setAddingIngredientId(undefined);
    }
  }

  return (
    <>
      <PageHeader title="Discovery" navigationPath="/discovery" />
      {error ? (
        <p className={styles.discoveryError} role="alert">
          {error}
        </p>
      ) : null}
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
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                variant="discovery"
                actions={
                  <button
                    className="btn btn-sm btn-primary-neutral"
                    disabled={addingRecipeId === recipe.id}
                    type="button"
                    onClick={() => void addRecipe(recipe)}
                  >
                    <Plus aria-hidden="true" size={16} />
                    {addingRecipeId === recipe.id ? 'Adding...' : 'Add'}
                  </button>
                }
              />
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
              <article
                className={`${styles.discoveryCard} wm-card`}
                key={ingredient.id}
              >
                <Link
                  className={styles.discoveryCardLink}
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
                <button
                  className="btn btn-sm btn-primary-neutral"
                  disabled={addingIngredientId === ingredient.id}
                  type="button"
                  onClick={() => void addIngredient(ingredient)}
                >
                  <Plus aria-hidden="true" size={16} />
                  {addingIngredientId === ingredient.id ? 'Adding...' : 'Add'}
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="wm-empty-state">
            <h3>No new ingredients to discover</h3>
            <p>Your kitchen already includes every available ingredient.</p>
          </div>
        )}
      </section>
      {successMessage ? (
        <div
          aria-label={successMessage}
          aria-live="polite"
          className="wm-toast wm-toast-success wm-toast-visible"
          role="status"
        >
          {successMessage}
          <button
            aria-label="Dismiss notification"
            className="wm-toast-dismiss"
            type="button"
            onClick={() => setSuccessMessage('')}
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>
      ) : null}
    </>
  );
}

/**
 * Shows a recipe's details, ingredients, required tools and linked
 * instructions, and lets the user scale servings, favorite the recipe and add
 * it or its ingredients to the meal plan.
 *
 * When the recipe belongs to a collected cookbook, a collapsible sidebar lists
 * the book's chapters and recipes.
 */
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
                    {instructionWithLinks(
                      instruction,
                      recipe,
                      ingredients,
                      tools
                    )}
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

/**
 * How the recipe list is grouped.
 *
 * - `none`: one ungrouped list.
 * - `category`: by recipe category.
 * - `tag`: by tag; a recipe appears under each of its tags, and untagged
 *   recipes under "Untagged".
 */
type RecipeGroupBy = 'none' | 'category' | 'tag';
/** Which recipe time the maximum-time filter compares against. */
type RecipeTimeFilter = 'prep' | 'cook' | 'total';
/**
 * A tab on the recipes page.
 *
 * - `ready`, `all` and `favorites` list recipes on the My Recipes page.
 * - `cookbooks` lists collected cookbooks and `library` lists library
 *   cookbooks not yet collected, on the Cookbooks page.
 */
type RecipesPageTab = 'ready' | 'all' | 'favorites' | 'cookbooks' | 'library';

/**
 * Shows the recipes overview: recipe counts (total, ready to cook, almost
 * ready and favorites) and cookbook counts, linking to My Recipes and
 * Cookbooks.
 *
 * A recipe is almost ready when at least 70% of its required ingredients are
 * in stock.
 */
export function RecipesDashboard({
  recipes,
  recipeBooks,
  ingredients,
  tools,
}: Pick<
  RecipesPageProps,
  'recipes' | 'recipeBooks' | 'ingredients' | 'tools'
>) {
  const recipeMatches = recipes.map((recipe) => ({
    recipe,
    match: evaluateRecipe(recipe, ingredients, tools),
  }));
  const readyRecipeCount = recipeMatches.filter(
    ({ match }) => match.cookable
  ).length;
  const ingredientMatchCount = recipeMatches.filter(({ recipe, match }) => {
    const requiredCount = recipe.requiredIngredientIds.length;
    const availableCount = requiredCount - match.missingIngredientIds.length;
    return requiredCount > 0 && availableCount * 10 >= requiredCount * 7;
  }).length;
  const favoriteRecipeCount = recipes.filter(
    (recipe) => recipe.favorite
  ).length;
  const cookbookCount = recipeBooks.filter((book) => book.inCollection).length;
  const libraryBookCount = recipeBooks.filter(
    (book) => book.source === 'library' && !book.inCollection
  ).length;

  return (
    <>
      <PageHeader title="Recipes" navigationPath="/recipes" />
      <section aria-label="Recipes overview" className={styles.recipeDashboard}>
        <Link
          className={`wm-card ${styles.recipeDashboardCard}`}
          to="/recipes/my-recipes"
        >
          <div className={styles.recipeDashboardCardTitle}>
            <BookOpen aria-hidden="true" size={24} />
            <h2>My Recipes</h2>
          </div>
          <span>
            {recipes.length} total {recipes.length === 1 ? 'recipe' : 'recipes'}
          </span>
          <div className={styles.recipeDashboardDetails}>
            <span className={styles.recipeDashboardMetric}>
              <strong>{readyRecipeCount}</strong>
              ready to cook
            </span>
            <span className={styles.recipeDashboardMetric}>
              <strong>{ingredientMatchCount}</strong>
              <span className={styles.recipeDashboardMetricLabel}>
                almost ready
                <span
                  aria-label="Almost ready means at least 70% of required ingredients are in stock."
                  className={styles.recipeDashboardInfo}
                  role="img"
                  title="At least 70% of required ingredients are in stock."
                >
                  <Info aria-hidden="true" size={15} />
                </span>
              </span>
            </span>
            <span className={styles.recipeDashboardMetric}>
              <strong>{favoriteRecipeCount}</strong>
              favorites
            </span>
          </div>
        </Link>
        <Link
          className={`wm-card ${styles.recipeDashboardCard}`}
          to="/recipes/cookbooks"
        >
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

/**
 * Returns the group labels a recipe is listed under, or an empty array when
 * `groupBy` is `'none'`.
 */
function recipeGroupLabels(recipe: Recipe, groupBy: RecipeGroupBy): string[] {
  if (groupBy === 'category') {
    return [recipe.category];
  }
  if (groupBy === 'tag') {
    return recipe.tags.length > 0 ? recipe.tags : ['Untagged'];
  }
  return [];
}

/** Returns the element ID of the tab for a recipe group. */
function recipeTabId(groupBy: Exclude<RecipeGroupBy, 'none'>, value: string) {
  return `recipe-${groupBy}-tab-${normalizeName(value).replace(/\s+/g, '-')}`;
}

/**
 * Lets the user browse, search, filter and group their recipes, or, in
 * `cookbooks` mode, browse their cookbooks, add library cookbooks and create
 * new ones.
 */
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
                    <RecipeCard
                      key={recipe.id}
                      recipe={recipe}
                      metadataSuffix={
                        <>
                          {' · '}
                          {recipeCost(recipe)} estimated
                          {' · '}
                          {recipe.requiredIngredientIds.length} required
                          ingredients
                          {' · '}
                          {recipe.requiredToolIds.length} required tools
                        </>
                      }
                      actions={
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
                      }
                    >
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
                    </RecipeCard>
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

/** Props for {@link RecipeBookDetailPage}. */
interface RecipeBookDetailPageProps {
  /** The cookbook to show. */
  book: RecipeBook;
  /** All recipes; those in the book are listed. */
  recipes: Recipe[];
  /**
   * Called when the user confirms removing a library book from their
   * collection or deleting their own book, with its ID. On success the page
   * navigates to the cookbooks page.
   */
  onRemove: (id: string) => Promise<void>;
  /**
   * Called when the user saves the edit form, with the book ID and the edited
   * draft. A rejection is shown in the form.
   */
  onSave: (id: string, draft: RecipeBookDraft) => Promise<void>;
}

/** Props for {@link RecipeBookChapterPage}. */
interface RecipeBookChapterPageProps {
  /** The cookbook the chapter belongs to. */
  book: RecipeBook;
  /** The ID of the chapter to show. */
  chapterId: string;
  /** All recipes, used to look up the chapter's recipes. */
  recipes: Recipe[];
}

/**
 * Lets the user browse a tag cloud of the tags on ingredients, recipes and
 * collected cookbooks, and see the items with the selected tag.
 *
 * `selectedTag` is matched by normalized name; when `null`, the page asks the
 * user to choose a tag.
 */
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

/**
 * Shows a cookbook's details and its recipes by chapter, and lets the user
 * edit the book or remove it.
 *
 * Recipes in the book but in no chapter are listed under "Other recipes".
 */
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
                <RecipeCard
                  key={recipe.id}
                  recipe={recipe}
                  to={`/recipes/${encodeURIComponent(recipe.id)}?book=${encodeURIComponent(book.id)}`}
                  variant="book"
                >
                  {pageNumber ? (
                    <span className="wm-badge">Page {pageNumber}</span>
                  ) : null}
                </RecipeCard>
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

/**
 * Shows a cookbook chapter's recipes in chapter order, or a "Chapter not
 * found" message when the book has no chapter with `chapterId`.
 *
 * Only recipes that are still in the book are shown.
 */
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
              <RecipeCard
                headingLevel={2}
                key={recipe.id}
                recipe={recipe}
                to={`/recipes/${encodeURIComponent(recipe.id)}?book=${encodeURIComponent(book.id)}`}
                variant="book"
              >
                {pageNumber ? (
                  <span className="wm-badge">Page {pageNumber}</span>
                ) : null}
              </RecipeCard>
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

/**
 * Returns an editable copy of a recipe, or the default new-recipe draft when
 * `recipe` is `undefined`.
 */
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

/**
 * Lets the user create a recipe, or edit `recipe` when it is given: its
 * details, tags, ingredients with quantities, tools, instructions and
 * cookbooks.
 */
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

/** Props for {@link IngredientRequirementPicker}. */
interface IngredientRequirementPickerProps {
  /** The legend shown above the list. */
  title: string;
  /** The ingredients the user can pick from. */
  items: Ingredient[];
  /** The IDs of the picked ingredients. */
  selected: string[];
  /** The quantities entered so far, matched to ingredients by ID. */
  quantities: Recipe['ingredientQuantities'];
  /** Called when the user checks or unchecks an ingredient. */
  onToggle: (id: string, checked: boolean) => void;
  /**
   * Called when the user edits a picked ingredient's quantity, unit or
   * estimated cost, with the raw input value.
   */
  onAmountChange: (
    ingredientId: string,
    field: 'quantity' | 'unit' | 'estimatedCost',
    value: string
  ) => void;
}

/**
 * Lets the user pick ingredients from a checklist and enter a quantity, unit
 * and estimated cost for each picked ingredient.
 */
export function IngredientRequirementPicker({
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

/** Props for {@link RequirementPicker}. */
interface RequirementPickerProps {
  /** The legend shown above the list. */
  title: string;
  /** The items the user can pick from. */
  items: Array<{ id: string; name: string }>;
  /** The IDs of the picked items. */
  selected: string[];
  /** Called when the user checks or unchecks an item. */
  onToggle: (id: string, checked: boolean) => void;
}

/** Lets the user pick items, such as required tools, from a checklist. */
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
