describe('data access contract', () => {
  it('keeps browser persistence behind the library API', async () => {
    const api = await import('./data-access.js');
    expect(api.loadInventory).toBeTypeOf('function');
    expect(api.saveRecipe).toBeTypeOf('function');
    expect(api.saveLeftover).toBeTypeOf('function');
    expect(api.deleteLeftover).toBeTypeOf('function');
    expect(api.saveLocation).toBeTypeOf('function');
    expect(api.deleteLocation).toBeTypeOf('function');
    expect(api.addMealPlanEntry).toBeTypeOf('function');
    expect(api.deleteMealPlanEntry).toBeTypeOf('function');
    expect(api.addMealPlanCandidate).toBeTypeOf('function');
    expect(api.deleteMealPlanCandidate).toBeTypeOf('function');
    expect(api.moveMealPlanEntryToCandidates).toBeTypeOf('function');
    expect(api.resetLeftoverMealPlanAllocations).toBeTypeOf('function');
    expect(api.scheduleMealPlanCandidate).toBeTypeOf('function');
    expect(api.setIngredientImage).toBeTypeOf('function');
    expect(api.setToolImage).toBeTypeOf('function');
    expect(api.updateIngredient).toBeTypeOf('function');
    expect(api.updateTool).toBeTypeOf('function');
  });
});
