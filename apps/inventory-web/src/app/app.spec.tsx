import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import App from './app';

vi.mock('@inventory/data-access', () => ({
  loadInventory: async () => ({
    ingredients: [],
    tools: [],
    recipes: [],
    leftovers: [],
    locations: [],
  }),
  addIngredient: vi.fn(),
  addTool: vi.fn(),
  deleteRecipe: vi.fn(),
  saveLeftover: vi.fn(),
  saveLocation: vi.fn(),
  deleteLeftover: vi.fn(),
  deleteLocation: vi.fn(),
  resetInventory: vi.fn(),
  saveRecipe: vi.fn(),
  setIngredientPresent: vi.fn(),
  setIngredientImage: vi.fn(),
  setIngredientQuantity: vi.fn(),
  setToolCapacity: vi.fn(),
  setToolImage: vi.fn(),
  setToolOwned: vi.fn(),
  updateIngredient: vi.fn(),
  updateTool: vi.fn(),
}));

describe('App', () => {
  it('renders the discovery experience', async () => {
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>
    );

    expect(await screen.findByText('What can I cook?')).toBeTruthy();
  });
});
