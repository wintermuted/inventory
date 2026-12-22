import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{o as t,t as n}from"./src-GDpMASN9.js";import{o as r,t as i}from"./src-3sF5wws-.js";import{t as a}from"./jsx-runtime-MKhVqBIO.js";var o,s,c,l,u,d,f,p,m,h,g,_;function v(){return(v=e((()=>{i(),n(),o=a(),{useArgs:s}=__STORYBOOK_MODULE_PREVIEW_API__,{expect:c,fn:l,userEvent:u,within:d}=__STORYBOOK_MODULE_TEST__,f={title:`Components/Quantity fields`,component:t,args:{idPrefix:`catalog-quantity`,measurementSystem:`metric`,quantityUnit:`g`,quantity:`1000`,remainingQuantity:`375`,onMeasurementSystemChange:l(),onQuantityUnitChange:l(),onQuantityChange:l(),onRemainingQuantityChange:l()},argTypes:{idPrefix:{control:!1},measurementSystem:{control:!1},quantityUnit:{control:!1},quantity:{control:`text`},remainingQuantity:{control:`text`}},render:function(e){let[,n]=s();return(0,o.jsx)(t,{...e,onMeasurementSystemChange:t=>{e.onMeasurementSystemChange(t),n({measurementSystem:t,quantityUnit:r[t][0]})},onQuantityUnitChange:t=>{e.onQuantityUnitChange(t),n({quantityUnit:t})},onQuantityChange:t=>{e.onQuantityChange(t),n({quantity:t})},onRemainingQuantityChange:t=>{e.onRemainingQuantityChange(t),n({remainingQuantity:t})}})}},p={},m={args:{measurementSystem:`imperial`,quantityUnit:`oz`,quantity:`16`,remainingQuantity:`8`}},h={args:{quantityUnit:`units`,quantity:`8`,remainingQuantity:`3`}},g={play:async({canvasElement:e})=>{let t=d(e);await u.click(t.getByRole(`radio`,{name:`Percentage`})),await c(t.getByRole(`slider`)).toHaveValue(`37.5`),await c(t.getByText(`Estimated: 375 g`)).toBeVisible()}},_=[`Metric`,`Imperial`,`Count`,`Percentage`],p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    measurementSystem: 'imperial',
    quantityUnit: 'oz',
    quantity: '16',
    remainingQuantity: '8'
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    quantityUnit: 'units',
    quantity: '8',
    remainingQuantity: '3'
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('radio', {
      name: 'Percentage'
    }));
    await expect(canvas.getByRole('slider')).toHaveValue('37.5');
    await expect(canvas.getByText('Estimated: 375 g')).toBeVisible();
  }
}`,...g.parameters?.docs?.source}}}})))()}v();export{h as Count,m as Imperial,p as Metric,g as Percentage,_ as __namedExportsOrder,f as default};