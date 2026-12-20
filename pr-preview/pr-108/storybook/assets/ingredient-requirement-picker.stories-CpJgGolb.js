import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{n as t}from"./iframe-CjsHulo1.js";import{n,t as r}from"./src-DEbVyKxo.js";import{i,n as a,r as o}from"./product-fixtures-DJEkGPsY.js";var s,c,l,u,d,f,p,m;function h(){return(h=e((()=>{r(),o(),s=t(),{useArgs:c}=__STORYBOOK_MODULE_PREVIEW_API__,{fn:l}=__STORYBOOK_MODULE_TEST__,u={title:`Components/Ingredient requirement picker`,component:n,args:{title:`Required ingredients`,items:a,selected:[],quantities:[],onToggle:l(),onAmountChange:l()},render:function(e){let[,t]=c();return(0,s.jsx)(n,{...e,onToggle:(n,r)=>{e.onToggle(n,r),t({selected:r?[...e.selected,n]:e.selected.filter(e=>e!==n),quantities:r?e.quantities.some(({ingredientId:e})=>e===n)?e.quantities:[...e.quantities,{ingredientId:n,quantity:1,unit:`item`,estimatedCost:0}]:e.quantities.filter(({ingredientId:e})=>e!==n)})},onAmountChange:(n,r,i)=>{e.onAmountChange(n,r,i),t({quantities:e.quantities.map(e=>e.ingredientId===n?{...e,[r]:r===`unit`?i:Number(i)}:e)})}})}},d={},f={args:{selected:i.requiredIngredientIds,quantities:i.ingredientQuantities}},p={args:{items:[]}},m=[`Unselected`,`Selected`,`Empty`],d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    selected: recipe.requiredIngredientIds,
    quantities: recipe.ingredientQuantities
  }
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    items: []
  }
}`,...p.parameters?.docs?.source}}}})))()}h();export{p as Empty,f as Selected,d as Unselected,m as __namedExportsOrder,u as default};