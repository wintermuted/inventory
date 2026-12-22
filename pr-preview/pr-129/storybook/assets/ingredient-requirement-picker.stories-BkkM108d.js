import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{i as t,t as n}from"./src-B5j4t-s5.js";import{t as r}from"./jsx-runtime-MKhVqBIO.js";import{i,n as a,r as o}from"./product-fixtures-DJEkGPsY.js";var s,c,l,u,d,f,p,m;function h(){return(h=e((()=>{n(),o(),s=r(),{useArgs:c}=__STORYBOOK_MODULE_PREVIEW_API__,{fn:l}=__STORYBOOK_MODULE_TEST__,u={title:`Components/Ingredient requirement picker`,component:t,args:{title:`Required ingredients`,items:a,selected:[],quantities:[],onToggle:l(),onAmountChange:l()},render:function(e){let[,n]=c();return(0,s.jsx)(t,{...e,onToggle:(t,r)=>{e.onToggle(t,r),n({selected:r?[...e.selected,t]:e.selected.filter(e=>e!==t),quantities:r?e.quantities.some(({ingredientId:e})=>e===t)?e.quantities:[...e.quantities,{ingredientId:t,quantity:1,unit:`item`,estimatedCost:0}]:e.quantities.filter(({ingredientId:e})=>e!==t)})},onAmountChange:(t,r,i)=>{e.onAmountChange(t,r,i),n({quantities:e.quantities.map(e=>e.ingredientId===t?{...e,[r]:r===`unit`?i:Number(i)}:e)})}})}},d={},f={args:{selected:i.requiredIngredientIds,quantities:i.ingredientQuantities}},p={args:{items:[]}},m=[`Unselected`,`Selected`,`Empty`],d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    selected: recipe.requiredIngredientIds,
    quantities: recipe.ingredientQuantities
  }
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    items: []
  }
}`,...p.parameters?.docs?.source}}}})))()}h();export{p as Empty,f as Selected,d as Unselected,m as __namedExportsOrder,u as default};