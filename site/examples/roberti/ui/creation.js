/* Record creation and file intake. Persistence, permissions and links are adapters. */
(function(UI){
 'use strict';
 const uncertain=e=>e?.definite!==true;
 const message=e=>e?.message||'The result could not be confirmed.';
 UI.createRecordController=function({adapter,values={},primaryRequired=true,filesRequired=false,maxFiles=25,maxFileBytes=20*1024*1024,initialPrimary=null,onChange=()=>{}}){
  const state={values:{...values},files:[],primary:{status:initialPrimary?'saved':'pending',receipt:initialPrimary},busy:false,dirty:false,error:'',done:false,notice:''};
  const listeners=new Set([onChange]);let flight=null,sequence=0;
  const emit=()=>listeners.forEach(fn=>fn(state));
  const needsReview=()=>state.primary.status==='uncertain'||state.files.some(f=>f.status==='uncertain');
  const locked=()=>state.busy||state.primary.receipt||state.files.some(f=>f.receipt)||needsReview();
  const requirePrimary=()=>typeof primaryRequired==='function'?primaryRequired(state.values):primaryRequired;
  const requireFiles=()=>typeof filesRequired==='function'?filesRequired(state.values):filesRequired;
  const intent=()=>globalThis.crypto?.randomUUID?.()||'intent-'+Date.now()+'-'+(++sequence);
  const primaryIntent=intent();
  function setValues(values){if(locked())return false;state.values={...state.values,...values};state.dirty=true;state.done=false;return true;}
  function addFiles(files){
   if(state.busy||needsReview())return false;const errors=[];
   for(const file of files){
    if(!file||!Number.isFinite(file.size)||file.size<=0){errors.push((file?.name||'File')+': choose a nonempty file.');continue;}
    if(file.size>maxFileBytes){errors.push(file.name+': exceeds the file size limit.');continue;}
    if(state.files.some(row=>row.file.name===file.name&&row.file.size===file.size&&row.file.lastModified===file.lastModified)){errors.push(file.name+': already selected.');continue;}
    if(state.files.length>=maxFiles){errors.push('Select no more than '+maxFiles+' files.');break;}
    state.files.push({id:intent(),intent:intent(),file,note:'',status:'queued',receipt:null,error:'',stage:'metadata'});state.dirty=true;state.done=false;
   }
   state.error=errors.join(' ');emit();return !errors.length;
  }
  function removeFile(id){const row=state.files.find(r=>r.id===id);if(state.busy||!row||row.receipt||row.status==='uncertain')return false;state.files=state.files.filter(r=>r!==row);state.dirty=true;emit();return true;}
  async function execute(){
   if(state.done||needsReview()){if(needsReview())state.error='Check the unconfirmed result before attempting another save.';emit();return state;}
   state.busy=true;state.error='';state.notice='Checking details';emit();
   try{
    await adapter.validate?.(state.values,state.files);
    if(requireFiles()&&!state.files.length){const e=new Error('Choose at least one file.');e.definite=true;throw e;}
    if(requirePrimary()&&state.primary.status!=='saved'){
     state.primary.status='saving';state.notice='Creating record';emit();
     try{state.primary.receipt=await adapter.createRecord(state.values,{intent:primaryIntent});state.primary.status='saved';}
     catch(e){state.primary.receipt=e.receipt||null;state.primary.status=uncertain(e)?'uncertain':'failed';throw e;}
    }
    for(const row of state.files){
     if(row.status==='complete')continue;
     try{
      if(!row.receipt){row.status='creating';row.stage='metadata';state.notice='Creating document record for '+row.file.name;emit();row.receipt=await adapter.createAttachment(row,state.primary.receipt,state.values,{intent:row.intent});}
      row.status='uploading';row.stage='upload';row.error='';state.notice='Uploading '+row.file.name;emit();
      row.receipt=await adapter.uploadAttachment(row,state.primary.receipt,state.values);row.status='complete';row.error='';emit();
     }catch(e){row.receipt=e.receipt||row.receipt;row.status=uncertain(e)?'uncertain':'failed';row.error=message(e);state.error=row.error;emit();if(row.status==='uncertain'||e.stopBatch)break;}
    }
    state.done=(!requirePrimary()||state.primary.status==='saved')&&state.files.every(row=>row.status==='complete');
    if(state.done){state.dirty=false;state.notice=state.files.length?state.files.length+' file'+(state.files.length===1?'':'s')+' uploaded and confirmed.':'Record created and confirmed.';}
    else state.notice='Completed uploads are kept. Review the remaining files.';
   }catch(e){state.error=message(e);state.notice=needsReview()?'Confirmation is required before another attempt.':'Your details and selected files are retained.';}
   finally{state.busy=false;emit();}
   return state;
  }
  function submit(){if(flight)return flight;flight=execute().finally(()=>{flight=null;});return flight;}
  async function reconcile(id){
   if(state.busy)return;const row=state.files.find(r=>r.id===id);
   if(!row||row.status!=='uncertain'||!row.receipt||!adapter.checkAttachment)return;
   state.busy=true;state.error='';state.notice='Checking the saved document';emit();
   try{const result=await adapter.checkAttachment(row,state.primary.receipt,state.values);
    if(result?.status==='complete'){row.receipt=result.receipt||row.receipt;row.status='complete';row.error='';}
    else if(result?.status==='retryable'){row.receipt=result.receipt||row.receipt;row.status='failed';row.error='The document record is confirmed empty. You can retry this upload.';}
    else state.error='The file outcome is still unconfirmed. No new upload was started.';
    state.done=(!requirePrimary()||state.primary.status==='saved')&&state.files.every(r=>r.status==='complete');if(state.done)state.dirty=false;
   }catch(e){state.error=message(e);}finally{state.busy=false;state.notice=state.done?'All results confirmed.':'Review the file status before continuing.';emit();}
  }
  return {state,setValues,addFiles,removeFile,setNote(id,note){const row=state.files.find(r=>r.id===id);if(row&&!state.busy&&!row.receipt)row.note=note;},submit,reconcile,needsReview,locked,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},get canClose(){return !state.busy;}};
 };
 const size=bytes=>bytes<1024?bytes+' B':bytes<1024*1024?(bytes/1024).toFixed(0)+' KB':(bytes/1024/1024).toFixed(1)+' MB';
 const statuses={queued:'Ready',creating:'Creating document',uploading:'Uploading',complete:'Uploaded',failed:'Needs attention',uncertain:'Check result'};
 UI.FileCard=function({name='',detail='',visual='',attributes={},interactive=false}){
  const extension=(String(name).split('.').pop()||'FILE').slice(0,5).toUpperCase();
  const kind=/^(PNG|JPG|JPEG|GIF|WEBP)$/.test(extension)?'image':extension==='PDF'?'pdf':'document';
  const glyph=`<svg viewBox="0 0 32 38" fill="none" aria-hidden="true"><path d="M6 1h13l8 8v25a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3Z" fill="currentColor" opacity=".1"/><path d="M19 1v9h8M9 19h12M9 24h12M9 29h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg><span>${UI.escape(extension)}</span>`;
  const tag=interactive?'button':'article';
  return `<${tag} ${interactive?'type="button"':''} class="ui-file-card ui-file-card--${kind}" ${UI.attributes(attributes)}><span class="ui-file-visual">${visual||glyph}</span><span class="ui-file-caption"><strong title="${UI.escape(name)}">${UI.escape(name)}</strong>${detail?`<small>${UI.escape(detail)}</small>`:''}</span></${tag}>`;
 };
 UI.AttachmentStrip=({files=[],preview=()=>'',interactive=false})=>`<section class="ui-attachment-dock" aria-label="Selected attachments"><div class="ui-attachment-dock-heading"><strong>Attachments <span>${files.length}</span></strong><small>${files.filter(f=>f.status==='complete').length?files.filter(f=>f.status==='complete').length+' of '+files.length+' uploaded':'Ready to keep with this record'}</small></div><div class="ui-attachment-strip">${files.map(row=>UI.FileCard({name:row.file.name,detail:size(row.file.size)+' · '+statuses[row.status],visual:preview(row),interactive,attributes:{'data-selected-file':row.id,...(interactive?{'data-action':'creator-preview','data-file-id':row.id,'aria-label':'Preview '+row.file.name}:{})}})).join('')}</div></section>`;
 UI.AttachmentPicker=({files=[],disabled=false,multiple=true,maxFileBytes=20*1024*1024,allowNotes=true,dropZone=true,checkingDisabled=disabled})=>`<section class="ui-file-intake" aria-label="Attachments">${dropZone?`<div class="ui-file-drop" data-file-drop><strong>Drop ${multiple?'files':'a file'} here</strong><span>or choose from your computer · up to ${size(maxFileBytes)} each</span><label class="ui-button ui-file-browse">Choose ${multiple?'files':'a file'}<input type="file" data-creator-files ${multiple?'multiple':''} ${disabled?'disabled':''}></label></div>`:''}<ul class="ui-upload-list" aria-live="polite">${files.map(row=>`<li><div class="ui-upload-main"><span class="ui-file-symbol" aria-hidden="true">↥</span><div><strong>${UI.escape(row.file.name)}</strong><small>${UI.escape(size(row.file.size))} · ${UI.escape(statuses[row.status])}</small></div><span class="ui-badge ui-badge--${row.status==='complete'?'green':row.status==='uncertain'?'amber':'neutral'}">${UI.escape(statuses[row.status])}</span>${UI.Button({label:'Remove',action:'creator-remove',disabled:disabled||!!row.receipt||row.status==='uncertain',attributes:{'data-file-id':row.id}})}</div>${allowNotes?`<label class="ui-file-note"><span>Description for this file</span><input class="ui-control" data-file-note="${UI.escape(row.id)}" value="${UI.escape(row.note)}" maxlength="2000" placeholder="Optional · overrides the shared description" ${disabled||row.receipt?'disabled':''}></label>`:''}${row.error?`<p class="ui-field-error">${UI.escape(row.error)}</p>`:''}${row.status==='uncertain'&&row.receipt?UI.Button({label:'Check saved result',action:'creator-check',disabled:checkingDisabled,attributes:{'data-file-id':row.id}}):''}</li>`).join('')}</ul></section>`;
 UI.RecordComposerLayout=({title,description='',schema,values,state,context='',banner='',attachments=true,multiple=true,allowed=true,submitLabel='Create record',resultActions='',formId='recordComposerForm',titleId='dialogTitle'})=>`<header class="ui-composer-head"><div><p class="ui-eyebrow">${state.done?'RECORD CREATED':'NEW RECORD'}</p><h2 id="${UI.escape(titleId)}">${UI.escape(title)}</h2><p>${UI.escape(description)}</p></div>${UI.Button({label:'Close',action:'creator-cancel',disabled:state.busy})}</header>${banner?`<div class="ui-composer-banner">${banner}</div>`:''}<div class="ui-composer-content"><div>${state.done?`<section class="ui-create-success" role="status"><span aria-hidden="true">✓</span><h3>${state.files.length?'Upload complete':'Record created'}</h3><p>${UI.escape(state.notice)}</p>${state.files.length?UI.AttachmentPicker({files:state.files,disabled:true,allowNotes:false,dropZone:false}):''}<div class="ui-actions">${resultActions}${UI.Button({label:'Done',action:'creator-cancel',variant:'primary'})}</div></section>`:UI.SchemaForm({id:formId,errorId:formId+'-error',schema,values,submitLabel,scrollable:true,attributes:{'data-ui-record-composer':true},afterFields:attachments?`<div class="ui-composer-attachments"><h3>Attachments</h3><p class="ui-muted">Each file is saved as its own document record.</p>${UI.AttachmentPicker({files:state.files,disabled:state.busy||state.primary.status==='uncertain'||state.files.some(f=>f.status==='uncertain'),multiple,checkingDisabled:state.busy})}</div>`:'',cancelAction:'creator-cancel',saveOptions:{pending:state.busy,disabled:!allowed||state.primary.status==='uncertain'||state.files.some(f=>f.status==='uncertain'),message:state.notice}})}<div class="ui-composer-error" role="alert">${UI.escape(state.error)}</div><section class="ui-discard-prompt" hidden><strong>Keep your draft?</strong><p>Closing discards unsaved details and selected files. Records already created remain saved.</p><div class="ui-actions">${UI.Button({label:'Keep editing',action:'creator-keep'})}${UI.Button({label:'Close dialog',action:'creator-discard',variant:'danger'})}</div></section></div><aside class="ui-composer-context">${context}<div class="ui-composer-help"><strong>Keep your files together</strong><p>Add photographs, PDFs or other documents. Preview your files, then save them with this record.</p></div></aside></div>`;
 UI.mountRecordComposer=function(root,{controller,title,description,schema,context='',banner='',attachments=true,multiple=true,allowed=true,submitLabel='Create record',resultActions=()=>'',onClose=()=>{},onPreviewFile=null,formId='recordComposerForm',titleId='dialogTitle'}){
  const canCreate=()=>typeof allowed==='function'?allowed():allowed;
  let disposed=false;const returnTo=document.activeElement,previews=new Map();
  function fileVisual(row){
   if(!/^image\/(png|jpeg|gif|webp)$/.test(row.file.type||''))return '';
   if(!previews.has(row.id))previews.set(row.id,URL.createObjectURL(row.file));
   return `<img src="${UI.escape(previews.get(row.id))}" alt="" decoding="async">`;
  }
  function render(){if(disposed)return;const scrollTop=root.querySelector('.ui-form-scroll')?.scrollTop||0;const focus=document.activeElement,field=focus?.name||focus?.id,start=focus?.selectionStart,end=focus?.selectionEnd;root.innerHTML=UI.RecordComposerLayout({title,description,schema,values:controller.state.values,state:controller.state,context,banner,attachments,multiple,allowed:canCreate(),submitLabel,formId,titleId,resultActions:resultActions(controller.state)});
   for(const [id,url] of previews)if(!controller.state.files.some(row=>row.id===id)){URL.revokeObjectURL(url);previews.delete(id);}
   if(attachments&&controller.state.files.length&&!controller.state.done)root.querySelector('.ui-composer-content')?.insertAdjacentHTML('beforebegin',UI.AttachmentStrip({files:controller.state.files,preview:fileVisual,interactive:!!onPreviewFile}));
   const scroll=root.querySelector('.ui-form-scroll');if(scroll)scroll.scrollTop=scrollTop;
   if(controller.locked())root.querySelectorAll('[data-ui-record-composer] .ui-form-grid input,[data-ui-record-composer] .ui-form-grid select,[data-ui-record-composer] .ui-form-grid textarea').forEach(el=>el.disabled=true);
   if(field){const match=[...root.querySelectorAll('input,select,textarea')].find(el=>el.name===field||el.id===field);if(match&&!match.disabled){match.focus({preventScroll:true});try{if(start!=null)match.setSelectionRange(start,end);}catch{}}}
  }
  function close(force=false){if(!controller.canClose)return;if(!force&&controller.state.dirty&&!controller.state.done){root.querySelector('.ui-discard-prompt').hidden=false;root.querySelector('[data-action=creator-keep]').focus();return;}onClose(controller.state);if(returnTo?.isConnected)returnTo.focus({preventScroll:true});}
  function input(e){if(e.target.dataset.fileNote){controller.setNote(e.target.dataset.fileNote,e.target.value);return;}const form=e.target.closest('[data-ui-record-composer]');if(form&&!e.target.matches('[type=file]'))controller.setValues(Object.fromEntries(new FormData(form)));}
  function change(e){if(e.target.matches('[data-creator-files]')){controller.addFiles([...e.target.files]);e.target.value='';}else input(e);}
  function click(e){const target=e.target.closest('[data-action]');if(!target)return;const action=target.dataset.action;if(!action.startsWith('creator-'))return;e.preventDefault();e.stopPropagation();if(action==='creator-cancel')close();if(action==='creator-discard')close(true);if(action==='creator-keep')root.querySelector('.ui-discard-prompt').hidden=true;if(action==='creator-remove')controller.removeFile(target.dataset.fileId);if(action==='creator-check')void controller.reconcile(target.dataset.fileId);if(action==='creator-preview'){const row=controller.state.files.find(f=>f.id===target.dataset.fileId);if(row)onPreviewFile?.(row.file);}}
  function submit(e){if(e.target.id!==formId)return;e.preventDefault();e.stopPropagation();if(!canCreate()){controller.state.error='Creation is not enabled for this connection.';render();return;}controller.setValues(Object.fromEntries(new FormData(e.target)));void controller.submit();}
  function drag(e){if(e.target.closest('[data-file-drop]')){e.preventDefault();const drop=e.target.closest('[data-file-drop]');drop.classList.toggle('is-dragging',e.type==='dragover');if(e.type==='drop')controller.addFiles([...e.dataTransfer.files]);}}
  function cancel(e){e.preventDefault();close();}
  function beforeUnload(e){if(controller.state.busy||controller.state.dirty){e.preventDefault();e.returnValue='';}}
  root.addEventListener('input',input);root.addEventListener('change',change);root.addEventListener('click',click);root.addEventListener('submit',submit);root.addEventListener('dragover',drag);root.addEventListener('drop',drag);root.addEventListener('cancel',cancel);window.addEventListener('beforeunload',beforeUnload);
  const oldTitle=root.getAttribute('aria-labelledby');if(root.tagName==='DIALOG')root.setAttribute('aria-labelledby',titleId);const unsubscribe=controller.subscribe(render);render();
  return {render,close,dispose(){disposed=true;unsubscribe();for(const url of previews.values())URL.revokeObjectURL(url);previews.clear();if(root.tagName==='DIALOG'){if(oldTitle)root.setAttribute('aria-labelledby',oldTitle);else root.removeAttribute('aria-labelledby');}root.removeEventListener('input',input);root.removeEventListener('change',change);root.removeEventListener('click',click);root.removeEventListener('submit',submit);root.removeEventListener('dragover',drag);root.removeEventListener('drop',drag);root.removeEventListener('cancel',cancel);window.removeEventListener('beforeunload',beforeUnload);}};
 };
UI.defineRecordCreator=function(definition){
  const spec=Object.freeze({...definition});
  return Object.freeze({definition:spec,create(options){return UI.createRecordController({...spec,...options});},layout(options){const state=options.state||options.controller.state;return UI.RecordComposerLayout({...spec,...options,state,values:options.values||state.values});},mount(root,options){return UI.mountRecordComposer(root,{...spec,...options});}});
 };
})(globalThis.CivicUI);
