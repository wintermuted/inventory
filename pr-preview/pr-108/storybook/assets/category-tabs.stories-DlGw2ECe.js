import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{n as t}from"./iframe-CjsHulo1.js";import{n,t as r}from"./src-B7AjBjvd.js";import{i,o as a}from"./domain-C6MRVn7Y.js";var o,s,c,l,u,d,f,p;function m(){return(m=e((()=>{i(),r(),o=t(),{useArgs:s}=__STORYBOOK_MODULE_PREVIEW_API__,{fn:c}=__STORYBOOK_MODULE_TEST__,l={title:`Components/Category tabs`,component:n,args:{id:`catalog-category`,label:`Ingredient categories`,categories:[{name:`Pantry`,count:2},{name:`Produce`,count:1}],selected:`all`,totalCount:3,onSelect:c()},argTypes:{id:{control:!1},selected:{control:!1}},render:function(e){let[,t]=s();return(0,o.jsxs)(o.Fragment,{children:[(0,o.jsx)(n,{...e,onSelect:n=>{e.onSelect(n),t({selected:n})}}),(0,o.jsxs)(`div`,{id:`${e.id}-panel`,role:`tabpanel`,"aria-labelledby":`${e.id}-${a(e.selected).replace(/\s+/g,`-`)}`,children:[`Showing `,e.selected===`all`?`all items`:e.selected]})]})}},u={},d={args:{categories:[],totalCount:0}},f={args:{categories:[{name:`Pantry staples`,count:8},{name:`Baking and desserts`,count:4},{name:`Fresh ingredients`,count:6},{name:`Seasonings and spices`,count:2}],totalCount:20}},p=[`Default`,`Empty`,`ManyCategories`],u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    categories: [],
    totalCount: 0
  }
}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    categories: [{
      name: 'Pantry staples',
      count: 8
    }, {
      name: 'Baking and desserts',
      count: 4
    }, {
      name: 'Fresh ingredients',
      count: 6
    }, {
      name: 'Seasonings and spices',
      count: 2
    }],
    totalCount: 20
  }
}`,...f.parameters?.docs?.source}}}})))()}m();export{u as Default,d as Empty,f as ManyCategories,p as __namedExportsOrder,l as default};