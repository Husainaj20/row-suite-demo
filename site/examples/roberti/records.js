/* Roberti Next domain feature: records.js */
function relatedKeys(row){const f=row.fieldData;return [...new Set([field(f,'roberti primary key'),field(f,'RID')].flatMap(v=>String(v||'').split(/[\r\n]+/)).map(v=>v.trim()).filter(Boolean))];}
function maintenanceMatches(row,p){const key=app.entities.parcels?.propertyLinks?.[p.id];return typeof key==='string'&&!!key&&String(field(row.fieldData,'parcelPropNo')).trim()===key;}
function relatedRows(entity,p){const rows=(app.entities[entity]?.records||[]).filter(row=>entity!=='diary'||!DiaryUI.removed(row));if(!p)return rows;return rows.filter(r=>entity==='maintenance'?maintenanceMatches(r,p):relatedKeys(r).includes(p.id));}
let parcelLookupRecords,parcelLookup=new Map();
function relatedParcel(row){if(parcelLookupRecords!==app.records){parcelLookupRecords=app.records;parcelLookup=new Map(app.records.map(p=>[p.id,p]));}for(const key of relatedKeys(row)){const parent=parcelLookup.get(key);if(parent)return parent;}return MaintenanceModel.parents(row,app.records,app.entities.parcels?.propertyLinks||{})[0];}

