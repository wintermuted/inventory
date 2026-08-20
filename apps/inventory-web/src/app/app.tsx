import {
  addIngredient,
  addTool,
  deleteRecipe,
  loadInventory,
  resetInventory,
  saveRecipe,
  setIngredientPresent,
  setToolOwned,
} from '@inventory/data-access';
import { InventorySnapshot, RecipeDraft } from '@inventory/domain';
import {
  IngredientInventory,
  ToolInventory,
} from '@inventory/feature-inventory';
import { DiscoverPage, RecipesPage } from '@inventory/feature-recipes';
import {
  AppShell,
  ErrorState,
  LoadingState,
  PageHeader,
} from '@inventory/ui';
import { useCallback, useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';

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

export function App() {
  const [snapshot, setSnapshot] = useState<InventorySnapshot>();
  const [error, setError] = useState('');
  const [theme, setTheme] = useState<Theme>(initialTheme);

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

  async function mutate(action: () => Promise<void>): Promise<void> {
    await action();
    await refresh();
  }

  return (
    <AppShell
      theme={theme}
      onToggleTheme={() =>
        setTheme((current) => (current === 'light' ? 'dark' : 'light'))
      }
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
                onAdd={(name, category) =>
                  mutate(() => addIngredient(name, category))
                }
                onToggle={(id, present) =>
                  mutate(() => setIngredientPresent(id, present))
                }
              />
            }
          />
          <Route
            path="/tools"
            element={
              <ToolInventory
                tools={snapshot.tools}
                onAdd={(name, category) => mutate(() => addTool(name, category))}
                onToggle={(id, owned) => mutate(() => setToolOwned(id, owned))}
              />
            }
          />
          <Route
            path="/recipes"
            element={
              <RecipesPage
                ingredients={snapshot.ingredients}
                tools={snapshot.tools}
                recipes={snapshot.recipes}
                onSave={(draft: RecipeDraft, id?: string) =>
                  mutate(() => saveRecipe(draft, id))
                }
                onDelete={(id) => mutate(() => deleteRecipe(id))}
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
        <p>Restore the starter ingredient and tool catalogs and delete recipes.</p>
        <button
          className="wm-button wm-button--ghost"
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
