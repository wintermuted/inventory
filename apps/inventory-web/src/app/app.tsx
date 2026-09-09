import {
  addIngredient,
  addIngredientToKitchen,
  addMealPlanCandidate,
  addMealPlanEntry,
  addRecipeBookToCollection,
  addRecipeToCollection,
  addTool,
  deleteMealPlanEntry,
  deleteMealPlanCandidate,
  deleteLeftover,
  deleteLocation,
  deleteRecipe,
  deleteRecipeBook,
  loadInventory,
  moveMealPlanEntry,
  moveMealPlanEntryToCandidates,
  resetInventory,
  resetLeftoverMealPlanAllocations,
  scheduleMealPlanCandidate,
  saveLeftover,
  saveLocation,
  saveRecipe,
  saveRecipeBook,
  updateRecipeBook,
  removeRecipeBookFromCollection,
  setRecipeFavorite,
  setIngredientPresent,
  setIngredientImage,
  setIngredientQuantity,
  setShoppingListItemQuantity,
  setToolCapacity,
  setToolImage,
  setToolOwned,
  updateIngredient,
  updateTool,
} from '@inventory/data-access';
import {
  evaluateRecipe,
  InventorySnapshot,
  IngredientUpdateDraft,
  KitchenLocationDraft,
  LeftoverDraft,
  RecipeDraft,
  RecipeBookDraft,
  ToolUpdateDraft,
} from '@inventory/domain';
import {
  IngredientInventory,
  IngredientDetailPage,
  IngredientEditPage,
  KitchenDashboard,
  LeftoverDetailPage,
  LeftoversPage,
  LocationDetailPage,
  LocationEditPage,
  LocationsPage,
  ToolDetailPage,
  ToolEditPage,
  ToolInventory,
} from '@inventory/feature-inventory';
import {
  CookingActionsPage,
  CookingToolsWikiPage,
  DiscoveryPage,
  HomePage,
  MealPlanPage,
  RecipeBookChapterPage,
  RecipeDetailPage,
  RecipeBookDetailPage,
  RecipeEditorPage,
  RecipesDashboard,
  RecipesPage,
  ShoppingListPage,
  TagExplorerPage,
} from '@inventory/feature-recipes';
import {
  AppShell,
  ErrorState,
  LoadingState,
  PageHeader,
  type ThemeFlavor,
} from '@inventory/ui';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Route, Routes, useParams, useSearchParams } from 'react-router-dom';
import { useInstallApp, type InstallAppViewModel } from './install-app';
import { InstallAction, InstallPage } from './install-page';
import { SyncSettings } from './sync-settings';
import { SearchPage } from './search-page';
import { createSearchItems } from './search-items';

type Theme = 'light' | 'dark';