const entityViews=new Map();
const entityRecordWindow=ProgressiveLoading.createWindow(record=>record.recordId);
const browseSorts={documents:[['name','Filename'],['recent','Newest first']],diary:[['recent','Newest first'],['oldest','Oldest first']]};
const browseEnabled=entity=>!RobertiNative.active()&&app.session?.recordBrowsing?.includes(entity)&&Object.hasOwn(browseSorts,entity);
const browsing=entity=>currentPage===entity&&browseEnabled(entity);
function browseView(entity){
 const key=entity+'|all';
 if(!entityViews.has(key))entityViews.set(key,{query:'',page:0,sort:browseSorts[entity][0][0]});
 return entityViews.get(key);
}
function browseParams(entity){
 const view=browseView(entity),size=entityPageSize(entity);
 return new URLSearchParams({browse:1,q:view.query.trim(),sort:view.sort,offset:view.page*size+1,limit:size});
}
async function loadBrowsePage(entity,force=false,{confirmedChange=false}={}){
 const params=browseParams(entity),key=params.toString(),accepted=app.entities[entity];
 const existing=entityRequests.get(entity);
 if(existing?.key===key&&!confirmedChange)return existing.completion;
 if(!force&&accepted?.browseKey===key&&!staleRecordViews.has(accepted)&&!app.errors[entity])return;
 if(existing)cancelEntityRead(entity);
 if(force)RecordCache.invalidate(entity,'');
 if(accepted?.browseKey!==key)delete app.entities[entity];
 const owner=app.session,controller=new AbortController(),job={scope:'',key,session:owner,controller,refreshing:accepted?.browseKey===key};
 entityRequests.set(entity,job);app.loading.add(entity);delete app.errors[entity];render();
 const current=()=>app.session===owner&&entityRequests.get(entity)===job&&browsing(entity);
 job.completion=(async()=>{
  try{
   const timeout=AbortSignal.timeout(75000);
   let data;
   try{data=await api('/records/'+entity+'?'+params,{signal:AbortSignal.any([controller.signal,timeout]),...(force?{cache:'no-store'}:{})});}
   catch(error){if(timeout.aborted&&!controller.signal.aborted)throw new Error('This page took too long to load. Choose Retry.');throw error;}
   if(!current())return;
   const offset=Number(params.get('offset')),size=entityPageSize(entity);
   if(data.browse!==true||data.offset!==offset||data.sort!==params.get('sort')||data.query!==params.get('q')||
      !Number.isInteger(data.total)||data.total<0||!Array.isArray(data.records)||data.records.length!==Math.min(size,Math.max(0,data.total-offset+1)))throw new Error('FileMaker returned an unexpected list page. Choose Retry.');
   const page=browseView(entity);
   if(page.page>0&&offset>data.total){
    page.page=Math.max(0,Math.ceil(data.total/size)-1);
    entityRequests.delete(entity);return loadBrowsePage(entity);
   }
   app.entities[entity]={...data,browseKey:key,checkedAt:Date.now()};
   if(confirmedChange)showConfirmedRecordOrder(entity);
  }catch(error){
   if(!current())return;
   if(error.status===401){sessionExpired();return;}
   if([403,404].includes(error.status)){delete app.entities[entity];RecordCache.invalidate(entity);}
   app.errors[entity]=error.message;
  }finally{
   if(current()){entityRequests.delete(entity);app.loading.delete(entity);render();}
  }
 })();
 return job.completion;
}
function browseCollection(entity){
 const key=entity+'|all',view=browseView(entity),data=app.entities[entity];
 const current=data?.browseKey===browseParams(entity).toString();
 const pageRows=current?data.records:[],total=current?data.total:0;
 const visible=entityRecordWindow.select({viewKey:browseParams(entity).toString(),rows:pageRows,availableRows:pageRows});
 const {rows}=visible;
 const busy=app.loading.has(entity)||!!data?.browseKey&&!current,error=app.errors[entity],start=current?data.offset:0;
 const placeholder=entity==='documents'?'Search filenames, descriptions, types, or parcels':'Search diary notes, agents, addresses, or parcels';
 const controls=`<div class="toolbar"><input type="search" maxlength="120" class="entity-search" data-view="${key}" aria-label="Search ${entity}" placeholder="${placeholder}" value="${esc(view.query)}"><select data-browse-sort="${entity}" aria-label="Sort ${entity}">${browseSorts[entity].map(([value,label])=>`<option value="${value}" ${value===view.sort?'selected':''}>${label}</option>`).join('')}</select></div>`;
 const feedback=error?`<div class="notice" role="alert">${current?'Refresh failed. Showing previously loaded records. ':''}${esc(error)} ${button('Retry','retry',false,`data-entity="${entity}"`)}</div>`:busy&&current?'<div class="notice" role="status">Refreshing FileMaker records…</div>':'';
 const empty=current?'No records match this view.':error?'Records could not be loaded.':'Loading FileMaker records…';
 const pages=Math.max(1,Math.ceil(total/entityPageSize(entity)));
 const footer=current?`<div class="table-footer"><span>${total?start:0}–${total?start+rows.length-1:0} of ${total.toLocaleString()}</span><div>${button('Previous','entity-page',false,`data-view="${key}" data-page="${view.page-1}" ${view.page?'':'disabled'}`)} <span>Page ${view.page+1} of ${pages}</span> ${button('Next','entity-page',false,`data-view="${key}" data-page="${view.page+1}" ${view.page+1<pages?'':'disabled'}`)}</div></div>`:'';
 return {rows,controls,empty,footer:footer+(visible.staged?stagedRecordUpdate('related'):'')+feedback};
}
function entityPageSize(entity){return ['diary','documents'].includes(entity)?RecordCache.initialBatchSize:RecordCache.viewSize;}
function entityCollection(entity,parent){
 if(!parent&&browsing(entity))return browseCollection(entity);
 const key=entity+'|'+(parent?.id||'all');
 if(!entityViews.has(key))entityViews.set(key,{query:'',page:0});
 const view=entityViews.get(key),all=relatedRows(entity,parent),term=view.query.trim().toLowerCase();
 const sortColumn=entity==='diary'?{key:'diaryDate',type:'date',value:row=>row.fieldData['Diary Date']}:{key:'recordId',type:'number'};
 const matching=CivicUI.ListModel.derive(all,{query:term,filters:{},sort:sortColumn.key,page:0,pageSize:250,direction:entity==='diary'?-1:1},{identity:'recordId',columns:[sortColumn],search:row=>Object.values(row.fieldData).join(' ')}).matching;
 const size=entityPageSize(entity),pages=Math.max(1,Math.ceil(matching.length/size));view.page=Math.min(view.page,pages-1);
 const start=view.page*size;
 const visible=entityRecordWindow.select({viewKey:JSON.stringify([key,term,view.page]),rows:matching.slice(start,start+size),availableRows:matching});
 const {rows}=visible;
 const incomplete=app.entities[entity]?.complete===false,busy=app.loading.has(entity);
 const feedback=(app.errors[entity]?note(esc(app.errors[entity])+' '+button('Retry','retry',false,`data-entity="${entity}"`)):'')+
  (incomplete?note(all.length.toLocaleString()+' of '+Number(app.entities[entity].total||all.length).toLocaleString()+' loaded. '+(busy?'Loading remaining records automatically. ':'Loading paused. ')+(!busy?button(term?'Search remaining records':'Load remaining records','entity-load-all',false,`data-entity="${entity}"`):'')+(busy?button('Stop loading','entity-stop',false,`data-entity="${entity}"`):'')):'');
 const controls=`<div class="toolbar"><input type="search" class="entity-search" data-view="${esc(key)}" aria-label="Search ${esc(entity)}" placeholder="Search these records" value="${esc(view.query)}"><span class="metadata">${matching.length.toLocaleString()} of ${all.length.toLocaleString()} ${incomplete?'loaded ':''}records</span></div>`;
 const footer=`<div class="table-footer"><span>${matching.length?start+1:0}–${start+rows.length} of ${matching.length.toLocaleString()}</span><div>${button('Previous','entity-page',false,`data-view="${esc(key)}" data-page="${view.page-1}" ${view.page?'':'disabled'}`)} <span>Page ${view.page+1} of ${incomplete&&!term?Math.max(pages,Math.ceil(app.entities[entity].total/size)):pages}${incomplete&&term?' loaded':''}</span> ${button('Next','entity-page',false,`data-view="${esc(key)}" data-page="${view.page+1}" ${view.page+1<pages||incomplete&&!busy?'':'disabled'}`)}</div></div>`;
 return {rows,controls,empty:incomplete?'No loaded records match this view.':'',footer:footer+(visible.staged?stagedRecordUpdate('related'):'')+feedback};
}

