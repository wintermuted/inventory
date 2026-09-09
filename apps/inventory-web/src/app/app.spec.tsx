import { fireEvent, render, screen, within } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import App from './app';

vi.mock('@inventory/data-access', () => ({
  loadInventory: async () => ({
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
  }),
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
  });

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
});
