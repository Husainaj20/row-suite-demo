/* Roberti Next domain feature: controller.js */
async function downloadFile(id){
 const owner=app.session;
 if(!RobertiAccess.can(owner,'documents.download')){info('Download unavailable',accessSummary());return;}
 const row=app.entities.documents?.records.find(r=>r.recordId===id);
 try{
  if(RobertiNative.active()&&window.ROBERTI_NATIVE_PROTOCOL===2){
   const result=await RobertiNativeRPC.request('fileExport',{entity:'documents',recordId:String(id)});
   if(result.cancelled||app.session!==owner)return;
   if(!result.exported)throw new Error('FileMaker did not confirm the export.');
   return;
  }
  const blob=await readDocumentFile(id,owner),url=URL.createObjectURL(blob);
  const link=document.createElement('a');link.href=url;link.download=String(field(row?.fieldData,'Filename')||'Roberti-document');
  link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }catch(error){if(app.session===owner)info('File download',`<p>${esc(error.message)}</p>`);}
}

const sessionEvents=!RobertiNative.active()&&typeof BroadcastChannel==='function'?new BroadcastChannel('roberti-session'):null;
if(sessionEvents)sessionEvents.onmessage=()=>{if(app.session)sessionExpired('The signed-in session changed in another tab. Sign in again to continue.');};