function nativeAction(label='Open in FileMaker'){if(RobertiNative.active())return button('Original FileMaker screens','native-original');return `<a class="native-link" href="${nativeURL}">${esc(label)}</a>`;}
function entityPage(entity,p=null){if(entity==='maintenance')return MaintenanceUI.html(p);if(entity==='documents')return workspaceDocumentsPage(p);const config={tenancy:['Tenants & buyers','Related household records and buyer selections.',['Full Name','Phone Number','Eligibility','buyer']],diary:['Diary','Dated notes, conversations, and follow-ups.',['Diary Date','Agent Name','Diary Entry']],documents:['Documents & media','Document metadata from the Media layout.',['Filename','Media Type','document creation date','Description']],maintenance:['Maintenance & repairs','Inspection requests and completion dates.',['parcelPropNo','addressCity','Maintenance request','date Complete Inspection']],staff:['Staff directory','Employee records available to your account.',['Full Name','Title','Contact No','Email Id']] }[entity];
 const error=!p&&browsing(entity)?'':entityState(entity);const capability=app.entities[entity]?RobertiAccess.page(app.session,entity,app.entities[entity]):null;const actions=capability?.canCreate?button(entity==='diary'?'Add diary entry':entity==='documents'?'Add document':entity==='maintenance'?'Add maintenance request':'Add tenant','create',true,`data-entity="${entity}" ${p?`data-id="${esc(p.id)}"`:''}`):'';
 if(entity==='diary'){
  const collection=entityCollection(entity,p);
  const heading=p?'<div class="section-title"><h2>Diary</h2>'+actions+'</div>':header('Diary',config[1],actions);
  const entries=collection.rows.map(row=>{
   const f=row.fieldData,parent=p||relatedParcel(row),attrs=`data-entity="diary" data-id="${esc(row.recordId)}"`;
   const property=p?'':parent?`<a href="#parcel/${encodeURIComponent(parent.id)}/diary">${esc(parent.address||parent.parcel)}</a>`:esc(field(f,'Parcel Number')||'Property unavailable');
   const options=button('Details','record-details',false,attrs)+(capability?.editableFields.length&&DiaryUI.canEdit(app.session,row)?button('Edit','edit-related',false,attrs):'')+DiaryUI.rowActions(app.session,row,capability);
   return `<article class="diary-entry-card" ${progressiveRowKey("diary",row.recordId)}><header><div><h3>${esc(dateText(field(f,'Diary Date')))}</h3><p>${esc(field(f,'Agent Name')||'Agent not recorded')}${property?' · '+property:''}</p></div><div class="diary-entry-actions">${options}</div></header><p class="diary-entry-body">${esc(field(f,'Diary Entry')||'No note recorded.')}</p>${RobertiCreate.attachments(row)}</article>`;
  }).join('');
  return heading+(error||collection.controls+'<div class="next-diary-feed">'+(entries||`<p class="muted" role="status">${esc(collection.empty||'No diary entries match this view.')}</p>`)+'</div>'+collection.footer);
 }
 const collection=entityCollection(entity,p),rows=collection.rows;const linkNotice=entity==='maintenance'&&p&&!app.entities.parcels?.propertyLinks?.[p.id]?note('A maintenance property link has not been verified for this parcel and unit. Its maintenance history cannot be confirmed yet.'):'';const content=error||(collection.controls+table([...(p||entity==='staff'?[]:['Parcel']),...config[2].map(esc),''],rows.map(row=>{const parent=relatedParcel(row);return `<tr ${progressiveRowKey(entity,row.recordId)}>${p||entity==='staff'?'':`<td>${parent?`<a href="#parcel/${encodeURIComponent(parent.id)}/overview">${esc(parent.parcel)}</a>`:esc(field(row.fieldData,'Parcel Number','parcelPropNo')||'Not linked')}</td>`}${config[2].map(name=>`<td class="record-note">${esc(name==='Diary Date'?dateText(field(row.fieldData,name)):name==='buyer'?(Number(field(row.fieldData,name))===1?'Yes':'No'):name==='Full Name'?display(field(row.fieldData,name)||field(row.fieldData,'housing entity name')):display(field(row.fieldData,name)))}</td>`).join('')}<td>${button('Details','record-details',false,`data-entity="${entity}" data-id="${esc(row.recordId)}"`)}${entity==='documents'?(field(row.fieldData,'Media Entry')?button('Download','download',false,`data-id="${esc(row.recordId)}"`):capability.canUpload?button('Attach file','attach-file',false,`data-id="${esc(row.recordId)}"`):''):''}${entity==='tenancy'?button('Household'+(app.entities.households?' ('+householdMembers(row).length+')':''),'manage-household',false,`data-id="${esc(row.recordId)}"`):''}${capability.editableFields.length?button('Edit','edit-related',false,`data-entity="${entity}" data-id="${esc(row.recordId)}"`):''}${entity==='tenancy'&&capability.canDelete?button('Delete','delete-tenant',false,`data-id="${esc(row.recordId)}"`):''}</td></tr>`;}).join(''),'',collection.empty)+collection.footer);
 return (p?`<div class="section-title"><div><h2>${config[0]}</h2><p class="muted">${config[1]}</p></div>${actions}</div>`:entity==='staff'?`<div class="section-title"><h2>${config[0]}</h2></div>`:header(config[0],config[1],actions))+linkNotice+content+(entity==='documents'?note('Create document metadata, then attach a file up to 20 MB. Existing attachments are preserved; upload a new document for a new version.'):entity==='maintenance'?note('Maintenance requests are linked to the verified parcel and unit. Record the work description and update the service dates as work progresses.'):'');}
