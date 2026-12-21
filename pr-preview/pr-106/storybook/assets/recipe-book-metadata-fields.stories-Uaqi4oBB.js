import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{t}from"./react-DlPsW1c0.js";import{n}from"./iframe-Dtu4c456.js";import{r,t as i}from"./src-BgzJ-9sN.js";var a,o,s,c,l,u,d,f;function p(){return(p=e((()=>{i(),a=t(),o=n(),{fn:s}=__STORYBOOK_MODULE_TEST__,c={title:`Components/Recipe book metadata fields`,component:r,decorators:[e=>(0,o.jsx)(`div`,{className:`catalog-form-story`,children:(0,o.jsx)(e,{})})],args:{draft:{title:`Weeknight favorites`,description:``,coverImageUrl:null,category:`Weeknight meals`,tags:[`Family`,`Quick`],chapters:[],publication:null},onChange:s()},argTypes:{draft:{description:`Initial draft. Form edits stay in memory; changing this control resets the draft.`}},render:function(e){let[t,n]=(0,a.useState)(e.draft);return(0,a.useEffect)(()=>n(e.draft),[e.draft]),(0,o.jsx)(r,{...e,draft:t,onChange:t=>{n(t),e.onChange(t)}})}},l={},u={args:{draft:{...c.args.draft,publication:{author:`Alex Cook`,publisher:`Kitchen Press`,year:2025}}}},d={args:{draft:{...c.args.draft,tags:[`Quick weekday dinners`,`Plant-based pantry staples`,`Family favorites`]}}},f=[`Personal`,`Published`,`LongTags`],l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    draft: {
      ...meta.args.draft,
      publication: {
        author: 'Alex Cook',
        publisher: 'Kitchen Press',
        year: 2025
      }
    }
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    draft: {
      ...meta.args.draft,
      tags: ['Quick weekday dinners', 'Plant-based pantry staples', 'Family favorites']
    }
  }
}`,...d.parameters?.docs?.source}}}})))()}p();export{d as LongTags,l as Personal,u as Published,f as __namedExportsOrder,c as default};