function initialTheme(): Theme {
  const savedTheme = localStorage.getItem('inventory-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') {
    return savedTheme;
  }
  return typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function initialFlavor(): ThemeFlavor {
  const savedFlavor = localStorage.getItem('inventory-theme-flavor');
  if (
    savedFlavor === 'neutral' ||
    savedFlavor === 'herb' ||
    savedFlavor === 'citrus' ||
    savedFlavor === 'tomato' ||
    savedFlavor === 'oat'
  ) {
    return savedFlavor;
  }
  return 'neutral';
}

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function App() {
  const [snapshot, setSnapshot] = useState<InventorySnapshot>();
  const [error, setError] = useState('');
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [flavor, setFlavor] = useState<ThemeFlavor>(initialFlavor);
  const installApp = useInstallApp();
  const searchItems = useMemo(
    () => (snapshot ? createSearchItems(snapshot) : []),
    [snapshot]
  );

  const refresh = useCallback(async () => {
    try {
      setSnapshot(await loadInventory());
      setError('');
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'The local inventory database could not be opened.'
      );
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('inventory-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.flavor = flavor;
    localStorage.setItem('inventory-theme-flavor', flavor);
  }, [flavor]);

  async function mutate(action: () => Promise<void>): Promise<void> {
    await action();
    await refresh();
  }

  return (
    <AppShell
      theme={theme}
      flavor={flavor}
      leftoverCount={snapshot?.leftovers.length ?? 0}
      searchItems={searchItems}
      readyRecipeCount={
        snapshot?.recipes.filter(
          (recipe) =>
            evaluateRecipe(recipe, snapshot.ingredients, snapshot.tools)
              .cookable
        ).length ?? 0
      }
      onToggleTheme={() =>
        setTheme((current) => (current === 'light' ? 'dark' : 'light'))
      }
      onFlavorChange={setFlavor}
    >
      {error ? <ErrorState message={error} /> : null}
      {!snapshot && !error ? <LoadingState /> : null}
      {snapshot ? (
        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                ingredients={snapshot.ingredients}
                leftovers={snapshot.leftovers}
                mealPlanEntries={snapshot.mealPlanEntries}
                tools={snapshot.tools}
                recipes={snapshot.recipes}
              />
            }
          />
          <Route
            path="/discovery"
            element={
              <DiscoveryPage
                ingredients={snapshot.ingredients}
                recipeBooks={snapshot.recipeBooks}
                recipes={snapshot.recipes}
                onAddIngredient={(id) =>
                  mutate(() => addIngredientToKitchen(id))
                }
                onAddRecipe={(id) => mutate(() => addRecipeToCollection(id))}
              />
            }
          />
          <Route path="/search" element={<SearchPage items={searchItems} />} />
          <Route path="/cooking-actions" element={<CookingActionsPage />} />
          <Route
            path="/cooking-tools"
            element={<CookingToolsWikiPage tools={snapshot.tools} />}
          />
          <Route
            path="/kitchen"
            element={
              <KitchenDashboard
                ingredients={snapshot.ingredients}
                leftovers={snapshot.leftovers}
                locations={snapshot.locations}
                tools={snapshot.tools}
              />
            }
          />
          <Route
            path="/ingredients"
            element={
              <IngredientInventory
                ingredients={snapshot.ingredients}
                locations={snapshot.locations}
                tools={snapshot.tools}
                recipes={snapshot.recipes}
                onAdd={(
                  name,
                  category,
                  location,
                  imageUrl,
                  tags,
                  measurementSystem,
                  quantityUnit,
                  quantity,
                  remainingQuantity,
                  defrostTimeMinutes
                ) =>
                  mutate(() =>
                    addIngredient(
                      name,
                      category,
                      location,
                      imageUrl,
                      tags,
                      measurementSystem,
                      quantityUnit,
                      quantity,
                      remainingQuantity,
                      defrostTimeMinutes
                    )
                  )
                }
                onAddFromCatalog={(id) =>
                  mutate(() => addIngredientToKitchen(id))
                }
                onSetImage={(id, imageUrl) =>
                  mutate(() => setIngredientImage(id, imageUrl))
                }
                onSetQuantity={(
                  id,
                  measurementSystem,
                  quantityUnit,
                  quantity,
                  remainingQuantity
                ) =>
                  mutate(() =>
                    setIngredientQuantity(
                      id,
                      measurementSystem,
                      quantityUnit,
                      quantity,
                      remainingQuantity
                    )
                  )
                }
                onToggle={(id, present) =>
                  mutate(() => setIngredientPresent(id, present))
                }
              />
            }
          />
          <Route
            path="/ingredients/:ingredientId/edit"
            element={
              <IngredientEditRoute
                snapshot={snapshot}
                onSave={(id, draft) =>
                  mutate(() => updateIngredient(id, draft))
                }
              />
            }
          />
          <Route
            path="/ingredients/:ingredientId"
            element={
              <IngredientDetailRoute
                snapshot={snapshot}
                onAddToKitchen={(id) =>
                  mutate(() => addIngredientToKitchen(id))
                }
                onAddToShoppingList={(id) =>
                  mutate(() =>
                    addMealPlanEntry(localDateKey(new Date()), 'ingredient', id)
                  )
                }
                onSetQuantity={(
                  id,
                  measurementSystem,
                  quantityUnit,
                  quantity,
                  remainingQuantity
                ) =>
                  mutate(() =>
                    setIngredientQuantity(
                      id,
                      measurementSystem,
                      quantityUnit,
                      quantity,
                      remainingQuantity
                    )
                  )
                }
              />
            }
          />
          <Route
            path="/tools"
            element={
              <ToolInventory
                tools={snapshot.tools}
                locations={snapshot.locations}
                onAdd={(
                  name,
                  category,
                  location,
                  imageUrl,
                  measurementSystem,
                  capacityUnit,
                  capacity
                ) =>
                  mutate(() =>
                    addTool(
                      name,
                      category,
                      location,
                      imageUrl,
                      measurementSystem,
                      capacityUnit,
                      capacity
                    )
                  )
                }
                onSetImage={(id, imageUrl) =>
                  mutate(() => setToolImage(id, imageUrl))
                }
                onSetCapacity={(id, system, unit, capacity) =>
                  mutate(() => setToolCapacity(id, system, unit, capacity))
                }
                onToggle={(id, owned) => mutate(() => setToolOwned(id, owned))}
              />
            }
          />
          <Route
            path="/tools/:toolId/edit"
            element={
              <ToolEditRoute
                snapshot={snapshot}
                onSave={(id, draft) => mutate(() => updateTool(id, draft))}
              />
            }
          />
          <Route
            path="/tools/:toolId"
            element={<ToolDetailRoute snapshot={snapshot} />}
          />
          <Route
            path="/locations"
            element={
              <LocationsPage
                locations={snapshot.locations}
                ingredients={snapshot.ingredients}
                tools={snapshot.tools}
                onSave={(draft: KitchenLocationDraft, id?: string) =>
                  mutate(() => saveLocation(draft, id))
                }
                onDelete={(id) => mutate(() => deleteLocation(id))}
              />
            }
          />
          <Route
            path="/locations/:locationId/edit"
            element={
              <LocationEditRoute
                snapshot={snapshot}
                onSave={(draft, id) => mutate(() => saveLocation(draft, id))}
              />
            }
          />
          <Route
            path="/locations/:locationId"
            element={<LocationDetailRoute snapshot={snapshot} />}
          />
          <Route
            path="/leftovers"
            element={
              <LeftoversPage
                leftovers={snapshot.leftovers}
                locations={snapshot.locations}
                tools={snapshot.tools}
                onSave={(draft: LeftoverDraft, id?: string) =>
                  mutate(() => saveLeftover(draft, id))
                }
                onDelete={(id) => mutate(() => deleteLeftover(id))}
              />
            }
          />
          <Route
            path="/leftovers/:leftoverId"
            element={
              <LeftoverDetailRoute
                snapshot={snapshot}
                onSave={(draft, id) => mutate(() => saveLeftover(draft, id))}
              />
            }
          />
          <Route
            path="/recipes"
            element={
              <RecipesDashboard
                recipes={snapshot.recipes}
                recipeBooks={snapshot.recipeBooks}
                ingredients={snapshot.ingredients}
                tools={snapshot.tools}
              />
            }
          />
          <Route
            path="/recipes/my-recipes"
            element={
              <RecipesPage
                recipes={snapshot.recipes}
                recipeBooks={snapshot.recipeBooks}
                ingredients={snapshot.ingredients}
                tools={snapshot.tools}
                onDelete={(id) => mutate(() => deleteRecipe(id))}
                onAddLibraryBook={(id) =>
                  mutate(() => addRecipeBookToCollection(id))
                }
                onCreateBook={(draft: RecipeBookDraft) =>
                  mutate(() => saveRecipeBook(draft))
                }
              />
            }
          />
          <Route
            path="/recipes/cookbooks"
            element={
              <RecipesPage
                recipes={snapshot.recipes}
                recipeBooks={snapshot.recipeBooks}
                ingredients={snapshot.ingredients}
                tools={snapshot.tools}
                mode="cookbooks"
                onDelete={(id) => mutate(() => deleteRecipe(id))}
                onAddLibraryBook={(id) =>
                  mutate(() => addRecipeBookToCollection(id))
                }
                onCreateBook={(draft: RecipeBookDraft) =>
                  mutate(() => saveRecipeBook(draft))
                }
              />
            }
          />
          <Route
            path="/recipes/new"
            element={
              <RecipeEditorPage
                ingredients={snapshot.ingredients}
                tools={snapshot.tools}
                recipeBooks={snapshot.recipeBooks.filter(
                  (book) => book.inCollection
                )}
                onSave={(draft: RecipeDraft) => mutate(() => saveRecipe(draft))}
              />
            }
          />
          <Route
            path="/recipes/:recipeId/edit"
            element={
              <RecipeEditorRoute
                snapshot={snapshot}
                onSave={(draft, id) => mutate(() => saveRecipe(draft, id))}
              />
            }
          />
          <Route
            path="/recipe-books/:recipeBookId/chapters/:chapterId"
            element={<RecipeBookChapterRoute snapshot={snapshot} />}
          />
          <Route
            path="/recipe-books/:recipeBookId"
            element={
              <RecipeBookDetailRoute
                snapshot={snapshot}
                onRemove={(id, source) =>
                  mutate(() =>
                    source === 'library'
                      ? removeRecipeBookFromCollection(id)
                      : deleteRecipeBook(id)
                  )
                }
                onSave={(id, draft) =>
                  mutate(() => updateRecipeBook(id, draft))
                }
              />
            }
          />
          <Route
            path="/recipes/:recipeId"
            element={
              <RecipeDetailRoute
                snapshot={snapshot}
                onToggleFavorite={(id, favorite) =>
                  mutate(() => setRecipeFavorite(id, favorite))
                }
              />
            }
          />
          <Route
            path="/meal-plan/shopping-list"
            element={
              <ShoppingListPage
                entries={snapshot.mealPlanEntries}
                ingredients={snapshot.ingredients}
                recipes={snapshot.recipes}
                onAddSuggestedIngredient={(id) =>
                  mutate(() =>
                    addMealPlanEntry(localDateKey(new Date()), 'ingredient', id)
                  )
                }
                onSetIngredientQuantity={(entryId, quantity, unit) =>
                  mutate(() =>
                    setShoppingListItemQuantity(entryId, quantity, unit)
                  )
                }
              />
            }
          />
          <Route
            path="/meal-plan"
            element={
              <MealPlanPage
                candidates={snapshot.mealPlanCandidates}
                entries={snapshot.mealPlanEntries}
                ingredients={snapshot.ingredients}
                leftovers={snapshot.leftovers}
                recipes={snapshot.recipes}
                tools={snapshot.tools}
                onAdd={(date, itemType, itemId, mealTime, portionQuantity) =>
                  mutate(() =>
                    addMealPlanEntry(
                      date,
                      itemType,
                      itemId,
                      mealTime,
                      portionQuantity
                    )
                  )
                }
                onAddCandidate={(itemType, itemId) =>
                  mutate(() => addMealPlanCandidate(itemType, itemId))
                }
                onDeleteCandidate={(id) =>
                  mutate(() => deleteMealPlanCandidate(id))
                }
                onDelete={(id) => mutate(() => deleteMealPlanEntry(id))}
                onMove={(id, date, mealTime) =>
                  mutate(() => moveMealPlanEntry(id, date, mealTime))
                }
                onMoveToCandidates={(id) =>
                  mutate(() => moveMealPlanEntryToCandidates(id))
                }
                onResetLeftoverAllocations={(leftoverId) =>
                  mutate(() => resetLeftoverMealPlanAllocations(leftoverId))
                }
                onScheduleCandidate={(id, date, mealTime, portionQuantity) =>
                  mutate(() =>
                    scheduleMealPlanCandidate(
                      id,
                      date,
                      mealTime,
                      portionQuantity
                    )
                  )
                }
              />
            }
          />
          <Route
            path="/tags"
            element={<TagExplorerRoute snapshot={snapshot} />}
          />
          <Route
            path="/tags/:tag"
            element={<TagExplorerRoute snapshot={snapshot} />}
          />
          <Route
            path="/download"
            element={<InstallPage installApp={installApp} />}
          />
          <Route
            path="/settings"
            element={
              <SettingsPage
                installApp={installApp}
                onReset={() =>
                  mutate(async () => {
                    if (
                      window.confirm(
                        'Reset all ingredients, tools, and recipes on this device?'
                      )
                    ) {
                      await resetInventory();
                    }
                  })
                }
                onSyncComplete={refresh}
              />
            }
          />
        </Routes>
      ) : null}
    </AppShell>
  );
}

function RecipeDetailRoute({
  snapshot,
  onToggleFavorite,
}: {
  snapshot: InventorySnapshot;
  onToggleFavorite: (id: string, favorite: boolean) => Promise<void>;
}) {
  const { recipeId } = useParams();
  const [searchParams] = useSearchParams();
  const recipe = snapshot.recipes.find(({ id }) => id === recipeId);

  return (
    <RecipeDetailPage
      recipe={recipe}
      ingredients={snapshot.ingredients}
      tools={snapshot.tools}
      recipes={snapshot.recipes}
      recipeBooks={snapshot.recipeBooks}
      activeBookId={searchParams.get('book') ?? undefined}
      onToggleFavorite={onToggleFavorite}
    />
  );
}

function RecipeBookDetailRoute({
  snapshot,
  onRemove,
  onSave,
}: {
  snapshot: InventorySnapshot;
  onRemove: (id: string, source: 'library' | 'custom') => Promise<void>;
  onSave: (id: string, draft: RecipeBookDraft) => Promise<void>;
}) {
  const { recipeBookId } = useParams();
  const book = snapshot.recipeBooks.find(({ id }) => id === recipeBookId);
  if (!book?.inCollection) {
    return <ErrorState message="Recipe book not found." />;
  }
  return (
    <RecipeBookDetailPage
      book={book}
      recipes={snapshot.recipes}
      onRemove={(id) => onRemove(id, book.source)}
      onSave={onSave}
    />
  );
}

function RecipeBookChapterRoute({ snapshot }: { snapshot: InventorySnapshot }) {
  const { chapterId, recipeBookId } = useParams();
  const book = snapshot.recipeBooks.find(({ id }) => id === recipeBookId);
  if (!book?.inCollection || !chapterId) {
    return <ErrorState message="Recipe book chapter not found." />;
  }
  return (
    <RecipeBookChapterPage
      book={book}
      chapterId={chapterId}
      recipes={snapshot.recipes}
    />
  );
}

function TagExplorerRoute({ snapshot }: { snapshot: InventorySnapshot }) {
  const { tag } = useParams();
  return (
    <TagExplorerPage
      ingredients={snapshot.ingredients}
      recipes={snapshot.recipes}
      recipeBooks={snapshot.recipeBooks}
      selectedTag={tag ?? null}
    />
  );
}

function IngredientDetailRoute({
  snapshot,
  onAddToKitchen,
  onAddToShoppingList,
  onSetQuantity,
}: {
  snapshot: InventorySnapshot;
  onAddToKitchen: (id: string) => Promise<void>;
  onAddToShoppingList: (id: string) => Promise<void>;
  onSetQuantity: (
    id: string,
    measurementSystem: InventorySnapshot['ingredients'][number]['measurementSystem'],
    quantityUnit: string,
    quantity: number,
    remainingQuantity: number
  ) => Promise<void>;
}) {
  const { ingredientId } = useParams();
  return (
    <IngredientDetailPage
      ingredient={snapshot.ingredients.find(({ id }) => id === ingredientId)}
      locations={snapshot.locations}
      onAddToKitchen={onAddToKitchen}
      onAddToShoppingList={onAddToShoppingList}
      onSetQuantity={onSetQuantity}
    />
  );
}

function IngredientEditRoute({
  snapshot,
  onSave,
}: {
  snapshot: InventorySnapshot;
  onSave: (id: string, draft: IngredientUpdateDraft) => Promise<void>;
}) {
  const { ingredientId } = useParams();
  return (
    <IngredientEditPage
      ingredient={snapshot.ingredients.find(({ id }) => id === ingredientId)}
      locations={snapshot.locations}
      onSave={onSave}
    />
  );
}

function ToolDetailRoute({ snapshot }: { snapshot: InventorySnapshot }) {
  const { toolId } = useParams();
  return (
    <ToolDetailPage
      tool={snapshot.tools.find(({ id }) => id === toolId)}
      locations={snapshot.locations}
    />
  );
}

function ToolEditRoute({
  snapshot,
  onSave,
}: {
  snapshot: InventorySnapshot;
  onSave: (id: string, draft: ToolUpdateDraft) => Promise<void>;
}) {
  const { toolId } = useParams();
  return (
    <ToolEditPage
      tool={snapshot.tools.find(({ id }) => id === toolId)}
      locations={snapshot.locations}
      onSave={onSave}
    />
  );
}

function LocationDetailRoute({ snapshot }: { snapshot: InventorySnapshot }) {
  const { locationId } = useParams();
  return (
    <LocationDetailPage
      location={snapshot.locations.find(({ id }) => id === locationId)}
      ingredients={snapshot.ingredients}
      leftovers={snapshot.leftovers}
      tools={snapshot.tools}
    />
  );
}

function LocationEditRoute({
  snapshot,
  onSave,
}: {
  snapshot: InventorySnapshot;
  onSave: (draft: KitchenLocationDraft, id: string) => Promise<void>;
}) {
  const { locationId } = useParams();
  return (
    <LocationEditPage
      location={snapshot.locations.find(({ id }) => id === locationId)}
      onSave={onSave}
    />
  );
}

function LeftoverDetailRoute({
  snapshot,
  onSave,
}: {
  snapshot: InventorySnapshot;
  onSave: (draft: LeftoverDraft, id?: string) => Promise<void>;
}) {
  const { leftoverId } = useParams();
  return (
    <LeftoverDetailPage
      leftover={snapshot.leftovers.find(({ id }) => id === leftoverId)}
      locations={snapshot.locations}
      tools={snapshot.tools}
      onSave={onSave}
    />
  );
}

function RecipeEditorRoute({
  snapshot,
  onSave,
}: {
  snapshot: InventorySnapshot;
  onSave: (draft: RecipeDraft, id?: string) => Promise<void>;
}) {
  const { recipeId } = useParams();
  const recipe = snapshot.recipes.find(({ id }) => id === recipeId);

  if (!recipe) {
    return (
      <RecipeDetailPage
        ingredients={snapshot.ingredients}
        tools={snapshot.tools}
        recipes={snapshot.recipes}
        recipeBooks={snapshot.recipeBooks}
      />
    );
  }

  return (
    <RecipeEditorPage
      ingredients={snapshot.ingredients}
      tools={snapshot.tools}
      recipeBooks={snapshot.recipeBooks.filter((book) => book.inCollection)}
      recipe={recipe}
      onSave={onSave}
    />
  );
}

function SettingsPage({
  installApp,
  onReset,
  onSyncComplete,
}: {
  installApp: InstallAppViewModel;
  onReset: () => Promise<void>;
  onSyncComplete: () => Promise<void>;
}) {
  return (
    <>
      <PageHeader
        eyebrow="Local-first"
        title="Settings"
        description="Inventory data is stored in this browser first, with optional account-backed sync when the app is configured for the API."
        navigationPath="/settings"
      />
      <section className="wm-card settings-card">
        <h2>About this application</h2>
        <p>
          Inventory uses strict matching: every required ingredient must be
          available and every required cooking tool must be owned. Optional
          ingredients never block a recipe.
        </p>
        <p>
          Cloud synchronization is optional. Clearing site data will remove the
          local guest inventory and any unsynced account changes on this device.
        </p>
      </section>
      <SyncSettings onSyncComplete={onSyncComplete} />
      <section
        className="wm-card settings-card"
        aria-labelledby="install-inventory"
      >
        <h2 id="install-inventory">Install Inventory</h2>
        <InstallAction installApp={installApp} />
      </section>
      <section className="wm-card settings-card">
        <h2>Reset local data</h2>
        <p>
          Restore the starter catalog and delete custom recipes and leftovers.
        </p>
        <button
          className="btn btn-sm btn-secondary-neutral"
          type="button"
          onClick={() => void onReset()}
        >
          Reset inventory
        </button>
      </section>
    </>
  );
}

export default App;
