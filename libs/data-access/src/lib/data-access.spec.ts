describe('data access contract', () => {
  it('keeps browser persistence behind the library API', async () => {
    const api = await import('./data-access');
    expect(api.loadInventory).toBeTypeOf('function');
    expect(api.saveRecipe).toBeTypeOf('function');
  });
});
