import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{t}from"./react-DlPsW1c0.js";import{c as n,i as r,t as i}from"./src-D1BXcQys.js";import{t as a}from"./jsx-runtime-MKhVqBIO.js";var o,s,c,l,u,d,f,p,m;function h(){return(h=e((()=>{i(),o=t(),s=a(),{useGlobals:c}=__STORYBOOK_MODULE_PREVIEW_API__,{fn:l}=__STORYBOOK_MODULE_TEST__,u={title:`Product/App shell`,component:r,argTypes:{theme:{control:!1},flavor:{control:!1}},parameters:{layout:`fullscreen`,docs:{description:{component:`Product navigation, counts, mobile menus, and theme controls. Routes are in memory; this example does not boot the PWA or load user inventory.`}}},args:{theme:`light`,flavor:`neutral`,leftoverCount:2,readyRecipeCount:3,onToggleTheme:l(),onFlavorChange:l(),children:(0,s.jsx)(n,{title:`My Kitchen`,description:`Manage ingredients, tools, and leftovers.`,navigationPath:`/kitchen`})},render:function(e,t){let[n,i]=c(),a=(0,o.useRef)(null);(0,o.useEffect)(()=>{a.current!==t.id&&(a.current=t.id,t.parameters.initializeTheme&&i({theme:e.theme,flavor:e.flavor}))},[t.id,t.parameters.initializeTheme,e.theme,e.flavor,i]);let l=n.theme===`dark`?`dark`:`light`,u=[`herb`,`citrus`,`tomato`,`oat`].includes(n.flavor)?n.flavor:`neutral`;return(0,s.jsx)(r,{...e,theme:l,flavor:u,onToggleTheme:()=>{e.onToggleTheme(),i({theme:l===`light`?`dark`:`light`})},onFlavorChange:t=>{e.onFlavorChange(t),i({flavor:t})}})}},d={},f={args:{leftoverCount:0,readyRecipeCount:0}},p={args:{theme:`dark`,flavor:`herb`},parameters:{initializeTheme:!0}},m=[`Default`,`EmptyKitchen`,`DarkHerb`],d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    leftoverCount: 0,
    readyRecipeCount: 0
  }
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    theme: 'dark',
    flavor: 'herb'
  },
  parameters: {
    initializeTheme: true
  }
}`,...p.parameters?.docs?.source}}}})))()}h();export{p as DarkHerb,d as Default,f as EmptyKitchen,m as __namedExportsOrder,u as default};