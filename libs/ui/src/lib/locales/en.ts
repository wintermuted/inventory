/**
 * The English messages of @inventory/ui, under the `ui` key of the
 * `translation` namespace. The app adds them to its catalog.
 */
export const uiMessages = {
  navigation: {
    home: 'Home',
    discovery: 'Discovery',
    recipes: 'Recipes',
    mealPlan: 'Meal plan',
    kitchen: 'My Kitchen',
    settings: 'Settings',
    shoppingList: 'Shopping list',
    myRecipes: 'My Recipes',
    cookbooks: 'Cookbooks',
    cookingWiki: 'Cooking wiki',
    leftovers: 'Leftovers',
    ingredients: 'Ingredients',
    tools: 'Tools',
    cookingToolsWiki: 'Cooking tools wiki',
    locations: 'Locations',
    toggleMenu: 'Toggle {{section}} menu',
    sectionPages: '{{section}} pages',
    leftoverCount_one: '{{count}} leftover',
    leftoverCount_other: '{{count}} leftovers',
    readyRecipeCount_one: '{{count}} ready recipe',
    readyRecipeCount_other: '{{count}} ready recipes',
  },
  shell: {
    brand: 'Inventory',
    // The link and toggle labels contain their visible text, so speech
    // input users can say what they see (WCAG 2.5.3).
    home: '{{brand}} home',
    primaryNavigation: 'Primary navigation',
    globalSearch: 'Global search',
    settings: 'Settings',
    searchInventory: 'Search inventory',
    openMenu: 'Open menu',
    menu: 'Menu',
    closeMenu: 'Close menu',
    footerSummary:
      'Cook with what you have. Your inventory stays in this browser.',
    apps: 'Apps',
    installApp: 'Install app',
    accessibility: 'Accessibility',
    themeFlavor: 'Theme flavor',
    flavors: {
      neutral: 'Neutral',
      herb: 'Herb',
      citrus: 'Citrus',
      tomato: 'Tomato',
      oat: 'Oat',
    },
    useTheme: 'Use {{theme}} theme',
    dark: 'Dark',
    light: 'Light',
  },
  breadcrumbs: {
    label: 'Breadcrumb',
  },
  // The page's title in the browser tab. `page` names a page, such as Meal
  // plan; `item` names the item a page shows, and `section` the part of the
  // app it belongs to, such as Recipes; `app` is the app's name.
  documentTitle: {
    page: '{{page}} | {{app}}',
    item: '{{item}} | {{section}} | {{app}}',
  },
  loading: {
    message: 'Opening your kitchen inventory...',
  },
  error: {
    title: 'Inventory unavailable',
    recovery:
      'Your data has not been replaced. Reload to try opening it again.',
  },
  previewImage: {
    alt: '{{name}} preview',
    placeholder: '{{name}} image placeholder',
    empty: 'No preview image',
  },
  search: {
    placeholder: 'Search inventory',
    suggestions: 'Search suggestions',
    noMatches: 'No matching items',
    submit: 'Search',
  },
  errors: {
    ingredientNotFound: 'Ingredient not found.',
    toolNotFound: 'Tool not found.',
    recipeNotFound: 'Recipe not found.',
    recipeBookNotFound: 'Recipe book not found.',
    leftoverNotFound: 'Leftover not found.',
    locationNotFound: 'Location not found.',
    containerNotFound: 'Selected container was not found.',
    mealPlanEntryNotFound: 'Planned meal not found.',
    mealPlanCandidateNotFound: 'Meal plan candidate not found.',
    ingredientNameRequired: 'Ingredient name is required.',
    toolNameRequired: 'Tool name is required.',
    leftoverNameRequired: 'Dish name is required.',
    locationNameRequired: 'Location name is required.',
    locationRoomRequired: 'Room is required.',
    quantityUnitRequired: 'Quantity unit is required.',
    capacityUnitRequired: 'Container capacity unit is required.',
    ingredientNameTaken: 'An ingredient with this name already exists.',
    toolNameTaken: 'A tool with this name already exists.',
    recipeBookTitleTaken: 'A recipe book with this title already exists.',
    locationNameTaken: 'A location with this name already exists.',
    imageUrlProtocol: 'Preview image URL must use HTTP or HTTPS.',
    imageUrlInvalid: 'Preview image URL must be a valid URL.',
    mealPlanDateInvalid: 'Meal plan date must be a valid date.',
    cookedOnInvalid: 'Cooked date must be a valid date.',
    eatByInvalid: 'Eat-by date must be a valid date.',
    eatByBeforeCookedOn: 'Eat-by date cannot be before the cooked date.',
    quantityNegative: 'Quantity must be zero or greater.',
    remainingQuantityNegative: 'Quantity remaining must be zero or greater.',
    remainingQuantityExceedsTotal:
      'Quantity remaining cannot exceed the total quantity.',
    quantityIncomplete:
      'Set both total and remaining quantity or leave both empty.',
    leftoverQuantityInvalid: 'Quantity must be greater than zero.',
    purchaseQuantityInvalid: 'Purchase quantity must be greater than zero.',
    purchaseUnitMismatch:
      'Purchase quantity and unit must be provided together.',
    capacityInvalid: 'Container capacity must be greater than zero.',
    capacityContainersOnly: 'Only container tools can have a capacity.',
    defrostTimeInvalid:
      'Defrost time must be greater than zero for freezer items.',
    leftoverPortionsInvalid: 'Leftover portions must be greater than zero.',
    leftoverPortionsUnavailable_one:
      'Only {{count}} portion remains unplanned.',
    leftoverPortionsUnavailable_other:
      'Only {{count}} portions remain unplanned.',
    recipeInvalid: 'The recipe has fields that need fixing.',
    recipeBookInvalid: 'The recipe book has fields that need fixing.',
    recipeBooksNotInCollection:
      'Every selected recipe book must be in your collection.',
    chapterRecipesOutsideBook:
      'Chapters can only include recipes from this recipe book.',
    customRecipeBookRemove: 'Custom recipe books must be deleted instead.',
    libraryRecipeBookDelete:
      'Library recipe books can only be removed from your collection.',
    locationInUse_one:
      'Move {{count}} assigned item before deleting this location.',
    locationInUse_other:
      'Move {{count}} assigned items before deleting this location.',
  },
  // The text of each preset a record can store, by field and ID. The keys
  // match `presetIds` in @inventory/domain.
  presets: {
    ingredientCategory: {
      baking: 'Baking',
      dairy: 'Dairy',
      pantry: 'Pantry',
      produce: 'Produce',
      spices: 'Spices',
      other: 'Other',
    },
    toolCategory: {
      appliances: 'Appliances',
      containers: 'Containers',
      cookware: 'Cookware',
      preparation: 'Preparation',
      utensils: 'Utensils',
      other: 'Other',
    },
    recipeCategory: {
      breakfast: 'Breakfast',
      lunch: 'Lunch',
      dinner: 'Dinner',
      snack: 'Snack',
      dessert: 'Dessert',
      sideDish: 'Side dish',
      beverage: 'Beverage',
      other: 'Other',
    },
    room: {
      kitchen: 'Kitchen',
      diningRoom: 'Dining room',
      garage: 'Garage',
      basement: 'Basement',
      utilityRoom: 'Utility room',
      other: 'Other',
      unclassified: 'Unclassified',
    },
    location: {
      cabinet: 'Cabinet',
      counter: 'Counter',
      drawer: 'Drawer',
      freezer: 'Freezer',
      fridge: 'Fridge',
      pantry: 'Pantry',
      unassigned: 'Unassigned',
    },
  },
};
