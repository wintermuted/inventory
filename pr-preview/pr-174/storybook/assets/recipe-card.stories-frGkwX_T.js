import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{it as t,ot as n}from"./src-CY51WNg2.js";import{c as r,t as i,u as a}from"./src-2bbuIUSL.js";import{t as o}from"./jsx-runtime-MKhVqBIO.js";import{c as s,i as c,n as l,o as u,t as d}from"./story-text-CyUQRLMY.js";var f,p,m,h,g,_,v,y,b,x,S,C,w,T;function E(){return(E=e((()=>{i(),n(),u(),f=o(),{expect:p,fn:m,userEvent:h,within:g}=__STORYBOOK_MODULE_TEST__,_=m().mockName(`Add recipe`),v={title:`Components/Recipe card`,component:a,decorators:[e=>(0,f.jsx)(`div`,{className:`catalog-card-story`,children:(0,f.jsx)(e,{})})],args:{recipe:{id:`recipe-chickpea-salad`,title:`Chickpea salad`,imageUrl:null,category:`Lunch`,servings:2,prepTimeMinutes:10,cookTimeMinutes:5},variant:`catalog`,metadataSuffix:s(` · $4.00 estimated · 2 required ingredients · 1 required tool`),children:(0,f.jsx)(r,{tags:[`Weeknight meals`,`Vegetarian`]}),actions:(0,f.jsx)(t,{className:`btn btn-sm btn-secondary-neutral`,to:`/recipes/recipe-chickpea-salad/edit`,children:(0,f.jsx)(d,{messageKey:`recipes.detail.editRecipe`})})},argTypes:{recipe:{control:`object`},variant:{control:`select`,options:[`catalog`,`discovery`,`book`]},headingLevel:{control:`select`,options:[2,3]},metadataSuffix:{control:`text`},className:{control:!1},children:{control:!1},actions:{control:!1}}},y={},b={args:{variant:`discovery`,metadataSuffix:void 0,children:void 0,actions:(0,f.jsx)(`button`,{className:`btn btn-sm btn-primary-neutral`,type:`button`,onClick:_,children:(0,f.jsx)(l,{english:`Add recipe`})})},play:async({canvasElement:e})=>{let t=g(e);await h.click(t.getByRole(`button`,{name:c(`Add recipe`)})),await p(_).toHaveBeenCalledOnce()}},x={args:{variant:`book`,to:`/recipes/recipe-chickpea-salad?book=book-weeknight`,metadataSuffix:void 0,children:(0,f.jsx)(`span`,{className:`wm-badge`,children:(0,f.jsx)(d,{messageKey:`recipes.common.page`,values:{page:24}})}),actions:void 0}},S={args:{...x.args,headingLevel:2}},C={args:{...b.args,actions:(0,f.jsx)(`button`,{className:`btn btn-sm btn-primary-neutral`,disabled:!0,type:`button`,children:(0,f.jsx)(d,{messageKey:`recipes.discovery.adding`})})}},w={args:{recipe:{...v.args.recipe,title:`Roasted chickpea and seasonal vegetable salad for the whole family`}}},T=[`Catalog`,`Discovery`,`Cookbook`,`Chapter`,`Adding`,`LongTitle`],y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{}`,...y.parameters?.docs?.source}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  args: {
    variant: 'discovery',
    metadataSuffix: undefined,
    children: undefined,
    actions: <button className="btn btn-sm btn-primary-neutral" type="button" onClick={addRecipe}>
        <SampleText english="Add recipe" />
      </button>
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', {
      name: currentSample('Add recipe')
    }));
    await expect(addRecipe).toHaveBeenCalledOnce();
  }
}`,...b.parameters?.docs?.source}}},x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`{
  args: {
    variant: 'book',
    to: '/recipes/recipe-chickpea-salad?book=book-weeknight',
    metadataSuffix: undefined,
    children: <span className="wm-badge">
        <CatalogText messageKey="recipes.common.page" values={{
        page: 24
      }} />
      </span>,
    actions: undefined
  }
}`,...x.parameters?.docs?.source}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  args: {
    ...Cookbook.args,
    headingLevel: 2
  }
}`,...S.parameters?.docs?.source}}},C.parameters={...C.parameters,docs:{...C.parameters?.docs,source:{originalSource:`{
  args: {
    ...Discovery.args,
    actions: <button className="btn btn-sm btn-primary-neutral" disabled type="button">
        <CatalogText messageKey="recipes.discovery.adding" />
      </button>
  }
}`,...C.parameters?.docs?.source}}},w.parameters={...w.parameters,docs:{...w.parameters?.docs,source:{originalSource:`{
  args: {
    recipe: {
      ...meta.args.recipe,
      title: 'Roasted chickpea and seasonal vegetable salad for the whole family'
    }
  }
}`,...w.parameters?.docs?.source}}}})))()}E();export{C as Adding,y as Catalog,S as Chapter,x as Cookbook,b as Discovery,w as LongTitle,T as __namedExportsOrder,v as default};