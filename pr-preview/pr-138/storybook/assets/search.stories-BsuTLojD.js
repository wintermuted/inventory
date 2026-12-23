import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{C as t,S as n,b as r,f as i,t as a,x as o}from"./src-Cz6WUP2l.js";import{t as s}from"./jsx-runtime-MKhVqBIO.js";import{a as c,c as l,o as u,r as d}from"./story-text-Bvcnjsbv.js";var f,p,m,h,g,_,v,y,b,x,S,C,w;function T(){return(T=e((()=>{a(),o(),t(),u(),f=s(),{useArgs:p}=__STORYBOOK_MODULE_PREVIEW_API__,{expect:m,fn:h,userEvent:g,within:_}=__STORYBOOK_MODULE_TEST__,v=[{id:`ingredient-chickpeas`,title:`Chickpeas`,type:`ingredient`,typeLabel:d(`recipes.tags.types.ingredient`),typeHeading:d(`ui.navigation.ingredients`),icon:r,detail:l(`Available in pantry`),to:`/ingredients/ingredient-chickpeas`},{id:`recipe-chickpea-salad`,title:`Chickpea salad`,type:`recipe`,typeLabel:d(`recipes.tags.types.recipe`),typeHeading:d(`ui.navigation.recipes`),icon:n,detail:d(`recipes.detail.readyToCook`),to:`/recipes/recipe-chickpea-salad`}],y={title:`Patterns/Search`,component:i,args:{items:v,value:``,formLabel:d(`ui.shell.searchInventory`),inputLabel:l(`Search ingredients and recipes`),onValueChange:h(),onSubmit:h()},render:function(e){let[,t]=p();return(0,f.jsx)(i,{...e,onValueChange:n=>{e.onValueChange(n),t({value:n})}})}},b={},x={args:{variant:`page`}},S={args:{value:`chick`},play:async({canvasElement:e})=>{let t=_(e);await g.click(t.getByRole(`combobox`)),await m(t.getByRole(`listbox`,{name:c(`ui.search.suggestions`)})).toBeVisible(),await m(t.getAllByRole(`option`)).toHaveLength(2)}},C={args:{value:`zzzzzz`},play:async({canvasElement:e})=>{let t=_(e);await g.click(t.getByRole(`combobox`)),await m(t.getByText(c(`ui.search.noMatches`))).toBeVisible()}},w=[`Compact`,`Page`,`Suggestions`,`NoMatches`],b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{}`,...b.parameters?.docs?.source}}},x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`{
  args: {
    variant: 'page'
  }
}`,...x.parameters?.docs?.source}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  args: {
    value: 'chick'
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('combobox'));
    await expect(canvas.getByRole('listbox', {
      name: currentText('ui.search.suggestions')
    })).toBeVisible();
    await expect(canvas.getAllByRole('option')).toHaveLength(2);
  }
}`,...S.parameters?.docs?.source}}},C.parameters={...C.parameters,docs:{...C.parameters?.docs,source:{originalSource:`{
  args: {
    value: 'zzzzzz'
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('combobox'));
    await expect(canvas.getByText(currentText('ui.search.noMatches'))).toBeVisible();
  }
}`,...C.parameters?.docs?.source}}}})))()}T();export{b as Compact,C as NoMatches,x as Page,S as Suggestions,w as __namedExportsOrder,y as default};