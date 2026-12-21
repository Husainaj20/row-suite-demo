/* Roberti Next domain feature: state.js */
'use strict';
if(window.ROBERTI_NATIVE_START_ROUTE==='reports')RobertiNative.navigate('reports');
// This application never loads demo records or changes the installed reports.
const $=s=>document.querySelector(s);
const esc=CivicUI.escape;
const icon=n=>ROBERTI_ICONS[n]||ROBERTI_ICONS.columns;
const button=(label,action,primary=false,extra='')=>NextView.button(label,action,primary,extra);
const badge=v=>CivicUI.Badge({label:v||'Not recorded',tone:/closed|complete|^active$/i.test(v)?'green':/escrow/i.test(v)?'blue':/review|pending|construction/i.test(v)?'amber':'neutral'});
const note=text=>`<div class="notice">${text}</div>`;
const money=v=>v!==''&&v!=null?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Number(String(v).replace(/[$,]/g,''))||0):'Not recorded';
const normal=v=>String(v??'').replace(/[\s_-]/g,'').toLowerCase();
const fieldIndexes=new WeakMap();
function fieldKey(row,name){
 if(!row||typeof row!=='object')return;if(Object.hasOwn(row,name))return name;
 let index=fieldIndexes.get(row);if(!index){index=new Map();fieldIndexes.set(row,index);}
 const normalized=normal(name),cached=index.get(normalized);if(cached!==undefined&&Object.hasOwn(row,cached))return cached;
 const key=Object.keys(row).find(k=>normal(k.split('::').pop())===normalized);
 if(key!==undefined)index.set(normalized,key);else index.delete(normalized);return key;
}
function field(row,...names){for(const name of names){const key=fieldKey(row,name);if(key!==undefined)return row[key]??'';}return '';}
function hasField(row,name){return fieldKey(row,name)!==undefined;}
function parcelAssignment(fields){
 // FileMaker's Re-Assign Parcel layout saves the assignment on MainRecords.
 // Other layouts can include diary authors alongside the property field.
 const key=['Agent Name','MainRecords::Agent Name'].find(name=>Object.hasOwn(fields,name));
 const raw=key===undefined?null:fields[key];
 if(typeof raw!=='string'||['?','<no access>'].includes(raw.trim().toLowerCase()))return {agent:'',agentLoaded:false};
 return {agent:raw.trim(),agentLoaded:true};
}
function assignedAgent(p){return p.agentLoaded===false?'Assignment unavailable':p.agent||'No agent recorded';}
function display(v){return v===''||v==null?'Not recorded':String(v);}
function dateText(v){if(!v)return 'Not recorded';const d=new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(v))?v+'T12:00:00':v);return Number.isNaN(d.getTime())?String(v):d.toLocaleDateString();}
function dateInput(v){if(!v)return '';if(/^\d{4}-\d{2}-\d{2}$/.test(String(v)))return v;const d=new Date(v);return Number.isNaN(d.getTime())?'':`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
const originalURL='#home';
const nativeURL='#home';
const app={session:null,entities:{},errors:{},loading:new Set(),records:[],gis:null,gisError:'',busy:false,notice:'',history:[],selected:new Set()};
let nativeSessionConnect=null;
function connectNativeSession(){
 if(nativeSessionConnect)return nativeSessionConnect;
 app.connecting=true;app.notice='';render();
 nativeSessionConnect=api('/session').then(startSession).catch(error=>{app.notice=error.message;}).finally(()=>{nativeSessionConnect=null;app.connecting=false;if(!app.session)render();});
 return nativeSessionConnect;
}
let query='',city='',status='',currentPage='',activeId='',tab='overview',parcelSource='caltrans',toastTimer,homeSearchPending=false;
const sections=[['home','Overview','buildings'],['parcels','All parcels','columns'],['work','My work','check-circle'],['assignments','Assignments','arrows-down-up'],['sales','Sales & escrow','arrows-down-up'],['tenancy','Tenants & buyers','columns'],['diary','Diary','pencil-simple'],['documents','Documents & media','download-simple'],['maintenance','Maintenance','check-circle'],['reports','Reports','columns'],['admin','Administration','sliders-horizontal']];
const tabs=[['overview','Overview'],['sales','Sales & escrow'],['tenancy','Tenants & buyers'],['diary','Diary'],['documents','Documents'],['maintenance','Maintenance'],['related','Related parcels'],['history','Change history']];
const isGIS=()=>true;
const allParcelRecords=()=>app.records;
const parcelLabel=p=>p.parcel;
const parcelDetailsLink=p=>`<a href="#parcel/${encodeURIComponent(p.id)}/overview">Parcel details</a>`;
const gisFeatures=p=>(p.candidateIds||[]).map(id=>app.gis?.features[id]).filter(Boolean);
const gisAction=()=>false;
function normalizedAddress(value){const aliases={AVENUE:'AVE',STREET:'ST',BOULEVARD:'BLVD',DRIVE:'DR',ROAD:'RD',PLACE:'PL',LANE:'LN',COURT:'CT'};return String(value||'').toUpperCase().replace(/\./g,'').trim().split(/\s+/).map(t=>aliases[t]||t).join(' ');}
function transformRecords(){
 const index=new Map(),supplement=new Map();
 for(const [id,{properties}] of Object.entries(app.gis?.features||{})){
   const city=normalizedAddress(properties.SITE_CITY),target=properties.referenceSource?supplement:index;
   for(const address of new Set([properties.SITE_ADDR,properties.MATCH_ADDR].filter(Boolean).map(normalizedAddress))){
     const key=address+'|'+city,ids=target.get(key)||[];
     if(!ids.some(existing=>app.gis.features[existing].properties.PARCEL_APN===properties.PARCEL_APN&&properties.referenceSource))ids.push(id);
     target.set(key,ids);
   }
 }
 app.records=(app.entities.parcels?.records||[]).map(row=>{const f=row.fieldData;const p={id:String(field(f,'PrimaryKey')||'fm-'+row.recordId),record:row,parcel:String(field(f,'Parcel','Parcel No','Parcel Number')),address:String(field(f,'Address')||[field(f,'Street Number'),field(f,'Street Name')].filter(Boolean).join(' ')||'Address not recorded'),city:String(field(f,'City')).trim().toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase()),unit:field(f,'Unit'),...parcelAssignment(f),status:String(field(f,'Record Status','escrow calculation text')),eligibility:field(f,'eligibilityCalculation','Eligibility'),value:field(f,'Appraised Value'),notes:field(f,'Notes')};
 const key=normalizedAddress(p.address)+'|'+normalizedAddress(p.city);p.candidateIds=index.get(key)||supplement.get(key)||[];const fs=gisFeatures(p);if(fs.length){const bounds=L.geoJSON(fs).getBounds();if(bounds.isValid()){const c=bounds.getCenter();p.latitude=c.lat;p.longitude=c.lng;}}p.apns=fs.map(f=>f.properties.PARCEL_APN).join(', ');return p;});
 const ids=app.records.map(p=>p.id);if(new Set(ids).size!==ids.length){app.records=[];app.errors.parcels='Duplicate parcel identities were returned by FileMaker.';}
}
async function api(path,options={}){
 const method=(options.method||'GET').toUpperCase();
 const owner=app.session;
 const mutation=method!=='GET'&&/^\/records\/([a-z]+)(?:\/|$)/.exec(path);
 // Each request is shared only within the current signed-in session. Writes
 // invalidate even on failure: their server-side outcome may be uncertain.
 let result;
 try{
  result=method==='GET'&&owner&&!RobertiNative.active()&&/^\/records\/[a-z]+\?/.test(path)
   ?await RecordCache.read(path,signal=>requestAPI(path,{...options,signal}),{signal:options.signal,fresh:options.cache==='no-store'})
   :await requestAPI(path,options);
  if(app.session!==owner)throw new DOMException('The session changed.','AbortError');
  return result;
 }finally{
  if(mutation&&owner&&app.session===owner){
   const entity=mutation[1],affected=new Set([entity]);
   if(result?.refreshParcels||entity==='tenancy'||path.endsWith('/related'))affected.add('parcels');
   if(result?.refreshTenancy||entity==='households')affected.add('tenancy');
   if(result?.refreshDiary||['tenancy','households'].includes(entity)||path.endsWith('/related'))affected.add('diary');
   for(const name of affected)invalidateRecordViews(name);
  }
 }
}
async function requestAPI(path,options={}){
 const owner=app.session;
 const accept=data=>{
  if(app.session!==owner||options.signal?.aborted)throw new DOMException('The record request is no longer current.','AbortError');
  acceptAuthorization(data);
  return restrictPage(path,data);
 };
 if(RobertiNative.active())return accept(await RobertiNative.api(path,options));
 const response=await fetch('/api'+path,{...options,credentials:'same-origin',headers:{'Content-Type':'application/json',...(app.session?{'X-CSRF-Token':app.session.csrf}:{}),...options.headers},body:options.body===undefined?undefined:JSON.stringify(options.body)});
 const data=accept(await response.json());if(!response.ok){const e=new Error(data.error||'The request failed.');e.status=response.status;throw e;}return data;
}
async function readDocumentFile(id,owner,signal){
 const permitted=()=>app.session===owner&&RobertiAccess.can(owner,'documents.download');
 if(!permitted())throw new Error('File access is unavailable.');
 if(RobertiNative.active()&&window.ROBERTI_NATIVE_PROTOCOL===2){
  const file=await RobertiNativeRPC.file(id,{signal});
  if(!permitted()||signal?.aborted)throw new DOMException('The file request is no longer current.','AbortError');
  return file.blob;
 }
 const response=await fetch('/api/records/documents/'+encodeURIComponent(id)+'/file',{
  credentials:'same-origin',cache:'no-store',signal,headers:{'X-CSRF-Token':owner.csrf}
 });
 if(response.status===401&&app.session===owner)sessionExpired();
 if(!response.ok)throw new Error('The file could not be loaded. Try again.');
 const blob=await response.blob();
 if(!permitted()||signal?.aborted)throw new DOMException('The file request is no longer current.','AbortError');
 return blob;
}
function acceptAuthorization(data){
 if(!app.session)return;
 if(RobertiAccess.apply(app.session,data)){
  if(!RobertiNative.active()){
   sessionExpired('Your FileMaker access changed. Sign in again to continue.');
   throw new DOMException('The session permissions changed.','AbortError');
  }
  RecordCache.clear();clearRecordViews();RobertiCreate.clearAttachmentReads();MaintenanceUI.clearCachedViews();DocPreview.clearCache();if(!app.session.canAssign)app.selected.clear();const label=document.getElementById('accountRole');if(label)label.textContent=RobertiAccess.authorization(app.session)?.label||'Read-only · role unverified';
  RobertiWorkspaceReports.authorize(app.session.authorization);
  try{document.getElementById('workspaceReports')?.contentWindow?.applyRobertiReportAuthorization?.(app.session.authorization);}catch{}
  for(const entity of Object.keys(app.entities)){
   app.entities[entity]=RobertiAccess.page(app.session,entity,app.entities[entity]);
   staleRecordViews.add(app.entities[entity]);
  }
  const form=$('#recordForm');if(form){const entity=form.dataset.entity;if(entity&&!RobertiAccess.can(app.session,entity+'.edit')){form.querySelector('[type=submit]').disabled=true;$('#formError').textContent=RobertiAccess.reason(app.session)+' Your draft is retained.';}}
 }
}
function restrictPage(path,data){const match=/^\/records\/(parcels|tenancy|diary|documents|maintenance|staff|households)(?:\?|$)/.exec(path);return match&&Array.isArray(data?.records)?RobertiAccess.page(app.session,match[1],data):data;}
function permissionRows(items){return `<dl class="access-permissions">${items.map(([label,allowed])=>`<div><dt>${esc(label)}</dt><dd>${allowed===true?'Allowed, subject to record access':'Unavailable'}</dd></div>`).join('')}</dl>`;}
function accessSummary(){const auth=RobertiAccess.authorization(app.session);const caps=auth?.capabilities||{};return `<p><strong>${esc(auth?.label||'Read-only · role unverified')}</strong></p><p>${esc(RobertiAccess.reason(app.session))}</p><p class="metadata">FileMaker profile: ${esc(auth?.privilegeSet||'Unavailable')}</p>${permissionRows([['Edit property fields',caps['parcels.edit']],['Assign agents',caps['assignment.manage']],['Edit staff details',caps['staff.edit']],['Upload documents',caps['documents.upload']],['Delete documents',caps['documents.delete']],['Remove own diary entries',caps['diary.remove']],['Link existing parcels',caps['parcels.link']],['Export reports',caps['reports.export']],['Manage accounts in the web app',caps['security.manageAccounts']]])}<p class="metadata">Account creation and privilege changes remain in FileMaker Security.</p>`;}
function toast(text){NextView.toast(text);}
function info(title,body){NextView.dialog(title,body);}
function sessionExpired(message='Your session expired. Sign in again to continue.'){
 window.Markup?.resetSession?.();
 RobertiAgentPortal.reset(); MaintenanceUI.reset();DocPreview.clearCache();RecordCache.clear();stopRecordReads();
 entityViews.clear();parcelListViews.clear();app.selected.clear();parcelLookupRecords=null;parcelLookup.clear();
 entityRequests.clear();entityCollections.clear();clearRecordViews();recordProgress.clear();app.loading.clear();
 app.session=null;RobertiSettings.start(null);app.records=[];app.entities={};app.gis=null;app.gisError='';app.history=[];app.errors={};app.notice=message;
 $('#dialog').close();render();$('#dialog').replaceChildren();
}

function entityScope(entity){const route=location.hash.slice(1).split('/');return (!RobertiNative.active()||window.ROBERTI_NATIVE_PROTOCOL===2)&&route[0]==='parcel'&&['tenancy','diary','documents','maintenance'].includes(entity)?decodeURIComponent(route[1]||''):'';}
const entityRequests=new Map(),recordProgress=new Map(),entityCollections=new Map();
const recordViews=new Map();
let staleRecordViews=new WeakSet();
const recordViewKey=(entity,scope)=>entity+'|'+scope;
function clearRecordViews(){
 recordViews.clear();staleRecordViews=new WeakSet();
}
function cachedRecordView(entity,scope){
 const key=recordViewKey(entity,scope),page=recordViews.get(key);
 if(page){recordViews.delete(key);recordViews.set(key,page);}
 return page;
}
function rememberRecordView(entity,page){
 if(page.complete!==true||page.records.length!==page.total)return;
 page.checkedAt=Date.now();
 const scope=page.scopeKey||'',key=recordViewKey(entity,scope);
 recordViews.delete(key);recordViews.set(key,page);
 const scopedKeys=[...recordViews.keys()].filter(value=>!value.endsWith('|'));
 if(scopedKeys.length>24)recordViews.delete(scopedKeys[0]);
}
function cancelEntityRead(entity){
 const request=entityRequests.get(entity);
 if(!request)return;
 request.controller.abort();entityCollections.get(entity)?.fetchPage.pause?.();
 entityRequests.delete(entity);entityCollections.delete(entity);recordProgress.delete(entity);app.loading.delete(entity);
}
function invalidateRecordViews(entity,{cancel=true,scope}={}){
 RecordCache.invalidate(entity,scope);
 for(const key of recordViews.keys()){
  if(key.startsWith(entity+'|')&&(!scope||key===recordViewKey(entity,scope)||key===recordViewKey(entity,'')))recordViews.delete(key);
 }
 const page=app.entities[entity];
 if(page&&(!scope||!page.scopeKey||page.scopeKey===scope))staleRecordViews.add(page);
 if(cancel)cancelEntityRead(entity);
 if(entity==='documents')RobertiCreate.clearAttachmentReads();
 if(cancel&&['parcels','maintenance','tenancy'].includes(entity))MaintenanceUI.clearCachedViews(entity);
}
function stopRecordReads(){for(const request of entityRequests.values())request.controller?.abort();for(const collection of entityCollections.values())collection.fetchPage.pause?.();}
function pauseRecordLoad(entity){
 const request=entityRequests.get(entity);
 if(request)request.stop=true;
 entityCollections.get(entity)?.fetchPage.pausePrefetch?.();
}
const recordTurn=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let resumeParcelTimer;
function resumeDirectoryAfterEdit(owner) {
 clearTimeout(resumeParcelTimer);
 function resume() {
  if(app.session!==owner || app.errors.parcels || app.entities.parcels?.complete)return;
  if(window.RobertiNativeRPC?.hasOpenEditor?.())resumeParcelTimer=setTimeout(resume,350);
  else loadRoute();
 }
 resumeParcelTimer=setTimeout(resume,350);
}
async function loadEntity(entity,force=false,mode='initial'){
 if(entity==='maintenance'){if(force)MaintenanceUI.reload(true);else MaintenanceUI.route(currentPage==='parcel'?app.records.find(p=>p.id===activeId):null);return;}
 if(!app.session)return;
 if(browsing(entity))return loadBrowsePage(entity,force);
 const scope=entityScope(entity),previous=app.entities[entity];
 const existing=entityRequests.get(entity);
 if(existing&&!existing.key&&existing.scope===scope&&existing.session===app.session){existing.stop=false;return existing.completion;}
 const previousMatches=previous&&!previous.browseKey&&(!previous.scopeKey||(previous.scopeKey||'')===scope);
 const stale=previousMatches&&staleRecordViews.has(previous);
 if(!force){
  if(previousMatches&&app.errors[entity])return;
  if(previousMatches&&previous.complete===true&&!stale&&!app.errors[entity]){
   if(existing)cancelEntityRead(entity);
   return;
  }
  const sharedDirectory=entity==='parcels'&&!scope&&!previous&&!existing?window.RobertiNativePaneDirectory?.():null;
  if(sharedDirectory){
   app.entities.parcels=sharedDirectory;rememberRecordView(entity,sharedDirectory);transformRecords();render();return;
  }
  const cached=cachedRecordView(entity,scope)||(scope?cachedRecordView(entity,''):null);
  if(cached){
   cancelEntityRead(entity);
   app.entities[entity]=cached;delete app.errors[entity];
   render();return;
  }
 }
 const reload=force||stale;
 if(reload)invalidateRecordViews(entity,{cancel:false,scope});
 const exactScope=previous&&(previous.scopeKey||'')===scope;
 const native=RobertiNative.active();
 const request={scope,session:app.session,refreshing:!!(reload&&previousMatches),controller:new AbortController()};
 if(existing)cancelEntityRead(entity);
 let finish;request.completion=new Promise(resolve=>{finish=resolve;});
 entityRequests.set(entity,request);app.loading.add(entity);recordProgress.delete(entity);delete app.errors[entity];
 request.timeout=new Promise((_,reject)=>{request.timer=setTimeout(()=>{const error=new Error('Records took too long to load. Existing records were kept. Choose Retry.');error.status=504;reject(error);request.controller.abort();},Math.min(180000,Math.max(250,Number(window.ROBERTI_NEXT_LOAD_TIMEOUT_MS)||180000)));});
 if(previous&&!previousMatches)delete app.entities[entity];render();
 const current=()=>app.session===request.session&&entityRequests.get(entity)===request;
 try{
  // Give FileMaker's window time to paint before starting a client-side script.
  if(native)await recordTurn(35);
  if(!current()||request.stop)return;
  if(native&&window.ROBERTI_NATIVE_PROTOCOL!==2){
   const data=await Promise.race([api('/records/'+entity,{signal:request.controller.signal}),request.timeout]);if(!current())return;
   app.entities[entity]={...data,scopeKey:scope,complete:true};rememberRecordView(entity,app.entities[entity]);if(entity==='parcels')transformRecords();return;
  }
  let collection=!reload&&exactScope?entityCollections.get(entity):null;
  if(!collection){
   const owner=request.session,fetchPage=(parcelKey,offset,limit,signal,cursor)=>{
    const result=api('/records/'+entity+'?'+new URLSearchParams({page:'1',parcelKey,offset,limit,...(cursor?{cursor}:{})}),{signal:signal||entityRequests.get(entity)?.controller.signal,...(reload?{cache:'no-store'}:{}),reportRead:RobertiNative.active()&&entity==='parcels'&&scope===''&&entityRequests.get(entity)?.reportRead===true});
    if(native&&entity==='parcels'&&offset===1)collection.nativeGeneration=window.RobertiNativeRPC?.generation?.();
    return result;
   };
   // Large metadata reads share the source with interactive tabs and previews.
   // Avoid launching speculative calls that would keep running on FileMaker
   // after the user moves to another section.
   const reader=!native&&!['diary','documents'].includes(entity)
    ?RecordCache.orderedPages(fetchPage,{signal:request.controller.signal,canRead:()=>app.session===owner&&entityRequests.get(entity)?.scope===scope})
    :fetchPage;
   collection=new MaintenanceModel.Collection([scope],reader);entityCollections.set(entity,collection);
  }
  collection.fetchPage.setSignal?.(request.controller.signal);
  while(!collection.done&&!request.stop){
   // Park an automatic foreground scan at a verified page boundary. Closing the
   // editor resumes the same collection, even after a long editing session.
   if(window.RobertiFileMakerHost && entity==='parcels' && collection.rows.length && !reload
     && mode==='initial' && !request.reportRead && window.RobertiNativeRPC?.hasOpenEditor?.()){
    resumeDirectoryAfterEdit(request.session);break;
   }
   const limit=!request.refreshing&&collection.rows.length===0?RecordCache.initialBatchSize:RecordCache.batchSize;
   await Promise.race([collection.next(limit,{signal:request.controller.signal}),request.timeout]);if(!current())return;
   recordProgress.set(entity,{loaded:collection.rows.length,total:collection.capability.total});
   RobertiWorkspaceReports.progress({entity,parcelKey:scope,loaded:collection.rows.length,total:collection.capability.total});
   // A refresh is staged until the entire replacement is validated. Users
   // keep their old rows, search, page, scroll and open forms in the meantime.
   if(!request.refreshing||collection.done){
    const retained=!reload?new Map((app.entities[entity]?.records||[]).map(row=>[row.recordId,row])):new Map();
    const metadata=entity==='parcels'&&!Object.hasOwn(collection.capability,'propertyLinks')&&app.entities.parcels?.propertyLinks?{propertyLinks:app.entities.parcels.propertyLinks}:{};
    app.entities[entity]={...collection.capability,...metadata,records:collection.rows.map(row=>retained.get(row.recordId)||row),scopeKey:scope,complete:collection.done};
    if(collection.done){
     if(native&&entity==='parcels')app.entities[entity].nativeGeneration=collection.nativeGeneration;
     rememberRecordView(entity,app.entities[entity]);
    }
    if(entity==='parcels'){
     transformRecords();
     if(currentPage==='maintenance'||currentPage==='parcel'&&tab==='maintenance')loadEntity('maintenance');
    }
    if(recordLoadVisible(entity))render();
   }else renderConnection();
   if(request.stop){collection.fetchPage.pause?.();break;}
   if(!collection.done)await recordTurn(native?120:0);
   if(!current())return;
  }
  if(request.refreshing&&!collection.done)entityCollections.delete(entity);
 }catch(error){if(!current())return;request.controller.abort();entityCollections.get(entity)?.fetchPage.pause?.();entityCollections.delete(entity);if(error.status===401){sessionExpired();return;}if([403,404].includes(error.status)){invalidateRecordViews(entity,{cancel:false,scope});delete app.entities[entity];if(entity==='parcels')transformRecords();}app.errors[entity]=error.message;}
 finally{clearTimeout(request.timer);try{if(current()){entityRequests.delete(entity);app.loading.delete(entity);recordProgress.delete(entity);if(recordLoadVisible(entity))render();else renderConnection();}}finally{finish();}}
}
function collectionProgress(){
 // Progress belongs in a stable footer, so arriving batches cannot shift rows.
 return '';
}

let gisRequest=null;
function loadGIS(){ app.gisError='Public sample boundaries unavailable'; }
window.RobertiNextCollections={async snapshot(entity,account,csrf){
 if(!['parcels','tenancy'].includes(entity)||!app.session||csrf!==app.session.csrf||String(account).toLowerCase()!==app.session.account.toLowerCase())return null;
 const session=app.session,pending=entityRequests.get(entity);
 if(pending?.session===session&&pending.scope==='')await pending.completion;
 if(app.session!==session)return null;
 const current=app.entities[entity],page=!current?.scopeKey&&!staleRecordViews.has(current)?current:cachedRecordView(entity,'');
 if(!page||page.complete!==true||(page.scopeKey||'')!==''||page.records.length!==page.total||app.errors[entity])return null;
 return JSON.parse(JSON.stringify(page));
}};
function startSession(session){
 if (document.querySelector('.next-page[data-section="reports"]')) mainTemplate=null;
 RobertiAgentPortal.reset();RobertiWorkspaceReports.release();MaintenanceUI.reset();DocPreview.clearCache();RecordCache.clear();entityViews.clear();parcelListViews.clear();app.selected.clear();parcelLookupRecords=null;parcelLookup.clear();stopRecordReads();entityRequests.clear();entityCollections.clear();clearRecordViews();recordProgress.clear();app.loading.clear();app.session=session;RobertiAccess.apply(session,session);session.canAssign=RobertiAccess.can(session,'assignment.manage');session.canManageStaff=RobertiAccess.can(session,'staff.edit');app.entities={};app.records=[];app.gis=null;app.gisError='';app.errors={};app.history=[];app.notice='';RobertiSync.reset();RobertiSettings.start(session);render();if(RobertiNative.active()&&currentPage==='reports'&&window.ROBERTI_NATIVE_REPORT_HTML)return;loadRoute();}
