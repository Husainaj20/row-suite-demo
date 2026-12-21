// Collection plugins describe their view and read dependencies. The route lifecycle
// owns request cancellation and scheduling, while loadEntity owns the transport.
const collectionPlugins = Object.freeze({
 tenancy: {render: () => entityPage('tenancy'), reads: ['tenancy', 'households']},
 diary: {render: () => entityPage('diary'), reads: ['diary'], loadFirst: true},
 documents: {render: () => entityPage('documents'), reads: ['documents'], loadFirst: true},
 'agent-portal': {render: () => RobertiAgentPortal.page(), reads: ['staff'],
  allowed: () => RobertiAgentPortal.canView(app.session)},
 maintenance: {render: () => entityPage('maintenance'), reads: ['maintenance']},
});
function collectionPlugin(page){
 return Object.hasOwn(collectionPlugins,page)?collectionPlugins[page]:null;
}

/* Roberti domain feature: renderer.js */
let mainTemplate=null,navTemplate='';
let mapRenderState={};
const progressiveRowKey=(entity,id)=>`data-progressive-id="${esc(entity+':'+id)}"`;
const progressiveKey=node=>node?.getAttribute?.('data-progressive-id');
function showConfirmedRecordOrder(entity){
 if(entity==='parcels')parcelRecordWindow.reset();
 else if(recordLoadVisible(entity))entityRecordWindow.reset();
}
// Read the live header heights so wrapping, zoom and embedded views share the same offsets.
const scrollHeaders = new ResizeObserver(entries => {
 for (const {target} of entries) {
  const variable = target.matches('.ui-topbar') ? '--scroll-shell' : '--scroll-identity';
  document.documentElement.style.setProperty(variable, target.getBoundingClientRect().height+'px');
 }
});
let observedIdentity;
scrollHeaders.observe(document.querySelector('#app > .ui-topbar'));
function observeRecordIdentity(root) {
 const identity = root.querySelector('.property-scroll-identity');
 if (identity === observedIdentity) return;
 if (observedIdentity) scrollHeaders.unobserve(observedIdentity);
 observedIdentity = identity;
 document.documentElement.style.setProperty('--scroll-identity', (identity?.offsetHeight || 0)+'px');
 if (identity) scrollHeaders.observe(identity);
}
function paintMain(html){
 const root=$('#main'),template=document.createElement('template');template.innerHTML=html;
 const list = template.content.querySelector('.next-page[data-scroll-view="list"]');
 CivicUI.prepareScrollList(list, ':scope > :is(.ui-table-wrap, .next-diary-feed, .parcel-map-workspace, .report-results)');
 const detailList = template.content.querySelector('.property-record-list');
 CivicUI.prepareScrollList(detailList, ':scope > :is(.ui-table-wrap, .next-diary-feed)');
 const inserted=[];
 function reconcile(parent,before,after){
  const actual=[...parent.childNodes],used=new Set(),desired=[];
  const keyed=new Map();
  before.forEach((node,index)=>{const key=progressiveKey(node);if(key)keyed.set(key,index);});
  for(const [position,node] of after.entries()){
   const key=progressiveKey(node),previousIndex=keyed.get(key);
   // The usual case is unchanged row order. Avoid scanning every earlier row
   // for every row on each background update.
   let index=key?(before[previousIndex]?.isEqualNode(node)?previousIndex:-1)
    :!used.has(position)&&before[position]?.isEqualNode(node)?position:before.findIndex((old,i)=>!used.has(i)&&old.isEqualNode(node));
   if(index>=0&&actual[index]){used.add(index);desired.push(actual[index]);continue;}
   // Keep unchanged descendants (tables, previews, inputs) when their layout
   // wrapper changes. Compare source templates, never hydrated preview DOM.
   const compatible=(old,i)=>!used.has(i)&&actual[i]&&old?.nodeType===1&&node.nodeType===1&&old.nodeName===node.nodeName&&!progressiveKey(old)&&old.getAttribute('id')===node.getAttribute('id')&&old.getAttribute('class')===node.getAttribute('class');
   index=key?(previousIndex??-1):compatible(before[position],position)?position:before.findIndex(compatible);
   if(index>=0){
    used.add(index);const current=actual[index],old=before[index];
    for(const attr of old.attributes)if(!node.hasAttribute(attr.name))current.removeAttribute(attr.name);
    for(const attr of node.attributes)if(old.getAttribute(attr.name)!==attr.value)current.setAttribute(attr.name,attr.value);
    // Leaflet owns the controls and layers under each mounted map container.
    if(current!==detailMap?.getContainer()&&current!==parcelMap?.getContainer()){
     reconcile(current,[...old.childNodes],[...node.childNodes]);
    }
    desired.push(current);
   }else{
    const copy=node.cloneNode(true);desired.push(copy);
    if(key)inserted.push(copy);
    else if(copy.nodeType===1)inserted.push(...copy.querySelectorAll('[data-progressive-id]'));
   }
  }
  desired.forEach((node,index)=>{if(parent.childNodes[index]!==node)parent.insertBefore(node,parent.childNodes[index]||null);});
  while(parent.childNodes.length>desired.length)parent.lastChild.remove();
 }
 reconcile(root,mainTemplate?[...mainTemplate.content.childNodes]:[],[...template.content.childNodes]);mainTemplate=template;
 observeRecordIdentity(root);
 if (window.RobertiMotion) RobertiMotion.paint(app.session, location.hash, root, inserted, progressiveKey);
 else ProgressiveLoading.fadeVisible(inserted);
 // Reused checkbox DOM retains its dirty checked property across pages.
 // Restore it from the selection model, which is keyed by parcel identity.
 root.querySelectorAll('.select-parcel').forEach(input=>{input.checked=app.selected.has(input.value);});
 // Controlled values must follow state after clearing filters or restoring a
 // cached page. Setting only HTML attributes leaves user-edited DOM values stale.
 const view=parcelListViews.get(currentPage);
 for(const [id,value] of [['search',query],['cityFilter',city],['statusFilter',status],['parcelSort',view?.sort],['parcelPageSize',view?.size]]){
  const control=document.getElementById(id);if(control&&value!==undefined&&control.value!==String(value))control.value=String(value);
 }
}

