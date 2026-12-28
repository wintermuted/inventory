import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type {
  CookingTool,
  Ingredient,
  Recipe,
  RecipeBook,
} from '@inventory/domain';
import { InventoryError, presetValue } from '@inventory/domain';
import { pseudoLocalize } from '@inventory/i18n';
import { uiMessages } from '@inventory/ui';
import i18next from 'i18next';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, vi } from 'vitest';
import {
  CookingActionsPage,
  CookingToolsWikiPage,
  DiscoveryPage,
  HomePage,
  RecipeBookDetailPage,
  RecipeDetailPage,
  RecipeEditorPage,
  RecipesDashboard,
  RecipesPage,
} from './feature-recipes';
import { mealPlanMessages } from './locales/meal-plan.en';
import {
  MealPlanPage,
  ShoppingListPage,
  currentMealPlanDateKeys,
} from './meal-plan';

describe('HomePage', () => {
  it('groups overview cards and counts kitchen stock statuses', () => {
    render(
      <MemoryRouter>
        <HomePage
          ingredients={[
            {
              id: 'ingredient-milk',
              name: 'Milk',
              normalizedName: 'milk',
              category: 'Dairy',
              location: 'Fridge',
              imageUrl: null,
              tags: [],
              measurementSystem: 'metric',
              quantityUnit: 'mL',
              quantity: 1000,
              remainingQuantity: 0,
              defrostTimeMinutes: null,
              notes: '',
              inKitchen: true,
              present: false,
              source: 'custom',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
            {
              id: 'ingredient-flour',
              name: 'Flour',
              normalizedName: 'flour',
              category: 'Baking',
              location: 'Pantry',
              imageUrl: null,
              tags: [],
              measurementSystem: 'metric',
              quantityUnit: 'g',
              quantity: 1000,
              remainingQuantity: 200,
              defrostTimeMinutes: null,
              notes: '',
              inKitchen: true,
              present: true,
              source: 'custom',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          leftovers={[]}
          mealPlanEntries={[]}
          tools={[]}
          recipes={[]}
        />
      </MemoryRouter>
    );

    expect(screen.queryByText('Ready when you are')).toBeNull();
    expect(screen.queryByText(/Recipes appear ready only when/)).toBeNull();
    expect(
      screen.getByRole('heading', { level: 1, name: "Let's eat!" })
    ).toBeTruthy();
    const cookingOverview = screen.getByRole('region', {
      name: 'Cooking overview',
    });
    expect(
      within(cookingOverview)
        .getAllByRole('link')
        .map((link) => link.textContent)
    ).toEqual(['0 leftovers stored', '0 ready to cook']);
    const readyCard = screen.getByRole('link', { name: '0 ready to cook' });
    expect(cookingOverview.contains(readyCard)).toBe(true);
    expect(readyCard.getAttribute('href')).toBe('/recipes');
    expect(readyCard.querySelector('svg')?.getAttribute('class')).toContain(
      'lucide-circle-check'
    );
    const leftoversCard = screen.getByRole('link', {
      name: '0 leftovers stored',
    });
    expect(leftoversCard.getAttribute('href')).toBe('/leftovers');
    expect(leftoversCard.querySelector('svg')?.getAttribute('class')).toContain(
      'lucide-snowflake'
    );
    const shoppingCard = screen.getByRole('link', {
      name: '0 shopping list items',
    });
    const mealPlanSection = screen.getByRole('region', { name: 'Meal plan' });
    expect(
      within(mealPlanSection)
        .getByRole('heading', { name: 'Meal plan' })
        .querySelector('svg')
        ?.getAttribute('class')
    ).toContain('lucide-calendar-days');
    expect(
      within(mealPlanSection)
        .getAllByRole('link')
        .map((link) => link.textContent)
    ).toEqual(['0 meals planned this week', '0 shopping list items']);
    expect(mealPlanSection.contains(shoppingCard)).toBe(true);
    expect(shoppingCard.getAttribute('href')).toBe('/meal-plan/shopping-list');
    expect(shoppingCard.querySelector('svg')?.getAttribute('class')).toContain(
      'lucide-shopping-cart'
    );
    const mealPlanCard = screen.getByRole('link', {
      name: '0 meals planned this week',
    });
    expect(mealPlanCard.getAttribute('href')).toBe('/meal-plan');
    expect(mealPlanCard.querySelector('svg')?.getAttribute('class')).toContain(
      'lucide-calendar-plus'
    );
    const kitchenSection = screen.getByRole('region', { name: 'My kitchen' });
    expect(
      within(kitchenSection)
        .getByRole('heading', { name: 'My kitchen' })
        .querySelector('svg')
        ?.getAttribute('class')
    ).toContain('lucide-house');
    expect(
      within(kitchenSection)
        .getByRole('link', { name: '1 ingredients out of stock' })
        .getAttribute('href')
    ).toBe('/ingredients');
    expect(
      within(kitchenSection)
        .getByRole('link', { name: '1 ingredients running low' })
        .getAttribute('href')
    ).toBe('/ingredients');
    expect(screen.queryByText('ingredients available')).toBeNull();
    expect(screen.queryByText('tools owned')).toBeNull();
    expect(screen.queryByText('saved recipes')).toBeNull();
  });

  it('shows a zero count when every kitchen ingredient is in stock', () => {
    render(
      <MemoryRouter>
        <HomePage
          ingredients={[]}
          leftovers={[]}
          mealPlanEntries={[]}
          tools={[]}
          recipes={[]}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('link', { name: '0 ingredients out of stock' })
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: '0 ingredients running low' })
    ).toBeTruthy();
  });

  it('counts this week meal entries and shopping list items', () => {
    const today = new Date();
    const date = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('-');

    render(
      <MemoryRouter>
        <HomePage
          ingredients={[
            {
              id: 'ingredient-milk',
              name: 'Milk',
              normalizedName: 'milk',
              category: 'Dairy',
              location: 'Fridge',
              imageUrl: null,
              tags: [],
              measurementSystem: 'metric',
              quantityUnit: 'milliliter',
              quantity: 0,
              remainingQuantity: 0,
              defrostTimeMinutes: null,
              notes: '',
              inKitchen: true,
              present: false,
              source: 'custom',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          leftovers={[]}
          mealPlanEntries={[
            {
              id: 'entry-shopping',
              date,
              itemType: 'ingredient',
              itemId: 'ingredient-milk',
              createdAt: '2026-01-01T00:00:00.000Z',
            },
            {
              id: 'entry-leftover',
              date,
              itemType: 'leftover',
              itemId: 'leftover-soup',
              mealTime: 'lunch',
              portionQuantity: 1,
              createdAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          tools={[]}
          recipes={[]}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('link', { name: '1 shopping list items' })
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: '1 meals planned this week' })
    ).toBeTruthy();
  });

  it('shows the stored leftover count without listing leftovers', () => {
    render(
      <MemoryRouter>
        <HomePage
          ingredients={[]}
          leftovers={[
            {
              id: 'leftover-rice',
              name: 'Garlic rice',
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
          ]}
          mealPlanEntries={[]}
          tools={[]}
          recipes={[]}
        />
      </MemoryRouter>
    );

    expect(
      screen
        .getByRole('link', { name: '1 leftovers stored' })
        .getAttribute('href')
    ).toBe('/leftovers');
    expect(screen.queryByText('Garlic rice')).toBeNull();
  });
});

describe('DiscoveryPage', () => {
  const recipe = (id: string, title: string, bookIds: string[]): Recipe => ({
    id,
    title,
    category: 'Dinner',
    description: '',
    imageUrl: null,
    instructions: ['Cook'],
    servings: 2,
    prepTimeMinutes: 10,
    cookTimeMinutes: 20,
    estimatedCostPerServing: 3,
    favorite: false,
    bookIds,
    requiredIngredientIds: [],
    optionalIngredientIds: [],
    ingredientQuantities: [],
    requiredToolIds: [],
    tags: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  const recipeBook = (id: string, inCollection: boolean): RecipeBook => ({
    id,
    title: id,
    normalizedTitle: id,
    description: '',
    coverImageUrl: null,
    category: 'Dinner',
    tags: [],
    chapters: [],
    publication: null,
    source: 'library',
    inCollection,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  const ingredient = (
    id: string,
    name: string,
    inKitchen: boolean
  ): Ingredient => ({
    id,
    name,
    normalizedName: name.toLocaleLowerCase(),
    category: 'Pantry',
    location: 'Cupboard',
    imageUrl: null,
    tags: [],
    measurementSystem: 'metric',
    quantityUnit: 'g',
    quantity: null,
    remainingQuantity: null,
    defrostTimeMinutes: null,
    notes: '',
    inKitchen,
    present: false,
    source: 'starter',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });

  it('lists only recipes and ingredients outside the user collections', () => {
    render(
      <MemoryRouter>
        <DiscoveryPage
          ingredients={[
            ingredient('ingredient-saffron', 'Saffron', false),
            ingredient('ingredient-salt', 'Salt', true),
          ]}
          recipeBooks={[
            recipeBook('available-book', false),
            recipeBook('collected-book', true),
          ]}
          recipes={[
            recipe('available-recipe', 'Available recipe', ['available-book']),
            recipe('collected-recipe', 'Collected recipe', ['collected-book']),
            recipe('shared-recipe', 'Shared recipe', [
              'available-book',
              'collected-book',
            ]),
            recipe('standalone-recipe', 'Standalone recipe', []),
          ]}
          onAddIngredient={async () => undefined}
          onAddRecipe={async () => undefined}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Discovery' })
    ).toBeTruthy();
    const scroller = screen.getByRole('region', {
      name: 'Recipes outside your library',
    });
    expect(within(scroller).getAllByRole('link')).toHaveLength(1);
    expect(
      within(scroller)
        .getByRole('link', { name: /Available recipe/ })
        .getAttribute('href')
    ).toBe('/recipes/available-recipe');
    expect(screen.queryByText('Collected recipe')).toBeNull();
    expect(screen.queryByText('Shared recipe')).toBeNull();
    expect(screen.queryByText('Standalone recipe')).toBeNull();
    const ingredientScroller = screen.getByRole('region', {
      name: 'Ingredients outside your kitchen',
    });
    expect(within(ingredientScroller).getAllByRole('link')).toHaveLength(1);
    expect(
      within(ingredientScroller)
        .getByRole('link', { name: /Saffron/ })
        .getAttribute('href')
    ).toBe('/ingredients/ingredient-saffron');
    expect(screen.queryByText('Salt')).toBeNull();
  });

  it('adds individual discovery cards and confirms each addition', async () => {
    const onAddIngredient = vi.fn().mockResolvedValue(undefined);
    const onAddRecipe = vi.fn().mockResolvedValue(undefined);
    render(
      <MemoryRouter>
        <DiscoveryPage
          ingredients={[ingredient('ingredient-saffron', 'Saffron', false)]}
          recipeBooks={[recipeBook('available-book', false)]}
          recipes={[
            {
              ...recipe('available-recipe', 'Available recipe', [
                'available-book',
              ]),
              inCollection: false,
            },
          ]}
          onAddIngredient={onAddIngredient}
          onAddRecipe={onAddRecipe}
        />
      </MemoryRouter>
    );

    const recipeCard = screen
      .getByRole('heading', { name: 'Available recipe' })
      .closest('article');
    fireEvent.click(
      within(recipeCard as HTMLElement).getByRole('button', { name: 'Add' })
    );

    await waitFor(() =>
      expect(onAddRecipe).toHaveBeenCalledWith('available-recipe')
    );
    expect(
      screen.queryByRole('heading', { name: 'Available recipe' })
    ).toBeNull();
    expect(screen.getByRole('status').textContent).toContain(
      'Available recipe was added to your recipes.'
    );

    const ingredientCard = screen
      .getByRole('heading', { name: 'Saffron' })
      .closest('article');
    fireEvent.click(
      within(ingredientCard as HTMLElement).getByRole('button', { name: 'Add' })
    );

    await waitFor(() =>
      expect(onAddIngredient).toHaveBeenCalledWith('ingredient-saffron')
    );
    expect(screen.queryByRole('heading', { name: 'Saffron' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain(
      'Saffron was added to your kitchen.'
    );
  });

  it('keeps a discovery card visible when adding it fails', async () => {
    render(
      <MemoryRouter>
        <DiscoveryPage
          ingredients={[]}
          recipeBooks={[recipeBook('available-book', false)]}
          recipes={[
            recipe('available-recipe', 'Available recipe', ['available-book']),
          ]}
          onAddIngredient={async () => undefined}
          onAddRecipe={vi
            .fn()
            .mockRejectedValue(new Error('Recipe save failed.'))}
        />
      </MemoryRouter>
    );

    const recipeCard = screen
      .getByRole('heading', { name: 'Available recipe' })
      .closest('article');
    fireEvent.click(
      within(recipeCard as HTMLElement).getByRole('button', { name: 'Add' })
    );

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Unable to add the recipe.'
    );
    expect(screen.getByText('Available recipe')).toBeTruthy();
  });
});

describe('RecipeEditorPage', () => {
  it("keeps a custom category spelled like a preset's name when saving other changes", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <MemoryRouter>
        <RecipeEditorPage
          ingredients={[]}
          tools={[]}
          recipeBooks={[]}
          recipe={{
            id: 'recipe-late-supper',
            title: 'Late supper',
            category: 'dinner',
            description: '',
            imageUrl: null,
            instructions: ['Cook'],
            servings: 2,
            prepTimeMinutes: 10,
            cookTimeMinutes: 20,
            estimatedCostPerServing: 3,
            favorite: false,
            bookIds: [],
            requiredIngredientIds: [],
            optionalIngredientIds: [],
            ingredientQuantities: [],
            requiredToolIds: [],
            tags: [],
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          }}
          onSave={onSave}
        />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Recipe title' }), {
      target: { value: 'Later supper' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update recipe' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0]).toMatchObject({
      title: 'Later supper',
      category: 'dinner',
    });
  });
});

describe('ShoppingListPage', () => {
  it('renders the current shopping list as a Meal plan subpage', () => {
    render(
      <MemoryRouter>
        <ShoppingListPage
          entries={[]}
          ingredients={[]}
          recipes={[]}
          onAddSuggestedIngredient={async () => undefined}
          onSetIngredientQuantity={async () => undefined}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { name: 'Shopping list', level: 1 })
    ).toBeTruthy();
    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(breadcrumb.textContent).toBe('Meal planShopping list');
    expect(
      breadcrumb.getElementsByTagName('a').item(0)?.getAttribute('href')
    ).toBe('/meal-plan');
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(
      screen.getByText('Nothing to buy for the meals in this week.')
    ).toBeTruthy();
  });

  it('moves an out-of-stock suggestion into the main shopping list', async () => {
    const ingredient = {
      id: 'ingredient-eggs',
      name: 'Eggs',
      normalizedName: 'eggs',
      category: 'Dairy',
      location: 'Fridge',
      imageUrl: null,
      tags: [],
      measurementSystem: 'metric' as const,
      quantityUnit: 'units',
      quantity: 12,
      remainingQuantity: 0,
      defrostTimeMinutes: null,
      notes: '',
      inKitchen: true,
      present: false,
      source: 'custom' as const,
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const onAddSuggestedIngredient = vi.fn(async () => undefined);
    const { rerender } = render(
      <MemoryRouter>
        <ShoppingListPage
          entries={[]}
          ingredients={[ingredient]}
          recipes={[]}
          onAddSuggestedIngredient={onAddSuggestedIngredient}
          onSetIngredientQuantity={async () => undefined}
        />
      </MemoryRouter>
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Add Eggs to shopping list' })
    );
    await waitFor(() =>
      expect(onAddSuggestedIngredient).toHaveBeenCalledWith('ingredient-eggs')
    );

    rerender(
      <MemoryRouter>
        <ShoppingListPage
          entries={[
            {
              id: 'meal-eggs',
              date: Array.from(currentMealPlanDateKeys())[0],
              itemType: 'ingredient',
              itemId: 'ingredient-eggs',
              createdAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          ingredients={[ingredient]}
          recipes={[]}
          onAddSuggestedIngredient={onAddSuggestedIngredient}
          onSetIngredientQuantity={async () => undefined}
        />
      </MemoryRouter>
    );

    expect(
      screen.queryByRole('button', { name: 'Add Eggs to shopping list' })
    ).toBeNull();
    expect(screen.getByText('Added ingredient')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Eggs' })).toBeTruthy();
    expect(screen.getByText('Quantity needed')).toBeTruthy();
  });

  it('sets the purchase quantity for a manually added ingredient', async () => {
    const onSetIngredientQuantity = vi.fn(async () => undefined);
    render(
      <MemoryRouter>
        <ShoppingListPage
          entries={[
            {
              id: 'meal-eggs',
              date: Array.from(currentMealPlanDateKeys())[0],
              itemType: 'ingredient',
              itemId: 'ingredient-eggs',
              purchaseQuantity: null,
              purchaseUnit: null,
              createdAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          ingredients={[
            {
              id: 'ingredient-eggs',
              name: 'Eggs',
              normalizedName: 'eggs',
              category: 'Dairy',
              location: 'Fridge',
              imageUrl: null,
              tags: [],
              measurementSystem: 'metric',
              quantityUnit: 'units',
              quantity: 12,
              remainingQuantity: 0,
              defrostTimeMinutes: null,
              notes: '',
              inKitchen: true,
              present: false,
              source: 'custom',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          recipes={[]}
          onAddSuggestedIngredient={async () => undefined}
          onSetIngredientQuantity={onSetIngredientQuantity}
        />
      </MemoryRouter>
    );
    const quantityDialog = document.querySelector(
      'dialog'
    ) as HTMLDialogElement;
    quantityDialog.showModal = vi.fn(() =>
      quantityDialog.setAttribute('open', '')
    );
    quantityDialog.close = vi.fn(() => {
      quantityDialog.removeAttribute('open');
      quantityDialog.dispatchEvent(new Event('close'));
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: /set purchase quantity for Eggs$/,
      })
    );
    fireEvent.change(screen.getByLabelText('Quantity'), {
      target: { value: '2' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Imperial' }));
    expect((screen.getByLabelText('Unit') as HTMLSelectElement).value).toBe(
      'oz'
    );
    fireEvent.change(screen.getByLabelText('Unit'), {
      target: { value: 'lb' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save quantity' }));

    await waitFor(() =>
      expect(onSetIngredientQuantity).toHaveBeenCalledWith('meal-eggs', 2, 'lb')
    );
    expect(quantityDialog.close).toHaveBeenCalledOnce();
    expect(quantityDialog.hasAttribute('open')).toBe(false);
  });
  describe('when the day changes', () => {
    const shoppingItem = (id: string, name: string): Ingredient => ({
      id,
      name,
      normalizedName: name.toLocaleLowerCase(),
      category: 'Dairy',
      location: 'Fridge',
      imageUrl: null,
      tags: [],
      measurementSystem: 'metric',
      quantityUnit: 'g',
      quantity: null,
      remainingQuantity: null,
      defrostTimeMinutes: null,
      notes: '',
      inKitchen: false,
      present: false,
      source: 'custom',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    const renderWeek = () =>
      render(
        <MemoryRouter>
          <ShoppingListPage
            entries={[
              {
                id: 'entry-milk',
                date: '2026-01-07',
                itemType: 'ingredient',
                itemId: 'ingredient-milk',
                createdAt: '2026-01-01T00:00:00.000Z',
              },
              {
                id: 'entry-eggs',
                date: '2026-01-14',
                itemType: 'ingredient',
                itemId: 'ingredient-eggs',
                createdAt: '2026-01-01T00:00:00.000Z',
              },
            ]}
            ingredients={[
              shoppingItem('ingredient-milk', 'Milk'),
              shoppingItem('ingredient-eggs', 'Eggs'),
            ]}
            recipes={[]}
            onAddSuggestedIngredient={async () => undefined}
            onSetIngredientQuantity={async () => undefined}
          />
        </MemoryRouter>
      );

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
      vi.setSystemTime(new Date(2026, 0, 7, 23, 59));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('moves the seven days on at midnight', () => {
      renderWeek();
      expect(screen.queryByRole('link', { name: 'Milk' })).toBeTruthy();
      expect(screen.queryByRole('link', { name: 'Eggs' })).toBeNull();

      act(() => {
        vi.advanceTimersByTime(2 * 60_000);
      });

      expect(screen.queryByRole('link', { name: 'Milk' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Eggs' })).toBeTruthy();
    });

    it('catches up when the page comes back into view after the computer slept', () => {
      renderWeek();

      // The clock moves on without the midnight timer firing, as in sleep.
      vi.setSystemTime(new Date(2026, 0, 8, 7, 30));
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });

      expect(screen.queryByRole('link', { name: 'Milk' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Eggs' })).toBeTruthy();
    });
  });
});

describe('RecipesPage', () => {
  it('summarizes My Recipes and links dashboard cards', () => {
    const ingredient = (id: string, inStock: boolean): Ingredient => ({
      id,
      name: id,
      normalizedName: id,
      category: 'Pantry',
      location: 'Cupboard',
      imageUrl: null,
      tags: [],
      measurementSystem: 'metric',
      quantityUnit: 'g',
      quantity: inStock ? 1 : 0,
      remainingQuantity: inStock ? 1 : 0,
      defrostTimeMinutes: null,
      notes: '',
      inKitchen: true,
      present: inStock,
      source: 'custom',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    const recipe = (
      id: string,
      requiredIngredientIds: string[],
      favorite = false
    ): Recipe => ({
      id,
      title: id,
      category: 'Dinner',
      description: '',
      imageUrl: null,
      instructions: ['Cook'],
      servings: 2,
      prepTimeMinutes: 10,
      cookTimeMinutes: 20,
      estimatedCostPerServing: 3,
      favorite,
      bookIds: [],
      requiredIngredientIds,
      optionalIngredientIds: [],
      ingredientQuantities: [],
      requiredToolIds: [],
      tags: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    const ingredients = Array.from({ length: 12 }, (_, index) =>
      ingredient(`ingredient-${index + 1}`, index < 7)
    );

    render(
      <MemoryRouter>
        <RecipesDashboard
          recipes={[
            recipe('ready-recipe', ['ingredient-1', 'ingredient-2'], true),
            recipe(
              'seventy-percent-recipe',
              ingredients.slice(0, 10).map(({ id }) => id)
            ),
            recipe('below-threshold-recipe', [
              'ingredient-9',
              'ingredient-10',
              'ingredient-11',
            ]),
          ]}
          recipeBooks={[]}
          ingredients={ingredients}
          tools={[]}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { name: 'Recipes', level: 1 })
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: /My Recipes/ }).getAttribute('href')
    ).toBe('/recipes/my-recipes');
    expect(
      screen.getByRole('link', { name: /Cookbooks/ }).getAttribute('href')
    ).toBe('/recipes/cookbooks');
    const myRecipes = screen.getByRole('link', { name: /My Recipes/ });
    expect(myRecipes.textContent).toContain('3 total recipes');
    expect(myRecipes.textContent).toContain('1ready to cook');
    expect(myRecipes.textContent).toContain('2almost ready');
    expect(myRecipes.textContent).toContain('1favorites');
    expect(
      within(myRecipes)
        .getByRole('img', {
          name: /Almost ready means at least 70%/,
        })
        .getAttribute('title')
    ).toBe('At least 70% of required ingredients are in stock.');
  });

  it('shows the recipe list without the editor', () => {
    render(
      <MemoryRouter>
        <RecipesPage
          recipes={[]}
          recipeBooks={[]}
          ingredients={[]}
          tools={[]}
          onDelete={async () => undefined}
          onAddLibraryBook={async () => undefined}
          onCreateBook={async () => undefined}
        />
      </MemoryRouter>
    );

    expect(screen.queryByLabelText('Recipe title')).toBeNull();
    expect(
      screen.getByRole('heading', { name: 'My Recipes', level: 1 })
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'New recipe' }).getAttribute('href')
    ).toBe('/recipes/new');
    expect(
      within(screen.getByRole('tablist', { name: 'Recipe sections' }))
        .getAllByRole('tab')
        .map((tab) => tab.textContent)
    ).toEqual(['Ready to cook0', 'All recipes0', 'Favorites0']);
    expect(
      screen
        .getByRole('tab', { name: 'All recipes' })
        .getAttribute('aria-selected')
    ).toBe('true');
    const filters = screen.getByRole('button', { name: 'Filters' });
    expect(filters.getAttribute('aria-expanded')).toBe('false');
    const filterPanel = screen.getByRole('complementary', {
      name: 'Recipe filters',
    });
    expect(filterPanel.contains(screen.getByLabelText('Search recipes'))).toBe(
      false
    );
    fireEvent.click(filters);
    expect(filters.getAttribute('aria-expanded')).toBe('true');
    expect(
      screen.getByLabelText('Group by').querySelector('option:checked')
        ?.textContent
    ).toBe('Group by: None');
    fireEvent.click(
      within(filterPanel).getByRole('button', { name: 'Close filters' })
    );
    expect(filters.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(filters);
  });

  it('shows cookbook collection and library views on the Cookbooks page', () => {
    render(
      <MemoryRouter>
        <RecipesPage
          recipes={[]}
          recipeBooks={[]}
          ingredients={[]}
          tools={[]}
          mode="cookbooks"
          onDelete={async () => undefined}
          onAddLibraryBook={async () => undefined}
          onCreateBook={async () => undefined}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { name: 'Cookbooks', level: 1 })
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'New recipe' })).toBeNull();
    expect(
      within(screen.getByRole('tablist', { name: 'Recipe sections' }))
        .getAllByRole('tab')
        .map((tab) => tab.textContent)
    ).toEqual(['Cookbooks0', 'Cookbook library0']);
    expect(
      screen
        .getByRole('tab', { name: 'Cookbooks' })
        .getAttribute('aria-selected')
    ).toBe('true');
  });

  it('restores filter-toggle focus when switching recipe page modes', async () => {
    const callbacks = {
      onDelete: async () => undefined,
      onAddLibraryBook: async () => undefined,
      onCreateBook: async () => undefined,
    };
    const { rerender } = render(
      <MemoryRouter>
        <RecipesPage
          recipes={[]}
          recipeBooks={[]}
          ingredients={[]}
          tools={[]}
          {...callbacks}
        />
      </MemoryRouter>
    );
    const filters = screen.getByRole('button', { name: /^Filters$/ });
    fireEvent.click(filters);
    screen.getByRole('button', { name: 'Close filters' }).focus();

    rerender(
      <MemoryRouter>
        <RecipesPage
          recipes={[]}
          recipeBooks={[]}
          ingredients={[]}
          tools={[]}
          mode="cookbooks"
          {...callbacks}
        />
      </MemoryRouter>
    );

    const updatedFilters = screen.getByRole('button', { name: /^Filters$/ });
    expect(updatedFilters.getAttribute('aria-expanded')).toBe('false');
    await waitFor(() => expect(document.activeElement).toBe(updatedFilters));
  });

  it('shows available-to-required ingredient and tool ratios on recipe cards', () => {
    render(
      <MemoryRouter>
        <RecipesPage
          recipes={[
            {
              id: 'recipe-ratios',
              title: 'Ratio recipe',
              category: 'Test',
              description: '',
              imageUrl: null,
              instructions: ['Cook'],
              servings: 2,
              prepTimeMinutes: 5,
              cookTimeMinutes: 10,
              estimatedCostPerServing: 2,
              favorite: false,
              bookIds: [],
              requiredIngredientIds: ['available', 'missing'],
              optionalIngredientIds: [],
              ingredientQuantities: [],
              requiredToolIds: ['owned', 'missing-tool'],
              tags: [],
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          recipeBooks={[]}
          ingredients={[
            {
              id: 'available',
              name: 'Available ingredient',
              normalizedName: 'available ingredient',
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
          ]}
          tools={[
            {
              id: 'owned',
              name: 'Owned tool',
              normalizedName: 'owned tool',
              category: 'Test',
              location: 'Cabinet',
              imageUrl: null,
              capacityMeasurementSystem: null,
              capacityUnit: null,
              capacity: null,
              notes: '',
              owned: true,
              source: 'custom',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          onDelete={async () => undefined}
          onAddLibraryBook={async () => undefined}
          onCreateBook={async () => undefined}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByLabelText('1 of 2 required ingredients available').textContent
    ).toBe('Ingredients 1/2');
    expect(
      screen.getByLabelText('1 of 2 required tools owned').textContent
    ).toBe('Tools 1/2');
    const recipeCard = screen
      .getByRole('link', { name: 'Ratio recipe' })
      .closest('article');
    expect(recipeCard?.textContent).toContain('5 min prep');
    expect(recipeCard?.textContent).toContain('10 min cook');
    expect(recipeCard?.textContent).toContain('15 min total');

    const timeType = screen.getByLabelText('Recipe time type');
    const maximumMinutes = screen.getByLabelText('Maximum minutes');
    fireEvent.change(timeType, { target: { value: 'prep' } });
    fireEvent.change(maximumMinutes, { target: { value: '5' } });
    expect(screen.getByText('1 of 1 recipes')).toBeTruthy();
    fireEvent.change(maximumMinutes, { target: { value: '4' } });
    expect(screen.getByText('0 of 1 recipes')).toBeTruthy();
    fireEvent.change(timeType, { target: { value: 'cook' } });
    fireEvent.change(maximumMinutes, { target: { value: '10' } });
    expect(screen.getByText('1 of 1 recipes')).toBeTruthy();
    fireEvent.change(timeType, { target: { value: 'total' } });
    fireEvent.change(maximumMinutes, { target: { value: '14' } });
    expect(screen.getByText('0 of 1 recipes')).toBeTruthy();
    fireEvent.change(maximumMinutes, { target: { value: '15' } });
    expect(screen.getByText('1 of 1 recipes')).toBeTruthy();
  });

  describe('MealPlanPage', () => {
    describe.each([
      [
        'an inventory error',
        new InventoryError('mealPlanEntryNotFound', 'Planned meal not found.'),
        uiMessages.errors.mealPlanEntryNotFound,
      ],
      [
        'an unknown error',
        new Error('IndexedDB transaction aborted.'),
        mealPlanMessages.updateFailed,
      ],
    ])('when saving fails with %s', (_, failure, message) => {
      afterEach(async () => {
        await act(() => i18next.changeLanguage('en'));
      });

      it('shows catalog text in the active language', async () => {
        const today = new Date();
        const date = `${today.getFullYear()}-${String(
          today.getMonth() + 1
        ).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

        render(
          <MemoryRouter>
            <MealPlanPage
              candidates={[]}
              entries={[
                {
                  id: 'meal-1',
                  date,
                  itemType: 'recipe',
                  itemId: 'recipe-1',
                  mealTime: 'dinner',
                  createdAt: '2026-01-01T00:00:00.000Z',
                },
              ]}
              ingredients={[]}
              leftovers={[]}
              recipes={[
                {
                  id: 'recipe-1',
                  title: 'Bread',
                  category: 'Baking',
                  description: '',
                  imageUrl: null,
                  instructions: ['Bake'],
                  servings: 4,
                  prepTimeMinutes: 15,
                  cookTimeMinutes: 30,
                  estimatedCostPerServing: 1.5,
                  favorite: false,
                  bookIds: [],
                  requiredIngredientIds: [],
                  optionalIngredientIds: [],
                  ingredientQuantities: [],
                  requiredToolIds: [],
                  tags: [],
                  createdAt: '2026-01-01T00:00:00.000Z',
                  updatedAt: '2026-01-01T00:00:00.000Z',
                },
              ]}
              tools={[]}
              onAdd={async () => undefined}
              onAddCandidate={async () => undefined}
              onDeleteCandidate={async () => undefined}
              onDelete={vi.fn().mockRejectedValue(failure)}
              onMove={async () => undefined}
              onMoveToCandidates={async () => undefined}
              onResetLeftoverAllocations={async () => undefined}
              onScheduleCandidate={async () => undefined}
            />
          </MemoryRouter>
        );

        const remove = screen.getByRole('button', {
          name: /^Remove Bread from Dinner/,
        });
        await act(() => i18next.changeLanguage('en-XA'));
        fireEvent.click(remove);

        expect((await screen.findByRole('alert')).textContent).toBe(
          pseudoLocalize(message, 'en-XA')
        );
      });
    });

    it('renders seven days and derives a shopping list for the visible week', () => {
      const today = new Date();
      const date = `${today.getFullYear()}-${String(
        today.getMonth() + 1
      ).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

      render(
        <MemoryRouter>
          <MealPlanPage
            candidates={[]}
            entries={[
              {
                id: 'meal-1',
                date,
                itemType: 'recipe',
                itemId: 'recipe-1',
                mealTime: 'breakfast',
                createdAt: '2026-01-01T00:00:00.000Z',
              },
            ]}
            ingredients={[
              {
                id: 'flour',
                name: 'Flour',
                normalizedName: 'flour',
                category: 'Baking',
                location: 'Pantry',
                imageUrl: null,
                tags: [],
                measurementSystem: 'imperial',
                quantityUnit: 'cup',
                quantity: 0,
                remainingQuantity: 0,
                defrostTimeMinutes: null,
                notes: '',
                inKitchen: true,
                present: false,
                source: 'custom',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ]}
            leftovers={[]}
            recipes={[
              {
                id: 'recipe-1',
                title: 'Bread',
                category: 'Baking',
                description: '',
                imageUrl: null,
                instructions: ['Bake'],
                servings: 4,
                prepTimeMinutes: 15,
                cookTimeMinutes: 30,
                estimatedCostPerServing: 1.5,
                favorite: false,
                bookIds: [],
                requiredIngredientIds: ['flour'],
                optionalIngredientIds: [],
                ingredientQuantities: [
                  {
                    ingredientId: 'flour',
                    quantity: 2,
                    unit: 'cups',
                    estimatedCost: 4,
                  },
                ],
                requiredToolIds: ['pan'],
                tags: [],
                createdAt: '2026-01-01T00:00:00.000Z',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ]}
            tools={[
              {
                id: 'pan',
                name: 'Baking pan',
                normalizedName: 'baking pan',
                category: 'Cookware',
                location: 'Cabinet',
                imageUrl: null,
                capacityMeasurementSystem: null,
                capacityUnit: null,
                capacity: null,
                notes: '',
                owned: false,
                source: 'custom',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ]}
            onAdd={async () => undefined}
            onAddCandidate={async () => undefined}
            onDeleteCandidate={async () => undefined}
            onDelete={async () => undefined}
            onMove={async () => undefined}
            onMoveToCandidates={async () => undefined}
            onResetLeftoverAllocations={async () => undefined}
            onScheduleCandidate={async () => undefined}
          />
        </MemoryRouter>
      );

      expect(
        screen
          .getByRole('region', { name: 'Seven day meal calendar' })
          .querySelectorAll('article')
      ).toHaveLength(7);
      const breadLinks = screen.getAllByRole('link', { name: 'Bread' });
      expect(breadLinks).toHaveLength(2);
      expect(
        breadLinks.every(
          (link) => link.getAttribute('href') === '/recipes/recipe-1'
        )
      ).toBe(true);
      fireEvent.click(screen.getByRole('tab', { name: /Shopping list/ }));
      expect(
        within(screen.getByRole('complementary')).getByText('Flour')
      ).toBeTruthy();
      expect(screen.getByText('2 cups')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Needs supplies' }));
      expect(
        screen.getByText('Missing ingredients:').parentElement?.textContent
      ).toBe('Missing ingredients: Flour');
      expect(
        screen.getByText('Missing tools:').parentElement?.textContent
      ).toBe('Missing tools: Baking pan');
      expect(screen.getByRole('complementary').textContent).toContain(
        'Needed by'
      );
    });

    it('adds, plans and moves meals without dragging', async () => {
      const dayKey = (day: Date) =>
        `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(
          2,
          '0'
        )}-${String(day.getDate()).padStart(2, '0')}`;
      const today = new Date();
      const date = dayKey(today);
      const tomorrow = dayKey(
        new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
      );
      const onAddCandidate = vi.fn().mockResolvedValue(undefined);
      const onMove = vi.fn().mockResolvedValue(undefined);
      const onMoveToCandidates = vi.fn().mockResolvedValue(undefined);
      const onScheduleCandidate = vi.fn().mockResolvedValue(undefined);
      const dialogPrototype = HTMLDialogElement.prototype;
      const { showModal, close } = dialogPrototype;
      dialogPrototype.showModal = function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
      };
      dialogPrototype.close = function (this: HTMLDialogElement) {
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
      };

      try {
        render(
          <MemoryRouter>
            <MealPlanPage
              candidates={[
                {
                  id: 'candidate-1',
                  itemType: 'recipe',
                  itemId: 'recipe-1',
                  createdAt: '2026-01-01T00:00:00.000Z',
                },
              ]}
              entries={[
                {
                  id: 'meal-1',
                  date,
                  itemType: 'recipe',
                  itemId: 'recipe-1',
                  mealTime: 'dinner',
                  createdAt: '2026-01-01T00:00:00.000Z',
                },
              ]}
              ingredients={[]}
              leftovers={[]}
              recipes={[
                {
                  id: 'recipe-1',
                  title: 'Bread',
                  category: 'Baking',
                  description: '',
                  imageUrl: null,
                  instructions: ['Bake'],
                  servings: 4,
                  prepTimeMinutes: 15,
                  cookTimeMinutes: 30,
                  estimatedCostPerServing: 1.5,
                  favorite: false,
                  bookIds: [],
                  requiredIngredientIds: [],
                  optionalIngredientIds: [],
                  ingredientQuantities: [],
                  requiredToolIds: [],
                  tags: [],
                  createdAt: '2026-01-01T00:00:00.000Z',
                  updatedAt: '2026-01-01T00:00:00.000Z',
                },
              ]}
              tools={[]}
              onAdd={async () => undefined}
              onAddCandidate={onAddCandidate}
              onDeleteCandidate={async () => undefined}
              onDelete={async () => undefined}
              onMove={onMove}
              onMoveToCandidates={onMoveToCandidates}
              onResetLeftoverAllocations={async () => undefined}
              onScheduleCandidate={onScheduleCandidate}
            />
          </MemoryRouter>
        );

        fireEvent.click(
          screen.getByRole('button', {
            name: 'Add Bread recipe to meal plan candidates',
          })
        );
        await waitFor(() =>
          expect(onAddCandidate).toHaveBeenCalledWith('recipe', 'recipe-1')
        );

        fireEvent.click(
          screen.getByRole('button', {
            name: 'Plan Bread recipe for a day and meal time',
          })
        );
        const plan = await screen.findByRole('dialog', { name: 'Plan Bread' });
        fireEvent.change(within(plan).getByLabelText('Day'), {
          target: { value: tomorrow },
        });
        fireEvent.change(within(plan).getByLabelText('Meal time'), {
          target: { value: 'lunch' },
        });
        fireEvent.click(
          within(plan).getByRole('button', { name: 'Plan meal' })
        );
        await waitFor(() =>
          expect(onScheduleCandidate).toHaveBeenCalledWith(
            'candidate-1',
            tomorrow,
            'lunch',
            undefined
          )
        );
        await waitFor(() => expect(plan.hasAttribute('open')).toBe(false));

        fireEvent.click(
          screen.getByRole('button', { name: /^Move Bread from Dinner/ })
        );
        const move = await screen.findByRole('dialog', { name: 'Move Bread' });
        expect(
          (within(move).getByLabelText('Day') as HTMLSelectElement).value
        ).toBe(date);
        fireEvent.change(within(move).getByLabelText('Meal time'), {
          target: { value: 'breakfast' },
        });
        fireEvent.click(
          within(move).getByRole('button', { name: 'Move meal' })
        );
        await waitFor(() =>
          expect(onMove).toHaveBeenCalledWith('meal-1', date, 'breakfast')
        );

        fireEvent.click(
          screen.getByRole('button', { name: /^Move Bread from Dinner/ })
        );
        fireEvent.click(
          within(
            await screen.findByRole('dialog', { name: 'Move Bread' })
          ).getByRole('button', { name: 'Move to candidates' })
        );
        await waitFor(() =>
          expect(onMoveToCandidates).toHaveBeenCalledWith('meal-1')
        );
      } finally {
        dialogPrototype.showModal = showModal;
        dialogPrototype.close = close;
      }
    });

    it('shows eat-by warnings and defrost deadlines for planned food', () => {
      const today = new Date();
      const date = `${today.getFullYear()}-${String(
        today.getMonth() + 1
      ).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const yesterdayDate = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - 1
      );
      const yesterday = `${yesterdayDate.getFullYear()}-${String(
        yesterdayDate.getMonth() + 1
      ).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`;

      render(
        <MemoryRouter>
          <MealPlanPage
            candidates={[]}
            entries={[
              {
                id: 'meal-recipe',
                date,
                itemType: 'recipe',
                itemId: 'recipe-frozen',
                mealTime: 'dinner',
                createdAt: '2026-01-01T00:00:00.000Z',
              },
              {
                id: 'meal-leftover',
                date,
                itemType: 'leftover',
                itemId: 'leftover-frozen',
                mealTime: 'lunch',
                portionQuantity: 1,
                createdAt: '2026-01-01T00:00:00.000Z',
              },
            ]}
            ingredients={[
              {
                id: 'peas',
                name: 'Peas',
                normalizedName: 'peas',
                category: 'Produce',
                location: presetValue('location', 'freezer'),
                imageUrl: null,
                tags: [],
                measurementSystem: 'metric',
                quantityUnit: 'g',
                quantity: 500,
                remainingQuantity: 500,
                defrostTimeMinutes: 90,
                notes: '',
                inKitchen: true,
                present: true,
                source: 'custom',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ]}
            leftovers={[
              {
                id: 'leftover-frozen',
                name: 'Frozen stew',
                storage: 'freezer',
                imageUrl: null,
                quantity: 2,
                unit: 'servings',
                containerToolId: null,
                cookedOn: yesterday,
                eatBy: yesterday,
                defrostTimeMinutes: 480,
                createdAt: '2026-01-01T00:00:00.000Z',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ]}
            recipes={[
              {
                id: 'recipe-frozen',
                title: 'Pea soup',
                category: 'Soup',
                description: '',
                imageUrl: null,
                instructions: ['Heat'],
                servings: 2,
                prepTimeMinutes: 10,
                cookTimeMinutes: 20,
                estimatedCostPerServing: 1,
                favorite: false,
                bookIds: [],
                requiredIngredientIds: ['peas'],
                optionalIngredientIds: [],
                ingredientQuantities: [],
                requiredToolIds: [],
                tags: [],
                createdAt: '2026-01-01T00:00:00.000Z',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ]}
            tools={[]}
            onAdd={async () => undefined}
            onAddCandidate={async () => undefined}
            onDeleteCandidate={async () => undefined}
            onDelete={async () => undefined}
            onMove={async () => undefined}
            onMoveToCandidates={async () => undefined}
            onResetLeftoverAllocations={async () => undefined}
            onScheduleCandidate={async () => undefined}
          />
        </MemoryRouter>
      );

      expect(screen.getByText(/Scheduled after eat-by date/)).toBeTruthy();
      expect(
        screen.getByText(/Start defrosting by .+ \(1 hr 30 min\)/)
      ).toBeTruthy();
      expect(screen.getByText(/Start defrosting by .+ \(8 hr\)/)).toBeTruthy();
    });
  });

  describe('RecipeDetailPage', () => {
    it('scales ingredient quantities and costs for requested servings', () => {
      const onToggleFavorite = vi.fn(async () => undefined);
      render(
        <MemoryRouter>
          <RecipeDetailPage
            recipes={[]}
            recipeBooks={[]}
            recipe={{
              id: 'recipe-1',
              title: 'Bread',
              category: 'Baking',
              description: '',
              imageUrl: null,
              instructions: [
                'Whisk the Flour in a Mixing bowl, then use a Whisk and bake until golden.',
              ],
              servings: 4,
              prepTimeMinutes: 15,
              cookTimeMinutes: 30,
              estimatedCostPerServing: 1.5,
              favorite: false,
              bookIds: [],
              requiredIngredientIds: ['flour'],
              optionalIngredientIds: [],
              ingredientQuantities: [
                {
                  ingredientId: 'flour',
                  quantity: 2,
                  unit: 'cups',
                  estimatedCost: 4,
                },
              ],
              requiredToolIds: ['mixing-bowl', 'whisk'],
              tags: [],
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            }}
            ingredients={[
              {
                id: 'flour',
                name: 'Flour',
                normalizedName: 'flour',
                category: 'Baking',
                location: 'Pantry',
                imageUrl: null,
                tags: [],
                measurementSystem: 'imperial',
                quantityUnit: 'cup',
                quantity: 4,
                remainingQuantity: 1,
                defrostTimeMinutes: null,
                notes: '',
                inKitchen: true,
                present: true,
                source: 'custom',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ]}
            tools={[
              {
                id: 'mixing-bowl',
                name: 'Mixing bowl',
                normalizedName: 'mixing bowl',
                category: 'Utensils',
                location: 'Cupboard',
                imageUrl: null,
                capacityMeasurementSystem: null,
                capacityUnit: null,
                capacity: null,
                notes: '',
                owned: true,
                source: 'custom',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
              {
                id: 'whisk',
                name: 'Whisk',
                normalizedName: 'whisk',
                category: 'Utensils',
                location: 'Cupboard',
                imageUrl: null,
                capacityMeasurementSystem: null,
                capacityUnit: null,
                capacity: null,
                notes: '',
                owned: true,
                source: 'custom',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ]}
            onToggleFavorite={onToggleFavorite}
          />
        </MemoryRouter>
      );

      fireEvent.change(screen.getByLabelText('Servings to make'), {
        target: { value: '8' },
      });

      expect(screen.getByText('$12.00 ($1.50 per serving)')).toBeTruthy();
      expect(
        screen.getByRole('listitem', { name: 'Flour (required)' }).textContent
      ).toContain('Quantity4 cupsEstimated cost$8.00');
      expect(screen.getByText('Low quantity')).toBeTruthy();
      expect(
        screen
          .getByRole('link', { name: 'Add to shopping list: Flour' })
          .getAttribute('href')
      ).toBe('/meal-plan?ingredient=flour');
      expect(
        screen
          .getByRole('link', { name: 'Add to meal plan' })
          .getAttribute('href')
      ).toBe('/meal-plan?recipe=recipe-1');
      const instructions = screen
        .getByRole('heading', { name: 'Instructions' })
        .closest('section');
      expect(
        within(instructions as HTMLElement)
          .getAllByRole('link', { name: 'Whisk' })
          .map((link) => link.getAttribute('href'))
      ).toEqual(['/cooking-actions#whisk', '/cooking-tools#tool-whisk']);
      expect(
        within(instructions as HTMLElement)
          .getByRole('link', { name: 'Flour' })
          .getAttribute('href')
      ).toBe('/ingredients/flour');
      expect(
        within(instructions as HTMLElement)
          .getByRole('link', { name: 'Mixing bowl' })
          .getAttribute('href')
      ).toBe('/cooking-tools#tool-mixing-bowl');
      expect(
        within(instructions as HTMLElement)
          .getByRole('link', { name: 'bake' })
          .getAttribute('href')
      ).toBe('/cooking-actions#bake');
      fireEvent.click(screen.getByRole('button', { name: 'Favorite' }));
      expect(onToggleFavorite).toHaveBeenCalledWith('recipe-1', true);
    });
  });
});

/** Returns a recipe for the failure and empty-state tests. */
function sampleRecipe(id: string, title: string): Recipe {
  return {
    id,
    title,
    category: 'Dinner',
    description: '',
    imageUrl: null,
    instructions: ['Cook'],
    servings: 2,
    prepTimeMinutes: 10,
    cookTimeMinutes: 20,
    estimatedCostPerServing: 3,
    favorite: false,
    bookIds: [],
    requiredIngredientIds: [],
    optionalIngredientIds: [],
    ingredientQuantities: [],
    requiredToolIds: [],
    tags: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

/** Returns a library cookbook for the failure tests. */
function sampleBook(inCollection: boolean): RecipeBook {
  return {
    id: 'book-weeknights',
    title: 'Weeknights',
    normalizedTitle: 'weeknights',
    description: 'Quick dinners.',
    coverImageUrl: null,
    category: 'Dinner',
    tags: [],
    chapters: [],
    publication: null,
    source: 'library',
    inCollection,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

/** Returns a callback that fails, as a save does when storage is full. */
function failingSave() {
  return vi.fn(async () => {
    throw new Error('The disk is full.');
  });
}

describe('RecipesPage empty states and failures', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const renderRecipes = (
    props: Partial<Parameters<typeof RecipesPage>[0]> = {}
  ) =>
    render(
      <MemoryRouter>
        <RecipesPage
          recipes={[]}
          recipeBooks={[]}
          ingredients={[]}
          tools={[]}
          onDelete={async () => undefined}
          onAddLibraryBook={async () => undefined}
          onCreateBook={async () => undefined}
          {...props}
        />
      </MemoryRouter>
    );

  it('says there are no recipes on an empty All recipes tab', () => {
    renderRecipes();

    expect(
      screen.getByRole('heading', { name: 'No recipes yet', level: 2 })
    ).toBeTruthy();
  });

  it('says no recipes match when a time limit hides them all', () => {
    renderRecipes({ recipes: [sampleRecipe('recipe-stew', 'Stew')] });

    fireEvent.change(screen.getByLabelText('Maximum minutes'), {
      target: { value: '5' },
    });

    expect(
      screen.getByRole('heading', { name: 'No matching recipes', level: 2 })
    ).toBeTruthy();
  });

  it('shows an error when deleting a recipe fails', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onDelete = failingSave();
    renderRecipes({
      recipes: [sampleRecipe('recipe-stew', 'Stew')],
      onDelete,
    });

    fireEvent.click(screen.getByRole('button', { name: /^Delete\s*Stew$/ }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Unable to delete recipe.'
    );
    expect(onDelete).toHaveBeenCalledWith('recipe-stew');
  });

  it('shows an error when adding a library cookbook fails', async () => {
    const onAddLibraryBook = failingSave();
    renderRecipes({
      mode: 'cookbooks',
      recipeBooks: [sampleBook(false)],
      onAddLibraryBook,
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Cookbook library' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to collection' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Unable to add the cookbook to your collection.'
    );
    expect(onAddLibraryBook).toHaveBeenCalledWith('book-weeknights');
  });
});

describe('RecipeBookDetailPage failures', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stays on the cookbook and shows an error when removing it fails', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onRemove = failingSave();
    render(
      <MemoryRouter initialEntries={['/recipe-books/book-weeknights']}>
        <Routes>
          <Route
            path="/recipe-books/:id"
            element={
              <RecipeBookDetailPage
                book={sampleBook(true)}
                recipes={[]}
                onRemove={onRemove}
                onSave={async () => undefined}
              />
            }
          />
          <Route path="/recipes/cookbooks" element={<p>Cookbooks page</p>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove from collection' })
    );

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Unable to remove the cookbook from your collection.'
    );
    expect(onRemove).toHaveBeenCalledWith('book-weeknights');
    expect(screen.queryByText('Cookbooks page')).toBeNull();
  });
});

describe('RecipeDetailPage failures', () => {
  it('shows an error when updating favorites fails', async () => {
    const onToggleFavorite = failingSave();
    render(
      <MemoryRouter>
        <RecipeDetailPage
          recipe={sampleRecipe('recipe-stew', 'Stew')}
          recipes={[]}
          recipeBooks={[]}
          ingredients={[]}
          tools={[]}
          onToggleFavorite={onToggleFavorite}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Favorite' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Unable to update favorites.'
    );
    expect(onToggleFavorite).toHaveBeenCalledWith('recipe-stew', true);
  });
});

describe('CookingActionsPage', () => {
  it('lists anchored cooking action definitions', () => {
    render(
      <MemoryRouter>
        <CookingActionsPage />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { name: 'Cooking action wiki', level: 1 })
    ).toBeTruthy();
    const index = screen.getByRole('navigation', {
      name: 'Cooking action index',
    });
    expect(
      within(index)
        .getByRole('heading', { name: 'Preparation', level: 3 })
        .closest('section')?.textContent
    ).toContain('Chop');
    expect(
      within(index).getByRole('link', { name: 'Bake' }).getAttribute('href')
    ).toBe('/cooking-actions#bake');
    expect(screen.getByRole('heading', { name: 'Bake', level: 3 }).id).toBe(
      'bake'
    );
    expect(
      screen.getByText(
        'Methods and setup steps for cooking with enclosed, indirect heat.'
      )
    ).toBeTruthy();
    expect(
      screen
        .getByRole('heading', { name: 'Oven cooking', level: 2 })
        .closest('section')
        ?.contains(document.getElementById('bake'))
    ).toBe(true);
    expect(
      screen.getByText(/Preheat the oven before timing begins/)
    ).toBeTruthy();
    expect(screen.getAllByRole('img')).toHaveLength(5);
    expect(
      screen.getByRole('link', { name: 'CC BY-SA 3.0' }).getAttribute('href')
    ).toBe('https://creativecommons.org/licenses/by-sa/3.0');
  });
});

describe('CookingToolsWikiPage', () => {
  const tools: CookingTool[] = [
    {
      id: 'tool-chefs-knife',
      name: "Chef's knife",
      normalizedName: "chef's knife",
      category: 'Preparation',
      location: 'Cabinet',
      imageUrl: null,
      capacityMeasurementSystem: null,
      capacityUnit: null,
      capacity: null,
      notes: '',
      owned: true,
      source: 'starter',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'tool-saucepan',
      name: 'Saucepan',
      normalizedName: 'saucepan',
      category: 'Cookware',
      location: 'Cabinet',
      imageUrl: null,
      capacityMeasurementSystem: null,
      capacityUnit: null,
      capacity: null,
      notes: '',
      owned: true,
      source: 'starter',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  it('groups tools in an index and anchors definitions by stable ID', () => {
    render(
      <MemoryRouter>
        <CookingToolsWikiPage tools={tools} />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { name: 'Cooking tools wiki', level: 1 })
    ).toBeTruthy();
    const index = screen.getByRole('navigation', {
      name: 'Cooking tools index',
    });
    expect(
      within(index).getByRole('link', { name: 'Saucepan' }).getAttribute('href')
    ).toBe('/cooking-tools#tool-tool-saucepan');
    expect(screen.getByRole('heading', { name: 'Saucepan', level: 3 }).id).toBe(
      'tool-tool-saucepan'
    );
    expect(
      screen.getByText(/deep, handled pan for boiling, simmering/i)
    ).toBeTruthy();
  });
});
