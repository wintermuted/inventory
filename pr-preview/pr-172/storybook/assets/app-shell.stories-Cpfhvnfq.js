import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{t}from"./react-DlPsW1c0.js";import{c as n,i as r,t as i}from"./src-CCJh1xnh.js";import{t as a}from"./jsx-runtime-MKhVqBIO.js";import{l as o,o as s}from"./story-text-CIk4LnmF.js";function c(){let{t:e}=o();return(0,u.jsx)(n,{title:e(`inventory.dashboard.title`),description:e(`inventory.dashboard.description`),navigationPath:`/kitchen`})}var l,u,d,f,p,m,h,g,_;function v(){return(v=e((()=>{i(),l=t(),s(),u=a(),{useGlobals:d}=__STORYBOOK_MODULE_PREVIEW_API__,{fn:f}=__STORYBOOK_MODULE_TEST__,p={title:`Product/App shell`,component:r,argTypes:{theme:{control:!1},flavor:{control:!1}},parameters:{layout:`fullscreen`,docs:{description:{component:`Product navigation, counts, mobile menus, and theme controls. Routes are in memory; this example does not boot the PWA or load user inventory.`}}},args:{theme:`light`,flavor:`neutral`,leftoverCount:2,readyRecipeCount:3,onToggleTheme:f(),onFlavorChange:f(),children:(0,u.jsx)(c,{})},render:function(e,t){let[n,i]=d(),a=(0,l.useRef)(null);(0,l.useEffect)(()=>{a.current!==t.id&&(a.current=t.id,t.parameters.initializeTheme&&i({theme:e.theme,flavor:e.flavor}))},[t.id,t.parameters.initializeTheme,e.theme,e.flavor,i]);let o=n.theme===`dark`?`dark`:`light`,s=[`herb`,`citrus`,`tomato`,`oat`].includes(n.flavor)?n.flavor:`neutral`;return(0,u.jsx)(r,{...e,theme:o,flavor:s,onToggleTheme:()=>{e.onToggleTheme(),i({theme:o===`light`?`dark`:`light`})},onFlavorChange:t=>{e.onFlavorChange(t),i({flavor:t})}})}},m={},h={args:{leftoverCount:0,readyRecipeCount:0}},g={args:{theme:`dark`,flavor:`herb`},parameters:{initializeTheme:!0}},_=[`Default`,`EmptyKitchen`,`DarkHerb`],m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    leftoverCount: 0,
    readyRecipeCount: 0
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    theme: 'dark',
    flavor: 'herb'
  },
  parameters: {
    initializeTheme: true
  }
}`,...g.parameters?.docs?.source}}}})))()}v();export{g as DarkHerb,m as Default,h as EmptyKitchen,_ as __namedExportsOrder,p as default};