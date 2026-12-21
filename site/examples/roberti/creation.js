/* Roberti mappings and source rules. Civic UI owns the reusable workflow/layout. */
window.RobertiCreate=(()=>{
 const UI=CivicUI,MAX=20*1024*1024;
 const group=(label,fields)=>({label,fields:fields.map(field=>typeof field==='string'?{name:field,label:field}:field)});
 const integer=(name,label=name)=>({name,label,type:'number',attributes:{min:0,step:1}});
 const decimal=(name,label)=>({name,label,type:'number',attributes:{min:0,step:'any'}});
 const date=(name,label)=>({name,label,type:'date'});
 const propertySchema=[
  group('Address',[
   {name:'_addressSearch',label:'Find an address',type:'search',wide:true,description:'Choose a suggestion to fill the address below.',attributes:{'data-dropdown-list':'property-address-options',role:'combobox','aria-expanded':'false','aria-autocomplete':'list',autocomplete:'off'}},
   {name:'Street Number',label:'Street number',required:true},{name:'Street Name',label:'Street name',required:true},
   {name:'City',label:'City',required:true},{name:'Zipcode',label:'ZIP code',attributes:{inputmode:'numeric'}}
  ]),
  group('Parcel identity',[{name:'Parcel',label:'Parcel number',required:true},{name:'Unit',label:'Unit / disposal unit'},
   {name:'Residence',label:'Property type',options:[{value:'',label:'Loading FileMaker types…'}]},
   {name:'Record Status',label:'Record status'},integer('Units','Number of units')]),
  group('Building & condition',[integer('Stories'),integer('Bedrooms'),decimal('bathrooms','Bathrooms'),
   integer('Car garage','Garage spaces'),integer('Car port','Carport spaces'),decimal('Area','Area'),
   'Boarded','Condition',{name:'vacant',label:'Vacant'},date('Date Inspected','Date inspected'),'Contractor']),
  group('Valuation',[decimal('Appraised Value','Appraised value'),decimal('Calculated Value','Calculated value'),
   decimal('valueinUse','Value in use'),decimal('acquisition price','Acquisition price')]),
  group('Repairs and sales',[date('repair start','Repair start'),date('repair end','Repair end'),
   date('offers made date','Offer date'),date('purchaseSale Date','Purchase or sale date'),
   date('ctc scheduled','CTC scheduled'),date('ctc approved','CTC approved'),
   date('escrow open','Escrow opened'),date('escrow close','Escrow closed'),{name:'escrow company',label:'Escrow company'}]),
  group('Record notes',[{name:'Notes',label:'Notes',type:'textarea',wide:true,attributes:{maxlength:20000}}])
 ];
 const definitions={
  parcels:{title:'New property',description:'Add the address and any details you have now.',label:'Create property',
   fields:propertySchema.flatMap(section=>section.fields.map(field=>field.name)).filter(name=>!name.startsWith('_')),schema:propertySchema},
  tenancy:{title:'New tenant / buyer',description:'Add a person or organization to the selected property.',label:'Create tenant / buyer',fields:['First Name','Last Name','housing entity name','Phone Number','Email','Eligibility','priority','buyer','numberOfTenants'],schema:[{label:'Person or organization',fields:[{name:'First Name',label:'First name'},{name:'Last Name',label:'Last name'},{name:'housing entity name',label:'Organization / housing entity'},{name:'Phone Number',label:'Phone',type:'tel'},{name:'Email',label:'Email',type:'email'}]},{label:'Tenancy & buyer details',fields:[{name:'Eligibility',label:'Eligibility',required:true},{name:'priority',label:'Priority',required:true},{name:'buyer',label:'Selected buyer',options:[{value:'0',label:'No'},{value:'1',label:'Yes'}]},{name:'numberOfTenants',label:'Household size',type:'number',attributes:{min:0,step:1}}]}]},
  diary:{title:'New diary entry',description:'Record the contact or event and keep its supporting files together.',label:'Create diary entry',files:true,fields:['Diary Date','Diary Entry'],schema:[{label:'Diary entry',fields:[{name:'Diary Date',label:'Entry date',type:'date',required:true},{name:'Diary Entry',label:'Entry',type:'textarea',wide:true,required:true,attributes:{maxlength:20000}}]}]},
  documents:{title:'Upload documents',description:'Choose one file or a batch. Each file gets its own document record.',label:'Save documents',files:true,fields:['Description','Media Type','document creation date'],schema:[{label:'Document details',fields:[{name:'Description',label:'Shared description',type:'textarea',wide:true,attributes:{maxlength:20000}},{name:'Media Type',label:'Document type / category'},{name:'document creation date',label:'Document date',type:'date'},{name:'_mode',label:'Create',options:[{value:'files',label:'Upload files'},{value:'metadata',label:'Empty document record (attach later)'}]}]}]}
 };
 const components=Object.fromEntries(Object.entries(definitions).map(([id,d])=>[id,UI.defineRecordCreator({id,title:d.title,description:d.description,schema:d.schema,attachments:!!d.files,submitLabel:d.label})]));
 const sessions=new WeakMap(),addressOptions=new WeakMap();let active=null;
 function store(session){if(!sessions.has(session))sessions.set(session,{flows:new Map(),created:new Map(),attachments:new Map(),attachmentQueue:[],attachmentReads:0,attachmentControllers:new Set()});return sessions.get(session);}
 function reject(message,status=422){const e=new Error(message);e.status=status;e.definite=true;e.stopBatch=[401,403].includes(status);return e;}
 function allowed(entity){return !!app.session&&RobertiAccess.can(app.session,entity+'.create')&&(entity!=='parcels'||app.session.features?.propertyCreation===1);}
 function assertOwner(owner,entity){if(app.session!==owner)throw reject('The signed-in session changed. Your draft is retained.',401);if(!allowed(entity))throw reject('Creation is not enabled for this connection and account.',403);}
 function permissionBanner(entity){return allowed(entity)?'':`<strong>Creation unavailable</strong><p>${esc(RobertiAccess.reason(app.session))}</p>`;}
 function addressSuggestions(){
  const rows=new Map();
  const add=(number,street,city,zip,unit)=>{
   const fields=[number,street,city,zip,unit].map(value=>String(value||'').trim());
   if(!fields[0]||!fields[1]||!fields[2])return;
   const label=fields[0]+' '+fields[1]+(fields[4]?', Unit '+fields[4]:'')+', '+fields[2]+(fields[3]?' '+fields[3]:'');
   if(!rows.has(label))rows.set(label,fields);
  };
  for(const {record} of app.records){
   const f=record.fieldData;
   add(f['Street Number'],f['Street Name'],f.City,f.Zipcode,f.Unit);
  }
  for(const {properties:p} of Object.values(app.gis?.features||{})){
   const match=String(p?.SITE_ADDR||'').match(/^(\d+[A-Za-z]?)\s+(.+)$/);
   if(match)add(match[1],match[2],p.SITE_CITY,'');
  }
  return rows;
 }
 function refreshAddressOptions(){
  const list=document.getElementById('property-address-options');
  if(!list)return;
  const rows=addressSuggestions();
  addressOptions.set(list,rows);
  list.innerHTML=[...rows.keys()].map(value=>`<option value="${esc(value)}"></option>`).join('');
 }
 function applyAddress(event){
  if(event.target.name!=='_addressSearch'||active?.flow.entity!=='parcels')return;
  const values=addressOptions.get(document.getElementById(event.target.dataset.dropdownList))?.get(event.target.value);
  if(!values)return;
  const form=event.target.form;
  const retained=fillSuggestedAddress(form,values);
  let status=form.querySelector('[data-address-feedback]');
  if(!status){
   status=document.createElement('small');status.dataset.addressFeedback='';status.setAttribute('role','status');event.target.parentElement.append(status);
  }
  status.textContent=retained.length?'Review the existing '+retained.join(' and ')+'. The address match did not supply these details.':'';
  active.flow.controller.setValues(Object.fromEntries(new FormData(form)));
 }
 function fillSuggestedAddress(form,parts){
  const retained=[];
  ['Street Number','Street Name','City','Zipcode','Unit'].forEach((name,index)=>{
   const input=form.elements.namedItem(name);
   if(!input)return;
   if(parts[index])input.value=parts[index];
   else if(input.value)retained.push(name==='Zipcode'?'ZIP code':name.toLowerCase());
  });
  return retained;
 }
 async function propertyTypes(){
  if(window.ROBERTI_NEXT_FIXTURE)return ['SFR','MFR','Apt bldg.','Non-profit','commercial','vacant lot'].map(value=>({value,label:value}));
  const {options}=await api('/property-types',{cache:'no-store'});
  if(!Array.isArray(options))throw new Error('Invalid property type list');
  return options;
 }
 async function refreshPropertyTypes(){
  const opened=active;
  if(opened?.flow.entity!=='parcels')return;
  const type=opened.schema.flatMap(section=>section.fields).find(field=>field.name==='Residence');
  let message='Select a type';
  let options=[];
  try{options=await propertyTypes();}
  catch{message='Types unavailable. Refresh the list to try again.';}
  if(active!==opened)return;
  type.options=[{value:'',label:message},...options];
  opened.view.render();
  refreshAddressOptions();
 }
 function receipt(result){const record=result?.record;if(!record||!/^\d+$/.test(String(record.recordId))||!/^\d+$/.test(String(record.modId))||!record.fieldData){const e=new Error('The saved record was not fully confirmed. Check the source before another attempt.');e.receipt=record?{record}:null;throw e;}return {id:String(record.recordId),version:String(record.modId),record};}
 function adopt(owner,entity,stored){
  if(app.session!==owner)return;const row=stored.record,bag=store(owner);bag.created.set(entity+':'+row.recordId,row);
  const request=entityRequests.get(entity);if(request){request.controller?.abort();entityRequests.delete(entity);entityCollections.delete(entity);app.loading.delete(entity);recordProgress.delete(entity);}
  const page=app.entities[entity];if(!page)return;
  const parentKey=String(field(row.fieldData,entity==='documents'?'roberti primary key':'RID'));
  if(page.scopeKey&&page.scopeKey!==parentKey)return;
  const i=page.records.findIndex(r=>r.recordId===row.recordId);if(i>=0)page.records[i]=row;else if(!page.browseKey){page.records.push(row);if(Number.isInteger(page.total))page.total++;}
  showConfirmedRecordOrder(entity);
  if(entity==='parcels')transformRecords();
 }
 function sourceError(error){if([400,401,403,404,409,413,422].includes(error.status))error.definite=true;if([401,403].includes(error.status))error.stopBatch=true;return error;}
 function toBase64(file){return new Promise((yes,no)=>{const reader=new FileReader();reader.onload=()=>yes(String(reader.result).split(',')[1]);reader.onerror=()=>no(new Error('The selected file could not be read.'));reader.readAsDataURL(file);});}
 function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
 function parentFor(values){return app.records.find(p=>p.record.recordId===String(values._parent));}
 function canAttachDiary(owner,row){
  return owner?.features?.diaryAttachments===1 && DiaryUI.canEdit(owner,row)
   && !!owner.account && String(field(row.fieldData,'CreatedBy')||'').toLowerCase()===owner.account.toLowerCase()
   && allowed('diary') && RobertiAccess.can(owner,'documents.create') && RobertiAccess.can(owner,'documents.upload')
   && !!field(row.fieldData,'PrimaryKey') && !!field(row.fieldData,'RID');
 }
 function diaryLinkMatches(doc,parentKey,diaryKey){
  return !!parentKey && !!diaryKey && field(doc.fieldData,'roberti primary key')===parentKey && field(doc.fieldData,'RobertiDiaryKey')===diaryKey;
 }
 function adapter(entity,owner,existing){
  const definition=definitions[entity];
  function context(values){const p=parentFor(values);if(entity!=='parcels'&&!p)throw reject('Select a property from the list.');return p;}
  function fields(values){return Object.fromEntries(definition.fields.filter(name=>Object.hasOwn(values,name)).map(name=>[name,String(values[name])]))}
  async function createDocument(row,primary,values){
   assertOwner(owner,entity);if(!RobertiAccess.can(owner,'documents.create')||!RobertiAccess.can(owner,'documents.upload'))throw reject('Document creation and upload access are required.',403);
   if(existing && entity==='documents')return receipt({record:existing});
   const p=context(values);const data={...Object.fromEntries(definitions.documents.fields.filter(name=>Object.hasOwn(values,name)).map(name=>[name,String(values[name])])),Description:row.note||values.Description||''};
   const body={parentRecordId:p.record.recordId,fieldData:data};
   if(entity==='diary' && existing){
    if(!canAttachDiary(owner,existing) || p.id!==field(existing.fieldData,'RID'))throw reject('You cannot attach a file to this diary entry.',403);
    primary=receipt({record:existing});
   }
   if(entity==='diary' && (!primary?.record || !field(primary.record.fieldData,'PrimaryKey') || field(primary.record.fieldData,'RID')!==p.id))throw reject('The diary entry and property could not be confirmed.',409);
   if(entity==='diary'){if(owner.features?.diaryAttachments!==1)throw reject('This FileMaker gateway does not support diary attachments.',403);body.diaryRecordId=primary?.id;body.diaryModId=primary?.version;}
   let saved;try{saved=receipt(await api('/records/documents',{method:'POST',body}));}catch(e){throw sourceError(e);}
   if(app.session!==owner){const e=new Error('The session changed after creation. Check the saved record.');e.receipt=saved;throw e;}
   if(entity==='diary'&&!diaryLinkMatches(saved.record,p.id,field(primary.record.fieldData,'PrimaryKey'))){const e=new Error('The diary-to-document link was not confirmed. No file was uploaded.');e.receipt=saved;throw e;}
   adopt(owner,'documents',saved);return saved;
  }
  return {
   validate(values,files){
    assertOwner(owner,entity);context(values);
    if(entity==='parcels'&&['Parcel','Street Number','Street Name','City'].some(name=>!String(values[name]||'').trim()))throw reject('Enter a parcel number and complete property address.');
    if(entity==='tenancy'&&![values['First Name'],values['Last Name'],values['housing entity name']].some(v=>String(v||'').trim()))throw reject('Enter a person or organization name.');
    if(entity==='tenancy'&&(!String(values.Eligibility||'').trim()||!String(values.priority||'').trim()))throw reject('Enter eligibility and priority.');
    if(entity==='diary'&&!existing&&(!values['Diary Date']||!String(values['Diary Entry']||'').trim()))throw reject('Enter a diary date and entry.');
    if(entity==='diary'&&files.length&&owner.features?.diaryAttachments!==1)throw reject('Diary attachment support is not installed. No entry or document was created.',403);
    if(entity==='documents'&&values._mode==='metadata'&&files.length)throw reject('Remove selected files or choose Upload files.');
    if(files.length&&!RobertiAccess.can(owner,'documents.upload'))throw reject('Your account cannot upload files.',403);
    if(entity==='documents'&&existing&&field(existing.fieldData,'Media Entry'))throw reject('This document already has a file. Create a new document to preserve it.',409);
   },
   async createRecord(values){
    assertOwner(owner,entity);const p=context(values),body={fieldData:fields(values),...(p?{parentRecordId:p.record.recordId}:{})};
    let saved,result;try{result=await api('/records/'+entity,{method:'POST',body});saved=receipt(result);}catch(e){throw sourceError(e);}
    if(app.session!==owner){const e=new Error('The session changed after creation. Check the saved record.');e.receipt=saved;throw e;}
    adopt(owner,entity,saved);
    if(result.refreshParcels&&entity!=='parcels')void loadEntity('parcels',true);
    if(result.refreshDiary&&entity!=='diary')delete app.entities.diary;
    return saved;
   },
   createAttachment:createDocument,
   async uploadAttachment(row){
    assertOwner(owner,entity);if(!RobertiAccess.can(owner,'documents.upload'))throw reject('Upload permission is unavailable.',403);
    const contentBase64=await toBase64(row.file);let saved;
    try{saved=receipt(await api('/records/documents/'+row.receipt.id+'/file',{method:'POST',body:{filename:row.file.name,modId:row.receipt.version,contentBase64}}));}catch(e){throw sourceError(e);}
    if(saved.id!==row.receipt.id||saved.version===row.receipt.version||!field(saved.record.fieldData,'Media Entry')||field(saved.record.fieldData,'Filename')!==row.file.name)throw new Error('The attachment was not confirmed. Check the saved document.');
    if(entity==='diary'&&!diaryLinkMatches(saved.record,field(row.receipt.record.fieldData,'roberti primary key'),field(row.receipt.record.fieldData,'RobertiDiaryKey')))throw new Error('FileMaker did not confirm this file on the selected diary entry. Check the saved document.');
    if(app.session!==owner){const e=new Error('The session changed after upload. Check the saved document.');e.receipt=saved;throw e;}
    adopt(owner,'documents',saved);return saved;
   },
   async checkAttachment(row,primary,values){
    assertOwner(owner,entity);const p=context(values);let offset=1,stored;
    do{const page=await api('/records/documents?'+new URLSearchParams({page:'1',parcelKey:p.id,offset,limit:50}),{cache:'no-store'});stored=page.records.find(r=>r.recordId===row.receipt.id);offset+=page.records.length;if(stored||offset>page.total||!page.records.length)break;}while(true);
    if(!stored)return {status:'unknown'};
    if(entity==='diary'&&!diaryLinkMatches(stored,p.id,field((existing||primary?.record)?.fieldData||{},'PrimaryKey')))return {status:'unknown'};
    const saved=receipt({record:stored});
    if(!field(stored.fieldData,'Media Entry'))return {status:'retryable',receipt:saved};
    const blob=await readDocumentFile(stored.recordId,owner);
    const hash=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await value.arrayBuffer()))].map(n=>n.toString(16).padStart(2,'0')).join('');
    return blob.size===row.file.size&&await hash(blob)===await hash(row.file)?{status:'complete',receipt:saved}:{status:'unknown'};
   }
  };
 }
 function open(entity,parent=null,existing=null){
  if(!definitions[entity]||!app.session||app.busy)return;
  const owner=app.session,bag=store(owner);let key=entity+'|'+(parent?.id||'choose')+'|'+(existing?.recordId||'new'),flow=bag.flows.get(key);
  if(flow?.controller.state.done){bag.flows.delete(key);flow=null;}
  // Changing entry points must not bypass a saved or uncertain workflow.
  // Resume its original context before permitting another creation of this type.
  const held=[...bag.flows.entries()].find(([,f])=>f.entity===entity&&!f.controller.state.done&&(f.controller.state.primary.receipt||f.controller.needsReview()||f.controller.state.files.some(file=>file.receipt)));
  if(held){[key,flow]=held;parent=flow.parent||parentFor(flow.controller.state.values)||null;existing=flow.existing;}
  const savedDiary=entity==='diary'&&!!existing;
  if(savedDiary&&(!canAttachDiary(owner,existing)||!parent||parent.id!==field(existing.fieldData,'RID'))){toast('You cannot attach files to this diary entry.');return;}
  if(!flow){
   const values={_parent:parent?.record.recordId||'',_mode:'files','Diary Date':today(),'document creation date':today(),buyer:'0'};
   const controller=components[entity].create({adapter:adapter(entity,owner,existing),values,primaryRequired:v=>!savedDiary&&(entity!=='documents'||v._mode==='metadata'),filesRequired:v=>savedDiary||entity==='documents'&&v._mode!=='metadata',maxFiles:existing&&!savedDiary?1:25,maxFileBytes:MAX,onChange:state=>{if(app.session===owner)app.busy=state.busy;}});
   flow={controller,entity,parent,existing};bag.flows.set(key,flow);
  }
  if(active?.view)active.view.dispose();const root=document.getElementById('dialog');root.classList.add('ui-composer-dialog');
  const source=definitions[entity],schema=savedDiary?[]:JSON.parse(JSON.stringify(source.schema));
  const attachments=!!source.files&&(entity!=='diary'||owner.features?.diaryAttachments===1&&RobertiAccess.can(owner,'documents.create')&&RobertiAccess.can(owner,'documents.upload'));
  if(existing)schema.forEach(section=>section.fields=section.fields.filter(f=>f.name!=='_mode'));
  if(entity!=='parcels')schema.unshift({label:'Linked property',fields:[{name:'_parent',label:'Property',required:true,readOnly:!!parent,options:[{value:'',label:'Choose a property'},...app.records.map(p=>({value:p.record.recordId,label:[p.parcel,p.address,p.unit?'Unit '+p.unit:'',p.city].filter(Boolean).join(' · ')}))]}]});
  const ctx=entity==='parcels'?propertyTypeTools(owner):`<h3>${esc(parent?.address||'Linked property')}</h3><p>${esc(parent?[parent.parcel,parent.unit?'Unit '+parent.unit:'',parent.city].filter(Boolean).join(' · '):'Choose the property this record belongs to.')}</p>${attachments?'<p>Files up to 20 MB each. Batches up to 25 files.</p>':''}`;
  const description=savedDiary?'Add supporting files to the diary entry dated '+dateText(field(existing.fieldData,'Diary Date'))+'.':entity==='diary'&&!attachments?'Record a contact or event. Diary file uploads are unavailable for this connection.':source.description;
  active={flow,owner,key,schema};flow.view=components[entity].mount(root,{controller:flow.controller,title:savedDiary?'Attach files to diary entry':existing?'Attach a document file':source.title,description,schema,context:ctx,banner:permissionBanner(entity),attachments,multiple:savedDiary||!existing,allowed:()=>savedDiary?canAttachDiary(owner,existing):allowed(entity),submitLabel:savedDiary?'Attach files':existing?'Upload file':source.label,resultActions:state=>{
   const stored=state.primary.receipt;
   if(entity==='parcels'&&stored)return `<a class="ui-button" href="#parcel/${encodeURIComponent(field(stored.record.fieldData,'PrimaryKey'))}/overview" data-action="next-created-open">Open property</a>`;
   if(entity==='documents'&&stored&&!state.files.length)return button('Attach a file','next-created-attach',false,`data-id="${esc(stored.id)}"`);
   const p=parentFor(state.values);return p?`<a class="ui-button" data-action="next-created-open" href="#parcel/${encodeURIComponent(p.id)}/${entity==='documents'?'documents':entity==='diary'?'diary':'tenancy'}">Open ${entity==='documents'?'documents':entity==='diary'?'diary':'people'}</a>`:'';
  },onPreviewFile:file=>DocPreview.open({name:file.name,subtitle:'Selected attachment · not yet submitted',load:async()=>file,download:async()=>{const url=URL.createObjectURL(file),link=document.createElement('a');link.href=url;link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}),onClose:state=>{flow.view.dispose();clearPropertyTools(root);root.close();root.classList.remove('ui-composer-dialog');if(app.session===owner){app.busy=false;if(state.done||(!state.primary.receipt&&!state.files.some(f=>f.receipt||f.status==='uncertain')))bag.flows.delete(key);render();if(browsing(entity)&&state.done)loadBrowsePage(entity,true,{confirmedChange:true});}active=null;}});active.view=flow.view;
  if(entity==='parcels'){
   root.classList.add('property-creation');
   root.addEventListener('input',applyAddress);
   root.addEventListener('change',applyAddress);
   refreshAddressOptions();
   void refreshPropertyTypes();
   if(!app.gis&&!RobertiNative.active())void loadGIS().then(refreshAddressOptions);
  }
  if(!root.open)root.showModal();
  const first=entity==='diary'&&parent?root.querySelector('textarea[name="Diary Entry"]'):null;
  (first||root.querySelector('input:not([disabled]):not([type=file]),select:not([disabled]),textarea:not([disabled])'))?.focus({preventScroll:true});
 }
 function clearPropertyTools(root){
  root.removeEventListener('input',applyAddress);
  root.removeEventListener('change',applyAddress);
  root.classList.remove('property-creation');
 }
 function typeManagement(owner){
  if(!window.ROBERTI_NEXT_FIXTURE&&RobertiAccess.authorization(owner)?.privilegeSet!=='[Full Access]')return '';
  return '<p>Residence types are fixed in the public fixture.</p>';
 }
 function propertyTypeTools(owner){
  return `<h3>Property types</h3><p>The dropdown uses FileMaker’s Residence Type list.</p>${typeManagement(owner)}<button type="button" class="ui-button" data-action="property-types-refresh">Refresh property types</button><datalist id="property-address-options"></datalist>`;
 }
 let documentIndex=null;
 function beginRender(){documentIndex=null;}
 function documentsIndex(){
  if(documentIndex?.owner===app.session)return documentIndex;
  const bag=app.session?store(app.session):null,rows=new Map();
  for(const doc of [...(app.entities.documents?.records||[]),...(bag?[...bag.attachments.values()].flatMap(cache=>cache.records||[]):[]),...(bag?[...bag.created.entries()].filter(([key])=>key.startsWith('documents:')).map(([,row])=>row):[])]){
   const previous=rows.get(doc.recordId);if(!previous||Number(doc.modId)>=Number(previous.modId))rows.set(doc.recordId,doc);
  }
  const byDiary=new Map();
  for(const doc of rows.values()){
   const parent=String(field(doc.fieldData,'roberti primary key')),diary=field(doc.fieldData,'RobertiDiaryKey');
   if(!parent||!diary)continue;
   const key=JSON.stringify([parent,diary]);if(!byDiary.has(key))byDiary.set(key,[]);byDiary.get(key).push(doc);
  }
  return documentIndex={owner:app.session,rows:[...rows.values()],byId:rows,byDiary};
 }
 function documentRows(){return documentsIndex().rows;}
 function documentItem(id){
  const owner=app.session,row=documentsIndex().byId.get(String(id));if(!row||!RobertiAccess.can(owner,'documents.download'))return null;
  const item={name:String(field(row.fieldData,'Filename')||'Document record'),subtitle:String(field(row.fieldData,'Description')),cacheKey:JSON.stringify([owner.account,id,row.modId]),load:signal=>readDocumentFile(id,owner,signal),download:async()=>{
   if(app.session!==owner||!RobertiAccess.can(owner,'documents.download'))throw new Error('File download access is unavailable.');
   if(RobertiNative.active())return downloadFile(id);
   const blob=await item.load(),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=item.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }};return item;
 }
 function completeDocuments(parent){const docs=app.entities.documents;return docs?.complete===true&&(!docs.scopeKey||docs.scopeKey===parent)&&!app.errors.documents;}
 function attachments(row){
  const key=field(row.fieldData,'PrimaryKey'),parent=String(field(row.fieldData,'RID')),cache=app.session?store(app.session).attachments.get(parent):null;
  const rows=key?documentsIndex().byDiary.get(JSON.stringify([parent,key]))||[]:[];
  const supported=app.session?.features?.diaryAttachments===1,complete=completeDocuments(parent)||cache?.state==='complete',canPreview=RobertiAccess.can(app.session,'documents.download');
  return `<section class="next-diary-attachments" data-diary-attachments="${esc(row.recordId)}" data-diary-parent="${esc(parent)}"><div class="next-attachment-heading"><h3>Attachments${rows.length?' <span>'+rows.length+'</span>':''}</h3>${canAttachDiary(app.session,row)?button('Attach files','next-diary-attach',false,`data-id="${esc(row.recordId)}"`):''}${cache?.state==='error'?button('Retry files','next-diary-retry',false,`data-id="${esc(parent)}"`):''}</div>${rows.length?`<div class="next-diary-file-grid">${rows.map(doc=>{const name=String(field(doc.fieldData,'Filename')||'Document record'),attached=!!field(doc.fieldData,'Media Entry');return UI.FileCard({name,detail:attached?(canPreview?'View attachment':'Preview access restricted'):'No file attached',visual:attached&&canPreview?DocPreview.thumbnail(doc.recordId,name):'',interactive:attached&&canPreview,attributes:{'data-diary-document':doc.recordId,...(attached&&canPreview?{'data-action':'next-diary-preview','data-id':doc.recordId,'aria-label':'Preview '+name}:{})}});}).join('')}</div>`:''}${!supported?'<p class="next-attachment-status">Attachment links are not available from this connection.</p>':cache?.state==='error'?'<p class="next-attachment-status" role="status">Files could not be refreshed. Previously loaded files are kept.</p>':!complete?'<p class="next-attachment-status" role="status">Loading linked files…</p>':!rows.length?'<p class="next-attachment-status">No attachments for this entry.</p>':''}</section>`;
 }
 let attachmentObserver,viewerOwner;
 function reset(){
  documentIndex=null;
  attachmentObserver?.disconnect();
  if(viewerOwner){const bag=store(viewerOwner);bag.attachmentQueue.length=0;for(const controller of bag.attachmentControllers)controller.abort();}
  if(active){active.view?.dispose();const root=document.getElementById('dialog');clearPropertyTools(root);root.classList.remove('ui-composer-dialog');active=null;}
  viewerOwner=null;
 }
 function clearAttachmentReads(){
  if(!app.session)return;
  const bag=store(app.session);
  bag.attachmentQueue.length=0;
  for(const controller of bag.attachmentControllers)controller.abort();
  bag.attachments.clear();
  documentIndex=null;
 }
 function pauseAttachmentReads(){
  if(!app.session)return;
  const bag=store(app.session);
  bag.attachmentQueue.length=0;
  for(const [key,cache] of bag.attachments){
   if(cache.state==='queued'||cache.state==='loading')bag.attachments.delete(key);
  }
  for(const controller of bag.attachmentControllers)controller.abort();
 }
 function queueAttachments(parent,retry=false){
  const owner=app.session;if(!owner||owner.features?.diaryAttachments!==1||!parent||completeDocuments(parent))return;
  const bag=store(owner),existing=bag.attachments.get(parent);
  if(existing&&(!retry||existing.state==='loading'||existing.state==='queued'))return;
  bag.attachments.set(parent,{records:existing?.records||[],state:'queued'});bag.attachmentQueue.push(parent);
  function pump(){while(app.session===owner&&bag.attachmentReads<2&&bag.attachmentQueue.length){
   const key=bag.attachmentQueue.shift(),cache=bag.attachments.get(key),controller=new AbortController();cache.state='loading';bag.attachmentReads++;bag.attachmentControllers.add(controller);
   const collection=new MaintenanceModel.Collection([key],(parcelKey,offset,limit)=>api('/records/documents?'+new URLSearchParams({page:'1',parcelKey,offset,limit}),{signal:controller.signal}));
   let timer;const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('Attachment loading timed out.'));},180000);});
   (async()=>{try{while(!collection.done){await Promise.race([collection.next(100),timeout]);if(app.session!==owner)return;}if(app.session===owner){cache.records=collection.rows;cache.state='complete';}}
    catch{if(app.session===owner)cache.state='error';}finally{clearTimeout(timer);bag.attachmentReads--;bag.attachmentControllers.delete(controller);if(app.session===owner){if(bag.attachments.get(key)===cache)render();pump();}}})();
  }}pump();
 }
 function hydrate(root=document.getElementById('main')){
  if(viewerOwner&&viewerOwner!==app.session)reset();viewerOwner=app.session;
  attachmentObserver?.disconnect();if(!app.session)return;
  const hosts=[...root.querySelectorAll('[data-diary-parent]')];
  attachmentObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){attachmentObserver.unobserve(entry.target);queueAttachments(entry.target.dataset.diaryParent);}},{rootMargin:'120px'});
  hosts.forEach(host=>attachmentObserver.observe(host));
  DocPreview.thumbnails(root,id=>documentItem(id)||workspaceDocumentItem(id));
 }
 async function action(name,id,target){
  if(name==='property-types-refresh'){await refreshPropertyTypes();return true;}
  if(name==='next-diary-attach'){
   const row=app.entities.diary?.records.find(item=>item.recordId===id);
   if(row && canAttachDiary(app.session,row))open('diary',relatedParcel(row),row);
   return true;
  }
  if(name==='next-diary-preview'){const item=documentItem(id);if(item)DocPreview.open(item);return true;}
  if(name==='next-diary-retry'){queueAttachments(id,true);render();return true;}
  if(name==='new-record-menu'){const labels={parcels:['buildings','Start a property workspace with its address and details.'],tenancy:['users','Add a person or organization to a property.'],diary:['pencil-simple','Write a note and attach supporting files.'],documents:['download-simple','Upload one file or a batch of documents.']};info('Create a record','<p class="next-create-intro">What would you like to add?</p><div class="next-create-menu">'+Object.entries(definitions).filter(([entity])=>!id||entity!=='parcels'&&allowed(entity)).map(([entity,d])=>`<button type="button" class="next-create-option" data-action="next-create" data-id="${esc(id||'')}" data-entity="${entity}" aria-label="${esc(d.title)}"><span class="next-create-symbol" aria-hidden="true">${icon(labels[entity][0])}</span><span><strong>${esc(d.title)}</strong><small>${esc(labels[entity][1])}</small></span><span aria-hidden="true">→</span></button>`).join('')+'</div>');return true;}
  if(name==='next-create'){const parent=id?app.records.find(p=>p.id===id):null;if(id&&!parent)return true;open(target.dataset.entity,parent);return true;}
  if(name==='next-created-open'){const href=target.getAttribute('href');if(active)active.view.close();if(href?.startsWith('#'))RobertiNative.navigate(href.slice(1));return true;}
  if(name==='next-created-attach'){const row=app.entities.documents?.records.find(r=>r.recordId===id)||store(app.session).created.get('documents:'+id);if(row)open('documents',relatedParcel(row),row);return true;}
  if(name==='create'&&definitions[target.dataset.entity]){open(target.dataset.entity,app.records.find(p=>p.id===id));return true;}
  if(name==='quick-diary'||name==='quick-upload'){open(name==='quick-diary'?'diary':'documents',app.records.find(p=>p.id===id));return true;}
  if(name==='attach-file'){const row=app.entities.documents?.records.find(r=>r.recordId===id);if(row)open('documents',relatedParcel(row),row);return true;}
  return false;
 }
 return {open,action,attachments,hydrate,reset,clearAttachmentReads,pauseAttachmentReads,beginRender,documentItem,typeManagement,propertyTypes,addressSuggestions,fillSuggestedAddress,definitions,components,get active(){return active;}};
})();