function renderConnection(){
 const connection=$('#connection');
 const pending=[...recordProgress].filter(([entity])=>recordLoadVisible(entity));
 const visibleLoading=[...app.loading].filter(recordLoadVisible);
 const fallback=visibleLoading.some(entity=>entityRequests.get(entity)?.refreshing)?'Refreshing FileMaker records…':'Loading FileMaker records…';
 const label=app.session?(visibleLoading.length?(pending.map(([entity,p])=>(entityRequests.get(entity)?.refreshing?'Refreshing ':'Loading ')+entity+': '+p.loaded.toLocaleString()+' / '+p.total.toLocaleString()).join(' · ')||fallback):'FileMaker · '+app.session.account):RobertiNative.active()?'FileMaker session':'Sign in required';
 if(connection.textContent!==label)connection.textContent=label;
}
function recordLoadVisible(entity){
 const page=currentPage==='parcel'?tab:currentPage;
 return entity==='parcels'||entity===(page==='history'?'diary':page)
  ||currentPage==='parcel'&&tab==='overview'&&PropertyOverview.entities.includes(entity)
  ||entity==='households'&&page==='tenancy'||entity==='staff'&&['admin','work','assignments','agent-portal'].includes(page);
}
function nativeRouteTitle(page, tab) {
 const destinations = page === 'parcel' ? RobertiSections.propertyNavigation :
  [...RobertiSections.navigation, ...RobertiSections.secondary, ...RobertiSections.catalogue];
 const key = page === 'parcel' ? tab : page;
 return destinations.find(([id]) => id === key)?.[1] || (page === 'settings' ? 'Settings' : 'Roberti workspace');
}
function render(){const openingNative = !app.session && app.connecting && !!window.RobertiFileMakerHost;
 const environment=document.getElementById('nextEnvironment');if(environment)environment.textContent=window.ROBERTI_NEXT_FIXTURE?'Design preview · Sample data · Changes reset on reload':app.session?(RobertiAccess.authorization(app.session)?.writesEnabled===true?'Live FileMaker · editing enabled':'Live FileMaker · read only'):openingNative?'FileMaker workspace':'Live FileMaker connection · sign in to view your access';const roleLabel=document.getElementById('accountRole');if(roleLabel)roleLabel.textContent=app.session?(RobertiAccess.authorization(app.session)?.label||'Read-only · role unverified'):'';const focused=document.activeElement,focus=focused?.matches('input[type=search]')?{id:focused.id,view:focused.dataset.view,start:focused.selectionStart,end:focused.selectionEnd}:null;const scrollTop=window.scrollY;MaintenanceUI.capture();const mapFilters=JSON.stringify([query,city,status]);
 const adaptivePage=!!app.session&&/^#settings(?:\/|$)/.test(location.hash);
 document.body.classList.toggle('adaptive-route',adaptivePage);
 const defaultMap=location.hash==='#parcels'&&RobertiSettings.preference('view','list')==='map';
 const mapRoute=defaultMap||/^#(?:parcels\/map|parcel\/[^/]+\/(?:overview|map))/.test(location.hash);
 let revision=mapRenderState.revision;
 if(mapRoute&&(mapRenderState.records!==app.records||mapRenderState.hash!==location.hash)){
  const selected=location.hash.startsWith('#parcel/')?decodeURIComponent(location.hash.split('/')[1]):null;
  const mapped=selected?app.records.filter(p=>p.id===selected):app.records;
  revision=JSON.stringify(mapped.map(p=>[p.id,p.record.modId,p.candidateIds]));
 }
 if(mapRenderState.session!==app.session||mapRenderState.hash!==location.hash){overviewMapId=null;overviewAppearance='aerial';parcelRecordWindow.reset();entityRecordWindow.reset();}
 const sameScope=app.session&&mapRenderState.session===app.session&&mapRenderState.hash===location.hash&&mapRenderState.filters===mapFilters;
 const rebuild=!sameScope||mapRenderState.revision!==revision||mapRenderState.gis!==app.gis;
 const currentMap=parcelMap||detailMap;
 const previousView=sameScope&&currentMap&&(!detailMap||mapRenderState.gis===app.gis)?{map:currentMap,center:currentMap.getCenter(),zoom:currentMap.getZoom(),id:selectedMapId,popup:!!parcelMapMarkers.get(selectedMapId)?.isPopupOpen()}:null;
 if(rebuild){destroyParcelMap();destroyDetailMap();}
 mapRenderState={session:app.session,hash:location.hash,records:app.records,gis:app.gis,filters:mapFilters,revision};const parts=location.hash.slice(1).split('/');const page=parts[0]||'home';if(currentPage!==page&&page!=='parcel'&&currentPage!=='parcel'&&!homeSearchPending){query='';city='';status='';}homeSearchPending=false;currentPage=page;WorkspaceDesign.applyHomeRoute(parts);activeId=decodeURIComponent(parts[1]||'');tab=parts[2]||'overview';if(page==='parcels'){
  if(['map','list'].includes(parts[1]))parcelView=parts[1];
  else if(location.hash==='#parcels'&&RobertiSettings.supported())parcelView=defaultMap?'map':'list';
 }
 document.getElementById('main').classList.toggle('maintenance-page',!!app.session&&(page==='maintenance'||page==='parcel'&&tab==='maintenance'));
 document.body.classList.toggle('signed-out',!app.session&&!openingNative);WorkspaceDesign.navigation(page);$('#refresh').hidden=!app.session;renderConnection();
 window.ScreenGuideSync?.();
 $('#openAdaptiveSettings').hidden=!app.session||!RobertiSettings.supported();
 $('#theme').hidden=!!app.session&&RobertiSettings.supported();
 if(adaptivePage || !app.session) RobertiWorkspaceReports.release();
 if(adaptivePage){
  cancelPropertyWarmup();
  $('#refresh').hidden=true;
  RobertiSettings.paint(parts[1]);
  observeRecordIdentity(document.getElementById('main'));
  return;
 }
 if (openingNative) {
  const title = nativeRouteTitle(page, tab);
  mainTemplate = null;
  $('#main').innerHTML = header(title);
  $('#connection').textContent = 'Checking FileMaker access…';
  document.title = 'Roberti · ' + title;
  return;
 }
 if(!app.session){window.RobertiMotion?.paint(null, '', null, [], progressiveKey);SectionEditors.hydrate();window.RobertiCreate?.reset();DocPreview.close();mainTemplate=null;$('#main').innerHTML=loginPage();observeRecordIdentity($('#main'));document.title='Roberti · Sign in';return;}

 RobertiCreate.beginRender();
 const pages={address:()=>header('Choose a property','Search for the FileMaker property whose address you want to review.')+entityState('parcels')+filters()+parcelTable(filtered(app.records)),home:overview,parcels:()=>parcelList(),work:()=>parcelList(true),assignments,sales:salesPage,reports:reportsPage,admin:()=>{
  const typeTools=RobertiCreate.typeManagement(app.session);
  return header('Administration','Account privileges are enforced by FileMaker.')+
   note('Account creation and password changes use FileMaker. '+nativeAction())+
   (typeTools?'<section class="surface property-type-management"><h2>Property types</h2>'+typeTools+'</section>':'')+entityPage('staff');
 },parcel:detailPage};
 const jumpedSection=sameScope&&focused?.matches('.property-workspace .ui-detail-content > .ui-detail-section')?focused:null;
 const sectionTop=jumpedSection?.getBoundingClientRect().top;
 const pageContent=(collectionPlugin(page)?.render||pages[page]||(()=>'<h1>Page not found</h1><a href="#home">Return home</a>'))();
 paintMain(collectionProgress()+(app.notice?`<div class="notice workspace-message" role="status">${esc(app.notice)}</div>`:'')+(page!=='parcel'?WorkspaceDesign.catalogPage(page,pageContent):pageContent));
 if(parcelMap&&!parcelMap.getContainer().isConnected)destroyParcelMap();if(detailMap&&!detailMap.getContainer().isConnected)destroyDetailMap();SectionEditors.hydrate();MaintenanceUI.hydrate();RobertiCreate.hydrate(document);RobertiWorkspaceReports.hydrate();RobertiAgentPortal.hydrate();CivicUI.enhance(document.getElementById('main'));if(page==='parcel'&&['overview','map'].includes(tab)&&!detailMap)mountDetailMap(app.records.find(p=>p.id===activeId));if(focus){const input=focus.id?document.getElementById(focus.id):[...document.querySelectorAll('.entity-search')].find(el=>el.dataset.view===focus.view);if(input){input.focus({preventScroll:true});input.setSelectionRange(focus.start,focus.end);}}
 // Keep the visible, focused jump destination aligned as related data fills in above it.
 const keepSection=document.activeElement===jumpedSection&&sectionTop>=0&&sectionTop<window.innerHeight;
 window.scrollTo(0,keepSection?window.scrollY+jumpedSection.getBoundingClientRect().top-sectionTop:scrollTop);
 if(page==='parcels'&&parcelView==='map'&&!parcelMap)mountParcelMap(filtered(app.records));
 const mounted=parcelMap||detailMap;
 if(previousView&&mounted&&mounted!==previousView.map){
   mounted.setView(previousView.center,previousView.zoom,{animate:false});
   if(previousView.id&&parcelMapMarkers.has(previousView.id)){
     if(previousView.popup)parcelMapMarkers.get(previousView.id).openPopup();
     selectMapResult(previousView.id);
   }
 }
 if(page==='parcel'&&parts[3]==='address'){
  const section=document.querySelector('#property-section-address');
  if(section&&app.records.some(property=>property.id===activeId)){
   history.replaceState(history.state,'','#parcel/'+encodeURIComponent(activeId)+'/overview');
   const trigger=section.querySelector('[data-action="edit-parcel"]');
   if(trigger)trigger.click();
   else section.scrollIntoView({block:'center'});
  }
 }
 updatePropertyWarmup();
 document.title='Roberti · '+(page==='parcel'?app.records.find(p=>p.id===activeId)?.address||'Parcel':nativeRouteTitle(page,tab));
}
function loadRoute(){
 if(!app.session)return;
 const [page, id, section='overview']=location.hash.slice(1).split('/');
 const needed=page==='parcel'?section:page;
 const requestedPlugin=collectionPlugin(needed);
 const plugin=requestedPlugin?.allowed?.()===false?null:requestedPlugin;
 const visible=new Set(['parcels',needed==='history'?'diary':needed,...(plugin?.reads||[])]);
 if(page==='parcel'&&section==='overview')PropertyOverview.entities.forEach(entity=>visible.add(entity));
 if(['admin','work','assignments'].includes(page))visible.add('staff');if(page==='reports')visible.add('tenancy');
 for(const entity of entityRequests.keys())if(!visible.has(entity)){
  // The embedded bridge finishes its currently running FileMaker script.
  // Browser reads can release their request immediately.
  if(RobertiNative.active())pauseRecordLoad(entity);else cancelEntityRead(entity);
 }
 if(needed!=='maintenance')MaintenanceUI.pause();
 if(needed!=='diary')RobertiCreate.pauseAttachmentReads();
 const listFirst=page===needed&&plugin?.loadFirst;
 if(listFirst)loadEntity(needed);
 if(page==='reports'||page==='settings'||requestedPlugin&&!plugin)return;
 if(app.session){loadEntity('parcels');if((page==='parcels'&&parcelView==='map'||page==='parcel'&&['overview','map'].includes(location.hash.split('/')[2]||'overview'))&&!app.gis&&!app.gisError)loadGIS();}
 if(!listFirst&&plugin)plugin.reads.forEach(entity=>loadEntity(entity,false,page==='agent-portal'?'all':'initial'));
 if(needed==='history')loadEntity('diary',false,'all');
 if(['admin','work','assignments'].includes(page))loadEntity('staff',false,page==='admin'?'initial':'all');
}
let propertyWarmup=null;
function cancelPropertyWarmup(){
 if(!propertyWarmup)return;
 clearTimeout(propertyWarmup.timer);
 propertyWarmup=null;
}
function updatePropertyWarmup(){
 const owner=app.session;
 const parcel=currentPage==='parcel'&&tab==='overview'&&app.records.find(p=>p.id===activeId);
 if(propertyWarmup?.owner===owner&&propertyWarmup?.id===parcel?.id)return;
 cancelPropertyWarmup();
 if(!owner||!parcel||RobertiNative.active()&&window.ROBERTI_NATIVE_PROTOCOL!==2)return;
 const job={owner,id:parcel.id};
 propertyWarmup=job;
 job.timer=setTimeout(async()=>{
  for(const entity of PropertyOverview.entities){
   if(propertyWarmup!==job||app.session!==owner||entityScope(entity)!==parcel.id)return;
   if(!RobertiAccess.can(owner,entity+'.read'))continue;
   await loadEntity(entity);
  }
 },400);
}