async function assignmentForm(){const selected=app.records.filter(p=>app.selected.has(p.id));const agents=[...new Set((app.entities.staff?.records||[]).map(r=>field(r.fieldData,'Full Name')).filter(Boolean))];if(!agents.length){info('Agent directory unavailable','<p>Load the employee directory before changing assignments.</p>');return;}info('Review assignment',`<p>${selected.length} selected parcels. Each record is saved and confirmed separately; failures remain selected.</p><label>Assign to<select id="assignmentAgent">${agents.map(a=>`<option>${esc(a)}</option>`).join('')}</select></label>${selected.map(p=>`<div class="row"><span>${esc(p.parcel)} · ${esc(p.address)}</span><span>${esc(assignedAgent(p))}</span></div>`).join('')}<p id="assignmentResult" role="status"></p>${button('Confirm reassignment','confirm-assign',true)}`);}
async function action(name,id,target){if(await RobertiCreate.action(name,id,target))return;if(await RelatedParcelsUI.action(name,id,target))return;if(await DiaryUI.action(name,id,target))return;if(name==='quick-diary'||name==='quick-upload'){await WorkspaceDesign.quick(name==='quick-diary'?'diary':'documents',id);return;}if(MaintenanceUI.action(name,id))return;if(name==='entity-stop'){pauseRecordLoad(target.dataset.entity);return;}
 if(name==='entity-load-all'){await loadEntity(target.dataset.entity,false,'all');return;}
 if(name==='apply-progressive-results'){
  const view=target.dataset.view==='parcels'?parcelRecordWindow:entityRecordWindow;
  view.apply();render();$('#main').focus({preventScroll:true});return;
 }
 if(name==='entity-page'){const key=target.dataset.view,view=entityViews.get(key),entity=key.split('|')[0],desired=Math.max(0,Number(target.dataset.page)||0);if(view){
  if(browsing(entity)){view.page=desired;loadBrowsePage(entity);return;}
  const parent=currentPage==='parcel'?app.records.find(p=>p.id===activeId):null,rows=relatedRows(entity,parent),term=view.query.trim().toLowerCase(),count=term?rows.filter(r=>Object.values(r.fieldData).some(v=>String(v??'').toLowerCase().includes(term))).length:rows.length;
  if(desired>=Math.max(1,Math.ceil(count/entityPageSize(entity)))&&app.entities[entity]?.complete===false){if(app.loading.has(entity))return;await loadEntity(entity,false,'more');}
  view.page=desired;render();document.querySelector('.ui-scroll-results')?.scrollTo(0,0);}return;}if(name==='native-connect'){await connectNativeSession();return;}if(name==='native-reports'){RobertiNative.openReports();return;}if(name==='native-original'){if(RobertiNative.available())window.FileMaker.PerformScript('ROBERTI - Open FileMaker App','');else location.href=originalURL;return;}if(name==='record-details'){openRecordDetails(target.dataset.entity,id);return;}if(await householdAction(name,id,target))return;if(workspaceDocumentAction(name,id))return;if(app.busy&&name==='close-dialog')return;if(parcelMapAction(name,id))return;if(name==='close-dialog'){$('#dialog').close();return;}if(name==='parcel-page'){const view=parcelListViews.get(currentPage);if(view){view.page=Math.max(0,Number(target.dataset.page)||0);render();const results=$('.ui-scroll-results')||$('.table-wrap');results?.scrollTo(0,0);results?.focus({preventScroll:true});}return;}if(name==='remove-filter'){if(target.dataset.filter==='query')query='';if(target.dataset.filter==='city')city='';if(target.dataset.filter==='status')status='';render();$('#search')?.focus({preventScroll:true});return;}if(name==='clear'){query='';city='';status='';render();return;}if(name==='retry'){loadEntity(target.dataset.entity,true);return;}
 if(name==='logout'){if(app.busy)return;if(!RobertiSettings.canLeave()){toast('Save or discard settings changes before signing out.');return;}if(RobertiWorkspaceReports.canLeave()===false){toast('Save or discard report changes before signing out.');return;}if(SectionEditors.hasChanges()&&!window.confirm('Discard unsaved property edits and sign out?'))return;try{await api('/logout',{method:'POST',body:{}});sessionEvents?.postMessage('changed');sessionExpired('');}catch(error){if([401,403].includes(error.status))sessionExpired();else toast(error.message);}return;}
 if(name==='gis-source'){info('Parcel boundary source',`<p>${esc(app.gis?.sourceName||'Caltrans GIS cache unavailable')}</p><p>Retrieved: ${esc(app.gis?.fetchedAt||'Not loaded')}</p><p>Exact normalized address and city matches produce boundary candidates. They do not confirm ownership or APN identity. All record data comes from your current FileMaker session.</p>`);return;}
 if(name==='edit-parcel'){const p=app.records.find(p=>p.id===id);if(p)editForm('parcels',p.record,p,target.dataset.group);return;}
 if(name==='edit-related'){const entity=target.dataset.entity;const row=app.entities[entity]?.records.find(r=>r.recordId===id);if(row)editForm(entity,row,relatedParcel(row));return;}
 if(name==='attach-file'){const row=app.entities.documents?.records.find(r=>r.recordId===id);if(row)uploadForm(row);return;}
 if(name==='download'){await downloadFile(id);return;}
 if(name==='create'){editForm(target.dataset.entity,null,app.records.find(p=>p.id===id));return;}
 if(name==='assign'){assignmentForm();return;}
 if(name==='confirm-assign'){if(!app.session.canAssign||app.busy)return;if(app.loading.has('parcels')){toast('Wait for parcel loading to finish before assigning records.');return;}app.busy=true;target.disabled=true;const agent=$('#assignmentAgent').value;const result=[];for(const p of app.records.filter(p=>app.selected.has(p.id))){try{const saved=await api('/records/parcels/'+p.record.recordId,{method:'PATCH',body:{modId:p.record.modId,fieldData:{'Agent Name':agent}}});const list=app.entities.parcels.records;list[list.findIndex(r=>r.recordId===saved.record.recordId)]=saved.record;app.selected.delete(p.id);result.push(p.parcel+': saved');}catch(error){result.push(p.parcel+': '+error.message);if(!error.status||error.status>=500||error.status===401)break;}}app.busy=false;transformRecords();$('#assignmentResult').textContent=result.join('\n');render();return;}
 if(name==='view-permissions'){info('Your access',accessSummary());return;}
 if(name==='export-csv'){if(!RobertiAccess.can(app.session,'reports.export')){info('Export unavailable',accessSummary());return;}if(app.entities.parcels?.complete===false||app.loading.has('parcels')){toast('Wait for all parcel records before exporting.');return;}const columns=['Parcel','Address','City','Unit','Eligibility','Status','Assigned agent'];const cells=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"';const rows=[columns,...app.records.map(p=>[p.parcel,p.address,p.city,p.unit,p.eligibility,p.status,p.agent])];const csv='\ufeff'+rows.map(r=>r.map(cells).join(',')).join('\r\n');if(RobertiNative.active()){try{RobertiNative.exportText(csv,'Roberti-parcels.csv','text/csv');toast('Export sent to FileMaker. Complete the save dialog there.');}catch(error){toast(error.message);}return;}const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='Roberti-parcels.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b)action(b.dataset.action,b.dataset.id,b);});
let browseSearchTimer;
document.addEventListener('input',e=>{
 if(e.target.classList.contains('entity-search')){
  const key=e.target.dataset.view,entity=key.split('|')[0],view=entityViews.get(key);
  view.query=e.target.value;view.page=0;
  if(browsing(entity)){
   clearTimeout(browseSearchTimer);
   cancelEntityRead(entity);
   delete app.errors[entity];
   render();
   const owner=app.session;
   browseSearchTimer=setTimeout(()=>{if(app.session===owner&&browsing(entity))loadBrowsePage(entity);},250);
  }else render();
  return;
 }
 if(e.target.id==='search'){query=e.target.value;render();}
});
document.addEventListener('change',e=>{const entity=e.target.dataset.browseSort;if(browsing(entity)){
 clearTimeout(browseSearchTimer);
 const view=browseView(entity);view.sort=e.target.value;view.page=0;loadBrowsePage(entity);return;
}if(['parcelSort','parcelPageSize'].includes(e.target.id)){const view=parcelListViews.get(currentPage);if(view){view.customized=true;if(e.target.id==='parcelSort')view.sort=e.target.value;else view.size=Number(e.target.value);view.page=0;render();document.getElementById(e.target.id)?.focus({preventScroll:true});}return;}if(e.target.id==='cityFilter'){city=e.target.value;render();}if(e.target.id==='statusFilter'){status=e.target.value;render();}if(e.target.classList.contains('select-parcel')){e.target.checked?app.selected.add(e.target.value):app.selected.delete(e.target.value);render();}});
document.addEventListener('submit',async e=>{if(e.target.id==='homeSearch'){e.preventDefault();query=$('#homeParcelSearch').value.trim();city='';status='';homeSearchPending=true;if(RobertiNative.active())RobertiNative.navigate('parcels/list');else location.hash='parcels/list';return;}if(e.target.id!=='loginForm')return;e.preventDefault();const values=Object.fromEntries(new FormData(e.target));const submit=e.target.querySelector('[type=submit]');submit.disabled=true;$('#loginError').textContent='';try{const session=await api('/login',{method:'POST',body:values});e.target.reset();sessionEvents?.postMessage('changed');startSession(session);}catch(error){$('#loginError').textContent=error.message;submit.disabled=false;}});
$('#refresh').onclick=()=>{
 if(currentPage==='agent-portal'){
  if(!app.busy&&RobertiAgentPortal.canView(app.session))for(const entity of ['parcels','staff'])loadEntity(entity,true,'all');
  return;
 }
 if(app.busy)return;
 const entity=currentPage==='admin'?'staff':currentPage==='parcel'?tab:currentPage;
 const section=entity==='history'?'diary':entity;
 if(['diary','tenancy','documents','maintenance','staff'].includes(section)){
  if(section==='diary'){RecordCache.invalidate('documents');RobertiCreate.clearAttachmentReads();}
  if(section==='tenancy')loadEntity('households',true);
  loadEntity(section,true);
 }else loadEntity('parcels',true);
};
$('#theme').onclick=()=>{
 const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
 RobertiSettings.applyTheme(theme);
 try{localStorage.setItem('roberti-workspace-theme',theme);}catch{}
};
RobertiSettings.initializeTheme();
$('#workspaceDate').textContent=new Date().toLocaleDateString('en-US',{weekday:'long',year:'numeric',month:'long',day:'numeric'});$('#brandIcon').innerHTML=icon('buildings');$('#dialog').addEventListener('cancel',event=>{if(app.busy)event.preventDefault();});
document.addEventListener('click',event=>{const menu=$('.screens-menu');if(menu?.open&&(!menu.contains(event.target)||event.target.closest('a,button')))menu.open=false;});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){const menu=$('.screens-menu');if(menu)menu.open=false;}});
// A traversal that changes both the query and fragment can emit only popstate.
// A fragment-only traversal can deliver both events for the same destination.
let renderedRouteURL = new URL(location.href);
function followBrowserRoute(event) {
 const destination = new URL(location.href);
 if (destination.hash === renderedRouteURL.hash) return;
 const oldURL = event.oldURL || renderedRouteURL.href;
 if (currentPage==='reports' && new URL(oldURL).hash==='#reports' && RobertiWorkspaceReports.canLeave()===false) {
   history.replaceState(history.state,'',oldURL);
   toast('Save or discard report changes before leaving.');
   return;
 }
 if (!RobertiSettings.routeChanged(oldURL)) return;
 renderedRouteURL = destination;
 $('#settings').open = false;
 DocPreview.close();
 render();
 loadRoute();
 $('#main').focus({preventScroll:true});
 document.querySelector('.ui-scroll-results')?.scrollTo(0,0);
 window.scrollTo(0,0);
}
window.addEventListener('popstate',followBrowserRoute);
window.addEventListener('hashchange',followBrowserRoute);
window.addEventListener('beforeunload',e=>{if(!RobertiSettings.canLeave()||app.busy||MaintenanceUI.state.reportBusy||RobertiWorkspaceReports.canLeave()===false||$('#dialog').open&&$('#recordForm')){e.preventDefault();e.returnValue='';}});
if (RobertiNative.active()) {
 const session = window.RobertiNativePaneSession?.();
 if (session) startSession(session);
 else connectNativeSession();
} else {
 render();
 api('/session').then(startSession).catch(error=>{if(error.status===401)return;app.notice=error.message;const loginError=$('#loginError');if(loginError)loginError.textContent=error.message;else render();});
}
