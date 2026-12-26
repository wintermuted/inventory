import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{i as t,t as n}from"./src-n_Ecnfid.js";import{i as r,o as i}from"./domain-C6IFT4jS.js";import{t as a}from"./jsx-runtime-MKhVqBIO.js";import{l as o,o as s,r as c}from"./story-text-M61cVx6u.js";var l,u,d,f,p,m,h,g;function _(){return(_=e((()=>{r(),n(),s(),l=a(),{useArgs:u}=__STORYBOOK_MODULE_PREVIEW_API__,{fn:d}=__STORYBOOK_MODULE_TEST__,f={title:`Components/Category tabs`,component:t,args:{id:`catalog-category`,label:c(`inventory.details.location.ingredientCategories`),categories:[{name:`Pantry`,count:2},{name:`Produce`,count:1}],selected:`all`,totalCount:3,onSelect:d()},argTypes:{id:{control:!1},selected:{control:!1}},render:function(e){let[,n]=u(),{sample:r}=o();return(0,l.jsxs)(l.Fragment,{children:[(0,l.jsx)(t,{...e,onSelect:t=>{e.onSelect(t),n({selected:t})}}),(0,l.jsx)(`div`,{id:`${e.id}-panel`,role:`tabpanel`,"aria-labelledby":`${e.id}-${i(e.selected).replace(/\s+/g,`-`)}`,children:e.selected===`all`?r(`Showing all items`):(0,l.jsxs)(l.Fragment,{children:[r(`Showing`),` `,(0,l.jsx)(`span`,{translate:`no`,children:e.selected})]})})]})}},p={},m={args:{categories:[],totalCount:0}},h={args:{categories:[{name:`Pantry staples`,count:8},{name:`Baking and desserts`,count:4},{name:`Fresh ingredients`,count:6},{name:`Seasonings and spices`,count:2}],totalCount:20}},g=[`Default`,`Empty`,`ManyCategories`],p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    categories: [],
    totalCount: 0
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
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
}`,...h.parameters?.docs?.source}}}})))()}_();export{p as Default,m as Empty,h as ManyCategories,g as __namedExportsOrder,f as default};