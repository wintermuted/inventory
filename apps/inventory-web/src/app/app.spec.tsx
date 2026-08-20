import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import App from './app';

vi.mock('@inventory/data-access', () => ({
  loadInventory: async () => ({ ingredients: [], tools: [], recipes: [] }),
  addIngredient: vi.fn(),
  addTool: vi.fn(),
  deleteRecipe: vi.fn(),
  resetInventory: vi.fn(),
  saveRecipe: vi.fn(),
  setIngredientPresent: vi.fn(),
  setToolOwned: vi.fn(),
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
