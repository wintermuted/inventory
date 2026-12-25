import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{f as t,t as n}from"./src-J54EfhUv.js";import{t as r}from"./jsx-runtime-MKhVqBIO.js";import{a as i,o as a}from"./story-text-Dmeu02dB.js";import{a as o,i as s,n as c,o as l,r as u,t as d}from"./product-fixtures-DJEkGPsY.js";var f,p,m,h,g,_,v,y,b,x,S,C;function w(){return(w=e((()=>{n(),u(),a(),f=r(),{expect:p,fn:m,userEvent:h,within:g}=__STORYBOOK_MODULE_TEST__,_=m().mockName(`Edit ingredient purchase quantity`),v={title:`Components/Shopping list contents`,component:t,args:{entries:[o],ingredients:c,recipes:[s],onEditIngredientQuantity:_},decorators:[e=>(0,f.jsx)(`div`,{className:`catalog-form-story`,children:(0,f.jsx)(e,{})})]},y={},b={args:{recipes:[s,l],entries:[o,{...o,id:`meal-toast`,itemId:l.id,date:`2026-12-02`}]}},x={args:{entries:[d]},play:async({canvasElement:e})=>{let t=g(e),[,n]=i(`recipes.mealPlan.setPurchaseQuantity`,{quantity:`\0`,name:`Chickpeas`}).split(`\0`);await h.click(t.getByRole(`button`,{name:e=>e.endsWith(n)})),await p(_).toHaveBeenCalledWith(d,`Chickpeas`)}},S={args:{entries:[]}},C=[`MissingSupplies`,`SharedIngredients`,`AddedIngredient`,`Empty`],y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{}`,...y.parameters?.docs?.source}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  args: {
    recipes: [recipe, secondRecipe],
    entries: [recipeEntry, {
      ...recipeEntry,
      id: 'meal-toast',
      itemId: secondRecipe.id,
      date: '2026-12-02'
    }]
  }
}`,...b.parameters?.docs?.source}}},x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`{
  args: {
    entries: [ingredientEntry]
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    // The label starts with the current quantity, so match what follows it.
    const [, labelEnd] = currentText('recipes.mealPlan.setPurchaseQuantity', {
      quantity: '\\u0000',
      name: 'Chickpeas'
    }).split('\\u0000');
    await userEvent.click(canvas.getByRole('button', {
      name: name => name.endsWith(labelEnd)
    }));
    await expect(editQuantity).toHaveBeenCalledWith(ingredientEntry, 'Chickpeas');
  }
}`,...x.parameters?.docs?.source}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  args: {
    entries: []
  }
}`,...S.parameters?.docs?.source}}}})))()}w();export{x as AddedIngredient,S as Empty,y as MissingSupplies,b as SharedIngredients,C as __namedExportsOrder,v as default};