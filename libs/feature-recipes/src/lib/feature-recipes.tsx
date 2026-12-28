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
  presetValue,
  presetValueForText,
  presetValues,
  recipeTotalTimeMinutes,
  scaleRecipeIngredient,
  summarizeTags,
  validateRecipeBookDraft,
  validateRecipeDraft,
} from '@inventory/domain';
import { inlineArrowStep, isolate, useFormatters } from '@inventory/i18n';
import {
  Breadcrumbs,
  DocumentTitle,
  PageHeader,
  PresetText,
  PreviewImage,
  RecipePreviewImage,
  presetText,
  useErrorMessage,
  userTextProps,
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
  FocusEvent,
  FormEvent,
  KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import styles from './feature-recipes.module.css';
import type { recipePageMessages } from './locales/recipes.en';
import { currentMealPlanDateKeys } from './meal-plan';
import { useToday } from './use-today';
import { ModalDialog } from './modal-dialog';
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
  const { t } = useTranslation();
  return (
    <>
      <label>
        {t('recipes.bookFields.category')}
        <input
          dir="auto"
          required
          value={draft.category}
          onChange={(event) =>
            onChange({ ...draft, category: event.currentTarget.value })
          }
        />
      </label>
      <label>
        {t('recipes.bookFields.tags')}
        <input
          dir="auto"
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
          placeholder={t('recipes.bookFields.tagsPlaceholder')}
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
        {t('recipes.bookFields.publishedEdition')}
      </label>
      {draft.publication ? (
        <div className={styles.publicationFields}>
          <label>
            {t('recipes.bookFields.author')}
            <input
              dir="auto"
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
            {t('recipes.bookFields.publisher')}
            <input
              dir="auto"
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
            {t('recipes.bookFields.publicationYear')}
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

// The preset recipe categories, in the order the editor offers them.
const presetRecipeCategories: readonly string[] =
  presetValues('recipeCategory');
const defaultRecipeCategory = presetValue('recipeCategory', 'dinner');
const customCategoryValue = '__custom-category__';
/** The currency that recipe costs are entered and shown in. */
const recipeCurrencyOptions: Intl.NumberFormatOptions = {
  style: 'currency',
  currency: 'USD',
};

/**
 * Returns a recipe's estimated cost formatted as US dollars in the reader's
 * locale.
 *
 * @param formatters - The formatters for the reader's locale, from
 *   `useFormatters()`.
 * @param recipe - The recipe to price.
 * @param servings - The number of servings to price. Defaults to the
 *   recipe's own `servings`.
 */
function recipeCost(
  formatters: ReturnType<typeof useFormatters>,
  recipe: Pick<Recipe, 'estimatedCostPerServing' | 'servings'>,
  servings = recipe.servings
) {
  return formatters.formatNumber(
    estimatedRecipeCost(recipe, servings),
    recipeCurrencyOptions
  );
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
  const { t } = useTranslation();

  return (
    <div className={styles.bookBadges}>
      <span
        aria-label={t('recipes.badges.ingredientsLabel', {
          available: availableIngredientCount,
          total: recipe.requiredIngredientIds.length,
        })}
        className="wm-badge"
      >
        {t('recipes.badges.ingredients', {
          available: availableIngredientCount,
          total: recipe.requiredIngredientIds.length,
        })}
      </span>
      <span
        aria-label={t('recipes.badges.toolsLabel', {
          owned: ownedToolCount,
          total: recipe.requiredToolIds.length,
        })}
        className="wm-badge"
      >
        {t('recipes.badges.tools', {
          owned: ownedToolCount,
          total: recipe.requiredToolIds.length,
        })}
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
  const { t } = useTranslation();
  const formatters = useFormatters();
  const readyRecipeCount = useMemo(
    () =>
      recipes.filter(
        (recipe) => evaluateRecipe(recipe, ingredients, tools).cookable
      ).length,
    [ingredients, recipes, tools]
  );
  const today = useToday();
  const currentDateKeys = useMemo(
    () => currentMealPlanDateKeys(today),
    [today]
  );
  const currentEntries = useMemo(
    () => mealPlanEntries.filter((entry) => currentDateKeys.has(entry.date)),
    [currentDateKeys, mealPlanEntries]
  );
  const shoppingListItemCount = useMemo(
    () =>
      buildMealPlanShoppingList(
        currentEntries,
        recipes,
        ingredients,
        formatters.compare
      ).length,
    [currentEntries, formatters, ingredients, recipes]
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
        .sort((left, right) => formatters.compare(left.name, right.name)),
    [formatters, ingredients]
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
      <PageHeader
        title={t('recipes.home.title')}
        documentTitle={t('recipes.home.documentTitle')}
        navigationPath="/"
      />

      <section
        className={styles.stats}
        aria-label={t('recipes.home.overviewLabel')}
      >
        <Link className={`${styles.summaryCard} wm-stat-card`} to="/leftovers">
          <span className={styles.summaryValue}>
            <Snowflake aria-hidden="true" size={22} />
            <strong>{leftovers.length}</strong>
          </span>{' '}
          <span>
            {t('recipes.home.leftoversStored', { count: leftovers.length })}
          </span>
        </Link>
        <Link className={`${styles.summaryCard} wm-stat-card`} to="/recipes">
          <span className={styles.summaryValue}>
            <CheckCircle2 aria-hidden="true" size={22} />
            <strong>{readyRecipeCount}</strong>
          </span>{' '}
          <span>
            {t('recipes.home.readyToCook', { count: readyRecipeCount })}
          </span>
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
          {t('recipes.home.mealPlan')}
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
            <span>
              {t('recipes.home.mealsPlanned', { count: plannedMealCount })}
            </span>
          </Link>
          <Link
            className={`${styles.summaryCard} wm-stat-card`}
            to="/meal-plan/shopping-list"
          >
            <span className={styles.summaryValue}>
              <ShoppingCart aria-hidden="true" size={22} />
              <strong>{shoppingListItemCount}</strong>
            </span>{' '}
            <span>
              {t('recipes.home.shoppingListItems', {
                count: shoppingListItemCount,
              })}
            </span>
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
          {t('recipes.home.myKitchen')}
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
            <span>
              {t('recipes.home.outOfStock', {
                count: outOfStockIngredients.length,
              })}
            </span>
          </Link>
          <Link
            className={`${styles.summaryCard} wm-stat-card`}
            to="/ingredients"
          >
            <span className={styles.summaryValue}>
              <AlertCircle aria-hidden="true" size={22} />
              <strong>{lowStockIngredientCount}</strong>
            </span>{' '}
            <span>
              {t('recipes.home.runningLow', { count: lowStockIngredientCount })}
            </span>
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

/**
 * The stable ID of a cooking action, also used as the action's anchor on the
 * wiki page and as its key under `recipes.cookingActions.actions`.
 */
type CookingActionId = keyof typeof recipePageMessages.cookingActions.actions;

/**
 * A cooking technique described on the cooking action wiki. Its title and
 * description are in the catalog under its ID.
 */
interface CookingAction {
  /** The stable ID. */
  id: CookingActionId;
  /**
   * The English words, matched case-insensitively, that link to this action
   * in recipe instructions.
   */
  aliases: string[];
}

const cookingActions: CookingAction[] = [
  { id: 'bake', aliases: ['bake', 'bakes', 'baked', 'baking'] },
  { id: 'boil', aliases: ['boil', 'boils', 'boiled', 'boiling'] },
  { id: 'braise', aliases: ['braise', 'braises', 'braised', 'braising'] },
  { id: 'brown', aliases: ['brown', 'browns', 'browned', 'browning'] },
  { id: 'chop', aliases: ['chop', 'chops', 'chopped', 'chopping'] },
  { id: 'coat', aliases: ['coat', 'coats', 'coated', 'coating'] },
  { id: 'cook', aliases: ['cook', 'cooks', 'cooked', 'cooking'] },
  { id: 'cover', aliases: ['cover', 'covers', 'covered', 'covering'] },
  { id: 'crack', aliases: ['crack', 'cracks', 'cracked', 'cracking'] },
  { id: 'cream', aliases: ['cream', 'creams', 'creamed', 'creaming'] },
  { id: 'cut', aliases: ['cut', 'cuts', 'cutting'] },
  { id: 'dice', aliases: ['dice', 'dices', 'diced', 'dicing'] },
  { id: 'drain', aliases: ['drain', 'drains', 'drained', 'draining'] },
  { id: 'flip', aliases: ['flip', 'flips', 'flipped', 'flipping'] },
  { id: 'fluff', aliases: ['fluff', 'fluffs', 'fluffed', 'fluffing'] },
  { id: 'fold', aliases: ['fold', 'folds', 'folded', 'folding'] },
  { id: 'fry', aliases: ['fry', 'fries', 'fried', 'frying'] },
  { id: 'heat', aliases: ['heat', 'heats', 'heated', 'heating'] },
  { id: 'knead', aliases: ['knead', 'kneads', 'kneaded', 'kneading'] },
  { id: 'melt', aliases: ['melt', 'melts', 'melted', 'melting'] },
  { id: 'mince', aliases: ['mince', 'minces', 'minced', 'mincing'] },
  { id: 'mix', aliases: ['mix', 'mixes', 'mixed', 'mixing'] },
  {
    id: 'preheat',
    aliases: ['preheat', 'preheats', 'preheated', 'preheating'],
  },
  { id: 'reduce', aliases: ['reduce', 'reduces', 'reduced', 'reducing'] },
  { id: 'rest', aliases: ['rest', 'rests', 'rested', 'resting'] },
  { id: 'rise', aliases: ['rise', 'rises', 'rose', 'risen', 'rising'] },
  { id: 'roast', aliases: ['roast', 'roasts', 'roasted', 'roasting'] },
  {
    id: 'scramble',
    aliases: ['scramble', 'scrambles', 'scrambled', 'scrambling'],
  },
  { id: 'season', aliases: ['season', 'seasons', 'seasoned', 'seasoning'] },
  { id: 'sear', aliases: ['sear', 'sears', 'seared', 'searing'] },
  { id: 'simmer', aliases: ['simmer', 'simmers', 'simmered', 'simmering'] },
  { id: 'shape', aliases: ['shape', 'shapes', 'shaped', 'shaping'] },
  { id: 'shred', aliases: ['shred', 'shreds', 'shredded', 'shredding'] },
  { id: 'slice', aliases: ['slice', 'slices', 'sliced', 'slicing'] },
  { id: 'stir', aliases: ['stir', 'stirs', 'stirred', 'stirring'] },
  {
    id: 'stir-fry',
    aliases: ['stir-fry', 'stir-fries', 'stir-fried', 'stir-frying'],
  },
  { id: 'toss', aliases: ['toss', 'tosses', 'tossed', 'tossing'] },
  { id: 'warm', aliases: ['warm', 'warms', 'warmed', 'warming'] },
  { id: 'whisk', aliases: ['whisk', 'whisks', 'whisked', 'whisking'] },
];

/**
 * The sections of the cooking action wiki, with each section's photo credit.
 * Titles, descriptions, photo descriptions and license names are in the
 * catalog under `recipes.cookingActions`.
 */
const cookingActionSections = [
  {
    id: 'preparation',
    messageKey: 'preparation',
    image: {
      src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Chopping%20vegetables%20Our%20Community%20Place%20Harrisonburg%20VA%20April%202008.jpg?width=960',
      creator: 'Artaxerxes',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:Chopping_vegetables_Our_Community_Place_Harrisonburg_VA_April_2008.jpg',
      license: 'ccBySa3',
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
    messageKey: 'mixingAndDough',
    image: {
      src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Kids%20Cooking%20%28Team%20Nutrition%29%20%2820210820-FNS-UNC-0026%29.jpg?width=960',
      creator: 'USDAgov',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:Kids_Cooking_(Team_Nutrition)_(20210820-FNS-UNC-0026).jpg',
      license: 'publicDomain',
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
    messageKey: 'stovetopCooking',
    image: {
      src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Cooking%20with%20a%20wok%20on%20an%20outdoor%20stove%205.jpg?width=960',
      creator: 'Mx. Granger',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:Cooking_with_a_wok_on_an_outdoor_stove_5.jpg',
      license: 'cc0',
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
    messageKey: 'ovenCooking',
    image: {
      src: 'https://commons.wikimedia.org/wiki/Special:FilePath/A%20man%20baking%20bread%2001.jpg?width=960',
      creator: 'Creative Gurus',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:A_man_baking_bread_01.jpg',
      license: 'ccBySa4',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    },
    actionIds: ['bake', 'preheat', 'roast'],
  },
  {
    id: 'finishing',
    messageKey: 'finishing',
    image: {
      src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Man%20seasoning%20fried%20seafood.jpg?width=960',
      creator: 'Ladislau Karèn Voutcaris',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:Man_seasoning_fried_seafood.jpg',
      license: 'ccBySa4',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    },
    actionIds: ['fluff', 'season'],
  },
] as const;

/**
 * The catalog keys, under `recipes.cookingTools.descriptions`, of the curated
 * descriptions for common tools, by normalized tool name.
 */
const cookingToolDescriptionKeys = {
  "chef's knife": 'chefsKnife',
  'cutting board': 'cuttingBoard',
  'dutch oven': 'dutchOven',
  'food storage container': 'foodStorageContainer',
  'frying pan': 'fryingPan',
  'mixing bowl': 'mixingBowl',
  oven: 'oven',
  saucepan: 'saucepan',
  'slow cooker': 'slowCooker',
  spatula: 'spatula',
  whisk: 'whisk',
  wok: 'wok',
} as const;

const cookingToolSectionOrder = (
  ['preparation', 'cookware', 'appliances', 'utensils', 'containers'] as const
).map((id) => presetValue('toolCategory', id));

/**
 * Shows the wiki description of a tool: the curated description for its
 * name, else its notes, else a generic sentence naming its category.
 */
function CookingToolDescription({ tool }: { tool: CookingTool }) {
  const { t } = useTranslation();
  const normalizedName = normalizeName(tool.name);
  if (Object.hasOwn(cookingToolDescriptionKeys, normalizedName)) {
    const key =
      cookingToolDescriptionKeys[
        normalizedName as keyof typeof cookingToolDescriptionKeys
      ];
    return <p>{t(`recipes.cookingTools.descriptions.${key}`)}</p>;
  }
  if (tool.notes.trim()) {
    return (
      <p dir="auto" translate="no">
        {tool.notes}
      </p>
    );
  }
  return (
    <p>
      <Trans
        i18nKey="recipes.cookingTools.genericDescription"
        values={{
          category: presetText(t, tool.category).toLocaleLowerCase(),
        }}
        components={{ category: <span {...userTextProps(tool.category)} /> }}
      />
    </p>
  );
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
function cookingActionForId(id: CookingActionId): CookingAction {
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
  const { t } = useTranslation();
  const { indexOpen, setIndexOpen } = useCookingWikiNavigation();

  return (
    <>
      <PageHeader
        title={t('recipes.cookingActions.title')}
        navigationPath="/cooking-actions"
      />
      <p className={styles.cookingActionsIntro}>
        {t('recipes.cookingActions.intro')}
      </p>
      <div className={styles.cookingActionsLayout}>
        <aside className={styles.cookingActionsIndex}>
          <details
            className={styles.cookingActionsIndexDetails}
            open={indexOpen}
            onToggle={(event) => setIndexOpen(event.currentTarget.open)}
          >
            <summary>{t('recipes.cookingActions.index')}</summary>
            <nav aria-label={t('recipes.cookingActions.index')}>
              <h2>{t('recipes.wiki.onThisPage')}</h2>
              {cookingActionSections.map((section) => (
                <section key={section.id}>
                  <h3>
                    <Link to={`/cooking-actions#${section.id}`}>
                      {t(
                        `recipes.cookingActions.sections.${section.messageKey}.title`
                      )}
                    </Link>
                  </h3>
                  <ul>
                    {section.actionIds.map((actionId) => {
                      const action = cookingActionForId(actionId);
                      return (
                        <li key={action.id}>
                          <Link to={`/cooking-actions#${action.id}`}>
                            {t(
                              `recipes.cookingActions.actions.${action.id}.title`
                            )}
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
              <h2 id={`${section.id}-title`}>
                {t(
                  `recipes.cookingActions.sections.${section.messageKey}.title`
                )}
              </h2>
              <p className={styles.cookingActionSectionDescription}>
                {t(
                  `recipes.cookingActions.sections.${section.messageKey}.description`
                )}
              </p>
              <figure className={styles.cookingActionFigure}>
                <img
                  alt={t(
                    `recipes.cookingActions.sections.${section.messageKey}.imageAlt`
                  )}
                  loading="lazy"
                  src={section.image.src}
                />
                <figcaption>
                  <Trans
                    i18nKey="recipes.cookingActions.photoCredit"
                    values={{
                      creator: section.image.creator,
                      license: t(
                        `recipes.cookingActions.licenses.${section.image.license}`
                      ),
                    }}
                    components={{
                      creatorAnchor: (
                        <a
                          href={section.image.sourceUrl}
                          rel="noreferrer"
                          target="_blank"
                          dir="auto"
                          translate="no"
                        >
                          {section.image.creator}
                        </a>
                      ),
                      licenseAnchor: (
                        <a
                          href={section.image.licenseUrl}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {section.image.license}
                        </a>
                      ),
                    }}
                  />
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
                        {t(`recipes.cookingActions.actions.${action.id}.title`)}
                      </h3>
                      <p>
                        {t(
                          `recipes.cookingActions.actions.${action.id}.description`
                        )}
                      </p>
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
  const { t } = useTranslation();
  const formatters = useFormatters();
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
          formatters.compare(left.name, right.name)
        ),
      }))
      .sort(
        (left, right) =>
          sectionRank(left.title) - sectionRank(right.title) ||
          formatters.compare(
            presetText(t, left.title),
            presetText(t, right.title)
          )
      );
  }, [formatters, t, tools]);

  return (
    <>
      <PageHeader
        title={t('recipes.cookingTools.title')}
        navigationPath="/cooking-tools"
      />
      <p className={styles.cookingActionsIntro}>
        {t('recipes.cookingTools.intro')}
      </p>
      <div className={styles.cookingActionsLayout}>
        <aside className={styles.cookingActionsIndex}>
          <details
            className={styles.cookingActionsIndexDetails}
            open={indexOpen}
            onToggle={(event) => setIndexOpen(event.currentTarget.open)}
          >
            <summary>{t('recipes.cookingTools.index')}</summary>
            <nav aria-label={t('recipes.cookingTools.index')}>
              <h2>{t('recipes.wiki.onThisPage')}</h2>
              {sections.map((section) => (
                <section key={section.id}>
                  <h3>
                    <Link to={`/cooking-tools#${section.id}`}>
                      <PresetText value={section.title} />
                    </Link>
                  </h3>
                  <ul>
                    {section.tools.map((tool) => (
                      <li key={tool.id} translate="no">
                        <Link
                          dir="auto"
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
              <h2 id={`${section.id}-title`} {...userTextProps(section.title)}>
                {presetText(t, section.title)}
              </h2>
              <div className={styles.cookingActionItems}>
                {section.tools.map((tool) => (
                  <section
                    aria-labelledby={cookingToolAnchor(tool.id)}
                    className={styles.cookingAction}
                    key={tool.id}
                  >
                    <h3
                      id={cookingToolAnchor(tool.id)}
                      tabIndex={-1}
                      dir="auto"
                      translate="no"
                    >
                      {tool.name}
                    </h3>
                    <CookingToolDescription tool={tool} />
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

/**
 * Scrolls the discovery card that holds a keyboard-focused element fully into
 * view, because Chromium leaves a focused element where it is while part of it
 * shows, even when most of the card is past the edge of its row.
 *
 * A card cut off by its row is aligned to the row's start, which is where the
 * row snaps; the nearest edge would snap straight back. Pointer focus is left
 * alone, so a click lands where it was aimed.
 */
function scrollFocusedCardIntoView(event: FocusEvent<HTMLElement>) {
  const target = event.target;
  const card =
    target instanceof HTMLElement && target.matches(':focus-visible')
      ? target.closest('article')
      : null;
  if (!card) {
    return;
  }
  const row = event.currentTarget.getBoundingClientRect();
  const bounds = card.getBoundingClientRect();
  const cutOff = bounds.left < row.left - 1 || bounds.right > row.right + 1;
  card.scrollIntoView({
    block: 'nearest',
    inline: cutOff ? 'start' : 'nearest',
  });
}

/** Props for {@link DiscoveryPage}. */
interface DiscoveryPageProps extends Pick<
  RecipesPageProps,
  'ingredients' | 'recipes' | 'recipeBooks'
> {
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
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const successMessageId = useId();
  const [addingIngredientId, setAddingIngredientId] = useState<string>();
  const [addingRecipeId, setAddingRecipeId] = useState<string>();
  const [hiddenIngredientIds, setHiddenIngredientIds] = useState<string[]>([]);
  const [hiddenRecipeIds, setHiddenRecipeIds] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState<{
    kind: 'recipe' | 'ingredient';
    name: string;
  }>();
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
      setSuccessMessage({ kind: 'recipe', name: recipe.title });
    } catch (caught) {
      setError(errorMessage(caught, t('recipes.discovery.addRecipeError')));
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
      setSuccessMessage({ kind: 'ingredient', name: ingredient.name });
    } catch (caught) {
      setError(errorMessage(caught, t('recipes.discovery.addIngredientError')));
    } finally {
      setAddingIngredientId(undefined);
    }
  }

  return (
    <>
      <PageHeader
        title={t('recipes.discovery.title')}
        navigationPath="/discovery"
      />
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
          {t('recipes.discovery.recipesTitle')}
        </h2>
        {discoveryRecipes.length > 0 ? (
          <div
            aria-label={t('recipes.discovery.recipesLabel')}
            className={styles.discoveryScroller}
            role="region"
            onFocus={scrollFocusedCardIntoView}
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
                    {addingRecipeId === recipe.id
                      ? t('recipes.discovery.adding')
                      : t('recipes.discovery.add')}
                  </button>
                }
              />
            ))}
          </div>
        ) : (
          <div className="wm-empty-state">
            <h3>{t('recipes.discovery.noRecipesTitle')}</h3>
            <p>{t('recipes.discovery.noRecipesMessage')}</p>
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
          {t('recipes.discovery.ingredientsTitle')}
        </h2>
        {discoveryIngredients.length > 0 ? (
          <div
            aria-label={t('recipes.discovery.ingredientsLabel')}
            className={styles.discoveryScroller}
            role="region"
            onFocus={scrollFocusedCardIntoView}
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
                    <h3 dir="auto" translate="no">
                      {ingredient.name}
                    </h3>
                    <p>
                      <Trans
                        i18nKey="recipes.discovery.ingredientMetadata"
                        values={{
                          category: presetText(t, ingredient.category),
                          location: presetText(t, ingredient.location),
                        }}
                        components={{
                          category: (
                            <span {...userTextProps(ingredient.category)} />
                          ),
                          location: (
                            <span {...userTextProps(ingredient.location)} />
                          ),
                        }}
                      />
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
                  {addingIngredientId === ingredient.id
                    ? t('recipes.discovery.adding')
                    : t('recipes.discovery.add')}
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="wm-empty-state">
            <h3>{t('recipes.discovery.noIngredientsTitle')}</h3>
            <p>{t('recipes.discovery.noIngredientsMessage')}</p>
          </div>
        )}
      </section>
      {successMessage ? (
        <div
          aria-labelledby={successMessageId}
          aria-live="polite"
          className="wm-toast wm-toast-success wm-toast-visible"
          role="status"
        >
          <span id={successMessageId}>
            <Trans
              i18nKey={
                successMessage.kind === 'recipe'
                  ? 'recipes.discovery.recipeAdded'
                  : 'recipes.discovery.ingredientAdded'
              }
              values={{ name: successMessage.name }}
              components={{ name: <span dir="auto" translate="no" /> }}
            />
          </span>
          <button
            aria-label={t('recipes.discovery.dismissNotification')}
            className="wm-toast-dismiss"
            type="button"
            onClick={() => setSuccessMessage(undefined)}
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
  // Tagged with its recipe, so it doesn't follow the reader to another recipe
  // opened from the cookbook sidebar, which keeps this page mounted.
  const [favoriteError, setFavoriteError] = useState<{
    recipeId: string;
    message: string;
  }>();
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const formatters = useFormatters();

  useEffect(() => {
    setRequestedServings(recipe?.servings ?? 1);
  }, [recipe]);

  if (!recipe) {
    return (
      <>
        <DocumentTitle page={t('recipes.detail.notFoundTitle')} />
        <Breadcrumbs
          items={[
            { label: t('recipes.common.recipes'), to: '/recipes' },
            { label: t('recipes.common.notFound') },
          ]}
        />
        <div className="wm-empty-state">
          <BookOpen aria-hidden="true" size={32} />
          <h1>{t('recipes.detail.notFoundTitle')}</h1>
          <p>{t('recipes.detail.notFoundMessage')}</p>
          <Link
            className="btn btn-sm btn-primary-neutral"
            to="/recipes/my-recipes"
          >
            {t('recipes.detail.backToRecipes')}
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
        { label: t('recipes.common.recipes'), to: '/recipes' },
        {
          label: (
            <span dir="auto" translate="no">
              {activeBook.title}
            </span>
          ),
          to: `/recipe-books/${encodeURIComponent(activeBook.id)}`,
        },
        ...(activeChapter
          ? [
              {
                label: (
                  <span dir="auto" translate="no">
                    {activeChapter.title}
                  </span>
                ),
                to: `/recipe-books/${encodeURIComponent(
                  activeBook.id
                )}/chapters/${encodeURIComponent(activeChapter.id)}`,
              },
            ]
          : []),
        {
          label: (
            <span dir="auto" translate="no">
              {recipe.title}
            </span>
          ),
        },
      ]
    : [
        { label: t('recipes.common.recipes'), to: '/recipes' },
        {
          label: (
            <span dir="auto" translate="no">
              {recipe.title}
            </span>
          ),
        },
      ];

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
                aria-label={t('recipes.detail.expandBookNavigation')}
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                onClick={() => setBookNavigationCollapsed(false)}
              >
                <PanelLeftOpen aria-hidden="true" size={18} />
              </button>
            ) : (
              <>
                <div className={styles.bookRecipeSidebarHeading}>
                  <strong dir="auto" translate="no">
                    {activeBook.title}
                  </strong>
                  <button
                    aria-label={t('recipes.detail.collapseBookNavigation')}
                    className="btn btn-sm btn-secondary-neutral"
                    type="button"
                    onClick={() => setBookNavigationCollapsed(true)}
                  >
                    <PanelLeftClose aria-hidden="true" size={18} />
                  </button>
                </div>
                <nav
                  aria-label={t('recipes.detail.bookNavigationLabel', {
                    title: activeBook.title,
                  })}
                >
                  {activeBook.chapters.map((chapter) => (
                    <section key={chapter.id}>
                      <h2 dir="auto" translate="no">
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
                                <span dir="auto" translate="no">
                                  {linkedRecipe.title}
                                </span>
                                {chapter.pageNumbers[recipeId]
                                  ? t('recipes.detail.pageSuffix', {
                                      page: chapter.pageNumbers[recipeId],
                                    })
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
            eyebrow={
              match.cookable
                ? t('recipes.detail.readyToCook')
                : t('recipes.detail.eyebrow')
            }
            title={
              <span dir="auto" translate="no">
                {recipe.title}
              </span>
            }
            documentTitle={recipe.title}
            documentSection={t('recipes.common.recipes')}
            description={
              recipe.description ? (
                <span dir="auto" translate="no">
                  {recipe.description}
                </span>
              ) : (
                t('recipes.detail.defaultDescription')
              )
            }
            navigationPath="/recipes"
            action={
              <div className={styles.recipeHeaderActions}>
                <Link
                  className="btn btn-sm btn-secondary-neutral"
                  to={`/meal-plan?recipe=${encodeURIComponent(recipe.id)}`}
                >
                  <CalendarPlus aria-hidden="true" size={16} />
                  {t('recipes.detail.addToMealPlan')}
                </Link>
                <button
                  aria-pressed={recipe.favorite}
                  className="btn btn-sm btn-secondary-neutral"
                  type="button"
                  onClick={() => {
                    setFavoriteError(undefined);
                    void onToggleFavorite?.(recipe.id, !recipe.favorite).catch(
                      (caught: unknown) =>
                        setFavoriteError({
                          recipeId: recipe.id,
                          message: errorMessage(
                            caught,
                            t('recipes.detail.favoriteError')
                          ),
                        })
                    );
                  }}
                >
                  <Heart
                    aria-hidden="true"
                    fill={recipe.favorite ? 'currentColor' : 'none'}
                    size={16}
                  />
                  {recipe.favorite
                    ? t('recipes.detail.favorited')
                    : t('recipes.detail.favorite')}
                </button>
                <Link
                  className="btn btn-sm btn-primary-neutral"
                  to={`/recipes/${encodeURIComponent(recipe.id)}/edit`}
                >
                  <Pencil aria-hidden="true" size={16} />
                  {t('recipes.detail.editRecipe')}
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
                  {match.cookable
                    ? t('recipes.detail.readyToCook')
                    : t('recipes.detail.notReadyToCook')}
                </span>
              </div>
            }
          />
          {favoriteError?.recipeId === recipe.id ? (
            <p className={styles.error} role="alert">
              {favoriteError.message}
            </p>
          ) : null}
          <div className={styles.recipeHero}>
            <RecipePreviewImage
              className={styles.recipeHeroImage}
              recipe={recipe}
              variant="detail"
            />
            <section className={`${styles.recipeMetadata} wm-card`}>
              <h2>{t('recipes.detail.recipeDetails')}</h2>
              <dl>
                <div>
                  <dt>{t('recipes.detail.category')}</dt>
                  <dd>
                    <PresetText value={recipe.category} />
                  </dd>
                </div>
                <div>
                  <dt>{t('recipes.detail.serves')}</dt>
                  <dd>
                    <label className={styles.servingControl}>
                      <span className="sr-only">
                        {t('recipes.detail.servingsToMake')}
                      </span>
                      <input
                        aria-label={t('recipes.detail.servingsToMake')}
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
                      {t('recipes.detail.people', {
                        count: requestedServings,
                      })}
                    </label>
                  </dd>
                </div>
                <div>
                  <dt>{t('recipes.detail.prepTime')}</dt>
                  <dd>
                    {t('recipes.common.minutes', {
                      minutes: recipe.prepTimeMinutes,
                    })}
                  </dd>
                </div>
                <div>
                  <dt>{t('recipes.detail.cookTime')}</dt>
                  <dd>
                    {t('recipes.common.minutes', {
                      minutes: recipe.cookTimeMinutes,
                    })}
                  </dd>
                </div>
                <div>
                  <dt>{t('recipes.detail.totalTime')}</dt>
                  <dd>
                    {t('recipes.common.minutes', {
                      minutes: recipeTotalTimeMinutes(recipe),
                    })}
                  </dd>
                </div>
                <div>
                  <dt>{t('recipes.detail.estimatedCost')}</dt>
                  <dd>
                    {t('recipes.detail.costWithPerServing', {
                      cost: recipeCost(formatters, recipe, requestedServings),
                      perServing: formatters.formatNumber(
                        recipe.estimatedCostPerServing,
                        recipeCurrencyOptions
                      ),
                    })}
                  </dd>
                </div>
                <div>
                  <dt>{t('recipes.detail.tags')}</dt>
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
                <h2 id="recipe-ingredients">
                  {t('recipes.detail.ingredients')}
                </h2>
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
                    const name =
                      ingredient?.name ?? t('recipes.detail.deletedItem');
                    const quantityStatus = ingredient
                      ? ingredientQuantityStatus(ingredient)
                      : 'unknown';
                    return (
                      <li
                        aria-label={
                          optional
                            ? t('recipes.detail.optionalIngredientLabel', {
                                name,
                              })
                            : t('recipes.detail.requiredIngredientLabel', {
                                name,
                              })
                        }
                        className={`${styles.ingredientCard} wm-card`}
                        key={`${
                          optional ? 'optional' : 'required'
                        }-${ingredientId}`}
                      >
                        <div className={styles.requirementHeading}>
                          <h3
                            dir={ingredient ? 'auto' : undefined}
                            translate={ingredient ? 'no' : undefined}
                          >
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
                              {optional
                                ? t('recipes.detail.optional')
                                : t('recipes.detail.required')}
                            </span>
                            <span
                              className={`${styles.availabilityBadge} ${
                                ingredient && ingredientIsInStock(ingredient)
                                  ? styles.available
                                  : styles.unavailable
                              }`}
                            >
                              {ingredient && ingredientIsInStock(ingredient)
                                ? t('recipes.detail.available')
                                : t('recipes.detail.notAvailable')}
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
                                  ? t('recipes.detail.lowQuantity')
                                  : t('recipes.detail.quantityUnknown')}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <dl>
                          <div>
                            <dt>{t('recipes.detail.quantity')}</dt>
                            <dd>
                              {scaledAmount ? (
                                <Trans
                                  i18nKey="recipes.detail.amount"
                                  values={{
                                    quantity: formatters.formatNumber(
                                      scaledAmount.quantity
                                    ),
                                    unit: scaledAmount.unit,
                                  }}
                                  components={{
                                    unit: <span dir="auto" translate="no" />,
                                  }}
                                />
                              ) : (
                                t('recipes.detail.notSpecified')
                              )}
                            </dd>
                          </div>
                          <div>
                            <dt>{t('recipes.detail.estimatedCost')}</dt>
                            <dd>
                              {scaledAmount
                                ? formatters.formatNumber(
                                    scaledAmount.estimatedCost,
                                    recipeCurrencyOptions
                                  )
                                : t('recipes.detail.notSpecified')}
                            </dd>
                          </div>
                        </dl>
                        {ingredient ? (
                          <Link
                            aria-label={t(
                              'recipes.detail.addToShoppingListLabel',
                              {
                                name,
                              }
                            )}
                            className="btn btn-sm btn-secondary-neutral"
                            to={`/meal-plan?ingredient=${encodeURIComponent(
                              ingredient.id
                            )}`}
                          >
                            <ShoppingCart aria-hidden="true" size={15} />
                            {t('recipes.detail.addToShoppingList')}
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
                <h2 id="recipe-required-tools">
                  {t('recipes.detail.requiredTools')}
                </h2>
                {recipe.requiredToolIds.length > 0 ? (
                  <ul className={styles.requirementList}>
                    {recipe.requiredToolIds.map((toolId) => {
                      const tool = toolLookup.get(toolId);
                      const name =
                        tool?.name ?? t('recipes.detail.deletedItem');
                      return (
                        <li
                          aria-labelledby={`recipe-tool-${toolId}`}
                          className={`${styles.toolCard} wm-card`}
                          key={toolId}
                        >
                          <div className={styles.requirementHeading}>
                            <h3
                              id={`recipe-tool-${toolId}`}
                              dir={tool ? 'auto' : undefined}
                              translate={tool ? 'no' : undefined}
                            >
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
                              {tool?.owned
                                ? t('recipes.detail.owned')
                                : t('recipes.detail.notOwned')}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p>{t('recipes.detail.noToolsRequired')}</p>
                )}
              </section>
            </div>
            <section className="wm-card">
              <h2>{t('recipes.detail.instructions')}</h2>
              <ol>
                {recipe.instructions.map((instruction, index) => (
                  <li key={`${recipe.id}-instruction-${index}`} translate="no">
                    {/* The step takes its own direction, but its number stays
                        on the list's side. */}
                    <div dir="auto">
                      {instructionWithLinks(
                        instruction,
                        recipe,
                        ingredients,
                        tools
                      )}
                    </div>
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
  const { t } = useTranslation();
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
      <PageHeader
        title={t('recipes.common.recipes')}
        navigationPath="/recipes"
      />
      <section
        aria-label={t('recipes.dashboard.overviewLabel')}
        className={styles.recipeDashboard}
      >
        <Link
          className={`wm-card ${styles.recipeDashboardCard}`}
          to="/recipes/my-recipes"
        >
          <div className={styles.recipeDashboardCardTitle}>
            <BookOpen aria-hidden="true" size={24} />
            <h2>{t('recipes.common.myRecipes')}</h2>
          </div>
          <span>
            {t('recipes.dashboard.totalRecipes', { count: recipes.length })}
          </span>
          <div className={styles.recipeDashboardDetails}>
            <span className={styles.recipeDashboardMetric}>
              <strong>{readyRecipeCount}</strong>
              {t('recipes.dashboard.readyToCook', { count: readyRecipeCount })}
            </span>
            <span className={styles.recipeDashboardMetric}>
              <strong>{ingredientMatchCount}</strong>
              <span className={styles.recipeDashboardMetricLabel}>
                {t('recipes.dashboard.almostReady', {
                  count: ingredientMatchCount,
                })}
                <span
                  aria-label={t('recipes.dashboard.almostReadyLabel')}
                  className={styles.recipeDashboardInfo}
                  role="img"
                  title={t('recipes.dashboard.almostReadyHint')}
                >
                  <Info aria-hidden="true" size={15} />
                </span>
              </span>
            </span>
            <span className={styles.recipeDashboardMetric}>
              <strong>{favoriteRecipeCount}</strong>
              {t('recipes.dashboard.favorites', { count: favoriteRecipeCount })}
            </span>
          </div>
        </Link>
        <Link
          className={`wm-card ${styles.recipeDashboardCard}`}
          to="/recipes/cookbooks"
        >
          <div className={styles.recipeDashboardCardTitle}>
            <Library aria-hidden="true" size={24} />
            <h2>{t('recipes.common.cookbooks')}</h2>
          </div>
          <strong>{cookbookCount}</strong>
          <span>
            {t('recipes.dashboard.cookbooks', { count: cookbookCount })}
          </span>
          <div className={styles.recipeDashboardDetails}>
            <span>
              {t('recipes.dashboard.availableInLibrary', {
                count: libraryBookCount,
              })}
            </span>
          </div>
        </Link>
      </section>
    </>
  );
}

/** The tabs of the My Recipes page; labels are under `recipes.list.tabs`. */
const myRecipesPageTabs: Array<{ id: RecipesPageTab }> = [
  { id: 'ready' },
  { id: 'all' },
  { id: 'favorites' },
];

/** The tabs of the Cookbooks page; labels are under `recipes.list.tabs`. */
const cookbookPageTabs: Array<{ id: RecipesPageTab }> = [
  { id: 'cookbooks' },
  { id: 'library' },
];

/**
 * Returns the group labels a recipe is listed under, or an empty array when
 * `groupBy` is `'none'`.
 */
function recipeGroupLabels(
  recipe: Recipe,
  groupBy: RecipeGroupBy,
  untaggedLabel: string
): string[] {
  if (groupBy === 'category') {
    return [recipe.category];
  }
  if (groupBy === 'tag') {
    return recipe.tags.length > 0 ? recipe.tags : [untaggedLabel];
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
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const formatters = useFormatters();
  const untaggedLabel = t('recipes.list.untagged');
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
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (previousModeRef.current === mode) {
      return;
    }
    previousModeRef.current = mode;
    setActivePageTab(mode === 'cookbooks' ? 'cookbooks' : 'all');
    setActionError('');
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
            presetText(t, recipe.category),
            ...recipe.tags,
            ...recipe.requiredIngredientIds.map(
              (id) => ingredientNames.get(id) ?? ''
            ),
            ...recipe.optionalIngredientIds.map(
              (id) => ingredientNames.get(id) ?? ''
            ),
            ...recipe.requiredToolIds.map((id) => toolNames.get(id) ?? ''),
            t('recipes.list.searchPrepTime', {
              minutes: recipe.prepTimeMinutes,
            }),
            t('recipes.list.searchCookTime', {
              minutes: recipe.cookTimeMinutes,
            }),
            t('recipes.list.searchTotalTime', {
              minutes: recipeTotalTimeMinutes(recipe),
            }),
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
    t,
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
                recipeGroupLabels(recipe, groupBy, untaggedLabel)
              )
            ),
          ].sort((left, right) =>
            formatters.compare(presetText(t, left), presetText(t, right))
          ),
    [displayedRecipes, formatters, groupBy, t, untaggedLabel]
  );
  const tabGroups = useMemo(() => ['all', ...groupValues], [groupValues]);
  // The selected group tab is the list's only Tab stop. If its group has gone,
  // such as after deleting the group's last recipe, All takes its place.
  const tabStopGroup = tabGroups.includes(activeGroup) ? activeGroup : 'all';
  const recipeGroups = useMemo(() => {
    if (groupBy !== 'none' && groupPresentation === 'sections') {
      return groupValues
        .map((label) => ({
          label,
          recipes: filteredRecipes.filter((recipe) =>
            recipeGroupLabels(recipe, groupBy, untaggedLabel).includes(label)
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
            recipeGroupLabels(recipe, groupBy, untaggedLabel).includes(
              activeGroup
            )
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
    untaggedLabel,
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
    const step = inlineArrowStep(event.key, event.currentTarget);
    if (step !== 0) {
      nextIndex = (currentIndex + step + tabGroups.length) % tabGroups.length;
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
    requestAnimationFrame(() => {
      const tab = document.getElementById(recipeTabId(groupBy, nextGroup));
      tab?.focus({ preventScroll: true });
      // Focusing doesn't scroll a tab that's partly in view, such as the
      // last one when ArrowLeft wraps to it.
      tab?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  function handlePageTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) {
    let nextIndex: number | undefined;
    const step = inlineArrowStep(event.key, event.currentTarget);
    if (step !== 0) {
      nextIndex =
        (index + step + recipesPageTabs.length) % recipesPageTabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = recipesPageTabs.length - 1;
    }
    if (nextIndex === undefined) {
      return;
    }
    event.preventDefault();
    // Unlike a click, this leaves the narrow-screen filters drawer open, so
    // focus can stay on the tabs.
    setActivePageTab(recipesPageTabs[nextIndex].id);
    setActiveGroup('all');
    setActionError('');
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
      .item(nextIndex)
      ?.focus();
  }

  async function deleteRecipe(recipe: Recipe) {
    if (
      !window.confirm(
        t('recipes.common.deleteConfirm', { title: isolate(recipe.title) })
      )
    ) {
      return;
    }
    setActionError('');
    try {
      await onDelete(recipe.id);
    } catch (caught) {
      setActionError(errorMessage(caught, t('recipes.list.deleteError')));
    }
  }

  async function addLibraryBook(bookId: string) {
    setActionError('');
    try {
      await onAddLibraryBook(bookId);
    } catch (caught) {
      setActionError(
        errorMessage(caught, t('recipes.list.addToCollectionError'))
      );
    }
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t('recipes.common.recipes'), to: '/recipes' },
          {
            label:
              mode === 'cookbooks'
                ? t('recipes.common.cookbooks')
                : t('recipes.common.myRecipes'),
          },
        ]}
      />
      <PageHeader
        title={
          mode === 'cookbooks'
            ? t('recipes.common.cookbooks')
            : t('recipes.common.myRecipes')
        }
        navigationPath={
          mode === 'cookbooks' ? '/recipes/cookbooks' : '/recipes/my-recipes'
        }
        action={
          mode === 'recipes' ? (
            <Link
              aria-label={t('recipes.list.newRecipe')}
              className="btn btn-sm btn-primary-neutral wm-mobile-icon-action"
              to="/recipes/new"
            >
              <Plus aria-hidden="true" size={18} />
              <span className="wm-mobile-action-label">
                {t('recipes.list.newRecipe')}
              </span>
            </Link>
          ) : undefined
        }
      />

      <div className={styles.recipeToolbar}>
        {isRecipeTab ? (
          <label className={styles.recipeSearch}>
            <Search aria-hidden="true" size={18} />
            <span className="sr-only">{t('recipes.list.searchRecipes')}</span>
            <input
              dir="auto"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder={t('recipes.list.searchRecipes')}
            />
          </label>
        ) : null}
        <button
          ref={filterToggleRef}
          aria-label={t('recipes.list.filters')}
          aria-controls="recipe-filter-controls"
          aria-expanded={filtersExpanded}
          className={`btn btn-sm btn-secondary-neutral ${styles.filterToggle}`}
          type="button"
          onClick={() => setFiltersExpanded((current) => !current)}
        >
          <SlidersHorizontal aria-hidden="true" size={18} />
          <span className={styles.filterToggleLabel}>
            {t('recipes.list.filters')}
          </span>
        </button>
        {filtersExpanded ? (
          <button
            aria-label={t('recipes.list.dismissFilters')}
            className={styles.recipeFilterScrim}
            type="button"
            onClick={() => {
              setFiltersExpanded(false);
              filterToggleRef.current?.focus();
            }}
          />
        ) : null}
        <aside
          aria-label={t('recipes.list.recipeFilters')}
          className={`${styles.recipeFilterControls} ${
            filtersExpanded ? styles.recipeFilterControlsOpen : ''
          }`}
          id="recipe-filter-controls"
        >
          <div className={styles.recipeFilterHeader}>
            <strong>{t('recipes.list.filters')}</strong>
            <button
              aria-label={t('recipes.list.closeFilters')}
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
            aria-label={t('recipes.list.recipeSections')}
            className={styles.pageTabs}
            role="tablist"
          >
            {recipesPageTabs.map((tab, index) => {
              const selected = activePageTab === tab.id;
              return (
                <button
                  aria-controls={
                    selected ? `recipes-${tab.id}-panel` : undefined
                  }
                  aria-selected={selected}
                  className="btn btn-sm btn-secondary-neutral"
                  id={`recipes-${tab.id}-tab`}
                  key={tab.id}
                  role="tab"
                  tabIndex={selected ? 0 : -1}
                  type="button"
                  onClick={() => {
                    setActivePageTab(tab.id);
                    setActiveGroup('all');
                    setActionError('');
                    setFiltersExpanded(false);
                  }}
                  onKeyDown={(event) => handlePageTabKeyDown(event, index)}
                >
                  {t(`recipes.list.tabs.${tab.id}`)}
                  <span aria-hidden="true" className="wm-badge">
                    {pageTabCounts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>
          {isRecipeTab ? (
            <div className={styles.recipeDetailedFilters}>
              <label className={styles.groupSelect}>
                {t('recipes.list.time')}
                <select
                  aria-label={t('recipes.list.timeType')}
                  value={timeFilter}
                  onChange={(event) =>
                    setTimeFilter(event.currentTarget.value as RecipeTimeFilter)
                  }
                >
                  <option value="prep">{t('recipes.list.prepTime')}</option>
                  <option value="cook">{t('recipes.list.cookTime')}</option>
                  <option value="total">{t('recipes.list.totalTime')}</option>
                </select>
              </label>
              <label className={styles.groupSelect}>
                {t('recipes.list.maximumMinutes')}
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
                aria-label={t('recipes.list.viewOptions')}
                className={styles.viewOptions}
                role="group"
              >
                <button
                  aria-label={t('recipes.list.gridView')}
                  aria-pressed={viewMode === 'tiles'}
                  className="btn btn-sm btn-secondary-neutral"
                  type="button"
                  onClick={() => setViewMode('tiles')}
                >
                  <LayoutGrid aria-hidden="true" size={18} />
                </button>
                <button
                  aria-label={t('recipes.list.listView')}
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
                  <span className="sr-only">{t('recipes.list.groupBy')}</span>
                  <select
                    aria-label={t('recipes.list.groupBy')}
                    value={groupBy}
                    onChange={(event) => {
                      setActiveGroup('all');
                      setGroupBy(event.currentTarget.value as RecipeGroupBy);
                    }}
                  >
                    <option value="none">
                      {t('recipes.list.groupByOptions.none')}
                    </option>
                    <option value="category">
                      {t('recipes.list.groupByOptions.category')}
                    </option>
                    <option value="tag">
                      {t('recipes.list.groupByOptions.tag')}
                    </option>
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
                      {t('recipes.list.groupedSections')}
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
                      {t('recipes.list.tabsPresentation')}
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          ) : null}
        </aside>
        {isRecipeTab ? (
          <span className={`wm-badge ${styles.recipeResultCount}`}>
            {t('recipes.list.resultCount', {
              shown: filteredRecipes.length,
              count: displayedRecipes.length,
            })}
          </span>
        ) : null}
      </div>

      {actionError ? (
        <p className={styles.error} role="alert">
          {actionError}
        </p>
      ) : null}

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
              <p className="wm-eyebrow">{t('recipes.list.collections')}</p>
              <h2 id="recipe-books-title">{t('recipes.common.cookbooks')}</h2>
            </div>
            <div className={styles.headerActions}>
              <span className="wm-badge">
                {t('recipes.list.bookCount', { count: collectedBooks.length })}
              </span>
              <button
                className="btn btn-sm btn-primary-neutral"
                type="button"
                onClick={() => setBookDialogOpen(true)}
              >
                <Plus aria-hidden="true" size={18} />
                {t('recipes.list.createCookbook')}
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
                      name={t('recipes.common.coverName', {
                        title: book.title,
                      })}
                    />
                    <p className="wm-eyebrow">
                      {book.source === 'library'
                        ? t('recipes.list.fromLibrary')
                        : t('recipes.list.yourBook')}
                    </p>
                    <h3 dir="auto" translate="no">
                      <Link to={`/recipe-books/${encodeURIComponent(book.id)}`}>
                        {book.title}
                      </Link>
                    </h3>
                    <p dir="auto" translate="no">
                      {book.description}
                    </p>
                    <p dir="auto" translate="no">
                      {book.category}
                    </p>
                    <TagLinks tags={book.tags} />
                    {book.publication ? (
                      <p>
                        <Trans
                          i18nKey="recipes.common.byAuthorYear"
                          values={{
                            author: book.publication.author,
                            year: book.publication.year,
                          }}
                          components={{
                            author: <span dir="auto" translate="no" />,
                          }}
                        />
                      </p>
                    ) : null}
                    <div className={styles.bookBadges}>
                      <span className="wm-badge">
                        {t('recipes.common.recipeCount', {
                          count: bookRecipes.length,
                        })}
                      </span>
                      <span className="wm-badge">
                        {t('recipes.common.readyToCookCount', {
                          count: readyRecipeCount,
                        })}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="wm-empty-state">
              <h2>{t('recipes.list.noCookbooksTitle')}</h2>
              <p>{t('recipes.list.noCookbooksMessage')}</p>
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
              <p className="wm-eyebrow">
                {t('recipes.list.discoverCollections')}
              </p>
              <h2 id="cookbook-library-title">
                {t('recipes.list.tabs.library')}
              </h2>
            </div>
            <span className="wm-badge">
              {t('recipes.list.availableCount', { count: libraryBooks.length })}
            </span>
          </div>
          <div className={styles.libraryList}>
            {libraryBooks.length > 0 ? (
              libraryBooks.map((book) => (
                <article className="wm-card" key={book.id}>
                  <PreviewImage
                    className={styles.libraryBookCover}
                    imageUrl={book.coverImageUrl}
                    name={t('recipes.common.coverName', { title: book.title })}
                  />
                  <div>
                    <h3 dir="auto" translate="no">
                      {book.title}
                    </h3>
                    <p dir="auto" translate="no">
                      {book.description}
                    </p>
                    <p dir="auto" translate="no">
                      {book.category}
                    </p>
                    <TagLinks tags={book.tags} />
                    {book.publication ? (
                      <p>
                        <Trans
                          i18nKey="recipes.common.byAuthorPublisherYear"
                          values={{
                            author: book.publication.author,
                            publisher: book.publication.publisher,
                            year: book.publication.year,
                          }}
                          components={{
                            author: <span dir="auto" translate="no" />,
                            publisher: <span dir="auto" translate="no" />,
                          }}
                        />
                      </p>
                    ) : null}
                  </div>
                  <button
                    className="btn btn-sm btn-primary-neutral"
                    type="button"
                    onClick={() => void addLibraryBook(book.id)}
                  >
                    {t('recipes.list.addToCollection')}
                  </button>
                </article>
              ))
            ) : (
              <div className="wm-empty-state">
                <h2>{t('recipes.list.libraryCompleteTitle')}</h2>
                <p>{t('recipes.list.libraryCompleteMessage')}</p>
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
              aria-label={t(`recipes.list.groupTabsLabel.${groupBy}`)}
              className={styles.recipeTabs}
              role="tablist"
            >
              {tabGroups.map((tabGroup) => {
                const selected = activeGroup === tabGroup;
                const count =
                  tabGroup === 'all'
                    ? filteredRecipes.length
                    : filteredRecipes.filter((recipe) =>
                        recipeGroupLabels(
                          recipe,
                          groupBy,
                          untaggedLabel
                        ).includes(tabGroup)
                      ).length;
                return (
                  <button
                    aria-controls="recipe-group-panel"
                    aria-selected={selected}
                    className="btn btn-sm btn-secondary-neutral"
                    id={recipeTabId(groupBy, tabGroup)}
                    key={tabGroup}
                    role="tab"
                    tabIndex={tabGroup === tabStopGroup ? 0 : -1}
                    type="button"
                    onClick={() => setActiveGroup(tabGroup)}
                    onKeyDown={(event) => handleTabKeyDown(event, tabGroup)}
                  >
                    {tabGroup === 'all' ? (
                      t('recipes.list.allGroups')
                    ) : (
                      <span
                        {...(groupBy === 'tag' && tabGroup === untaggedLabel
                          ? {}
                          : userTextProps(tabGroup))}
                      >
                        {presetText(t, tabGroup)}
                      </span>
                    )}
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
                      {...(groupBy === 'tag' && group.label === untaggedLabel
                        ? {}
                        : userTextProps(group.label))}
                    >
                      {presetText(t, group.label)}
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
                      metadataSuffix={t('recipes.list.recipeMetadataSuffix', {
                        cost: recipeCost(formatters, recipe),
                        ingredients: recipe.requiredIngredientIds.length,
                        tools: recipe.requiredToolIds.length,
                      })}
                      actions={
                        <div className={styles.listActions}>
                          <Link
                            className="btn btn-sm btn-secondary-neutral"
                            to={`/recipes/${encodeURIComponent(recipe.id)}/edit`}
                          >
                            <Pencil aria-hidden="true" size={16} />{' '}
                            <Trans
                              i18nKey="recipes.list.editRecipe"
                              values={{ title: recipe.title }}
                              components={{
                                hidden: <span className="sr-only" />,
                                title: <span dir="auto" translate="no" />,
                              }}
                            />
                          </Link>
                          <button
                            className="btn btn-sm btn-secondary-neutral"
                            type="button"
                            onClick={() => void deleteRecipe(recipe)}
                          >
                            <Trash2 aria-hidden="true" size={16} />{' '}
                            <Trans
                              i18nKey="recipes.list.deleteRecipe"
                              values={{ title: recipe.title }}
                              components={{
                                hidden: <span className="sr-only" />,
                                title: <span dir="auto" translate="no" />,
                              }}
                            />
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
              {/* A search or time limit that hides every recipe on the tab
                  is a filter with no matches, not an empty tab. */}
              <h2>
                {query || displayedRecipes.length > 0
                  ? t('recipes.list.noMatchesTitle')
                  : activePageTab === 'favorites'
                    ? t('recipes.list.noFavoritesTitle')
                    : activePageTab === 'ready'
                      ? t('recipes.list.noReadyTitle')
                      : t('recipes.list.noRecipesTitle')}
              </h2>
              <p>
                {query || displayedRecipes.length > 0
                  ? t('recipes.list.noMatchesMessage')
                  : activePageTab === 'favorites'
                    ? t('recipes.list.noFavoritesMessage')
                    : activePageTab === 'ready'
                      ? t('recipes.list.noReadyMessage')
                      : t('recipes.list.noRecipesMessage')}
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      {bookDialogOpen ? (
        <ModalDialog
          labelledBy="recipe-book-dialog-title"
          onClose={() => setBookDialogOpen(false)}
        >
          <section className={styles.modal}>
            <div className={styles.modalHeader}>
              <div>
                <p className="wm-eyebrow">
                  {t('recipes.list.buildCollection')}
                </p>
                <h2 id="recipe-book-dialog-title">
                  {t('recipes.list.createCookbook')}
                </h2>
              </div>
              <button
                aria-label={t('recipes.list.closeCookbookDialog')}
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
                const validation = validateRecipeBookDraft(bookDraft);
                if (!validation.valid) {
                  setBookError(
                    validation.errors
                      .map((code) => t(`recipes.validation.book.${code}`))
                      .join(' ')
                  );
                  return;
                }
                void onCreateBook(bookDraft)
                  .then(() => {
                    setBookDraft(emptyRecipeBookDraft);
                    setBookDialogOpen(false);
                  })
                  .catch((caught: unknown) =>
                    setBookError(
                      errorMessage(caught, t('recipes.list.createBookError'))
                    )
                  );
              }}
            >
              <label>
                {t('recipes.bookForm.title')}
                <input
                  dir="auto"
                  autoFocus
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
                {t('recipes.bookForm.description')}
                <textarea
                  dir="auto"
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
                {t('recipes.bookForm.coverImageUrl')}
                <input
                  dir="auto"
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
                  placeholder={t('recipes.bookForm.coverImagePlaceholder')}
                />
              </label>
              {bookError ? <p role="alert">{bookError}</p> : null}
              <button className="btn btn-sm btn-primary-neutral" type="submit">
                {t('recipes.list.createRecipeBook')}
              </button>
            </form>
          </section>
        </ModalDialog>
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
  const { t } = useTranslation();
  const { compare } = useFormatters();
  const taggedItems = [
    ...ingredients.map((ingredient) => ({
      id: `ingredient-${ingredient.id}`,
      name: ingredient.name,
      type: t('recipes.tags.types.ingredient'),
      description: (
        <Trans
          i18nKey="recipes.tags.ingredientDescription"
          values={{
            category: presetText(t, ingredient.category),
            location: presetText(t, ingredient.location),
          }}
          components={{
            category: <span {...userTextProps(ingredient.category)} />,
            location: <span {...userTextProps(ingredient.location)} />,
          }}
        />
      ),
      tags: ingredient.tags,
      to: `/ingredients/${encodeURIComponent(ingredient.id)}`,
    })),
    ...recipes.map((recipe) => ({
      id: `recipe-${recipe.id}`,
      name: recipe.title,
      type: t('recipes.tags.types.recipe'),
      description: (
        <Trans
          i18nKey="recipes.tags.recipeDescription"
          values={{
            category: presetText(t, recipe.category),
            prep: recipe.prepTimeMinutes,
            cook: recipe.cookTimeMinutes,
            total: recipeTotalTimeMinutes(recipe),
          }}
          components={{
            category: <span {...userTextProps(recipe.category)} />,
          }}
        />
      ),
      tags: recipe.tags,
      to: `/recipes/${encodeURIComponent(recipe.id)}`,
    })),
    ...recipeBooks
      .filter((book) => book.inCollection)
      .map((book) => ({
        id: `recipe-book-${book.id}`,
        name: book.title,
        type: t('recipes.tags.types.cookbook'),
        description: (
          <span dir="auto" translate="no">
            {book.category}
          </span>
        ),
        tags: book.tags,
        to: `/recipe-books/${encodeURIComponent(book.id)}`,
      })),
  ];
  const tagCloud = summarizeTags(taggedItems, compare);
  const normalizedSelectedTag = selectedTag ? normalizeName(selectedTag) : null;
  const matchingItems = normalizedSelectedTag
    ? taggedItems.filter((item) =>
        item.tags.some((tag) => normalizeName(tag) === normalizedSelectedTag)
      )
    : [];
  const maxCount = Math.max(...tagCloud.map(({ count }) => count), 1);

  return (
    <>
      <Breadcrumbs items={[{ label: t('recipes.tags.title') }]} />
      <PageHeader
        eyebrow={t('recipes.tags.eyebrow')}
        title={t('recipes.tags.title')}
        documentTitle={selectedTag ?? undefined}
        documentSection={selectedTag ? t('recipes.tags.title') : undefined}
        description={t('recipes.tags.description')}
      />
      <nav aria-label={t('recipes.tags.tagCloud')} className={styles.tagCloud}>
        {tagCloud.map(({ tag, count }) => (
          <Link
            aria-current={tag === normalizedSelectedTag ? 'page' : undefined}
            aria-label={t('recipes.tags.tagLinkLabel', { tag, count })}
            key={tag}
            style={{ fontSize: `${0.9 + (count / maxCount) * 0.9}rem` }}
            to={`/tags/${encodeURIComponent(tag)}`}
          >
            <span dir="auto" translate="no">
              {tag}
            </span>{' '}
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
              <p className="wm-eyebrow">{t('recipes.tags.selectedTag')}</p>
              <h2 id="tag-results-title" dir="auto" translate="no">
                {normalizedSelectedTag}
              </h2>
            </div>
            <span className="wm-badge">
              {t('recipes.tags.itemCount', { count: matchingItems.length })}
            </span>
          </div>
          {matchingItems.length > 0 ? (
            <div className={styles.tagResultGrid}>
              {matchingItems.map((item) => (
                <article className="wm-card" key={item.id}>
                  <span className="wm-badge">{item.type}</span>
                  <h3 dir="auto" translate="no">
                    <Link to={item.to}>{item.name}</Link>
                  </h3>
                  <p>{item.description}</p>
                  <TagLinks tags={item.tags} />
                </article>
              ))}
            </div>
          ) : (
            <div className="wm-empty-state">
              <h2>{t('recipes.tags.noItemsTitle')}</h2>
              <p>{t('recipes.tags.noItemsMessage')}</p>
            </div>
          )}
        </section>
      ) : (
        <div className="wm-empty-state">
          <h2>{t('recipes.tags.chooseTagTitle')}</h2>
          <p>{t('recipes.tags.chooseTagMessage')}</p>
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
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<RecipeBookDraft>(() =>
    recipeBookDraftFor(book)
  );
  const [saveError, setSaveError] = useState('');
  // Tagged with its book, so it doesn't follow the reader to another cookbook
  // opened from the header search, which keeps this page mounted.
  const [removeError, setRemoveError] = useState<{
    bookId: string;
    message: string;
  }>();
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
            title: t('recipes.bookDetail.otherRecipes'),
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
  const removeLabel =
    book.source === 'library'
      ? t('recipes.bookDetail.removeFromCollection')
      : t('recipes.bookDetail.deleteBook');
  return (
    <>
      <Breadcrumbs
        items={[
          { label: t('recipes.common.recipes'), to: '/recipes' },
          {
            label: (
              <span dir="auto" translate="no">
                {book.title}
              </span>
            ),
          },
        ]}
      />
      <PageHeader
        eyebrow={
          book.source === 'library'
            ? t('recipes.bookDetail.libraryEyebrow')
            : t('recipes.bookDetail.ownEyebrow')
        }
        title={
          <span dir="auto" translate="no">
            {book.title}
          </span>
        }
        documentTitle={book.title}
        documentSection={t('recipes.common.cookbooks')}
        description={
          <span dir="auto" translate="no">
            {book.description}
          </span>
        }
        navigationPath="/recipes"
        action={
          <div className={styles.headerActions}>
            <button
              aria-label={t('recipes.bookDetail.editCookbook')}
              className="btn btn-sm btn-secondary-neutral wm-mobile-icon-action"
              type="button"
              onClick={() => {
                setDraft(recipeBookDraftFor(book));
                setEditing(true);
              }}
            >
              <Pencil aria-hidden="true" size={18} />
              <span className="wm-mobile-action-label">
                {t('recipes.bookDetail.editCookbook')}
              </span>
            </button>
            <button
              aria-label={removeLabel}
              className="btn btn-sm btn-secondary-neutral wm-mobile-icon-action"
              type="button"
              onClick={() => {
                const confirmation =
                  book.source === 'library'
                    ? t('recipes.bookDetail.removeConfirm', {
                        title: isolate(book.title),
                      })
                    : t('recipes.common.deleteConfirm', {
                        title: isolate(book.title),
                      });
                if (window.confirm(confirmation)) {
                  setRemoveError(undefined);
                  void onRemove(book.id).then(
                    () => navigate('/recipes/cookbooks'),
                    (caught: unknown) =>
                      setRemoveError({
                        bookId: book.id,
                        message: errorMessage(
                          caught,
                          book.source === 'library'
                            ? t('recipes.bookDetail.removeError')
                            : t('recipes.bookDetail.deleteError')
                        ),
                      })
                  );
                }
              }}
            >
              <Trash2 aria-hidden="true" size={18} />
              <span className="wm-mobile-action-label">{removeLabel}</span>
            </button>
          </div>
        }
      />
      {removeError?.bookId === book.id ? (
        <p className={styles.error} role="alert">
          {removeError.message}
        </p>
      ) : null}
      <div className={styles.bookOverview}>
        <PreviewImage
          className={styles.bookDetailCover}
          imageUrl={book.coverImageUrl}
          name={t('recipes.common.coverName', { title: book.title })}
          variant="detail"
        />
        <dl className={`${styles.bookMetadata} wm-card`}>
          <div>
            <dt>{t('recipes.bookFields.category')}</dt>
            <dd dir="auto" translate="no">
              {book.category}
            </dd>
          </div>
          <div>
            <dt>{t('recipes.bookFields.tags')}</dt>
            <dd>
              <TagLinks tags={book.tags} />
            </dd>
          </div>
          {book.publication ? (
            <>
              <div>
                <dt>{t('recipes.bookFields.author')}</dt>
                <dd dir="auto" translate="no">
                  {book.publication.author}
                </dd>
              </div>
              <div>
                <dt>{t('recipes.bookFields.publisher')}</dt>
                <dd dir="auto" translate="no">
                  {book.publication.publisher}
                </dd>
              </div>
              <div>
                <dt>{t('recipes.bookFields.publicationYear')}</dt>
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
              <h2
                dir={section.id === 'unassigned' ? undefined : 'auto'}
                translate={section.id === 'unassigned' ? undefined : 'no'}
              >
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
                    <span className="wm-badge">
                      {t('recipes.common.page', { page: pageNumber })}
                    </span>
                  ) : null}
                </RecipeCard>
              ))}
            </div>
          </section>
        ))}
      </div>
      {bookRecipes.length === 0 ? (
        <div className="wm-empty-state">
          <h2>{t('recipes.bookDetail.emptyTitle')}</h2>
          <p>{t('recipes.bookDetail.emptyMessage')}</p>
        </div>
      ) : null}
      {editing ? (
        <ModalDialog
          labelledBy="edit-recipe-book-dialog-title"
          onClose={() => setEditing(false)}
        >
          <section className={styles.modal}>
            <div className={styles.modalHeader}>
              <h2 id="edit-recipe-book-dialog-title">
                {t('recipes.bookDetail.editCookbook')}
              </h2>
              <button
                aria-label={t('recipes.list.closeCookbookDialog')}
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
                const validation = validateRecipeBookDraft(draft);
                if (!validation.valid) {
                  setSaveError(
                    validation.errors
                      .map((code) => t(`recipes.validation.book.${code}`))
                      .join(' ')
                  );
                  return;
                }
                void onSave(book.id, draft)
                  .then(() => setEditing(false))
                  .catch((caught: unknown) =>
                    setSaveError(
                      errorMessage(caught, t('recipes.bookDetail.updateError'))
                    )
                  );
              }}
            >
              <label>
                {t('recipes.bookForm.title')}
                <input
                  dir="auto"
                  autoFocus
                  required
                  value={draft.title}
                  onChange={(event) =>
                    setDraft({ ...draft, title: event.currentTarget.value })
                  }
                />
              </label>
              <label>
                {t('recipes.bookForm.description')}
                <textarea
                  dir="auto"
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
                {t('recipes.bookForm.coverImageUrl')}
                <input
                  dir="auto"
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
                    <h3>{t('recipes.bookDetail.chapters')}</h3>
                    <p>{t('recipes.bookDetail.chaptersDescription')}</p>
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
                    {t('recipes.bookDetail.addChapter')}
                  </button>
                </div>
                {draft.chapters.map((chapter, chapterIndex) => (
                  <fieldset key={chapter.id ?? `new-${chapterIndex}`}>
                    <div className={styles.chapterHeading}>
                      <label>
                        {t('recipes.bookDetail.chapterTitle')}
                        <input
                          dir="auto"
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
                        aria-label={t('recipes.bookDetail.removeChapter', {
                          chapter: chapter.title || chapterIndex + 1,
                        })}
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
                              <span dir="auto" translate="no">
                                {recipe.title}
                              </span>
                            </label>
                            {selected ? (
                              <div className={styles.chapterRecipeControls}>
                                <label>
                                  {t('recipes.bookDetail.page')}
                                  <input
                                    aria-label={t(
                                      'recipes.bookDetail.pageNumberLabel',
                                      { title: recipe.title }
                                    )}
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
                                  aria-label={t('recipes.bookDetail.moveUp', {
                                    title: recipe.title,
                                  })}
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
                                  aria-label={t('recipes.bookDetail.moveDown', {
                                    title: recipe.title,
                                  })}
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
                {t('recipes.bookDetail.saveCookbook')}
              </button>
            </form>
          </section>
        </ModalDialog>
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
  const { t } = useTranslation();
  const chapter = book.chapters.find((candidate) => candidate.id === chapterId);

  if (!chapter) {
    return (
      <>
        <DocumentTitle
          page={t('recipes.chapter.notFoundTitle')}
          section={book.title}
        />
        <Breadcrumbs
          items={[
            { label: t('recipes.common.recipes'), to: '/recipes' },
            {
              label: (
                <span dir="auto" translate="no">
                  {book.title}
                </span>
              ),
              to: `/recipe-books/${encodeURIComponent(book.id)}`,
            },
            { label: t('recipes.chapter.notFoundTitle') },
          ]}
        />
        <div className="wm-empty-state">
          <h1>{t('recipes.chapter.notFoundTitle')}</h1>
          <p>
            <Trans
              i18nKey="recipes.chapter.notFoundMessage"
              values={{ title: book.title }}
              components={{ title: <span dir="auto" translate="no" /> }}
            />
          </p>
          <Link to={`/recipe-books/${encodeURIComponent(book.id)}`}>
            <Trans
              i18nKey="recipes.chapter.returnToBook"
              values={{ title: book.title }}
              components={{ title: <span dir="auto" translate="no" /> }}
            />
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
          { label: t('recipes.common.recipes'), to: '/recipes' },
          {
            label: (
              <span dir="auto" translate="no">
                {book.title}
              </span>
            ),
            to: `/recipe-books/${encodeURIComponent(book.id)}`,
          },
          {
            label: (
              <span dir="auto" translate="no">
                {chapter.title}
              </span>
            ),
          },
        ]}
      />
      <PageHeader
        eyebrow={
          <span dir="auto" translate="no">
            {book.title}
          </span>
        }
        title={
          <span dir="auto" translate="no">
            {chapter.title}
          </span>
        }
        documentTitle={chapter.title}
        documentSection={book.title}
        description={t('recipes.chapter.recipeCount', {
          count: chapterRecipes.length,
        })}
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
                  <span className="wm-badge">
                    {t('recipes.common.page', { page: pageNumber })}
                  </span>
                ) : null}
              </RecipeCard>
            );
          })}
        </div>
      ) : (
        <div className="wm-empty-state">
          <h2>{t('recipes.chapter.emptyTitle')}</h2>
          <p>{t('recipes.chapter.emptyMessage')}</p>
        </div>
      )}
    </>
  );
}

const emptyDraft: RecipeDraft = {
  title: '',
  category: defaultRecipeCategory,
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
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const formatters = useFormatters();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<RecipeDraft>(() => draftForRecipe(recipe));
  const [categoryChoice, setCategoryChoice] = useState<string>(
    !recipe || presetRecipeCategories.includes(recipe.category)
      ? (recipe?.category ?? defaultRecipeCategory)
      : customCategoryValue
  );
  const [tagInput, setTagInput] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const validation = validateRecipeDraft(draft);
    if (!validation.valid) {
      setError(
        validation.errors
          .map((code) => t(`recipes.validation.recipe.${code}`))
          .join(' ')
      );
      return;
    }
    setSaving(true);
    try {
      await onSave(
        categoryChoice === customCategoryValue
          ? {
              ...draft,
              category: presetValueForText(
                'recipeCategory',
                draft.category,
                (value) => presetText(t, value),
                recipe?.category
              ),
            }
          : draft,
        recipe?.id
      );
      navigate('/recipes/my-recipes');
    } catch (caught) {
      setError(errorMessage(caught, t('recipes.editor.saveError')));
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
          { label: t('recipes.common.recipes'), to: '/recipes' },
          ...(recipe
            ? [
                {
                  label: (
                    <span dir="auto" translate="no">
                      {recipe.title}
                    </span>
                  ),
                  to: `/recipes/${encodeURIComponent(recipe.id)}`,
                },
              ]
            : []),
          {
            label: recipe
              ? t('recipes.editor.editCrumb')
              : t('recipes.editor.newCrumb'),
          },
        ]}
      />
      <PageHeader
        eyebrow={t('recipes.editor.eyebrow')}
        title={
          recipe ? t('recipes.detail.editRecipe') : t('recipes.list.newRecipe')
        }
        documentTitle={
          recipe
            ? t('recipes.editor.editDocumentTitle', {
                name: isolate(recipe.title),
              })
            : undefined
        }
        documentSection={t('recipes.common.recipes')}
        description={t('recipes.editor.description')}
        navigationPath="/recipes"
      />

      <form className={`${styles.editor} wm-card`} onSubmit={submit}>
        <div className={styles.editorHeading}>
          <div>
            <h2>
              {recipe
                ? t('recipes.detail.editRecipe')
                : t('recipes.editor.addRecipe')}
            </h2>
            <p>{t('recipes.editor.intro')}</p>
          </div>
          <BookOpen aria-hidden="true" size={24} />
        </div>
        <div className={`${styles.formGrid} ${styles.recipeMetrics}`}>
          <label>
            {t('recipes.editor.recipeTitle')}
            <input
              dir="auto"
              required
              value={draft.title}
              onChange={(event) => {
                const title = event.currentTarget.value;
                setDraft((current) => ({
                  ...current,
                  title,
                }));
              }}
              placeholder={t('recipes.editor.recipeTitlePlaceholder')}
            />
          </label>
          <label>
            {t('recipes.detail.category')}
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
                  {presetText(t, category)}
                </option>
              ))}
              <option value={customCategoryValue}>
                {t('recipes.editor.addCustomCategory')}
              </option>
            </select>
          </label>
        </div>
        {categoryChoice === customCategoryValue ? (
          <label>
            {t('recipes.editor.customCategory')}
            <input
              dir="auto"
              required
              value={draft.category}
              onChange={(event) => {
                const category = event.currentTarget.value;
                setDraft((current) => ({ ...current, category }));
              }}
              placeholder={t('recipes.editor.customCategoryPlaceholder')}
            />
          </label>
        ) : null}
        <div className={styles.formGrid}>
          <label>
            {t('recipes.detail.serves')}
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
            {t('recipes.editor.prepTime')}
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
            {t('recipes.editor.cookTime')}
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
            {t('recipes.editor.costPerServing')}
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
              {t('recipes.editor.estimatedTotal', {
                count: draft.servings,
                cost: formatters.formatNumber(
                  Math.round(
                    draft.estimatedCostPerServing * draft.servings * 100
                  ) / 100,
                  recipeCurrencyOptions
                ),
              })}
            </span>
          </label>
          <div className={styles.tagsField}>
            <label htmlFor="recipe-tags">{t('recipes.detail.tags')}</label>
            <div className={styles.tokenInput}>
              {draft.tags.map((tag) => (
                <span className={styles.token} key={tag}>
                  <span dir="auto" translate="no">
                    {tag}
                  </span>
                  <button
                    aria-label={t('recipes.editor.removeTag', { tag })}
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
                dir="auto"
                id="recipe-tags"
                value={tagInput}
                onBlur={() => addTag(tagInput)}
                onChange={(event) => setTagInput(event.currentTarget.value)}
                onKeyDown={handleTagKeyDown}
                placeholder={
                  draft.tags.length ? '' : t('recipes.editor.tagPlaceholder')
                }
              />
            </div>
            <p className={styles.fieldHint}>{t('recipes.editor.tagHint')}</p>
          </div>
        </div>
        <label>
          {t('recipes.bookForm.description')}
          <textarea
            dir="auto"
            value={draft.description}
            onChange={(event) => {
              const description = event.currentTarget.value;
              setDraft((current) => ({
                ...current,
                description,
              }));
            }}
            placeholder={t('recipes.editor.descriptionPlaceholder')}
            rows={2}
          />
        </label>
        <label>
          {t('recipes.editor.imageUrl')}
          <input
            dir="auto"
            type="url"
            value={draft.imageUrl ?? ''}
            onChange={(event) => {
              const imageUrl = event.currentTarget.value;
              setDraft((current) => ({
                ...current,
                imageUrl: imageUrl || null,
              }));
            }}
            placeholder={t('recipes.editor.imageUrlPlaceholder')}
          />
        </label>
        <label>
          {t('recipes.detail.instructions')}
          <textarea
            dir="auto"
            required
            value={draft.instructions.join('\n')}
            onChange={(event) => {
              const instructions = event.currentTarget.value.split('\n');
              setDraft((current) => ({
                ...current,
                instructions,
              }));
            }}
            placeholder={t('recipes.editor.instructionsPlaceholder')}
            rows={5}
          />
        </label>

        <div className={styles.requirements}>
          <fieldset className={styles.picker}>
            <legend>{t('recipes.editor.recipeBooks')}</legend>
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
                  <span dir="auto" translate="no">
                    {book.title}
                  </span>
                </label>
              ))
            ) : (
              <p>{t('recipes.editor.noRecipeBooks')}</p>
            )}
          </fieldset>
          <IngredientRequirementPicker
            title={t('recipes.editor.requiredIngredients')}
            items={ingredients}
            selected={draft.requiredIngredientIds}
            quantities={draft.ingredientQuantities}
            onToggle={(id, checked) =>
              toggleIngredient('requiredIngredientIds', id, checked)
            }
            onAmountChange={setIngredientAmount}
          />
          <IngredientRequirementPicker
            title={t('recipes.editor.optionalIngredients')}
            items={ingredients}
            selected={draft.optionalIngredientIds}
            quantities={draft.ingredientQuantities}
            onToggle={(id, checked) =>
              toggleIngredient('optionalIngredientIds', id, checked)
            }
            onAmountChange={setIngredientAmount}
          />
          <RequirementPicker
            title={t('recipes.detail.requiredTools')}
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
            {saving
              ? t('recipes.editor.saving')
              : recipe
                ? t('recipes.editor.updateRecipe')
                : t('recipes.editor.saveRecipe')}
          </button>
          <Link
            className="btn btn-sm btn-secondary-neutral"
            to="/recipes/my-recipes"
          >
            {t('recipes.editor.cancel')}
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
  const { t } = useTranslation();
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
                <span dir="auto" translate="no">
                  {item.name}
                </span>
              </label>
              {isSelected ? (
                <div className={styles.amountFields}>
                  <label>
                    <span className="sr-only">
                      <Trans
                        i18nKey="recipes.editor.quantityText"
                        values={{ name: item.name }}
                        components={{
                          name: <span dir="auto" translate="no" />,
                        }}
                      />
                    </span>
                    <input
                      aria-label={t('recipes.editor.quantityLabel', {
                        name: item.name,
                      })}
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
                    <span className="sr-only">
                      <Trans
                        i18nKey="recipes.editor.unitText"
                        values={{ name: item.name }}
                        components={{
                          name: <span dir="auto" translate="no" />,
                        }}
                      />
                    </span>
                    <input
                      dir="auto"
                      aria-label={t('recipes.editor.unitLabel', {
                        name: item.name,
                      })}
                      required
                      value={amount?.unit ?? ''}
                      onChange={(event) =>
                        onAmountChange(
                          item.id,
                          'unit',
                          event.currentTarget.value
                        )
                      }
                      placeholder={t('recipes.editor.unitPlaceholder')}
                    />
                  </label>
                  <label>
                    <span className="sr-only">
                      <Trans
                        i18nKey="recipes.editor.costText"
                        values={{ name: item.name }}
                        components={{
                          name: <span dir="auto" translate="no" />,
                        }}
                      />
                    </span>
                    <input
                      aria-label={t('recipes.editor.costLabel', {
                        name: item.name,
                      })}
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
                      placeholder={t('recipes.editor.costPlaceholder')}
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
            <span dir="auto" translate="no">
              {item.name}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
