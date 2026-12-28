import { CookingTool, Ingredient, KitchenLocation } from '@inventory/domain';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, vi } from 'vitest';
import { IngredientInventory } from './feature-inventory';
import {
  IngredientDetailPage,
  IngredientEditPage,
  ToolEditPage,
} from './inventory-details';
import { KitchenDashboard } from './kitchen-dashboard';
import { LeftoversPage } from './leftovers';

const detailIngredient: Ingredient = {
  id: 'ingredient-detail',
  name: 'Butter',
  normalizedName: 'butter',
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
  inKitchen: true,
  present: true,
  source: 'starter',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('KitchenDashboard', () => {
  it('links kitchen totals and highlights items needing attention', () => {
    const today = new Date();
    const date = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('-');

    render(
      <MemoryRouter>
        <KitchenDashboard
          ingredients={[
            {
              ...detailIngredient,
              present: false,
              quantity: 4,
              remainingQuantity: 0,
            },
          ]}
          leftovers={[
            {
              id: 'leftover-soup',
              name: 'Vegetable soup',
              storage: 'fridge',
              imageUrl: null,
              quantity: 2,
              unit: 'servings',
              containerToolId: null,
              cookedOn: date,
              eatBy: date,
              defrostTimeMinutes: null,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          locations={[
            {
              id: 'location-fridge',
              name: 'Fridge',
              normalizedName: 'fridge',
              room: 'Kitchen',
              source: 'starter',
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          tools={[
            {
              id: 'tool-pan',
              name: 'Pan',
              normalizedName: 'pan',
              category: 'Cookware',
              location: 'Kitchen',
              imageUrl: null,
              capacityMeasurementSystem: null,
              capacityUnit: null,
              capacity: null,
              notes: '',
              owned: true,
              source: 'starter',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'My Kitchen' })).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: '1 leftovers stored' })
        .getAttribute('href')
    ).toBe('/leftovers');
    expect(
      screen
        .getByRole('link', { name: '0 ingredients available' })
        .getAttribute('href')
    ).toBe('/ingredients');
    expect(screen.getByRole('link', { name: 'Vegetable soup' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Butter' })).toBeTruthy();
    expect(screen.getByText(/Eat today/)).toBeTruthy();
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === 'SPAN' &&
          element.textContent === 'Unavailable · Fridge'
      )
    ).toBeTruthy();
  });
});

describe('IngredientDetailPage', () => {
  it('uses the linked inventory location and provides quantity actions', async () => {
    const onSetQuantity = vi.fn(async () => undefined);
    const onAddToShoppingList = vi.fn(async () => undefined);
    render(
      <MemoryRouter>
        <IngredientDetailPage
          ingredient={detailIngredient}
          onAddToKitchen={async () => undefined}
          onAddToShoppingList={onAddToShoppingList}
          onSetQuantity={onSetQuantity}
          locations={[
            {
              id: 'location-fridge',
              name: 'Fridge',
              normalizedName: 'fridge',
              room: 'Kitchen',
              source: 'starter',
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
        />
      </MemoryRouter>
    );

    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(breadcrumb.textContent).toBe('IngredientsFridgeButter');
    expect(screen.queryByText('Available ingredient')).toBeNull();
    expect(screen.queryByText('Stored in Fridge.')).toBeNull();
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveProperty(
      'pathname',
      '/ingredients/ingredient-detail/edit'
    );
    expect(
      breadcrumb.getElementsByTagName('a').item(1)?.getAttribute('href')
    ).toBe('/locations/location-fridge');
    const details = screen
      .getByRole('heading', { name: 'Inventory details' })
      .closest('section');
    expect(
      details?.parentElement?.querySelector(
        '[aria-label="Butter image placeholder"]'
      )
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'Add to shopping list' })
    );
    await waitFor(() =>
      expect(onAddToShoppingList).toHaveBeenCalledWith('ingredient-detail')
    );
    expect(
      screen.getByRole('button', { name: 'Added to shopping list' })
    ).toHaveProperty('disabled', true);
    const dialogElement = document.querySelector('dialog') as HTMLDialogElement;
    dialogElement.showModal = vi.fn(() =>
      dialogElement.setAttribute('open', '')
    );
    dialogElement.close = vi.fn(() => dialogElement.removeAttribute('open'));
    fireEvent.click(screen.getByRole('button', { name: 'Update quantity' }));
    const quantityDialog = screen.getByRole('dialog', {
      name: 'Update Butter quantity',
    });
    expect(quantityDialog.querySelector('[aria-label="Name"]')).toBeNull();
    fireEvent.change(screen.getByLabelText('Total quantity'), {
      target: { value: '4' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Percentage' }));
    fireEvent.change(screen.getByLabelText('Percentage remaining'), {
      target: { value: '25' },
    });
    expect(screen.getByText('Estimated: 1 g')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save quantity' }));
    await waitFor(() =>
      expect(onSetQuantity).toHaveBeenCalledWith(
        'ingredient-detail',
        'metric',
        'g',
        4,
        1
      )
    );

    fireEvent.click(screen.getByRole('button', { name: 'Update quantity' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Count' }));
    expect(screen.queryByLabelText('Unit')).toBeNull();
    fireEvent.change(screen.getByLabelText('Total quantity'), {
      target: { value: '12' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Amount' }));
    fireEvent.change(screen.getByLabelText('Quantity remaining'), {
      target: { value: '6' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Percentage' }));
    expect(screen.getByLabelText('Percentage remaining')).toHaveProperty(
      'value',
      '50'
    );
    expect(screen.getByText('Estimated: 6 units')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save quantity' }));
    await waitFor(() =>
      expect(onSetQuantity).toHaveBeenLastCalledWith(
        'ingredient-detail',
        'metric',
        'units',
        12,
        6
      )
    );
  });

  it('uses the category and provides an add-to-kitchen action for catalog ingredients', async () => {
    const onAddToKitchen = vi.fn(async () => undefined);
    render(
      <MemoryRouter>
        <IngredientDetailPage
          ingredient={{
            ...detailIngredient,
            inKitchen: false,
            present: false,
          }}
          locations={[]}
          onAddToKitchen={onAddToKitchen}
          onAddToShoppingList={async () => undefined}
          onSetQuantity={async () => undefined}
        />
      </MemoryRouter>
    );

    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(breadcrumb.textContent).toBe('IngredientsDairyButter');
    expect(screen.queryByRole('link', { name: 'Dairy' })).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Update quantity' })
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add to kitchen' }));
    await waitFor(() =>
      expect(onAddToKitchen).toHaveBeenCalledWith('ingredient-detail')
    );
  });

  it('shows a failed quantity save once, in the dialog', async () => {
    const onSetQuantity = vi.fn(async () => {
      throw new Error('The disk is full.');
    });
    render(
      <MemoryRouter>
        <IngredientDetailPage
          ingredient={detailIngredient}
          locations={[]}
          onAddToKitchen={async () => undefined}
          onAddToShoppingList={async () => undefined}
          onSetQuantity={onSetQuantity}
        />
      </MemoryRouter>
    );
    const dialogElement = document.querySelector('dialog') as HTMLDialogElement;
    dialogElement.showModal = vi.fn(() =>
      dialogElement.setAttribute('open', '')
    );
    dialogElement.close = vi.fn(() => dialogElement.removeAttribute('open'));

    fireEvent.click(screen.getByRole('button', { name: 'Update quantity' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save quantity' }));

    await waitFor(() => expect(onSetQuantity).toHaveBeenCalled());
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.map((alert) => alert.textContent)).toEqual([
      'Unable to update quantity.',
    ]);
    expect(dialogElement.contains(alerts[0])).toBe(true);
  });
});

/** Managed locations for the edit page tests. */
const editLocations: KitchenLocation[] = ['Fridge', 'Pantry'].map((name) => ({
  id: `location-${name.toLowerCase()}`,
  name,
  normalizedName: name.toLowerCase(),
  room: 'Kitchen',
  source: 'custom',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}));

/** Returns the text of each option in the Location dropdown. */
function locationOptions(): string[] {
  return Array.from(
    (screen.getByLabelText('Location') as HTMLSelectElement).options,
    (option) => option.textContent ?? ''
  );
}

describe('IngredientEditPage', () => {
  it('shows a location no managed location has, rather than the first one', () => {
    render(
      <MemoryRouter>
        <IngredientEditPage
          ingredient={{ ...detailIngredient, location: 'Garage shelf' }}
          locations={editLocations}
          onSave={async () => undefined}
        />
      </MemoryRouter>
    );

    expect(screen.getByLabelText('Location')).toHaveProperty(
      'value',
      'Garage shelf'
    );
    expect(locationOptions()).toEqual(['Garage shelf', 'Fridge', 'Pantry']);
  });

  it('chooses the managed location whose name differs only in case', () => {
    render(
      <MemoryRouter>
        <IngredientEditPage
          ingredient={{ ...detailIngredient, location: 'pantry' }}
          locations={editLocations}
          onSave={async () => undefined}
        />
      </MemoryRouter>
    );

    expect(screen.getByLabelText('Location')).toHaveProperty('value', 'Pantry');
    expect(locationOptions()).toEqual(['Fridge', 'Pantry']);
  });
});

describe('ToolEditPage', () => {
  it('shows a location no managed location has, rather than the first one', () => {
    const tool: CookingTool = {
      id: 'tool-pan',
      name: 'Pan',
      normalizedName: 'pan',
      category: 'Cookware',
      location: 'Garage shelf',
      imageUrl: null,
      capacityMeasurementSystem: null,
      capacityUnit: null,
      capacity: null,
      notes: '',
      owned: true,
      source: 'custom',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    render(
      <MemoryRouter>
        <ToolEditPage
          tool={tool}
          locations={editLocations}
          onSave={async () => undefined}
        />
      </MemoryRouter>
    );

    expect(screen.getByLabelText('Location')).toHaveProperty(
      'value',
      'Garage shelf'
    );
    expect(locationOptions()).toEqual(['Garage shelf', 'Fridge', 'Pantry']);
  });
});

describe('LeftoversPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows an error when deleting a leftover fails', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onDelete = vi.fn(async () => {
      throw new Error('The disk is full.');
    });
    render(
      <MemoryRouter>
        <LeftoversPage
          leftovers={[
            {
              id: 'leftover-soup',
              name: 'Vegetable soup',
              storage: 'fridge',
              imageUrl: null,
              quantity: 2,
              unit: 'servings',
              containerToolId: null,
              cookedOn: '2026-01-01',
              eatBy: '2026-01-04',
              defrostTimeMinutes: null,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          locations={[]}
          tools={[]}
          onSave={async () => undefined}
          onDelete={onDelete}
        />
      </MemoryRouter>
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Vegetable soup' })
    );

    await waitFor(() => expect(onDelete).toHaveBeenCalledWith('leftover-soup'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Unable to delete leftovers.'
    );
  });
});

describe('IngredientInventory', () => {
  it('links catalog ingredients in the add dialog to their detail pages', () => {
    render(
      <MemoryRouter>
        <IngredientInventory
          locations={[]}
          ingredients={[
            {
              ...detailIngredient,
              inKitchen: false,
              present: false,
            },
          ]}
          onAdd={async () => undefined}
          onAddFromCatalog={async () => undefined}
          onSetImage={async () => undefined}
          onSetQuantity={async () => undefined}
          onToggle={async () => undefined}
        />
      </MemoryRouter>
    );

    expect(
      screen
        .getByRole('link', { name: 'Butter', hidden: true })
        .getAttribute('href')
    ).toBe('/ingredients/ingredient-detail');
    const filters = screen.getByRole('button', { name: 'Filters' });
    expect(filters.getAttribute('aria-expanded')).toBe('false');
    const filterPanel = screen.getByRole('complementary', {
      name: 'Filter controls',
    });
    expect(
      filterPanel.contains(screen.getByLabelText('Search ingredients'))
    ).toBe(false);
    fireEvent.click(filters);
    expect(filters.getAttribute('aria-expanded')).toBe('true');
    expect(
      screen.getByLabelText('Group by').querySelector('option:checked')
        ?.textContent
    ).toBe('Group by: None');
    expect(
      screen.getByLabelText('Sort by').querySelector('option:checked')
        ?.textContent
    ).toBe('Sort by: Name');
    expect(
      screen.getByLabelText('Sort direction').querySelector('option:checked')
        ?.textContent
    ).toBe('Ascending');
    fireEvent.click(
      within(filterPanel).getByRole('button', { name: 'Close filters' })
    );
    expect(filters.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(filters);

    fireEvent.click(filters);
    const grouping = screen.getByLabelText('Group by');
    fireEvent.change(grouping, { target: { value: 'category' } });
    grouping.focus();
    fireEvent.keyDown(grouping, { key: 'Escape' });
    expect(filters.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(filters);
    fireEvent.click(filters);
    expect((screen.getByLabelText('Group by') as HTMLSelectElement).value).toBe(
      'category'
    );
  });

  it('renders inventory items', () => {
    render(
      <MemoryRouter>
        <IngredientInventory
          locations={[
            {
              id: 'location-pantry',
              name: 'Pantry',
              normalizedName: 'pantry',
              room: 'Kitchen',
              source: 'starter',
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          ingredients={[
            {
              id: 'ingredient-1',
              name: 'Flour',
              normalizedName: 'flour',
              category: 'Baking',
              location: 'Pantry',
              imageUrl: null,
              tags: [],
              measurementSystem: 'metric',
              quantityUnit: 'g',
              quantity: 1,
              remainingQuantity: 1,
              defrostTimeMinutes: null,
              notes: '',
              inKitchen: true,
              present: true,
              source: 'starter',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
            {
              ...detailIngredient,
              id: 'ingredient-2',
              name: 'Eggs',
              normalizedName: 'eggs',
              inKitchen: true,
              present: false,
            },
            {
              ...detailIngredient,
              id: 'ingredient-3',
              name: 'Milk',
              normalizedName: 'milk',
              inKitchen: false,
              present: false,
            },
          ]}
          onAdd={async () => undefined}
          onAddFromCatalog={async () => undefined}
          onSetImage={async () => undefined}
          onSetQuantity={async () => undefined}
          onToggle={async () => undefined}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Flour')).toBeTruthy();
    const eggsCard = screen
      .getByRole('link', { name: 'Eggs' })
      .closest('article');
    if (!eggsCard) {
      throw new Error('Expected Eggs to render in an ingredient card.');
    }
    expect(
      within(eggsCard).getByRole('button', {
        name: 'Set Eggs quantity, currently out of stock',
      })
    ).toBeTruthy();
    expect(within(eggsCard).queryByText('Out of stock')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Milk' })).toBeNull();
    expect(screen.getByText('1 of 2 in stock')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Pantry' }).getAttribute('href')
    ).toBe('/locations/location-pantry');
    expect(document.querySelector('dialog')?.hasAttribute('open')).toBe(false);
  });
});
