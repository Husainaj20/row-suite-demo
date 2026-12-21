/* Roberti Next domain feature: forms.js */
// Keep each section form attached to its original source revision across refreshes.
const SectionEditors=(()=>{
 let owner=null;
 const drafts=new Map();
 function hydrate(){
  if(owner!==app.session){drafts.clear();owner=app.session;}
  for(const draft of drafts.values()){
   const slot=currentPage==='parcel'&&activeId===draft.parent?document.querySelector('[data-slot="'+draft.group+'"]'):null;
   if(slot){if(!slot.contains(draft.host))slot.replaceChildren(draft.host);slot.parentElement.classList.add('section-editing');draft.refresh?.();}
  }
 }
 function mount(parent,group,initial){
  hydrate();
  const slot=document.querySelector('[data-slot="'+group+'"]');
  if(!slot)return null;
  const key=parent.id+'/'+group;
  if(drafts.has(key)){drafts.get(key).host.querySelector('input,textarea,select')?.focus();return false;}
  const host=document.createElement('div');
  const close=()=>{
   drafts.delete(key);
   const card=host.closest('.next-field-card, .ui-detail-section');
   card?.classList.remove('section-editing');host.remove();
   card?.querySelector('[data-action="edit-parcel"]')?.focus({preventScroll:true});
  };
  const draft={parent:parent.id,group,host,initial};
  drafts.set(key,draft);hydrate();
  host.addEventListener('click',event=>{if(event.target.closest('[data-action="cancel-section"]')){event.stopPropagation();if(!app.busy)close();}});
  return {host,close,onHydrate(refresh){draft.refresh=refresh;}};
 }
 function hasChanges(){
  if(owner!==app.session)return false;
  for(const {host,initial} of drafts.values()){
   const form=host.querySelector('form');
   if(form&&(form.dataset.saveHold||Object.entries(initial).some(([name,value])=>{
    const input=form.elements.namedItem(name);
    return input&&input.value!==String(value??'');
   })))return true;
  }
  return false;
 }
 window.addEventListener('beforeunload',event=>{if(hasChanges()){event.preventDefault();event.returnValue='';}});
 return {mount,hydrate,hasChanges};
})();
function addressEditor(form,parent,values,initial){
 const streetFields=['Street Number','Street Name','City','Zipcode','Unit'];
 const controls=streetFields.map(name=>form.elements.namedItem(name));
 let choices=[],records,gis,selected=false;
 const heading=field(values,'Street Number')+' '+field(values,'Street Name');
 const grid=document.createElement('div');
 grid.className='address-comparison';
 grid.innerHTML=`<div><label class="address-lookup">Find address<input type="search" autocomplete="off"></label>
 <div class="address-results" aria-label="Matching addresses"></div><p class="address-selection" aria-live="polite"></p>
 <button type="button" class="manual-address" aria-expanded="false">Enter address manually</button></div>
 <aside><h3>On file</h3>${CivicUI.FactGrid({items:[['Street address',parent.address],['City and ZIP code',[parent.city,field(values,'Zipcode')].filter(Boolean).join(' ')],['Unit',field(values,'Unit')||'—']]})}</aside>`;
 const search=grid.querySelector('input'),list=grid.querySelector('.address-results'),state=grid.querySelector('.address-selection'),manual=grid.querySelector('.manual-address');
 form.prepend(grid);search.value=heading.trim()||parent.address;
 const submit=form.querySelector('[type=submit]');
 const dirty=()=>Object.entries(initial).some(([name,value])=>String(form.elements.namedItem(name)?.value??value)!==String(value));
 function sync(){if(!form.dataset.saveHold&&!app.busy)submit.disabled=!dirty();}
 function toggle(show){manual.setAttribute('aria-expanded',String(show));for(const input of controls)if(input)input.closest('label').hidden=!show;
  manual.textContent=show?'Hide address fields':'Enter address manually';}
 function refreshChoices(){
  if(records===app.records&&gis===app.gis)return false;
  records=app.records;gis=app.gis;
  choices=Array.from(RobertiCreate.addressSuggestions(),([label,parts])=>({label,parts,query:label.toLowerCase()}));
  return true;
 }
 function suggest(){
  refreshChoices();
  const focused=list.contains(document.activeElement)?document.activeElement.dataset.addressLabel:null;
  list.replaceChildren();state.textContent='';
  const words=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if(!words.length)return;
  let restoreFocus;
  for(const {label,parts,query} of choices){
   if(!words.every(w=>query.includes(w)))continue;
   const row=document.createElement('button');row.type='button';row.dataset.addressLabel=label;
   if(label===focused)restoreFocus=row;
   const title=document.createElement('b'),place=document.createElement('small');
   title.textContent=[parts[0],parts[1]].join(' ')+(parts[4]?', Unit '+parts[4]:'');place.textContent=[parts[2],parts[3]].filter(Boolean).join(' ');row.append(title,place);
   row.onclick=()=>{
    const retained=RobertiCreate.fillSuggestedAddress(form,parts);
    selected=true;search.value=label;list.replaceChildren();state.textContent='Selected for review · '+label;
    if(retained.length){toggle(true);state.textContent+='. Review the existing '+retained.join(' and ')+'. The match did not supply these details.';}
    sync();
   };list.append(row);
   if(list.childElementCount===6)break;
  }
  if(focused)(restoreFocus||search).focus({preventScroll:true});
  if(!list.childElementCount)state.textContent='No matches. Enter the address manually.';
 }
 search.addEventListener('input',()=>{selected=false;suggest();});
 search.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();list.querySelector('button')?.focus();}});
 manual.onclick=()=>{const show=manual.getAttribute('aria-expanded')==='false';toggle(show);if(show)controls.find(Boolean)?.focus();};
 form.addEventListener('input',sync);form.addEventListener('change',sync);toggle(false);suggest();sync();
 const type=form.elements.namedItem('Residence');
 if(type&&RobertiCreate.typeManagement(app.session)){
  const link=document.createElement('a');link.href='#admin';link.textContent='Manage types';
  type.closest('label').insertAdjacentElement('afterend',link);
 }
 return ()=>{if(refreshChoices()&&!selected)suggest();};
}
function editForm(entity,row,parent,group){if(entity==='diary'&&row&&!DiaryUI.canEdit(app.session,row)){info('Editing unavailable','<p>Only the original agent can edit an active diary entry.</p>');return;}if(!RobertiAccess.can(app.session,entity+(row?'.edit':'.create'))){info('Read-only access',accessSummary());return;}if(app.loading.has(entity)&&!row){toast('Wait for this section to finish loading before editing.');return;}const config=app.entities[entity];if(!config)return;let allowed=config.editableFields.filter(f=>f!=='Agent Name');if(entity==='parcels')allowed=allowed.filter(f=>WorkspaceDesign.parcelFields(group||'property').includes(f));if(!allowed.length){info('Editing unavailable',`<p>The required editable fields are not present on this FileMaker API layout.</p>${nativeAction()}`);return;}
 const values=row?.fieldData||{};const isDate=WorkspaceDesign.isDate;const title=row?'Edit '+(entity==='parcels'?(WorkspaceDesign.propertyGroup(group)?.label.toLowerCase()||'property'):entity==='households'?'household member':entity):'Add '+(entity==='diary'?'diary entry':entity==='documents'?'document metadata':entity==='households'?'household member':entity==='maintenance'?'maintenance request':'tenant');
 const schema=WorkspaceDesign.formSchema(allowed,entity,isDate),initial=Object.fromEntries(allowed.map(name=>[name,isDate(name)?dateInput(field(values,name)):field(values,name)]));
 for(const section of schema)for(const input of section.fields){input.label=WorkspaceDesign.labelFor(input.name);input.wide=input.type==='textarea';}
 if(!row&&!parent&&entity!=='households'){schema.unshift({label:'Linked parcel',fields:[{name:'_parent',label:'Parcel',required:true,options:[{value:'',label:'Select a parcel'},...app.records.map(p=>({value:p.record.recordId,label:p.parcel+' · '+p.address}))]}]});}
 const modal=$('#dialog'),owner=app.session;
 const inline=entity==='parcels'&&parent&&group&&group!=='property'?SectionEditors.mount(parent,group,initial):null;
 if(inline===false)return;
 const host=inline?inline.host:modal;
 const close=()=>inline?inline.close():modal.close();
 const formId=inline?'sectionForm-'+group:'recordForm',errorId=inline?'sectionError-'+group:'formError';
 const context=parent?parent.address+' / Parcel '+parent.parcel:'';
 const body=CivicUI.SchemaForm({id:formId,errorId,schema,values:initial,submitLabel:inline?'Save '+(group==='repairs'?'repair dates':group):'Save to FileMaker',cancelAction:inline?'cancel-section':'close-dialog',scrollable:!inline,attributes:{'data-entity':entity}});
 if(inline){
  host.innerHTML=body;
 }else{
  modal.classList.add('next-record-editor');
  modal.addEventListener('close',()=>modal.classList.remove('next-record-editor'),{once:true});
  modal.innerHTML=CivicUI.DialogFrame({title,description:context,body});
 }
 const form=host.querySelector('form'),errorBox=form.querySelector('[role="alert"]');
 const saveState=form.querySelector('.ui-save-bar [role="status"]');
 form.addEventListener('input',()=>{
  if(app.busy||form.dataset.saveHold)return;
  const dirty=Object.entries(initial).some(([name,value])=>String(form.elements.namedItem(name)?.value??'')!==String(value??''));
  saveState.textContent=dirty?'Unsaved changes':'';
 });

 if(inline&&group==='address')inline.onHydrate(addressEditor(form,parent,values,initial));
 const residence=entity==='parcels'&&host.querySelector('[name="Residence"]');
 if(residence){
  const original=residence.value;residence.readOnly=true;
  void RobertiCreate.propertyTypes().then(options=>{
   if(app.session!==owner||!host.contains(residence))return;
   residence.closest('label').outerHTML=CivicUI.Select({name:'Residence',label:'Property type',value:residence.value,options:[{value:'',label:'Select a type'},...(original&&!options.some(o=>o.value===original)?[{value:original,label:original}]:[]),...options]});
  }).catch(()=>{residence.title='The FileMaker property-type list could not be loaded. Reopen the editor to retry.';});
 }
 form.onsubmit=async event=>{event.preventDefault();if(app.busy||form.dataset.saveHold||app.session!==owner)return;const fields=Object.fromEntries(new FormData(event.target));const parentRecordId=parent?.record.recordId||fields._parent;delete fields._parent;const changed=Object.fromEntries(Object.entries(fields).filter(([f,v])=>!row||v!==String(isDate(f)?dateInput(field(values,f)):field(values,f))));if(!Object.keys(changed).length){close();return;}
 app.busy=true;const save=form.querySelector('[type=submit]');save.disabled=true;errorBox.textContent='';saveState.textContent='Saving to FileMaker…';
 const controls=[...form.elements].filter(input=>input.matches('input,select,textarea')&&!input.disabled);
 controls.forEach(input=>{input.disabled=true;});
 try{
  const result=await api('/records/'+entity+(row?'/'+row.recordId:''),{method:row?'PATCH':'POST',body:{fieldData:changed,...(row?{modId:row.modId,...(parent?{parentRecordId:parent.record.recordId}:{})}:{parentRecordId,...(entity==='households'?{parentTenancyRecordId:group?.recordId}:{})})}});
  if(app.session!==owner)return;
  const stored=result.record;
  if(!stored||!/^\d+$/.test(stored.recordId)||!/^\d+$/.test(stored.modId)||!stored.fieldData||row&&stored.recordId!==row.recordId)throw new Error('FileMaker did not confirm this record.');
  const page=app.entities[entity],index=page?.records.findIndex(record=>record.recordId===stored.recordId)??-1;
  if(index>=0)page.records[index]=stored;
  else if(!row&&page===config&&!page.browseKey)page.records.push(stored);
  showConfirmedRecordOrder(entity);
  if(entity==='parcels')transformRecords();
  if(result.refreshParcels&&entity!=='parcels')loadEntity('parcels',true);
  if(result.refreshTenancy)loadEntity('tenancy',true);
  if(result.refreshDiary&&entity!=='diary')delete app.entities.diary;
  app.history.unshift({id:parent?.id||activeId,action:title,at:new Date().toLocaleString()});
  close();render();toast('Saved and confirmed by FileMaker.');
  if(browsing(entity))loadBrowsePage(entity,true,{confirmedChange:true});
  else if(result.refreshDiary&&entity==='diary')loadEntity(entity,true);
  if(entity==='documents'&&!row)uploadForm(stored);
 }catch(error){
  if(app.session!==owner)return;
  saveState.textContent='Save not confirmed. Your changes are retained.';
  errorBox.textContent=error.message+(error.status===401?' Close this form and sign in again.':'');
  if(error.status===409||!error.status||error.status>=500){form.dataset.saveHold='true';errorBox.textContent+=' Keep these values for reference; refresh the record before another save.';}
  else save.disabled=!RobertiAccess.can(app.session,entity+(row?'.edit':'.create'));
 }finally{app.busy=false;controls.forEach(input=>{input.disabled=false;});}
 };if(inline){host.querySelector('input,textarea,select')?.focus();}else{modal.showModal();}}