function facts(items){return CivicUI.FactGrid({items});}
function allFieldsDisclosure(row,open=false){return CivicUI.FieldDetails({fields:Object.entries(row.fieldData||{}),open});}
function openRecordDetails(entity,id){
 const row=app.entities[entity]?.records.find(row=>row.recordId===id);if(!row)return;
 const parent=entity==='parcels'?app.records.find(p=>p.record.recordId===id):relatedParcel(row);
 const title=entity==='diary'?'Diary entry':entity==='tenancy'?'Tenant / buyer':entity==='staff'?'Staff member':entity==='documents'?'Document':'Record';
 const writable=RobertiAccess.can(app.session,entity+'.edit')&&app.entities[entity]?.editableFields.length&&(entity!=='diary'||DiaryUI.canEdit(app.session,row));
 const edit=writable?button('Edit '+title.toLowerCase(),'edit-related',true,`data-entity="${entity}" data-id="${esc(id)}"`):'';
 const groups=RobertiSections.relatedForms[entity]||[];
 const cards=groups.map(([label,names])=>{
  const items=names.filter(name=>hasField(row.fieldData,name)).map(name=>{
   const value=field(row.fieldData,name);
   return [WorkspaceDesign.labelFor(name),name==='buyer'&&value!==''?(Number(value)===1?'Yes':'No'):WorkspaceDesign.isDate(name)?dateText(value):value];
  });
  return items.length?`<section class="next-field-card"><h3>${esc(label)}</h3>${facts(items)}</section>`:'';
 }).join('');
 info(title+' details',`<div class="next-related-details">${parent?`<p class="ui-muted">${esc(parent.parcel)} · ${esc(parent.address)}</p>`:''}${edit}${cards}${entity==='diary'?RobertiCreate.attachments(row):''}${allFieldsDisclosure(row,!cards)}</div>`);RobertiCreate.hydrate(document);
}
document.addEventListener('input',event=>{
 if(!event.target.matches('[data-all-fields-search]'))return;
 const query=event.target.value.trim().toLowerCase();
 event.target.closest('.all-record-fields').querySelectorAll('[data-field-filter]').forEach(row=>{row.hidden=!row.dataset.fieldFilter.includes(query);});
});
function savedHistory(parent){
 const state=entityState('diary');
 if(state)return '<h2>Saved workspace changes</h2>'+state;
 const rows=relatedRows('diary',parent).filter(row=>String(field(row.fieldData,'Diary Entry')).startsWith('Workspace '));
 rows.sort((a,b)=>Number(b.recordId)-Number(a.recordId));
 return '<h2>Saved workspace changes</h2><p class="muted">Changes made through this workspace are saved in the parcel diary. Earlier notes and native FileMaker entries remain in the Diary tab.</p>'+ (rows.length?rows.map(row=>`<article class="surface"><p class="metadata">${esc(dateText(field(row.fieldData,'Diary Date')))} · ${esc(field(row.fieldData,'Agent Name'))}</p><p class="record-note">${esc(field(row.fieldData,'Diary Entry'))}</p></article>`).join(''):'<div class="empty">No saved workspace changes for this parcel yet.</div>');
}
function formControl(name,values,entity,isDate){
 const value=field(values,name);
 if(name==='buyer')return CivicUI.Select({name,value:String(value),options:[{value:'0',label:'No'},{value:'1',label:'Yes'}]});
 const multiline=/Notes|Diary Entry|Description|Maintenance request|requestDescription|commentsSpecificsDeficincies/.test(name);
 const numeric=['Units','Stories','Bedrooms','bathrooms','Car garage','Car port','Area','Appraised Value','Calculated Value','valueinUse','acquisition price','numberOfTenants'].includes(name);
 return CivicUI.Field({name,type:multiline?'textarea':isDate(name)?'date':numeric?'number':/email/i.test(name)?'email':'text',value:isDate(name)?dateInput(value):value,required:name==='Diary Entry'||entity==='tenancy'&&['Eligibility','priority'].includes(name),attributes:numeric?{step:'any',min:0}:{}});
}
