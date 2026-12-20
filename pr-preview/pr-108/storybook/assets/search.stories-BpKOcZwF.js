import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{n as t}from"./iframe-CjsHulo1.js";import{b as n,t as r,u as i,v as a,x as o,y as s}from"./src-DegTI40x.js";var c,l,u,d,f,p,m,h,g,_,v,y;function b(){return(b=e((()=>{r(),s(),o(),c=t(),{useArgs:l}=__STORYBOOK_MODULE_PREVIEW_API__,{expect:u,fn:d,userEvent:f,within:p}=__STORYBOOK_MODULE_TEST__,m={title:`Patterns/Search`,component:i,args:{items:[{id:`ingredient-chickpeas`,title:`Chickpeas`,type:`Ingredient`,icon:a,detail:`Available in pantry`,to:`/ingredients/ingredient-chickpeas`},{id:`recipe-chickpea-salad`,title:`Chickpea salad`,type:`Recipe`,icon:n,detail:`Ready to cook`,to:`/recipes/recipe-chickpea-salad`}],value:``,formLabel:`Search inventory`,inputLabel:`Search ingredients and recipes`,onValueChange:d(),onSubmit:d()},render:function(e){let[,t]=l();return(0,c.jsx)(i,{...e,onValueChange:n=>{e.onValueChange(n),t({value:n})}})}},h={},g={args:{variant:`page`}},_={args:{value:`chick`},play:async({canvasElement:e})=>{let t=p(e);await f.click(t.getByRole(`combobox`)),await u(t.getByRole(`listbox`,{name:`Search suggestions`})).toBeVisible(),await u(t.getAllByRole(`option`)).toHaveLength(2)}},v={args:{value:`zzzzzz`},play:async({canvasElement:e})=>{let t=p(e);await f.click(t.getByRole(`combobox`)),await u(t.getByText(`No matching items`)).toBeVisible()}},y=[`Compact`,`Page`,`Suggestions`,`NoMatches`],h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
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