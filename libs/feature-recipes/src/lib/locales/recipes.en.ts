/**
 * The English messages for recipe discovery, recipes, books, tags and recipe
 * cards, at the top of the `recipes` key.
 */
export const recipePageMessages = {
  common: {
    recipes: 'Recipes',
    notFound: 'Not found',
    minutes: '{{minutes}} min',
    myRecipes: 'My Recipes',
    cookbooks: 'Cookbooks',
    coverName: '{{title}} cover',
    recipeCount_one: '{{count}} recipe',
    recipeCount_other: '{{count}} recipes',
    readyToCookCount_one: '{{count}} ready to cook',
    readyToCookCount_other: '{{count}} ready to cook',
    byAuthorYear: 'By <author>{{author}}</author> · {{year}}',
    byAuthorPublisherYear:
      'By <author>{{author}}</author> · <publisher>{{publisher}}</publisher> · {{year}}',
    deleteConfirm: 'Delete "{{title}}"?',
    page: 'Page {{page}}',
  },
  card: {
    metadata:
      '<category>{{category}}</category> · Serves {{servings}} · {{prep}} min prep · {{cook}} min cook · {{total}} min total',
    discoveryMetadata: '<category>{{category}}</category> · {{minutes}} min',
  },
  tagLinks: {
    none: 'None',
    separator: ', ',
  },
  validation: {
    recipe: {
      titleRequired: 'Recipe title is required.',
      categoryRequired: 'Recipe category is required.',
      imageUrlProtocol: 'Preview image URL must use HTTP or HTTPS.',
      imageUrlInvalid: 'Preview image URL must be a valid URL.',
      servingsInvalid: 'Servings must be a whole number greater than zero.',
      prepTimeInvalid: 'Prep time must be a whole number greater than zero.',
      cookTimeInvalid: 'Cook time must be a whole number greater than zero.',
      costPerServingInvalid:
        'Estimated cost per serving must be greater than zero.',
      instructionsRequired: 'Add at least one instruction.',
      duplicateRequiredIngredients:
        'Required ingredients cannot contain duplicates.',
      duplicateOptionalIngredients:
        'Optional ingredients cannot contain duplicates.',
      duplicateBooks: 'Recipe books cannot contain duplicates.',
      ingredientRequiredAndOptional:
        'An ingredient cannot be both required and optional.',
      duplicateIngredientQuantities:
        'Ingredient quantities cannot contain duplicates.',
      ingredientQuantityMissing:
        'Every selected ingredient must have one quantity.',
      ingredientQuantityInvalid:
        'Ingredient quantities must be greater than zero and include a unit and non-negative estimated cost.',
      duplicateRequiredTools: 'Required tools cannot contain duplicates.',
    },
    book: {
      titleRequired: 'Recipe book title is required.',
      descriptionRequired: 'Recipe book description is required.',
      categoryRequired: 'Recipe book category is required.',
      coverImageRequired: 'Recipe book cover image is required.',
      coverImageUrlProtocol:
        'Recipe book cover image URL must use HTTP or HTTPS.',
      coverImageUrlInvalid: 'Recipe book cover image URL must be a valid URL.',
      chapterTitleRequired: 'Every chapter must have a title.',
      duplicateChapterTitles: 'Chapter titles cannot contain duplicates.',
      duplicateChapterIds: 'Chapters cannot contain duplicate IDs.',
      recipeInMultipleChapters:
        'A recipe can only belong to one chapter in a recipe book.',
      chapterPageNumbersInvalid:
        'Chapter page numbers must be positive whole numbers for recipes in that chapter.',
      authorRequired: 'Published recipe books require an author.',
      publisherRequired: 'Published recipe books require a publisher.',
      publicationYearInvalid: 'Publication year must be a valid year.',
    },
  },
  bookFields: {
    category: 'Category',
    tags: 'Tags',
    tagsPlaceholder: 'weeknight, family, baking',
    publishedEdition: 'Digital edition of a published cookbook',
    author: 'Author',
    publisher: 'Publisher',
    publicationYear: 'Publication year',
  },
  badges: {
    ingredientsLabel:
      '{{available}} of {{total}} required ingredients available',
    ingredients: 'Ingredients {{available}}/{{total}}',
    toolsLabel: '{{owned}} of {{total}} required tools owned',
    tools: 'Tools {{owned}}/{{total}}',
  },
  home: {
    title: "Let's eat!",
    // The home page's name in the browser tab.
    documentTitle: 'Home',
    overviewLabel: 'Cooking overview',
    leftoversStored_one: 'leftovers stored',
    leftoversStored_other: 'leftovers stored',
    readyToCook_one: 'ready to cook',
    readyToCook_other: 'ready to cook',
    mealPlan: 'Meal plan',
    mealsPlanned_one: 'meals planned this week',
    mealsPlanned_other: 'meals planned this week',
    shoppingListItems_one: 'shopping list items',
    shoppingListItems_other: 'shopping list items',
    myKitchen: 'My kitchen',
    outOfStock_one: 'ingredients out of stock',
    outOfStock_other: 'ingredients out of stock',
    runningLow_one: 'ingredients running low',
    runningLow_other: 'ingredients running low',
  },
  cookingActions: {
    title: 'Cooking action wiki',
    intro:
      'A quick reference for the techniques linked from recipe instructions.',
    index: 'Cooking action index',
    photoCredit:
      'Photo by <creatorAnchor>{{creator}}</creatorAnchor> via Wikimedia Commons · <licenseAnchor>{{license}}</licenseAnchor>',
    sections: {
      preparation: {
        title: 'Preparation',
        description:
          'Knife work and ingredient preparation before heat or mixing begins.',
        imageAlt: 'A cook chopping fresh vegetables on a cutting board.',
      },
      mixingAndDough: {
        title: 'Mixing & dough',
        description:
          'Ways to combine ingredients and build batters, mixtures, and doughs.',
        imageAlt: 'A close-up view of eggs being whisked in a mixing bowl.',
      },
      stovetopCooking: {
        title: 'Stovetop cooking',
        description:
          'Techniques that cook food directly on the hob, usually in a pan or pot.',
        imageAlt: 'Tomato and eggs cooking in a wok over an outdoor stove.',
      },
      ovenCooking: {
        title: 'Oven cooking',
        description:
          'Methods and setup steps for cooking with enclosed, indirect heat.',
        imageAlt: 'A baker placing shaped bread into an oven.',
      },
      finishing: {
        title: 'Finishing',
        description:
          'Final handling, seasoning, and resting steps that complete a dish.',
        imageAlt: 'A cook seasoning freshly fried seafood.',
      },
    },
    licenses: {
      ccBySa3: 'CC BY-SA 3.0',
      publicDomain: 'Public domain',
      cc0: 'CC0 1.0',
      ccBySa4: 'CC BY-SA 4.0',
    },
    actions: {
      bake: {
        title: 'Bake',
        description:
          'Cook food with dry, enclosed heat in an oven. Preheat the oven before timing begins.',
      },
      boil: {
        title: 'Boil',
        description:
          'Heat a liquid until large bubbles continuously rise and break at the surface.',
      },
      braise: {
        title: 'Braise',
        description:
          'Brown food first, then cook it slowly in a covered pot with a small amount of liquid.',
      },
      brown: {
        title: 'Brown',
        description:
          'Cook the surface until it develops a deeper color and richer flavor without burning.',
      },
      chop: {
        title: 'Chop',
        description:
          'Cut an ingredient into pieces of roughly the requested size; uniformity matters more than exact shape.',
      },
      coat: {
        title: 'Coat',
        description:
          'Cover the surface of an ingredient evenly with oil, seasoning, sauce, or another mixture.',
      },
      cook: {
        title: 'Cook',
        description:
          'Apply heat until the food reaches the texture, temperature, or doneness described by the recipe.',
      },
      cover: {
        title: 'Cover',
        description:
          'Place a lid over the cookware to retain heat and moisture while food cooks.',
      },
      crack: {
        title: 'Crack',
        description:
          'Break an eggshell cleanly and open it without dropping shell fragments into the food.',
      },
      cream: {
        title: 'Cream',
        description:
          'Beat softened fat and sugar together until the mixture becomes pale, smooth, and airy.',
      },
      cut: {
        title: 'Cut',
        description:
          'Divide an ingredient with a knife using the size and shape requested by the recipe.',
      },
      dice: {
        title: 'Dice',
        description:
          'Cut an ingredient into small, evenly sized cubes so the pieces cook at a similar rate.',
      },
      drain: {
        title: 'Drain',
        description:
          'Remove unwanted liquid from food using a colander, sieve, or carefully tilted pan.',
      },
      flip: {
        title: 'Flip',
        description:
          'Turn food over so its other side contacts the cooking surface and cooks evenly.',
      },
      fluff: {
        title: 'Fluff',
        description:
          'Gently separate cooked grains with a fork so steam escapes without crushing them.',
      },
      fold: {
        title: 'Fold',
        description:
          'Combine a light mixture with a heavier one using broad, gentle turns that preserve trapped air.',
      },
      fry: {
        title: 'Fry',
        description:
          'Cook food in hot fat or oil until the surface browns and the center reaches the desired doneness.',
      },
      heat: {
        title: 'Heat',
        description:
          'Raise the temperature of food or cookware to the level specified before continuing.',
      },
      knead: {
        title: 'Knead',
        description:
          'Work dough by pressing, stretching, and folding it until it becomes smooth and elastic.',
      },
      melt: {
        title: 'Melt',
        description:
          'Warm a solid fat or ingredient gently until it becomes liquid without browning or burning.',
      },
      mince: {
        title: 'Mince',
        description:
          'Cut an ingredient into very fine pieces so its flavor disperses throughout the dish.',
      },
      mix: {
        title: 'Mix',
        description:
          'Combine ingredients until they are distributed as evenly as the recipe requires.',
      },
      preheat: {
        title: 'Preheat',
        description:
          'Bring an oven or piece of cookware to the requested temperature before adding food.',
      },
      reduce: {
        title: 'Reduce',
        description:
          'Simmer a liquid so water evaporates and the flavor and consistency become more concentrated.',
      },
      rest: {
        title: 'Rest',
        description:
          'Leave food or dough undisturbed for the specified time so moisture, heat, or structure can settle.',
      },
      rise: {
        title: 'Rise',
        description:
          'Let yeast dough expand in a warm, draft-free place until it reaches the requested size.',
      },
      roast: {
        title: 'Roast',
        description:
          'Cook uncovered with dry oven heat, usually at a higher temperature to encourage browning.',
      },
      scramble: {
        title: 'Scramble',
        description:
          'Cook beaten eggs while stirring and folding them into soft curds.',
      },
      season: {
        title: 'Season',
        description:
          'Add salt, pepper, herbs, or spices gradually, tasting when it is safe to do so.',
      },
      sear: {
        title: 'Sear',
        description:
          'Brown the surface quickly in a very hot pan before continuing with another cooking method.',
      },
      simmer: {
        title: 'Simmer',
        description:
          'Keep liquid just below a boil, with small bubbles rising gently rather than rolling vigorously.',
      },
      shape: {
        title: 'Shape',
        description:
          'Form food or dough into the size and outline requested while handling it as gently as practical.',
      },
      shred: {
        title: 'Shred',
        description:
          'Pull or cut cooked food into narrow strands using forks, fingers, or a grater as appropriate.',
      },
      slice: {
        title: 'Slice',
        description:
          'Cut an ingredient into broad, flat pieces of a consistent thickness.',
      },
      stir: {
        title: 'Stir',
        description:
          'Move a spoon or utensil through a mixture to combine it and distribute heat evenly.',
      },
      'stir-fry': {
        title: 'Stir-fry',
        description:
          'Cook small pieces quickly over high heat while continuously moving them through a lightly oiled pan or wok.',
      },
      toss: {
        title: 'Toss',
        description:
          'Lift and turn ingredients together gently so a sauce or seasoning coats them evenly.',
      },
      warm: {
        title: 'Warm',
        description:
          'Heat food gently until it is pleasantly hot without substantially cooking or browning it.',
      },
      whisk: {
        title: 'Whisk',
        description:
          'Beat ingredients rapidly to combine them, smooth lumps, or incorporate air.',
      },
    },
  },
  cookingTools: {
    title: 'Cooking tools wiki',
    intro:
      'A quick reference for the equipment linked from recipe instructions.',
    index: 'Cooking tools index',
    genericDescription:
      'A <category>{{category}}</category> tool in your cooking inventory.',
    descriptions: {
      chefsKnife:
        'A versatile, broad-bladed knife for chopping, slicing, dicing, and mincing.',
      cuttingBoard:
        'A stable work surface that protects counters and knife edges while preparing ingredients.',
      dutchOven:
        'A heavy, lidded pot that retains heat well for braising, stewing, baking, and slow cooking.',
      foodStorageContainer:
        'A sealable container for safely storing prepared ingredients, leftovers, and make-ahead meals.',
      fryingPan:
        'A shallow, wide pan for frying, searing, browning, and reducing liquids.',
      mixingBowl:
        'A deep bowl with room to combine, whisk, fold, or toss ingredients without spilling.',
      oven: 'An enclosed appliance that cooks food with controlled, indirect heat for baking and roasting.',
      saucepan:
        'A deep, handled pan for boiling, simmering, reheating, and making sauces.',
      slowCooker:
        'A countertop appliance that cooks food gently over several hours with minimal attention.',
      spatula:
        'A flat utensil for lifting, turning, folding, scraping, and spreading food.',
      whisk:
        'A looped-wire utensil for beating air into ingredients and combining liquids smoothly.',
      wok: 'A deep, rounded pan that concentrates heat for fast stir-frying, tossing, steaming, and frying.',
    },
  },
  wiki: {
    onThisPage: 'On this page',
  },
  discovery: {
    title: 'Discovery',
    addRecipeError: 'Unable to add the recipe.',
    addIngredientError: 'Unable to add the ingredient.',
    recipesTitle: 'Recipes to discover',
    recipesLabel: 'Recipes outside your library',
    adding: 'Adding...',
    add: 'Add',
    noRecipesTitle: 'No new recipes to discover',
    noRecipesMessage:
      'Your recipe library already includes every available recipe.',
    ingredientsTitle: 'Ingredients to discover',
    ingredientsLabel: 'Ingredients outside your kitchen',
    ingredientMetadata:
      '<category>{{category}}</category> · <location>{{location}}</location>',
    noIngredientsTitle: 'No new ingredients to discover',
    noIngredientsMessage:
      'Your kitchen already includes every available ingredient.',
    recipeAdded: '<name>{{name}}</name> was added to your recipes.',
    ingredientAdded: '<name>{{name}}</name> was added to your kitchen.',
    dismissNotification: 'Dismiss notification',
  },
  detail: {
    notFoundTitle: 'Recipe not found',
    notFoundMessage: 'This recipe may have been deleted.',
    backToRecipes: 'Back to recipes',
    expandBookNavigation: 'Expand cookbook navigation',
    collapseBookNavigation: 'Collapse cookbook navigation',
    bookNavigationLabel: '{{title}} chapters and recipes',
    pageSuffix: ' (p. {{page}})',
    eyebrow: 'Recipe',
    readyToCook: 'Ready to cook',
    notReadyToCook: 'Not ready to cook',
    defaultDescription: 'Follow the steps below to prepare this recipe.',
    addToMealPlan: 'Add to meal plan',
    favorite: 'Favorite',
    favorited: 'Favorited',
    favoriteError: 'Unable to update favorites.',
    editRecipe: 'Edit recipe',
    recipeDetails: 'Recipe details',
    category: 'Category',
    serves: 'Serves',
    servingsToMake: 'Servings to make',
    people_one: 'person',
    people_other: 'people',
    prepTime: 'Prep time',
    cookTime: 'Cook time',
    totalTime: 'Total time',
    estimatedCost: 'Estimated cost',
    costWithPerServing: '{{cost}} ({{perServing}} per serving)',
    tags: 'Tags',
    ingredients: 'Ingredients',
    deletedItem: 'Deleted item',
    optionalIngredientLabel: '{{name}} (optional)',
    requiredIngredientLabel: '{{name}} (required)',
    optional: 'Optional',
    required: 'Required',
    available: 'Available',
    notAvailable: 'Not available',
    lowQuantity: 'Low quantity',
    quantityUnknown: 'Quantity unknown',
    quantity: 'Quantity',
    amount: '{{quantity}} <unit>{{unit}}</unit>',
    notSpecified: 'Not specified',
    addToShoppingListLabel: 'Add to shopping list: {{name}}',
    addToShoppingList: 'Add to shopping list',
    requiredTools: 'Required tools',
    owned: 'Owned',
    notOwned: 'Not owned',
    noToolsRequired: 'No tools required.',
    instructions: 'Instructions',
  },
  dashboard: {
    overviewLabel: 'Recipes overview',
    totalRecipes_one: '{{count}} total recipe',
    totalRecipes_other: '{{count}} total recipes',
    readyToCook_one: 'ready to cook',
    readyToCook_other: 'ready to cook',
    almostReady_one: 'almost ready',
    almostReady_other: 'almost ready',
    almostReadyLabel:
      'Almost ready means at least 70% of required ingredients are in stock.',
    almostReadyHint: 'At least 70% of required ingredients are in stock.',
    favorites_one: 'favorites',
    favorites_other: 'favorites',
    cookbooks_one: 'cookbook',
    cookbooks_other: 'cookbooks',
    availableInLibrary_one: '{{count}} available in the library',
    availableInLibrary_other: '{{count}} available in the library',
  },
  list: {
    tabs: {
      ready: 'Ready to cook',
      all: 'All recipes',
      favorites: 'Favorites',
      cookbooks: 'Cookbooks',
      library: 'Cookbook library',
    },
    untagged: 'Untagged',
    searchPrepTime: '{{minutes}} min prep',
    searchCookTime: '{{minutes}} min cook',
    searchTotalTime: '{{minutes}} min total',
    newRecipe: 'New recipe',
    searchRecipes: 'Search recipes',
    filters: 'Filters',
    dismissFilters: 'Dismiss filters',
    recipeFilters: 'Recipe filters',
    closeFilters: 'Close filters',
    recipeSections: 'Recipe sections',
    time: 'Time',
    timeType: 'Recipe time type',
    prepTime: 'Prep time',
    cookTime: 'Cook time',
    totalTime: 'Total time',
    maximumMinutes: 'Maximum minutes',
    viewOptions: 'Recipe view options',
    gridView: 'Grid view',
    listView: 'List view',
    groupBy: 'Group by',
    groupByOptions: {
      none: 'Group by: None',
      category: 'Group by: Category',
      tag: 'Group by: Tag',
    },
    groupedSections: 'Grouped sections',
    tabsPresentation: 'Tabs',
    resultCount_one: '{{shown}} of {{count}} recipes',
    resultCount_other: '{{shown}} of {{count}} recipes',
    collections: 'Collections',
    bookCount_one: '{{count}} books',
    bookCount_other: '{{count}} books',
    createCookbook: 'Create cookbook',
    fromLibrary: 'From the library',
    yourBook: 'Your book',
    noCookbooksTitle: 'No cookbooks in your collection',
    noCookbooksMessage:
      'Create a cookbook or add one from the cookbook library.',
    discoverCollections: 'Discover collections',
    availableCount_one: '{{count}} available',
    availableCount_other: '{{count}} available',
    addToCollection: 'Add to collection',
    libraryCompleteTitle: 'Library complete',
    libraryCompleteMessage: 'Every cookbook is already in your collection.',
    groupTabsLabel: {
      category: 'Recipe category groups',
      tag: 'Recipe tag groups',
    },
    allGroups: 'All',
    recipeMetadataSuffix:
      ' · {{cost}} estimated · {{ingredients}} required ingredients · {{tools}} required tools',
    editRecipe: 'Edit<hidden> <title>{{title}}</title></hidden>',
    deleteRecipe: 'Delete<hidden> <title>{{title}}</title></hidden>',
    noMatchesTitle: 'No matching recipes',
    noMatchesMessage: 'Try another search or add a new recipe.',
    noFavoritesTitle: 'No favorite recipes yet',
    noFavoritesMessage: 'Favorite a recipe to keep it close at hand.',
    noReadyTitle: 'No recipes are ready to cook',
    noReadyMessage:
      'Add the required ingredients and tools to make a recipe ready.',
    noRecipesTitle: 'No recipes yet',
    noRecipesMessage:
      'Add a new recipe, or add a cookbook from the cookbook library.',
    deleteError: 'Unable to delete recipe.',
    addToCollectionError: 'Unable to add the cookbook to your collection.',
    buildCollection: 'Build your collection',
    closeCookbookDialog: 'Close cookbook dialog',
    createBookError: 'Unable to create recipe book.',
    createRecipeBook: 'Create recipe book',
  },
  bookForm: {
    title: 'Title',
    description: 'Description',
    coverImageUrl: 'Cover image URL',
    coverImagePlaceholder: 'https://example.com/book-cover.jpg',
  },
  tags: {
    title: 'Tags',
    eyebrow: 'Explore your kitchen',
    description:
      'Browse ingredients, recipes, and cookbooks by their shared tags.',
    tagCloud: 'Tag cloud',
    tagLinkLabel_one: '{{tag}}, {{count}} item',
    tagLinkLabel_other: '{{tag}}, {{count}} items',
    selectedTag: 'Selected tag',
    itemCount_one: '{{count}} item',
    itemCount_other: '{{count}} items',
    types: {
      ingredient: 'Ingredient',
      recipe: 'Recipe',
      cookbook: 'Cookbook',
    },
    ingredientDescription:
      '<category>{{category}}</category> · <location>{{location}}</location>',
    recipeDescription:
      '<category>{{category}}</category> · {{prep}} min prep · {{cook}} min cook · {{total}} min total',
    noItemsTitle: 'No tagged items',
    noItemsMessage: 'No current items use this tag.',
    chooseTagTitle: 'Choose a tag',
    chooseTagMessage: 'Select a tag above to see every matching item.',
  },
  bookDetail: {
    otherRecipes: 'Other recipes',
    libraryEyebrow: 'Library recipe book',
    ownEyebrow: 'Your recipe book',
    editCookbook: 'Edit cookbook',
    removeConfirm: 'Remove "{{title}}"?',
    removeFromCollection: 'Remove from collection',
    deleteBook: 'Delete book',
    emptyTitle: 'This recipe book is empty',
    emptyMessage: 'Edit a recipe to add it to this book.',
    updateError: 'Unable to update recipe book.',
    removeError: 'Unable to remove the cookbook from your collection.',
    deleteError: 'Unable to delete recipe book.',
    chapters: 'Chapters',
    chaptersDescription: "Organize this cookbook's recipes into sections.",
    addChapter: 'Add chapter',
    chapterTitle: 'Chapter title',
    removeChapter: 'Remove chapter {{chapter}}',
    page: 'Page',
    pageNumberLabel: '{{title}} page number',
    moveUp: 'Move {{title}} up',
    moveDown: 'Move {{title}} down',
    saveCookbook: 'Save cookbook',
  },
  chapter: {
    notFoundTitle: 'Chapter not found',
    notFoundMessage: 'This chapter is not part of <title>{{title}}</title>.',
    returnToBook: 'Return to <title>{{title}}</title>',
    recipeCount_one: '{{count}} recipe in this chapter.',
    recipeCount_other: '{{count}} recipes in this chapter.',
    emptyTitle: 'No recipes in this chapter',
    emptyMessage: 'Add recipes to this chapter from the cookbook editor.',
  },
  editor: {
    saveError: 'Unable to save recipe.',
    editCrumb: 'Edit',
    newCrumb: 'New',
    // The recipe editor's name in the browser tab.
    editDocumentTitle: 'Edit {{name}}',
    eyebrow: 'Your cookbook',
    description:
      'Author a recipe using the ingredients and tools in your inventory.',
    addRecipe: 'Add a recipe',
    intro: 'Required items determine whether this recipe is cookable.',
    recipeTitle: 'Recipe title',
    recipeTitlePlaceholder: 'e.g. Garlic fried rice',
    addCustomCategory: 'Add a custom category...',
    customCategory: 'Custom category',
    customCategoryPlaceholder: 'e.g. Brunch',
    prepTime: 'Prep time (minutes)',
    cookTime: 'Cook time (minutes)',
    costPerServing: 'Estimated cost per serving (USD)',
    estimatedTotal_one: 'Estimated total for {{count}} serving: {{cost}}',
    estimatedTotal_other: 'Estimated total for {{count}} servings: {{cost}}',
    removeTag: 'Remove {{tag}} tag',
    tagPlaceholder: 'Type a tag and press Enter',
    tagHint: 'Press Enter or comma to add each tag.',
    descriptionPlaceholder: 'What makes this recipe useful?',
    imageUrl: 'Preview image URL',
    imageUrlPlaceholder: 'https://example.com/recipe.jpg',
    instructionsPlaceholder:
      'One step per line\nPrepare ingredients\nCook and serve',
    recipeBooks: 'Recipe books',
    noRecipeBooks: 'Create or add a recipe book to organize this recipe.',
    requiredIngredients: 'Required ingredients',
    optionalIngredients: 'Optional ingredients',
    saving: 'Saving...',
    updateRecipe: 'Update recipe',
    saveRecipe: 'Save recipe',
    cancel: 'Cancel',
    quantityLabel: '{{name}} quantity',
    quantityText: '<name>{{name}}</name> quantity',
    unitLabel: '{{name}} unit',
    unitText: '<name>{{name}}</name> unit',
    unitPlaceholder: 'unit',
    costLabel: '{{name}} estimated cost',
    costText: '<name>{{name}}</name> estimated cost',
    costPlaceholder: 'cost',
  },
};
