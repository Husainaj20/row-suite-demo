/* Native reference captures from Roberti Home → FileMaker App. */
const ScreenGuide=(()=>{
  const detailPath='Parcel Search → choose a parcel';
  const reportPath='Sale Status Report → Property reports';
  const captures={
    home:['Roberti Tracking App Home Menu','Roberti Home → FileMaker App'],
    register:['Roberti List View','Home Menu → Parcels List'],
    search:['Parcel Search','Home Menu → Parcel Search'],
    property:['Record Details',detailPath+' → Record Details'],
    people:['Buyer Information',detailPath+' → Buyer Information'],
    'property-diary':['Diary Entries',detailPath+' → Diary Entries'],
    'property-media':['Media',detailPath+' → Media'],
    'quick-diary':['Quick Diary','Home Menu → Quick Diary'],
    'maintenance-filter':['Maintenance Report Selection','Home Menu → Maintenance Reports'],
    maintenance:['MarTracker Maintenance List','Maintenance Reports → Maintenance List'],
    reports:['Property reports',reportPath],
    'report-summary':['City summary',reportPath+' → City summary'],
    'report-export':['Prepare a professional report',reportPath+' → Export report']
  };
  const pending={
    assign:'The assignment screen depends on the FileMaker role. A live assignment screen still needs verification.',
    reassign:'The reassignment dialog still needs verification with a qualifying FileMaker account.',
    'person-add':'FileMaker creates a tenancy record when it opens the add form. A capture from a test record is pending.',
    upload:'The Home Menu shortcut starts a media record on entry. The register has a separate parcel-scoped upload form. Both need captures from test records.',
    staff:'FileMaker’s Add Account opens Employee Information and starts a new record. A capture from a test record is pending.',
    'maintenance-report':'FileMaker’s View Report generates PDF files. The output still needs verification against an approved report sample.',
    related:'The native related-parcel workflow still needs verification on a qualifying parcel.',
    preview:'The native file preview still needs verification against an approved document.'
  };
  const topics={
    home:['Home','home','FileMaker starts with seven task shortcuts. The web home also summarizes accessible properties and recent work.','Choose a city or record status to open its property list.'],
    parcels:['All properties','register','FileMaker groups parcels by record status and agent and exposes quick actions on each row. The web register uses filters and a list or map view.','Open an address to see its people, diary and files.'],
    address:['Find a property','search','Both search flows start by choosing a parcel and open its property details.','Enter part of an address or parcel number, then choose a match.'],
    map:['Parcel map',null,'The web map adds geographic context to the property register.','Open the property to check the boundary source and APN.'],
    work:['My work','register','Assigned properties have a dedicated workspace list.','Open a property to review its details.'],
    assignments:['Assignments','assign','Parcel selection and agent review are separate steps.','Select the properties and choose Review assignment when your role permits it.'],
    assignReview:['Review assignment','reassign','The agent and selected properties are shown together before submission.','Check the selection and agent before confirming.'],
    overview:['Property details','property','Notes, address, building details and valuation have their own sections. Each can be reviewed in place.','Use the section links under Property details to jump to the fields you need.'],
    notes:['Record notes','property','Notes are at the top of the overview beside the property identity.','Choose Edit notes when editing is enabled.'],
    addressFields:['Address and property type','property','Street address, unit and property type are grouped in one editable section.','Choose Edit address to review these fields together.'],
    building:['Building and condition','property','Building characteristics and condition share a labeled field group.','Choose Edit building to update the available fields.'],
    valuation:['Valuation','property','The recorded price measures are grouped under Valuation.','Check the field label before changing an amount.'],
    sales:['Sales and escrow','reports','Sale Status Report opens Property reports from the FileMaker menu. The web sales list provides a separate view of escrow milestones by property.','Open an address to review its sales dates.'],
    propertySales:['Property sales milestones','property','The parcel has a dedicated Sales & escrow section.','Review the milestone dates together before editing.'],
    tenancy:['Tenants and buyers','people','People can be browsed across accessible properties or within one property.','Open Tenants & buyers inside a property to narrow the list to that address.'],
    propertyPeople:['People on this property','people','Linked tenants, buyers and household actions stay in the context of the selected property.','Open a tenant to review the linked household.'],
    person:['Tenant or buyer record','person-add','The entry form groups person and eligibility fields and retains the parent property.','Check the parent address before saving.'],
    household:['Household members',null,'Additional members are managed from the tenant record.','Check the tenant name before adding or editing a member.'],
    diary:['Diary','property-diary','FileMaker shows diary entries inside a selected parcel, with date filters and a print action. The web workspace also shows entries across properties.','Open a property diary to add a note against that parcel.'],
    propertyDiary:['Property diary','property-diary','Both apps keep the diary in the selected parcel. The web diary also shows linked attachments on the entry.','Open an entry to review its details.'],
    newDiary:['Diary entry','quick-diary','Quick Diary asks for a parcel, date and entry. When launched from a parcel in the web app, the form already carries that parcel.','Check the property and entry before saving.'],
    documents:['Documents and media','property-media','FileMaker’s Media panel works within a parcel. The web workspace also provides a list across properties.','Select a filename to preview the attachment.'],
    propertyDocs:['Property documents','property-media','The selected property has its own list of files, descriptions and attachment actions.','Choose a filename to preview the document.'],
    upload:['Upload documents','upload','File selection and parcel confirmation share one flow. Each submitted file has its own result.','Check the property and selected files before submitting.'],
    preview:['Document preview','preview','The web viewer opens the attachment in place with controls for its file type.','Close the preview to return to the document list.'],
    maintenance:['Maintenance','maintenance','Maintenance can be reviewed by address, with related tenancy information available on demand.','Open Maintenance inside a property to see records for that address.'],
    maintenanceReport:['Maintenance report','maintenance-filter','FileMaker starts with parcel, date range and Completed Only, then offers Maintenance List or View Report.','Choose the scope and review the report.'],
    maintenanceOutput:['Maintenance report preview','maintenance-report','The maintenance output is available from the maintenance workspace.','Review the selected scope before printing.'],
    reports:['Property reports','reports','The Sale Status Report menu button opens the embedded Property reports workspace with records, filters, city totals and export.','Use Filters to narrow the results or City summary to review totals.'],
    filters:['Report filters','reports','In FileMaker the active report opens with its filters alongside the records.','Choose your criteria, then apply them to the records.'],
    summary:['Report summary','report-summary','City summary presents totals for the current report results.','Return to Records to inspect the underlying properties.'],
    exportReport:['Report output','report-export','The FileMaker report’s export dialog asks for a report, record scope and file format.','Check the selected scope before generating a file.'],
    admin:['Administration','staff','The staff directory and available administration tools are collected together.','Open Your access to see what your signed-in account can do.'],
    related:['Related parcels','related','Relationships are reviewed in the context of the selected property.','Check both parcel identities before using an available link action.'],
    history:['Change history','property-diary','The web history view groups available changes for the selected parcel. The original diary is a related source.','Read the history alongside the property diary for context.'],
    propertyCreate:['New property',null,'The web app brings address matching and property details into a guided form.','Review the address match and property details before creating the record.'],
    signin:['FileMaker sign-in',null,'Browser sign-in establishes access through your FileMaker account.','Sign in to see the properties and actions available to you.'],
    access:['Your access',null,'The web workspace explains permissions reported for the current account.','Review which actions your session permits.'],
    newChoice:['Create a record',null,'One menu brings the available record types together.','Choose the type you want to create to open its form.'],
    web:['Workspace dialog',null,'This step belongs to the web workflow. Its instructions appear in the current dialog.','Close the guide to return to the same step.']
  };
  const parcelTopics={overview:'overview',sales:'propertySales',tenancy:'propertyPeople',diary:'propertyDiary',documents:'propertyDocs',maintenance:'maintenance',related:'related',history:'history',map:'map'};
  const areas={overview:['notes','addressFields','building','valuation','map'],reports:['filters','summary','exportReport'],maintenance:['maintenanceReport','maintenanceOutput'],tenancy:['person','household'],propertyPeople:['person','household'],diary:['newDiary'],propertyDiary:['newDiary'],documents:['upload','preview'],propertyDocs:['upload','preview'],assignments:['assignReview']};
  const anchors={notes:'notes',addressFields:'address',building:'building',valuation:'valuation',propertySales:'sales'};
  const q=(s,root=document)=>root.querySelector(s);
  let panel,zoom,guide,owner;
  const fieldRegions={notes:[60,53,39,17],addressFields:[18,32,41,16],building:[18,68,41,31],valuation:[59,33,40,15]};
  function catalog(){
    return Object.fromEntries(Object.entries(topics).map(([key,[title,source,workflow,action]])=>{
      const capture=captures[source];
      const topic={title,action,workflow,children:areas[key],pending:pending[source]};
      if(capture) topic.evidence={title:capture[0],path:capture[1],
        image:'/original-layouts/native-'+source+'.png',region:fieldRegions[key],
        provenance:'Captured in FileMaker Pro · Record values hidden where present'};
      if(anchors[key]) Object.defineProperty(topic,'locate',{get(){
        const target=document.getElementById('property-section-'+anchors[key]);
        if(!target)return undefined;
        return ()=>{
          target.tabIndex=-1;
          target.focus({preventScroll:true});
          target.scrollIntoView({block:'center'});
        };
      }});
      return [key,topic];
    }));
  }
  function dialogTopic(d){
    const title=(q('h2',d)?.textContent||'').toLowerCase(),entity=q('form[data-entity]',d)?.dataset.entity;
    if(d.id==='filterPanel')return 'filters';
    if(d.id==='appDialog')return /report|export|print/.test(title)?'exportReport':'reports';
    if(q('.doc-preview-stage',d))return 'preview';
    if(/create a record/.test(title))return 'newChoice';
    if(/your access|permission|unavailable/.test(title))return 'access';
    if(/new property/.test(title))return 'propertyCreate';
    if(/household/.test(title)||entity==='households')return 'household';
    if(/assign/.test(title))return 'assignReview';
    if(/maintenance report/.test(title))return 'maintenanceReport';
    if(/link existing parcel/.test(title))return 'related';
    if(/diary/.test(title)||entity==='diary')return 'newDiary';
    if(/tenant|buyer/.test(title)||entity==='tenancy')return 'person';
    if(/upload|attach/.test(title))return 'upload';
    if(/document|file download/.test(title)||entity==='documents')return 'documents';
    if(/property|parcel/.test(title)||entity==='parcels')return 'overview';
    if(/export|print/.test(title))return 'exportReport';
    return 'web';
  }
  function activeDialog(){return [...document.querySelectorAll('dialog[open]')].reverse().find(d=>d!==panel&&d!==zoom);}
  function routeTopic(){
    if(!app.session)return 'signin';
    const d=activeDialog();if(d)return dialogTopic(d);
    const [page,view,tab]=location.hash.slice(1).split('/');
    if(page==='parcel')return parcelTopics[tab||'overview']||'overview';
    if(page==='parcels')return view==='map'?'map':'parcels';
    if(page==='reports'){
      const doc=q('.next-page[data-section="reports"]') || q('#workspaceReports')?.contentDocument;
      if(doc){
        if(q('#appDialog[open]',doc)&&/prepare a professional report|export|print/i.test(q('#reportDialogTitle,#dialogTitle',doc)?.textContent||''))return 'exportReport';
        if(q('#filtersBtn[aria-expanded=true]',doc))return 'filters';
        if(q('#summaryTab[aria-selected=true]',doc))return 'summary';
      }
    }
    return Object.hasOwn(topics,page)?page:page?'web':'home';
  }
  function sync(){
    if(!guide)return;
    if(owner!==app.session){owner=app.session;guide.close();}
    guide.sync(routeTopic());
  }
  function open(trigger,section){
    sync();
    guide.open(routeTopic(),{trigger,section,modal:!!activeDialog()||trigger.ownerDocument!==document||!app.session});
  }
  function addDialogButton(d){
    if(!d.open||['robertiSketch','rtWorkspaceLibrary','rtCreateWorkspace'].includes(d.id)||d===panel||d===zoom||q('[data-guide="open"]',d))return;
    const heading=q('.ui-dialog-head,.dialog-head,.doc-preview-head,header,h2',d);if(!heading)return;
    const btn=document.createElement('button');btn.type='button';btn.dataset.guide='open';btn.className='guide-link';btn.textContent='Compare with FileMaker';
    if(heading.matches('h2'))heading.after(btn);else heading.append(btn);
  }
  function init(){
    const shell=q('.ui-workspace-shell'),toolbar=q('.ui-top-actions');if(!shell||!toolbar)return;
    const trigger=document.createElement('button');trigger.type='button';trigger.id='openScreenGuide';trigger.dataset.guide='open';trigger.className='guide-link';
    trigger.innerHTML='<span aria-hidden="true">◧</span> Compare with FileMaker';trigger.setAttribute('aria-controls','screenGuide');trigger.setAttribute('aria-expanded','false');toolbar.prepend(trigger);
    guide=WorkflowGuide.mount({container:shell,title:'FileMaker comparison',topics:catalog(),id:'screenGuide',
      onDock:docked=>document.body.classList.toggle('guide-docked',docked)});
    ({panel,zoom}=guide);
    if(document.fullscreenEnabled){
      const full=document.createElement('button');full.type='button';full.className='guide-link';full.textContent='Full screen';
      full.setAttribute('aria-label','Full-screen workspace');toolbar.append(full);
      const update=()=>{const active=!!document.fullscreenElement;full.textContent=active?'Exit full screen':'Full screen';full.setAttribute('aria-label',active?'Exit full-screen workspace':'Full-screen workspace');};
      full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{update();}};
      document.addEventListener('fullscreenchange',update);
    }
    document.addEventListener('click',e=>{
      const b=e.target.closest('[data-guide]');if(!b)return;
      if(b.dataset.guide==='open')open(b,b.dataset.guideTopic);
    });
    const observer=new MutationObserver(ms=>{
      const dialogs=new Set();
      for(const m of ms){
        const d=m.target.closest?.('dialog');if(d&&d!==panel&&d!==zoom)dialogs.add(d);
        for(const n of m.addedNodes)if(n.nodeType===1&&n.matches('dialog[open]')&&n!==panel&&n!==zoom)dialogs.add(n);
      }
      for(const d of dialogs)addDialogButton(d);
      if(dialogs.size)sync();
    });
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
    document.addEventListener('load',e=>{
      if(e.target.id!=='workspaceReports')return;
      const d=e.target.contentDocument;if(!d)return;
      const attachReportGuide=(before,topic)=>{
        if(!before||before.previousElementSibling?.dataset.reportGuide)return;
        const b=d.createElement('button');b.type='button';b.dataset.reportGuide='true';b.textContent='Compare with FileMaker';
        b.onclick=()=>open(b,topic||routeTopic());before.before(b);
      };
      attachReportGuide(q('#filterClose',d),'filters');
      attachReportGuide(q('#dialogClose',d));
      d.addEventListener('click',()=>requestAnimationFrame(sync));d.addEventListener('keyup',()=>requestAnimationFrame(sync));sync();
    },true);
  }
  init();return {sync};
})();
window.ScreenGuideSync=ScreenGuide.sync;
