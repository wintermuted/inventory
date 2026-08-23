import {
  addIngredient,
  addMealPlanEntry,
  addTool,
  deleteMealPlanEntry,
  deleteLeftover,
  deleteLocation,
  deleteRecipe,
  loadInventory,
  resetInventory,
  saveLeftover,
  saveLocation,
  saveRecipe,
  setRecipeFavorite,
  setIngredientPresent,
  setIngredientImage,
  setIngredientQuantity,
  setToolCapacity,
  setToolImage,
  setToolOwned,
  updateIngredient,
  updateTool,
} from '@inventory/data-access';
import {
  InventorySnapshot,
  IngredientUpdateDraft,
  KitchenLocationDraft,
  LeftoverDraft,
  RecipeDraft,
  ToolUpdateDraft,
} from '@inventory/domain';
import {
  IngredientInventory,
  IngredientDetailPage,
  IngredientEditPage,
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
  DiscoverPage,
  MealPlanPage,
  RecipeDetailPage,
  RecipeEditorPage,
  RecipesPage,
} from '@inventory/feature-recipes';
import {
  AppShell,
  ErrorState,
  LoadingState,
  PageHeader,
  type ThemeFlavor,
} from '@inventory/ui';
import { useCallback, useEffect, useState } from 'react';
import { Route, Routes, useParams } from 'react-router-dom';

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

export function App() {
  const [snapshot, setSnapshot] = useState<InventorySnapshot>();
  const [error, setError] = useState('');
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [flavor, setFlavor] = useState<ThemeFlavor>(initialFlavor);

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
              <DiscoverPage
                ingredients={snapshot.ingredients}
                leftovers={snapshot.leftovers}
                tools={snapshot.tools}
                recipes={snapshot.recipes}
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
                  remainingQuantity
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
                      remainingQuantity
                    )
                  )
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
            element={<IngredientDetailRoute snapshot={snapshot} />}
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
            element={<LeftoverDetailRoute snapshot={snapshot} />}
          />
          <Route
            path="/recipes"
            element={
              <RecipesPage
                recipes={snapshot.recipes}
                ingredients={snapshot.ingredients}
                tools={snapshot.tools}
                onDelete={(id) => mutate(() => deleteRecipe(id))}
              />
            }
          />
          <Route
            path="/recipes/new"
            element={
              <RecipeEditorPage
                ingredients={snapshot.ingredients}
                tools={snapshot.tools}
                onSave={(draft: RecipeDraft) =>
                  mutate(() => saveRecipe(draft))
                }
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
            path="/meal-plan"
            element={
              <MealPlanPage
                entries={snapshot.mealPlanEntries}
                ingredients={snapshot.ingredients}
                leftovers={snapshot.leftovers}
                recipes={snapshot.recipes}
                tools={snapshot.tools}
                onAdd={(date, itemType, itemId) =>
                  mutate(() => addMealPlanEntry(date, itemType, itemId))
                }
                onDelete={(id) => mutate(() => deleteMealPlanEntry(id))}
              />
            }
          />
          <Route
            path="/settings"
            element={
              <SettingsPage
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
  const recipe = snapshot.recipes.find(({ id }) => id === recipeId);

  return (
    <RecipeDetailPage
      recipe={recipe}
      ingredients={snapshot.ingredients}
      tools={snapshot.tools}
      onToggleFavorite={onToggleFavorite}
    />
  );
}

function IngredientDetailRoute({
  snapshot,
}: {
  snapshot: InventorySnapshot;
}) {
  const { ingredientId } = useParams();
  return (
    <IngredientDetailPage
      ingredient={snapshot.ingredients.find(({ id }) => id === ingredientId)}
      locations={snapshot.locations}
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

function LeftoverDetailRoute({ snapshot }: { snapshot: InventorySnapshot }) {
  const { leftoverId } = useParams();
  return (
    <LeftoverDetailPage
      leftover={snapshot.leftovers.find(({ id }) => id === leftoverId)}
      locations={snapshot.locations}
      tools={snapshot.tools}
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
      />
    );
  }

  return (
    <RecipeEditorPage
      ingredients={snapshot.ingredients}
      tools={snapshot.tools}
      recipe={recipe}
      onSave={onSave}
    />
  );
}

function SettingsPage({ onReset }: { onReset: () => Promise<void> }) {
  return (
    <>
      <PageHeader
        eyebrow="Local-first"
        title="Settings"
        description="Inventory data is stored only in this browser using IndexedDB."
      />
      <section className="wm-card settings-card">
        <h2>About this application</h2>
        <p>
          Inventory uses strict matching: every required ingredient must be
          available and every required cooking tool must be owned. Optional
          ingredients never block a recipe.
        </p>
        <p>
          There is no account or cloud synchronization in this version.
          Clearing site data will remove your inventory.
        </p>
      </section>
      <section className="wm-card settings-card">
        <h2>Reset local data</h2>
        <p>Restore the starter catalog and delete custom recipes and leftovers.</p>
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
