import { fireEvent, render, screen, within } from '@testing-library/react';
import { loadInventory } from '@inventory/data-access';
import { BrowserRouter } from 'react-router-dom';
import App from './app';

const formatterLanguage = vi.hoisted(() => ({ current: 'en' }));

vi.mock('@inventory/i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@inventory/i18n')>();
  const formatters = new Map<
    string,
    ReturnType<typeof actual.createFormatters>
  >();
  return {
    ...actual,
    useFormatters: () => {
      const language = formatterLanguage.current;
      if (!formatters.has(language)) {
        formatters.set(language, actual.createFormatters(language));
      }
      return formatters.get(language);
    },
  };
});

vi.mock('@inventory/data-access', () => ({
  loadInventory: vi.fn(async () => ({
    ingredients: [
      {
        id: 'ingredient-ready',
        name: 'Ready ingredient',
        normalizedName: 'ready ingredient',
        category: 'Test',
        location: 'Pantry',
        imageUrl: null,
        tags: [],
        measurementSystem: 'metric',
        quantityUnit: 'g',
        quantity: null,
        remainingQuantity: null,
        defrostTimeMinutes: null,
        notes: '',
        inKitchen: true,
        present: true,
        source: 'custom',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    tools: [],
    recipes: [
      {
        id: 'recipe-ready',
        title: 'Ready recipe',
        category: 'Test',
        description: 'Can be cooked.',
        imageUrl: null,
        instructions: ['Cook it.'],
        servings: 1,
        prepTimeMinutes: 2,
        cookTimeMinutes: 5,
        estimatedCostPerServing: 1,
        favorite: false,
        bookIds: [],
        requiredIngredientIds: ['ingredient-ready'],
        optionalIngredientIds: [],
        ingredientQuantities: [],
        requiredToolIds: [],
        tags: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'recipe-blocked',
        title: 'Blocked recipe',
        category: 'Test',
        description: 'Needs another ingredient.',
        imageUrl: null,
        instructions: ['Cook it later.'],
        servings: 1,
        prepTimeMinutes: 10,
        cookTimeMinutes: 5,
        estimatedCostPerServing: 1,
        favorite: false,
        bookIds: [],
        requiredIngredientIds: ['ingredient-missing'],
        optionalIngredientIds: [],
        ingredientQuantities: [],
        requiredToolIds: [],
        tags: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    recipeBooks: [],
    leftovers: [
      {
        id: 'leftover-one',
        name: 'Test leftovers',
        storage: 'fridge',
        imageUrl: null,
        quantity: 2,
        unit: 'servings',
        containerToolId: null,
        cookedOn: '2026-01-01',
        eatBy: '2026-01-05',
        defrostTimeMinutes: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    locations: [],
    mealPlanEntries: [],
    mealPlanCandidates: [],
  })),
  addIngredient: vi.fn(),
  addIngredientToKitchen: vi.fn(),
  addMealPlanEntry: vi.fn(),
  addMealPlanCandidate: vi.fn(),
  acknowledgeSyncMutations: vi.fn(),
  applyRemoteRecords: vi.fn(),
  confirmGuestInventoryImport: vi.fn(),
  deleteMealPlanCandidate: vi.fn(),
  moveMealPlanEntry: vi.fn(),
  moveMealPlanEntryToCandidates: vi.fn(),
  resetLeftoverMealPlanAllocations: vi.fn(),
  scheduleMealPlanCandidate: vi.fn(),
  addRecipeBookToCollection: vi.fn(),
  addRecipeToCollection: vi.fn(),
  addTool: vi.fn(),
  deleteMealPlanEntry: vi.fn(),
  deleteRecipe: vi.fn(),
  deleteRecipeBook: vi.fn(),
  saveLeftover: vi.fn(),
  saveLocation: vi.fn(),
  saveRecipeBook: vi.fn(),
  deleteLeftover: vi.fn(),
  deleteLocation: vi.fn(),
  getSyncMetadata: vi.fn(),
  getActiveInventoryPartition: vi.fn(() => ({ kind: 'guest' })),
  removeRecipeBookFromCollection: vi.fn(),
  readSyncOutbox: vi.fn(),
  resetInventory: vi.fn(),
  saveRecipe: vi.fn(),
  setRecipeFavorite: vi.fn(),
  setIngredientPresent: vi.fn(),
  setIngredientImage: vi.fn(),
  setIngredientQuantity: vi.fn(),
  setToolCapacity: vi.fn(),
  setToolImage: vi.fn(),
  setToolOwned: vi.fn(),
  updateIngredient: vi.fn(),
  updateRecipeBook: vi.fn(),
  updateTool: vi.fn(),
  useAccountInventoryPartition: vi.fn(),
  useGuestInventoryPartition: vi.fn(),
}));

describe('App', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/');
    formatterLanguage.current = 'en';
  });

  it.each([
    ['en', ['Ägg', 'Öl', 'Zucchini']],
    ['sv', ['Zucchini', 'Ägg', 'Öl']],
  ])(
    'lists loaded leftovers in the %s sort order',
    async (language, expected) => {
      formatterLanguage.current = language;
      const loaded = await loadInventory();
      const leftover = loaded.leftovers[0];
      vi.mocked(loadInventory).mockResolvedValueOnce({
        ...loaded,
        // Code-point order, as loadInventory returns them.
        leftovers: ['Ägg', 'Öl', 'Zucchini'].map((name) => ({
          ...leftover,
          id: `leftover-${name}`,
          name,
        })),
      });
      window.history.pushState({}, '', '/leftovers');
      render(
        <BrowserRouter>
          <App />
        </BrowserRouter>
      );

      await screen.findByText('Zucchini');
      const names = screen
        .getAllByText(/^(Ägg|Öl|Zucchini)$/)
        .map((element) => element.textContent);
      expect(names).toEqual(expected);
    }
  );

  it('renders the home experience', async () => {
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>
    );

    expect(await screen.findByText("Let's eat!")).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'Toggle My Kitchen menu' })
    );
    expect(screen.getByLabelText('1 leftover').textContent).toBe('1');
    expect(screen.getByLabelText('1 ready recipe').textContent).toBe('1');
  });

  it('renders the discovery page', async () => {
    window.history.pushState({}, '', '/discovery');
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Discovery' })
    ).toBeTruthy();
  });

  it('searches inventory records from the global search route', async () => {
    window.history.pushState({}, '', '/search?q=rdy');
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Search' })
    ).toBeTruthy();
    expect(screen.getByText('2 results for')).toBeTruthy();
    const results = screen.getByRole('region', { name: 'Search results' });
    expect(
      within(results).getByRole('link', { name: /Ready ingredient/ })
    ).toBeTruthy();
    expect(
      within(results).getByRole('link', { name: /Ready recipe/ })
    ).toBeTruthy();
    expect(
      within(results)
        .getByRole('link', { name: /Ready recipe/ })
        .querySelector('.lucide-chef-hat')
    ).toBeTruthy();
    expect(
      Array.from(results.querySelectorAll('mark'))
        .map((mark) => mark.textContent)
        .join('')
    ).toBe('RdyRdy');
  });

  it('renders install guidance from the footer and download route', async () => {
    window.history.pushState({}, '', '/download');
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>
    );

    expect(
      await screen.findByRole('heading', {
        name: 'Install Inventory',
        level: 1,
      })
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Windows' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'macOS' })).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'iPhone and iPad' })
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Install app' }).getAttribute('href')
    ).toBe('/download');
  });

  it('renders installation status in Settings', async () => {
    window.history.pushState({}, '', '/settings');
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>
    );

    expect(
      await screen.findByRole('heading', { name: 'Settings', level: 1 })
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Install Inventory', level: 2 })
    ).toBeTruthy();
    expect(screen.getByText(/Open your browser menu and choose/)).toBeTruthy();
  });

  describe('Cloud sync in Settings', () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('is left out of builds without an Inventory API URL', async () => {
      vi.stubEnv('VITE_INVENTORY_API_URL', '');
      window.history.pushState({}, '', '/settings');
      render(
        <BrowserRouter>
          <App />
        </BrowserRouter>
      );

      expect(
        await screen.findByRole('heading', {
          name: 'Install Inventory',
          level: 2,
        })
      ).toBeTruthy();
      expect(screen.queryByRole('heading', { name: 'Cloud sync' })).toBeNull();
      expect(screen.queryByLabelText('API base URL')).toBeNull();
      expect(screen.queryByLabelText('Access token')).toBeNull();
    });

    it('connects to the Inventory API URL the build sets', async () => {
      vi.stubEnv('VITE_INVENTORY_API_URL', 'https://inventory-api.test/');
      window.history.pushState({}, '', '/settings');
      render(
        <BrowserRouter>
          <App />
        </BrowserRouter>
      );

      const cloudSync = await screen.findByRole('region', {
        name: 'Cloud sync',
      });
      expect(cloudSync.textContent).toContain(
        'Connect this browser to the configured Inventory API at https://inventory-api.test.'
      );
      expect(
        within(cloudSync).getByLabelText<HTMLInputElement>('API base URL').value
      ).toBe('https://inventory-api.test');
      expect(within(cloudSync).getByLabelText('Access token')).toBeTruthy();
    });
  });
});
