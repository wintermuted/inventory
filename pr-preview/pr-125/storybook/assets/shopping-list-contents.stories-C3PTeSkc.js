import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{f as t,t as n}from"./src-CR9lnH0I.js";import{t as r}from"./jsx-runtime-MKhVqBIO.js";import{a as i,i as a,n as o,o as s,r as c,t as l}from"./product-fixtures-DJEkGPsY.js";var u,d,f,p,m,h,g,_,v,y,b,x;function S(){return(S=e((()=>{n(),c(),u=r(),{expect:d,fn:f,userEvent:p,within:m}=__STORYBOOK_MODULE_TEST__,h=f().mockName(`Edit ingredient purchase quantity`),g={title:`Components/Shopping list contents`,component:t,args:{entries:[i],ingredients:o,recipes:[a],onEditIngredientQuantity:h},decorators:[e=>(0,u.jsx)(`div`,{className:`catalog-form-story`,children:(0,u.jsx)(e,{})})]},_={},v={args:{recipes:[a,s],entries:[i,{...i,id:`meal-toast`,itemId:s.id,date:`2026-12-02`}]}},y={args:{entries:[l]},play:async({canvasElement:e})=>{let t=m(e);await p.click(t.getByRole(`button`,{name:/set purchase quantity for Chickpeas$/})),await d(h).toHaveBeenCalledWith(l,`Chickpeas`)}},b={args:{entries:[]}},x=[`MissingSupplies`,`SharedIngredients`,`AddedIngredient`,`Empty`],_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    recipes: [recipe, secondRecipe],
    entries: [recipeEntry, {
      ...recipeEntry,
      id: 'meal-toast',
      itemId: secondRecipe.id,
      date: '2026-12-02'
    }]
  }
}`,...v.parameters?.docs?.source}}},y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  args: {
    entries: [ingredientEntry]
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', {
      name: /set purchase quantity for Chickpeas$/
    }));
    await expect(editQuantity).toHaveBeenCalledWith(ingredientEntry, 'Chickpeas');
  }
}`,...y.parameters?.docs?.source}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  args: {
    entries: []
  }
}`,...b.parameters?.docs?.source}}}})))()}S();export{y as AddedIngredient,b as Empty,_ as MissingSupplies,v as SharedIngredients,x as __namedExportsOrder,g as default};