import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{o as t,t as n}from"./src-D6PHG-JK.js";import{i as r,o as i}from"./domain-j53Z_9fz.js";import{t as a}from"./jsx-runtime-MKhVqBIO.js";import{a as o,o as s}from"./story-text-BRcjgCWU.js";var c,l,u,d,f,p,m,h,g,_,v,y;function b(){return(b=e((()=>{r(),n(),s(),c=a(),{useArgs:l}=__STORYBOOK_MODULE_PREVIEW_API__,{expect:u,fn:d,userEvent:f,within:p}=__STORYBOOK_MODULE_TEST__,m={title:`Components/Quantity fields`,component:t,args:{idPrefix:`catalog-quantity`,measurementSystem:`metric`,quantityUnit:`g`,quantity:`1000`,remainingQuantity:`375`,onMeasurementSystemChange:d(),onQuantityUnitChange:d(),onQuantityChange:d(),onRemainingQuantityChange:d()},argTypes:{idPrefix:{control:!1},measurementSystem:{control:!1},quantityUnit:{control:!1},quantity:{control:`text`},remainingQuantity:{control:`text`}},render:function(e){let[,n]=l();return(0,c.jsx)(t,{...e,onMeasurementSystemChange:t=>{e.onMeasurementSystemChange(t),n({measurementSystem:t,quantityUnit:i[t][0]})},onQuantityUnitChange:t=>{e.onQuantityUnitChange(t),n({quantityUnit:t})},onQuantityChange:t=>{e.onQuantityChange(t),n({quantity:t})},onRemainingQuantityChange:t=>{e.onRemainingQuantityChange(t),n({remainingQuantity:t})}})}},h={},g={args:{measurementSystem:`imperial`,quantityUnit:`oz`,quantity:`16`,remainingQuantity:`8`}},_={args:{quantityUnit:`units`,quantity:`8`,remainingQuantity:`3`}},v={play:async({canvasElement:e})=>{let t=p(e);await f.click(t.getByRole(`radio`,{name:o(`inventory.quantity.percentage`)})),await u(t.getByRole(`slider`)).toHaveValue(`37.5`),await u(t.getByText(o(`inventory.quantity.estimated`,{quantity:375,unit:o(`inventory.units.gram`)}))).toBeVisible()}},y=[`Metric`,`Imperial`,`Count`,`Percentage`],h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    measurementSystem: 'imperial',
    quantityUnit: 'oz',
    quantity: '16',
    remainingQuantity: '8'
  }
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    quantityUnit: 'units',
    quantity: '8',
    remainingQuantity: '3'
  }
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('radio', {
      name: currentText('inventory.quantity.percentage')
    }));
    await expect(canvas.getByRole('slider')).toHaveValue('37.5');
    await expect(canvas.getByText(currentText('inventory.quantity.estimated', {
      quantity: 375,
      unit: currentText('inventory.units.gram')
    }))).toBeVisible();
  }
}`,...v.parameters?.docs?.source}}}})))()}b();export{_ as Count,g as Imperial,h as Metric,v as Percentage,y as __namedExportsOrder,m as default};