function uploadForm(row){if(!RobertiAccess.can(app.session,'documents.upload')){info('Upload unavailable',accessSummary());return;}
 $('#dialog').innerHTML=`<div class="dialog-head"><h2 id="dialogTitle">Attach document file</h2><button data-action="close-dialog">Cancel</button></div><p>Document metadata is already saved. Attach a file to this record; cancelling leaves it available for later upload.</p><form id="uploadForm"><label>File (up to 20 MB)<input type="file" name="attachment" required></label><p id="uploadError" class="field-error" role="alert"></p><div class="form-footer"><button type="submit" class="primary">Upload to FileMaker</button></div></form>`;
 $('#uploadForm').onsubmit=async event=>{event.preventDefault();if(app.busy)return;const file=event.target.elements.attachment.files[0];if(!file||!file.size||file.size>20*1024*1024){$('#uploadError').textContent='Choose a nonempty file up to 20 MB.';return;}app.busy=true;const save=event.target.querySelector('button');save.disabled=true;try{const contentBase64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('The selected file could not be read.'));reader.readAsDataURL(file);});const result=await api('/records/documents/'+row.recordId+'/file',{method:'POST',body:{filename:file.name,modId:row.modId,contentBase64}});const rows=app.entities.documents.records;rows[rows.findIndex(r=>r.recordId===row.recordId)]=result.record;$('#dialog').close();render();toast('File upload confirmed by FileMaker.');}catch(error){$('#uploadError').textContent=error.message+' The metadata record remains available. Refresh before trying again.';}finally{app.busy=false;}};$('#dialog').showModal();
}
