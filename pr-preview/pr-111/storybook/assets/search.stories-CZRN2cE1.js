import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{C as t,S as n,b as r,f as i,t as a,x as o}from"./src-Dc7pU31K.js";import{t as s}from"./jsx-runtime-MKhVqBIO.js";var c,l,u,d,f,p,m,h,g,_,v,y;function b(){return(b=e((()=>{a(),o(),t(),c=s(),{useArgs:l}=__STORYBOOK_MODULE_PREVIEW_API__,{expect:u,fn:d,userEvent:f,within:p}=__STORYBOOK_MODULE_TEST__,m={title:`Patterns/Search`,component:i,args:{items:[{id:`ingredient-chickpeas`,title:`Chickpeas`,type:`ingredient`,typeLabel:`Ingredient`,typeHeading:`Ingredients`,icon:r,detail:`Available in pantry`,to:`/ingredients/ingredient-chickpeas`},{id:`recipe-chickpea-salad`,title:`Chickpea salad`,type:`recipe`,typeLabel:`Recipe`,typeHeading:`Recipes`,icon:n,detail:`Ready to cook`,to:`/recipes/recipe-chickpea-salad`}],value:``,formLabel:`Search inventory`,inputLabel:`Search ingredients and recipes`,onValueChange:d(),onSubmit:d()},render:function(e){let[,t]=l();return(0,c.jsx)(i,{...e,onValueChange:n=>{e.onValueChange(n),t({value:n})}})}},h={},g={args:{variant:`page`}},_={args:{value:`chick`},play:async({canvasElement:e})=>{let t=p(e);await f.click(t.getByRole(`combobox`)),await u(t.getByRole(`listbox`,{name:`Search suggestions`})).toBeVisible(),await u(t.getAllByRole(`option`)).toHaveLength(2)}},v={args:{value:`zzzzzz`},play:async({canvasElement:e})=>{let t=p(e);await f.click(t.getByRole(`combobox`)),await u(t.getByText(`No matching items`)).toBeVisible()}},y=[`Compact`,`Page`,`Suggestions`,`NoMatches`],h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    variant: 'page'
  }
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    value: 'chick'
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('combobox'));
    await expect(canvas.getByRole('listbox', {
      name: 'Search suggestions'
    })).toBeVisible();
    await expect(canvas.getAllByRole('option')).toHaveLength(2);
  }
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    value: 'zzzzzz'
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('combobox'));
    await expect(canvas.getByText('No matching items')).toBeVisible();
  }
}`,...v.parameters?.docs?.source}}}})))()}b();export{h as Compact,v as NoMatches,g as Page,_ as Suggestions,y as __namedExportsOrder,m as default};