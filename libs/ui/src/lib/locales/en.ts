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
    installApp: 'Install app',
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
};
