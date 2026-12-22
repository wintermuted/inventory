import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{Q as t,et as n}from"./src-D1BXcQys.js";import{c as r,t as i,u as a}from"./src-B5j4t-s5.js";import{t as o}from"./jsx-runtime-MKhVqBIO.js";var s,c,l,u,d,f,p,m,h,g,_,v,y,b;function x(){return(x=e((()=>{i(),n(),s=o(),{expect:c,fn:l,userEvent:u,within:d}=__STORYBOOK_MODULE_TEST__,f=l().mockName(`Add recipe`),p={title:`Components/Recipe card`,component:a,decorators:[e=>(0,s.jsx)(`div`,{className:`catalog-card-story`,children:(0,s.jsx)(e,{})})],args:{recipe:{id:`recipe-chickpea-salad`,title:`Chickpea salad`,imageUrl:null,category:`Lunch`,servings:2,prepTimeMinutes:10,cookTimeMinutes:5},variant:`catalog`,metadataSuffix:` · $4.00 estimated · 2 required ingredients · 1 required tool`,children:(0,s.jsx)(r,{tags:[`Weeknight meals`,`Vegetarian`]}),actions:(0,s.jsx)(t,{className:`btn btn-sm btn-secondary-neutral`,to:`/recipes/recipe-chickpea-salad/edit`,children:`Edit recipe`})},argTypes:{recipe:{control:`object`},variant:{control:`select`,options:[`catalog`,`discovery`,`book`]},headingLevel:{control:`select`,options:[2,3]},metadataSuffix:{control:`text`},className:{control:!1},children:{control:!1},actions:{control:!1}}},m={},h={args:{variant:`discovery`,metadataSuffix:void 0,children:void 0,actions:(0,s.jsx)(`button`,{className:`btn btn-sm btn-primary-neutral`,type:`button`,onClick:f,children:`Add recipe`})},play:async({canvasElement:e})=>{let t=d(e);await u.click(t.getByRole(`button`,{name:`Add recipe`})),await c(f).toHaveBeenCalledOnce()}},g={args:{variant:`book`,to:`/recipes/recipe-chickpea-salad?book=book-weeknight`,metadataSuffix:void 0,children:(0,s.jsx)(`span`,{className:`wm-badge`,children:`Page 24`}),actions:void 0}},_={args:{...g.args,headingLevel:2}},v={args:{...h.args,actions:(0,s.jsx)(`button`,{className:`btn btn-sm btn-primary-neutral`,disabled:!0,type:`button`,children:`Adding...`})}},y={args:{recipe:{...p.args.recipe,title:`Roasted chickpea and seasonal vegetable salad for the whole family`}}},b=[`Catalog`,`Discovery`,`Cookbook`,`Chapter`,`Adding`,`LongTitle`],m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    variant: 'discovery',
    metadataSuffix: undefined,
    children: undefined,
    actions: <button className="btn btn-sm btn-primary-neutral" type="button" onClick={addRecipe}>
        Add recipe
      </button>
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', {
      name: 'Add recipe'
    }));
    await expect(addRecipe).toHaveBeenCalledOnce();
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    variant: 'book',
    to: '/recipes/recipe-chickpea-salad?book=book-weeknight',
    metadataSuffix: undefined,
    children: <span className="wm-badge">Page 24</span>,
    actions: undefined
  }
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    ...Cookbook.args,
    headingLevel: 2
  }
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    ...Discovery.args,
    actions: <button className="btn btn-sm btn-primary-neutral" disabled type="button">
        Adding...
      </button>
  }
}`,...v.parameters?.docs?.source}}},y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  args: {
    recipe: {
      ...meta.args.recipe,
      title: 'Roasted chickpea and seasonal vegetable salad for the whole family'
    }
  }
}`,...y.parameters?.docs?.source}}}})))()}x();export{v as Adding,m as Catalog,_ as Chapter,g as Cookbook,h as Discovery,y as LongTitle,b as __namedExportsOrder,p as default};