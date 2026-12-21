/* Domain composition of the approved Property Ledger screen contract. */
const WorkspaceDesign=(()=>{
 const UI=CivicUI,S=RobertiSections;
 let navKey='',accountScope='',browserState=UI.ListModel.state(),recentIds=[],homeRoute='';
 const item=([id,label,ic])=>({
  id,label,icon:icon(ic),href:id==='reports'?RobertiNative.reportsURL():'#'+id,
 });
 function navigationMenu(label, current, links, id){
  return `<details class="roberti-nav-menu ui-menu" data-ui-dropdown id="${id}">
    <summary class="ui-dropdown-trigger ${current?'roberti-nav-current':''}"><span>${esc(label)}${current?`<strong>${esc(current)}</strong>`:''}</span></summary>
    <div class="roberti-nav-menu-links">${links}</div>
  </details>`;
 }
 function workspaceNavigation(active){
  const primary=S.navigation.filter(([id])=>['home','parcels','reports','maintenance'].includes(id)).map(item);
  const records=S.navigation.filter(([id])=>!['home','parcels','reports','maintenance'].includes(id)).map(item);
  const tools=[...S.toolCatalogue(app.session).map(([id,label])=>item([id,label,'users'])),...S.secondary.map(item)];
  const current=[...records,...tools].find(option=>option.id===active);
  const links=UI.NavigationGroup({label:'All-property records',items:records,active})+
    UI.NavigationGroup({label:'Work and tools',items:tools,active});
  return `<div class="roberti-nav-primary">${UI.Navigation({items:primary,active})}${navigationMenu('Workspace',current?.label,links,'workspaceNavigation')}</div>`;
 }
 function propertyNavigation(property, active){
  const options=S.propertyNavigation.map(([id,label,symbol])=>({
   id,label,icon:icon(symbol),href:'#parcel/'+encodeURIComponent(property.id)+'/'+id,
  }));
  const current=options.find(option=>option.id===active)?.label||(active==='map'?'Parcel map':'');
  const links=UI.NavigationGroup({label:'Property views',items:options,active});
  return navigationMenu('Property view',current,links,'propertyNavigation');
 }
 function navigation(page){
  const scope=app.session?.account||'';
  if(scope!==accountScope){accountScope=scope;browserState=UI.ListModel.state({account:scope,section:'parcel-browser'});browserState.sort='address';navKey='';recentIds=[];homeRoute='';}
  const isProperty=page==='parcel';
  const property=isProperty?app.records.find(p=>p.id===activeId):null;
  const propertyTitle=property?.address||(app.entities.parcels?.complete?'Property unavailable':'Loading property…');
  const key=JSON.stringify([scope,page,!!app.session,RobertiAgentPortal.canView(app.session),isProperty?[activeId,tab,propertyTitle,property?.parcel]:null]);
  const root=document.getElementById('nav');
  root.dataset.scope=isProperty?'property':'workspace';
  root.classList.toggle('roberti-navigation',!!app.session&&page!=='settings');
  root.setAttribute('aria-label',isProperty?'Selected property and app navigation':'App navigation');
  if(navKey!==key){
   const focusedHref=document.activeElement?.closest('#nav a')?.getAttribute('href');
   const context=isProperty?UI.NavigationContext({
    label:'Selected property',title:propertyTitle,description:property?'Parcel '+property.parcel:'',
    action:'<button type="button" class="ui-nav-context-action" data-action="next-change-property">Change property</button>',
   }):'';
   root.innerHTML=workspaceNavigation(page)+context+(property?propertyNavigation(property,tab):'')+
    (property&&tab==='overview'?PropertyOverview.navigation():'');
   root.querySelector('.ui-section-index')?.classList.add('ui-menu');
   navKey=key;
   if(focusedHref){
    const link=[...root.querySelectorAll('a')].find(link=>link.getAttribute('href')===focusedHref);
    const disclosure=link?.closest('details:not([open])');
    (disclosure?.querySelector('summary')||link)?.focus({preventScroll:true});
   }
  }
  document.getElementById('nav').hidden=!app.session;document.getElementById('settings').hidden=!app.session;
  document.getElementById('account').textContent=app.session?.displayName||scope;
  document.getElementById('accountRole').textContent=RobertiAccess.authorization(app.session)?.label||'Read-only evaluation';
  document.getElementById('accountInitials').textContent=String(app.session?.displayName||scope||'').split(/\s+/).map(s=>s[0]).join('').slice(0,2).toUpperCase();
  document.getElementById('settingsIcon').innerHTML=icon('gear-six');
  document.getElementById('railFooter').innerHTML='Caltrans · Roberti';
  document.getElementById('nextEnvironment').textContent=window.ROBERTI_NEXT_FIXTURE?(document.body.classList.contains('adaptive-route')&&RobertiSettings.supported()?'Design preview · Sample data':'Fictional review · Edits reset on reload'):app.session?(RobertiAccess.authorization(app.session)?.writesEnabled?'Live FileMaker · editing enabled':'Live FileMaker · read only'):'Live FileMaker · sign in to view your access';
 }
 function browser(selected){
  const result=UI.ListModel.derive(app.records,browserState,{identity:'id',columns:S.parcelColumns,search:p=>[p.address,p.parcel,p.city,p.agent,p.apns].join(' '),complete:app.entities.parcels?.complete===true});
  const options=key=>[{value:'',label:key==='city'?'All cities':'All statuses'},...[...new Set(app.records.map(p=>p[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en-US',{numeric:true})).map(value=>({value,label:value}))];
  return UI.RecordBrowser({title:'Parcels',selectedId:selected,search:UI.Field({id:'nextParcelQuery',type:'search',value:browserState.query,attributes:{placeholder:'Search address, APN, or parcel','aria-label':'Search parcel browser'}}),filters:UI.Select({id:'nextParcelCity',value:browserState.filters.city||'',options:options('city'),attributes:{'aria-label':'Parcel browser city'}})+UI.Select({id:'nextParcelStatus',value:browserState.filters.status||'',options:options('status'),attributes:{'aria-label':'Parcel browser status'}}),summary:`<span>${result.total.toLocaleString()} ${result.complete?'properties':'loaded properties'}</span><span>Sort: Address (A–Z)</span>`,columns:['Address','Parcel','Status'],rows:result.rows.map(p=>({id:p.id,title:p.address,subtitle:p.parcel,badge:badge(p.status),href:'#parcel/'+encodeURIComponent(p.id)+'/'+(tab||'overview')})),footer:result.pages>1?UI.Pagination({...result,label:'properties',action:'next-browser-page'}):''});
 }
 function parcel(p,body){
  if(recentIds[0]!==p.id)recentIds=[p.id,...recentIds.filter(id=>id!==p.id)].slice(0,4);
  const overview=tab==='overview';
  const create=['tenancy','diary','documents'].some(entity=>RobertiAccess.can(app.session,entity+'.create'));
  const actions=(overview&&RobertiAccess.can(app.session,'diary.create')?button('Add diary entry','next-create',true,`data-entity="diary" data-id="${esc(p.id)}"`):'')+
    (create?button('Add record','new-record-menu',!overview,`data-id="${esc(p.id)}"`):'')+
    (window.RobertiPropertyReview?.entry(tab==='diary'?'diary':'documents') || '')+
    (canEditProperty('property')?button('Edit property','edit-parcel',false,`data-id="${esc(p.id)}" data-group="property"`):'');
  const mapLabel=detailMapLabel(p);
  const expanded=overviewMapId===p.id;
  const breadcrumb=`<div class="ui-breadcrumb"><a href="#parcels/list">All properties</a><span>›</span><span>Parcel ${esc(p.parcel)}</span></div>`;
  const heading=`<div class="property-heading"><span class="parcel-kicker">Parcel ${esc(p.parcel)}</span>
    <div class="ui-record-title"><h1>${esc(p.address)}</h1></div><p>${esc([p.city,field(p.record.fieldData,'Zipcode')].filter(Boolean).join(' '))}</p>
    <div class="property-meta">${badge(p.status)} <span>Assigned agent · <b>${esc(assignedAgent(p))}</b></span></div>
    <div class="ui-actions">${actions}</div></div>`;
  let top=`<header class="workspace-property-header compact-header">${heading}</header>`;
  if(overview){
    top=`<section class="overview-reveal" data-map-expanded="${expanded}" aria-label="Property overview">
      <button type="button" class="property-map-open" data-action="overview-map-toggle" aria-controls="detailMap" aria-expanded="${expanded}"><span>${expanded?'Collapse map':'Open map'}</span></button>
      <div class="property-map-strip">
        <div id="detailMap" class="detail-map" role="region" aria-label="Selected property map"${expanded?'':' inert'}></div>
        <span class="overview-map-hit" aria-hidden="true" data-action="overview-map-toggle"></span>
        <div class="overview-map-tools">${mapStyleButtons(overviewAppearance)}<button data-action="map-refit">${detailMapFitLabel(p)}</button></div>
        <p id="detailTileWarning" role="status" hidden>ArcGIS tiles unavailable. <button data-action="map-retry">Retry basemap</button></p>
        <small class="property-map-key">${esc(mapLabel)}</small>
      </div>
      <div class="overview-lid"${expanded?' inert':''}><header class="workspace-property-header with-map">${heading}
        ${RobertiAccess.can(app.session,'documents.download')?'<div class="overview-property-photo" hidden></div>':''}<small class="overview-preview-credit"><b>${gisFeatures(p).length===1?'Selected parcel · Aerial':gisFeatures(p).length?'Candidate parcels · Aerial':'SR-710 corridor'}</b><br>${esc(arcgisStyles.aerial.credit)}</small></header></div>
    </section>`;
  }
  const sectionLabel = S.propertyNavigation.find(([key])=>key===tab)?.[1] || (tab==='map'?'Parcel map':tab);
  const identity = '<div class="property-scroll-identity"><strong>'+esc(p.address)+'</strong><span>Parcel '+esc(p.parcel)+'</span><span>'+esc(sectionLabel)+'</span></div>';
  top += identity;
  return UI.SplitPane({detail:overview?'<div class="property-workspace">'+breadcrumb+top+body+'</div>':breadcrumb+top+body});
 }
 function overview(p){return PropertyOverview.render(p,propertyFields);}
 const propertyGroup=id=>S.propertyGroups.find(group=>group.id===id);
 const parcelFields=id=>id==='property'?S.propertyGroups.flatMap(group=>group.fields):propertyGroup(id)?.fields||[];
 const labelFor=name=>S.fieldLabels[name]||name;
 const isDate=name=>/date|escrow (open|close|pending close)|repair (start|end)|ctc (scheduled|approved)/i.test(name);
 function canEditProperty(id){
  const allowed=app.entities.parcels?.editableFields||[];
  return RobertiAccess.can(app.session,'parcels.edit')&&parcelFields(id).some(field=>allowed.includes(field));
 }
 function propertyFields(p,id,{inWorkspace=false}={}){
  const {label,fields}=propertyGroup(id),data=p.record.fieldData;
  const edit=canEditProperty(id)?button('Edit '+(id==='address'?'address':id==='building'?'building':id==='sales'?'milestones':id==='repairs'?'repair dates':id), 'edit-parcel',false,`data-id="${esc(p.id)}" data-group="${id}"`):'';
  const items=fields.filter(name=>hasField(data,name)).map(name=>{
   const value=field(data,name);
   return [labelFor(name),isDate(name)?dateText(value):id==='valuation'&&value!==''?money(value):value];
  });
  const guideTopic={notes:'notes',address:'addressFields',building:'building',valuation:'valuation',sales:'propertySales',repairs:'maintenance'}[id];
  const compare=window.ScreenGuideSync&&guideTopic?`<button type="button" class="guide-link" data-guide="open" data-guide-topic="${guideTopic}" aria-label="Compare ${esc(label)} with FileMaker">Compare</button>`:'';
  const actions=`<div class="guide-section-actions">${compare}${edit}</div>`;
  const content=(id==='notes'?`<p class="record-note">${esc(p.notes||'No notes recorded.')}</p>`:UI.FactGrid({items}))+
    `<div class="section-edit-slot" data-slot="${id}"></div>`;
  if(inWorkspace)return UI.DetailSection({id:'property-section-'+id,title:label,icon:icon('file-text'),action:actions,
    body:content,className:'next-record-notes'});
  return `<section id="property-section-${id}" class="next-field-card"><header><h2>${esc(label)}</h2>${actions}</header>${content}</section>`;
 }
 function cataloguePage(page,body){
  const isList=['parcels','address','work','assignments','sales','tenancy','diary','documents','reports'].includes(page);
  return `<div class="next-page" data-section="${esc(page)}" data-scroll-view="${isList?'list':'section'}">${['diary','documents','tenancy','maintenance','sales','reports'].includes(page)?'<p class="next-record-scope"><span>Portfolio</span> All properties</p>':''}${body}</div>`;}
 function applyHomeRoute(parts){
  if(homeRoute===location.hash)return;homeRoute=location.hash;
  if(parts[0]!=='parcels'||parts[1]!=='list'||parts[2]!=='summary'||!['city','status'].includes(parts[3]))return;
  let value;try{value=decodeURIComponent(parts[4]||'');}catch{return;}
  query='';city=parts[3]==='city'?value:'';status=parts[3]==='status'?value:'';
 }
 const desktopHome = matchMedia('(min-width: 1001px) and (hover: hover) and (pointer: fine)');
 const tabletOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
 let previewSession, homeParcelId = '', showHomePreview = true;
 desktopHome.addEventListener('change', () => {
  if (!tabletOS && document.querySelector('.next-workspace-home')) render();
 });

 function desktopAssignments(records, title, loading, directoryLinks) {
  if (previewSession !== app.session) {
   previewSession = app.session;
   homeParcelId = '';
   showHomePreview = true;
  }
  const selected = records.find(p => p.id === homeParcelId) || records[0];
  const controls = selected ? '<div class="home-view-switch" role="group" aria-label="Assignment view">' +
   [[true,'Show preview','columns'],[false,'List only','file-text']].map(([value,label,symbol]) =>
    UI.Button({label,icon:icon(symbol),attributes:{'data-home-view':String(value),'aria-pressed':String(value===showHomePreview)}})
   ).join('') + '</div>' : '';
  const rows = records.map(p => {
   const contents = `<span class="home-property-icon" aria-hidden="true">${icon('house')}</span>
    <span class="home-property-name"><strong>${esc(p.address)}</strong><small>${esc([p.parcel,p.city].filter(Boolean).join(' · '))}</small></span>${badge(p.status)}`;
   return showHomePreview
    ? `<li><button type="button" data-home-parcel="${esc(p.id)}" aria-pressed="${p.id===selected.id}" aria-controls="homeParcelPreview">${contents}</button></li>`
    : `<li><a href="#parcel/${encodeURIComponent(p.id)}/overview">${contents}</a></li>`;
  }).join('');
  const body = loading + (rows ? `<ul class="ui-record-list home-parcel-list" aria-label="Workspace parcels">${rows}</ul>` : '');
  const list = UI.DashboardSection({title,action:controls,body});
  let preview = '';
  if (selected && showHomePreview) {
   const scopedAction = (label, action, permission) => button(label,action,false,
    `data-id="${esc(selected.id)}" ${RobertiAccess.can(app.session,permission)?'':'disabled'}`);
   preview = `<section id="homeParcelPreview" class="home-preview" aria-labelledby="homePreviewTitle">
    <header><span class="home-property-icon" aria-hidden="true">${icon('house')}</span><div><h2 id="homePreviewTitle">${esc(selected.address)}</h2>${badge(selected.status)}</div></header>
    <p>${icon('map-trifold')}${esc(selected.city || 'City not recorded')}</p><p>${icon('buildings')}Parcel ${esc(selected.parcel || 'number not recorded')}</p>
    <a class="ui-button ui-button--primary" href="#parcel/${encodeURIComponent(selected.id)}/overview">Open property ${icon('caret-right')}</a>
    <div class="home-preview-actions">${scopedAction('Add diary entry','quick-diary','diary.create')}${scopedAction('Upload document','quick-upload','documents.create')}</div></section>`;
  }
  return `<div class="home-assignment-desk">${list}${preview}</div><div class="home-directory-links">${directoryLinks}</div>`;
 }

 function home(){
  const complete=app.entities.parcels?.complete===true,refreshing=app.loading.has('parcels'),failed=!!app.errors.parcels;
  const count=value=>complete?value.toLocaleString('en-US'):'—';
  const groups=key=>{const map=new Map();for(const p of app.records){const name=String(p[key]||'').trim();map.set(name,(map.get(name)||0)+1);}return [...map].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'en-US',{numeric:true}));};
  const cities=groups('city'),statuses=groups('status'),assignedKnown=complete&&app.records.every(p=>p.agentLoaded!==false);
  const exactStatus=name=>app.records.filter(p=>p.status.trim().toLocaleLowerCase('en-US')===name).length;
  const summaryIcons = desktopHome.matches && !tabletOS && window.top === window ? ['buildings','file-text','wrench','users'] : [];
  const summary=UI.SummaryGrid({label:'Parcel portfolio summary',items:[{label:'Parcels',value:count(app.records.length),detail:'Accessible to your FileMaker account'},{label:'In escrow',value:count(exactStatus('in escrow')),detail:'Record status: In escrow'},{label:'In construction',value:count(exactStatus('in construction')),detail:'Record status: In construction'},{label:'No agent recorded',value:assignedKnown?count(app.records.filter(p=>!p.agent.trim()).length):'—',detail:assignedKnown?'No agent recorded':'Assignment data not available'}].map((item,i)=>summaryIcons[i]?{...item,icon:icon(summaryIcons[i])}:item)});
  const scope=!complete?(failed?'Summary unavailable. Choose Retry to finish loading.':`Loading summaries · ${app.records.length.toLocaleString('en-US')} parcels loaded`):failed?'Last complete summary · refresh failed':refreshing?'Refreshing · showing the last complete summary':`${app.records.length.toLocaleString('en-US')} accessible parcels · ${cities.filter(([name])=>name).length} cities · current session`;
  const byId=new Map(app.records.map(p=>[p.id,p])),recent=recentIds.map(id=>byId.get(id)).filter(Boolean);
  const identity=String(app.session?.displayName||'').trim().toLocaleLowerCase('en-US');
  const mine=identity&&assignedKnown?app.records.filter(p=>p.agent.trim().toLocaleLowerCase('en-US')===identity):[];
  const sorted=rows=>{const state=UI.ListModel.state();state.sort='address';return UI.ListModel.derive(rows,state,{identity:'id',columns:S.parcelColumns}).matching;};
  const records=recent.length?recent:sorted(mine.length?mine:app.records).slice(0,4);
  const desktop = summaryIcons.length > 0;
  const title = recent.length?'Continue working':mine.length?'Assigned to you':'Parcel directory';
  const directoryLinks = '<a class="ui-button" href="#parcels/list">Browse parcels</a>' + (window.RobertiPropertyReview?.entry('documents') || '');
  const listNotice = !complete&&!records.length?UI.DataState({kind:'loading',title:failed?'Parcel summary unavailable':'Loading your workspace'}):(!complete?'<p class="ui-muted">'+(failed?'Showing loaded parcels. Use Retry to finish loading.':'Loaded parcels · more records are arriving.')+'</p>':'');
  const continueSection = desktop ? desktopAssignments(records,title,
   listNotice || (!records.length ? UI.DataState({title:'No records available'}) : ''),directoryLinks) :
   UI.DashboardSection({title,description:recent.length?'Recently opened in this session.':mine.length?'Your assigned parcels, in address order.':'Browse parcels in address order.',action:`<a href="#${mine.length&&!recent.length?'work':'parcels/list'}">View all</a>`,body:listNotice+(!complete&&!records.length?'':UI.RecordList({label:'Workspace parcels',items:records.map(p=>({title:p.address,subtitle:p.parcel+' · '+p.city,href:'#parcel/'+encodeURIComponent(p.id)+'/overview',badge:badge(p.status)}))}))});
  const quick=UI.DashboardSection({title:'Quick actions',body:`<div class="next-home-create">${button('Add diary entry','quick-diary',false,RobertiAccess.can(app.session,'diary.create')?'':'disabled')}${button('Upload a document','quick-upload',false,RobertiAccess.can(app.session,'documents.create')?'':'disabled')}</div>`+UI.RecordLinks({items:[{label:'My work',href:'#work',icon:icon('house')},{label:'Review agent assignments',href:'#assignments',icon:icon('users')},{label:'Open property reports',href:RobertiNative.reportsURL(),icon:icon('chart-bar')},{label:'Maintenance & repairs',href:'#maintenance',icon:icon('wrench')}]})});
  const breakdown=(key,rows)=>complete?UI.SummaryBreakdown({label:key==='city'?'Parcels by city':'Parcels by record status',items:rows.map(([name,n])=>({label:name||'Not recorded',value:n.toLocaleString('en-US'),href:name?'#parcels/list/summary/'+key+'/'+encodeURIComponent(name):null}))}):UI.DataState({title:failed?'Summary unavailable':'Waiting for the complete parcel collection'});
  return `<div class="next-workspace-home${desktop?' home-desktop':''}">${UI.PageHeader({title:'Home',eyebrow:'Roberti / Property Ledger',description:'Your property portfolio and the work ahead.',actions:button('New record','new-record-menu',true)+(desktop?'':directoryLinks)})}<form id="homeSearch" class="home-search"><label for="homeParcelSearch">Find a parcel</label><div>${UI.Field({id:'homeParcelSearch',type:'search',required:true,attributes:{placeholder:'Parcel number, address, agent, or APN'}})}${UI.Button({label:'Find parcel',variant:'primary',icon:desktop?icon('magnifying-glass'):'',attributes:{type:'submit'}})}</div></form>${summary}<p class="next-home-scope" role="status">${esc(scope)}</p>${failed?entityState('parcels'):''}${desktop?continueSection:'<div class="next-home-grid">'+continueSection+quick+'</div>'}<div class="next-home-grid next-home-breakdowns">${UI.DashboardSection({title:'Portfolio by city',description:'Select a city to view its parcels.',body:breakdown('city',cities)})}${UI.DashboardSection({title:'Record status summary',description:'Select a status to view its parcels.',body:breakdown('status',statuses)})}</div>${desktop?quick:''}</div>`;
 }
 function formFields(allowed,values,entity,isDate){
  const declared=entity==='parcels'?S.propertyGroups.map(group=>[group.label,group.fields]):S.relatedForms[entity],used=new Set();
  if(!declared)return allowed.map(name=>`<label class="ui-field ${/Notes|Diary Entry|Description/.test(name)?'full':''}"><span>${esc(name)}</span>${formControl(name,values,entity,isDate)}</label>`).join('');
  const groups=declared.map(([label,names])=>({label,fields:allowed.filter(name=>names.includes(name))}));
  groups.forEach(group=>group.fields.forEach(name=>used.add(name)));
  if(allowed.some(name=>!used.has(name)))groups.push({label:'Additional details',fields:allowed.filter(name=>!used.has(name))});
  return groups.filter(group=>group.fields.length).map((group,index)=>`<fieldset class="ui-form-section full"><legend>${esc(group.label)}</legend><div class="form-grid">${group.fields.map(name=>`<label class="ui-field ${/Notes|Diary Entry|Description/.test(name)?'full':''}"><span>${esc(name)}</span>${formControl(name,values,entity,isDate)}</label>`).join('')}</div></fieldset>`).join('');
 }
 async function quick(entity,id){const session=app.session,parent=id?app.records.find(p=>p.id===id):null;if(id&&!parent)return;const route=location.hash;await loadEntity(entity);if(app.session!==session||location.hash!==route)return;if(app.errors[entity]){info('Records unavailable',UI.DataState({kind:'error',title:app.errors[entity]}));return;}if(!app.entities[entity]?.canCreate){info('Action unavailable','<p>Your current FileMaker account cannot create these records.</p>');return;}editForm(entity,null,parent);}
 function repaintPropertyPicker(){
  const host=document.querySelector('.next-property-picker .ui-record-browser');if(!host)return;
  const focus=document.activeElement,id=focus?.id,start=focus?.selectionStart,end=focus?.selectionEnd;
  host.innerHTML=browser(activeId);if(id){const input=host.querySelector('#'+id);input?.focus({preventScroll:true});if(start!=null)input?.setSelectionRange(start,end);}
 }
 document.addEventListener('input',event=>{if(event.target.id!=='nextParcelQuery')return;UI.ListModel.change(browserState,{query:event.target.value});repaintPropertyPicker();});
 document.addEventListener('change',event=>{if(!['nextParcelCity','nextParcelStatus'].includes(event.target.id))return;UI.ListModel.change(browserState,{filters:{...browserState.filters,[event.target.id==='nextParcelCity'?'city':'status']:event.target.value}});repaintPropertyPicker();});
 document.addEventListener('click',event=>{
  const homeControl = event.target.closest('.home-desktop [data-home-parcel], .home-desktop [data-home-view]');
  if (homeControl) {
   const {homeParcel,homeView} = homeControl.dataset;
   if (homeParcel) homeParcelId = homeParcel;
   else showHomePreview = homeView === 'true';
   render();
   const attr = homeParcel ? 'data-home-parcel' : 'data-home-view';
   document.querySelector(`.home-desktop [${attr}="${CSS.escape(homeParcel || homeView)}"]`)?.focus({preventScroll:true});
   return;
  }
  const destination=event.target.closest('#nav .roberti-nav-menu a');
  if(destination){
   const menu=destination.closest('details');
   menu.open=false;
   if(destination.hasAttribute('aria-current'))menu.querySelector('summary').focus({preventScroll:true});
  }
  const jump=event.target.closest('#nav details.ui-section-index [data-section-anchor]');
  if(jump&&window.matchMedia('(max-width:1000px)').matches)jump.closest('details').open=false;
  if(event.defaultPrevented)return;
  if(event.target.closest('[data-action=next-change-property]')){event.preventDefault();event.stopImmediatePropagation();if(app.busy||document.getElementById('dialog').open)return;info('Change property','<p class="ui-muted">Choose another property. Your current section will stay open.</p><div class="next-property-picker"><div class="ui-record-browser" role="region" aria-label="Choose a property">'+browser(activeId)+'</div></div>');document.getElementById('nextParcelQuery')?.focus();return;}
  const row=event.target.closest('.next-property-picker .ui-browser-row');if(row){event.preventDefault();event.stopImmediatePropagation();const route=row.getAttribute('href');document.getElementById('dialog').close();RobertiNative.navigate(route.slice(1));return;}
  const target=event.target.closest('[data-action=next-browser-page]');if(!target)return;event.preventDefault();event.stopImmediatePropagation();browserState.page=Number(target.dataset.page);repaintPropertyPicker();
 });
 function formSchema(allowed,entity,isDate){
  const declared=entity==='parcels'?S.propertyGroups.map(group=>[group.label,group.fields]):S.relatedForms[entity]||[['Record details',allowed]],used=new Set();
  const schema=declared.map(([label,names])=>({label,fields:allowed.filter(name=>names.includes(name)).map(name=>{used.add(name);const numeric=['Units','Stories','Bedrooms','bathrooms','Car garage','Car port','Area','Appraised Value','Calculated Value','valueinUse','acquisition price','numberOfTenants'].includes(name);return {name,label:name,type:/Notes|Diary Entry|Description|Maintenance request|requestDescription|commentsSpecificsDeficincies/.test(name)?'textarea':isDate(name)?'date':numeric?'number':/email/i.test(name)?'email':'text',required:name==='Diary Entry'||entity==='tenancy'&&['Eligibility','priority'].includes(name),...(name==='buyer'?{options:[{value:'0',label:'No'},{value:'1',label:'Yes'}]}:{}),attributes:numeric?{min:0,step:'any'}:{}};})})).filter(group=>group.fields.length);
  if(allowed.some(name=>!used.has(name)))schema.push({label:'Additional details',fields:allowed.filter(name=>!used.has(name)).map(name=>({name,label:name,type:isDate(name)?'date':'text'}))});
  return schema;
 }
 return {navigation,catalogPage:cataloguePage,parcel,overview,home,applyHomeRoute,formFields,formSchema,quick,parcelFields,propertyGroup,propertyFields,canEditProperty,labelFor,isDate};
})();

