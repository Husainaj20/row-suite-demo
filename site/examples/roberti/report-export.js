/* Secondary-only professional exports. Existing report loading/writes stay unchanged. */
reportAPI.RobertiProfessionalReports=(()=>{
 'use strict';const K=CivicReportKit,M=RobertiReportModel,W=RobertiWorkbooks;
 const vbaDigest='55e36707b09a2d40ee0d2a7142d1b0f2abd3e33a10cdd58cc714eef5744ac7d1';
 const labels={management:'Management briefing',data:'Staff detail · visible columns',citySummary:'City and status analysis',fullReport:'Full analysis · all accessible fields'};
 const managementFields=['Parcel Number','Address','City','Property Type','Record Status','Eligibility','Appraised Value','Calculated Value','valueinUse','Escrow open','Escrow close','Repair start','Repair end','Offer Made Date','Sale Date','CTC Scheduled','CTC Approved'];
 let inFlight=false;
 function assertReady(){if (inlineReport && !reportContext.current()) throw new Error('Reopen Reports to export the current session.');if(reportAPI.RobertiWorkspaceReportHost?.hasPendingWorkspaceChanges?.())throw new Error('Save or discard your property edits before exporting.');if(state.capabilities.canExport!==true)throw new Error('Your current role does not permit export.');if(!state.loaded||state.loading||state.error||state.saving||state.pendingChanges.size)throw new Error('Finish a successful refresh and save or discard drafts before exporting.');}
 function day(date){const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-');}
 async function digest(value){if(!crypto.subtle&&typeof window.sha256==='function')return window.sha256(value);return [...new Uint8Array(await crypto.subtle.digest('SHA-256',value))].map(x=>x.toString(16).padStart(2,'0')).join('');}
 function selectedScope(scope){const all=getSortedRecords(getFilteredRecords()).map(x=>x.record);if(scope!=='selected')return all;const rows=all.filter(row=>state.selectedRecords.has(recordId(row)));if(!rows.length)throw new Error('Select properties within the current filters before using this scope.');return rows;}
 function columns(type,records){const wanted=type==='data'?state.fields:type==='fullReport'?state.allFields:managementFields.map(key=>({key,label:key==='valueinUse'?'Value in use':key}));if(!wanted.length)throw new Error('Choose at least one report column.');return W.fields(wanted.map(f=>({...f,key:records.length?(getFieldKey(records[0],f.key)||f.key):f.key})));}
 function csv(model,fields,type,meta){
  if(type==='management')return K.csv([['Metric','Value','Unit','Known records','Properties in scope','As-of date','Scope','Source refreshed at','Snapshot SHA-256'],...[
   ['Properties',model.totals.properties,'properties',model.rows.length],['Closed properties',model.totals.closed,'properties',model.rows.length],['Properties in escrow',model.totals.escrow,'properties',model.rows.length],['Properties needing review',model.totals.quality,'properties',model.rows.length],
   ['Closed share',model.rows.length?model.totals.closed/model.rows.length:null,'ratio',model.rows.length],
   ...M.moneyFields.map(([key,label])=>[label,model.totals[key].total,'USD',model.totals[key].known])
  ].map(row=>[...row,model.rows.length,model.asOf,meta.scope,meta.refreshedAt,meta.digest])]);
  if(type==='citySummary')return K.csv([['City','Recorded status','Properties','FMV','HRE','ASP','Unclassified','ASP pending','ASP in construction','ASP complete','ASP needs review','Appraised value USD','Appraised coverage','Calculated value USD','Calculated coverage','Value in use USD','Value-in-use coverage','Residential (SFR/MFR)','Nonresidential','Type unclassified','NOS','Agreement signed','CTC scheduled','CTC approved','Milestone not recorded','Milestone needs review'],...model.groups.map(g=>[g.city,g.status,g.count,...['FMV','HRE','ASP','Unclassified'].map(e=>g.rows.filter(r=>r.eligibility===e).length),...['Pending','In construction','Complete','Needs review'].map(v=>g.rows.filter(r=>r.eligibility==='ASP'&&r.repair===v).length),g.appraised.total,g.appraised.known,g.calculated.total,g.calculated.known,g.viu.total,g.viu.known,...['Residential (SFR/MFR)','Nonresidential','Unclassified'].map(v=>g.rows.filter(r=>r.propertyType===v).length),...['NOS','Sales Agreement Signed','Scheduled for Future CTC','Approved by CTC','Not recorded','Needs review'].map(v=>g.rows.filter(r=>r.milestone===v).length)])]);
  return K.csv([fields.map(f=>f.label),...model.rows.map(r=>fields.map(f=>M.typed(M.read(r.source,f.key),f.type)))]);
 }
 function checkCancelled(signal){if(signal?.aborted){const error=new Error('Report preparation was canceled.');error.name='AbortError';throw error;}}
 async function build(type,format,{scope='filtered',signal}={}){
  checkCancelled(signal);
  assertReady();if(!labels[type]||!['csv','xlsx','xlsm'].includes(format))throw new Error('Choose a supported report and format.');
  const identity={records:state.records,refreshed:state.lastRefresh},records=JSON.parse(JSON.stringify(selectedScope(scope))),now=new Date(),asOf=day(now),fields=columns(type,records);
  const sample=state.demo||window.ROBERTI_NEXT_FIXTURE===true||window.parent?.ROBERTI_NEXT_FIXTURE===true;
  const model=M.build(records,{asOf}),meta={application:'Caltrans | Roberti',title:labels[type]+(sample?' · SAMPLE DATA':''),sample,scope:(scope==='selected'?'Selected properties within current filters':'All filtered properties')+' · '+model.rows.length+' properties',source:sample?'Explicit fictional sample data':'FileMaker snapshot',generatedAt:now.toISOString(),asOf,refreshedAt:state.lastRefresh?new Date(state.lastRefresh).toISOString():'Not supplied',filters:JSON.stringify({search:state.searchText,filters:state.filters})};
  meta.refreshedLabel=state.lastRefresh?new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',dateStyle:'medium',timeStyle:'short'}).format(new Date(state.lastRefresh))+' PT':'Not supplied';
  meta.workspaceUrl='https://husainaj20.github.io/row-suite-demo/examples/roberti/';
  meta.digest=await digest(new TextEncoder().encode(JSON.stringify({definition:model.version,asOf,records:records.map(r=>Object.fromEntries(Object.keys(r).sort().map(k=>[k,r[k]]))).sort((a,b)=>String(M.read(a,'PrimaryKey','id')).localeCompare(String(M.read(b,'PrimaryKey','id'))))})));
  checkCancelled(signal);
  let bytes;
  if(format==='csv')bytes=new TextEncoder().encode(csv(model,fields,type,meta));
  else{
   const result=W.build(model,fields,meta,window.ExcelJS,{includeBuyers:['data','fullReport'].includes(type)&&fields.some(f=>normalizeField(f.key)==='buyername'),macro:format==='xlsm'});
   bytes=new Uint8Array(await result.book.xlsx.writeBuffer());
   if(format==='xlsm'){
    const response=await fetch('/reports/legacy-vba.bin',{credentials:'same-origin',cache:'no-store',signal});if(!response.ok)throw new Error('The reviewed macro compatibility asset could not be loaded.');const vba=new Uint8Array(await response.arrayBuffer());
    if(vba.length!==45056||await digest(vba)!==vbaDigest)throw new Error('The macro compatibility asset does not match its reviewed version.');
    bytes=K.preserveVba(bytes,{vba,fflate:window.fflate,dataSheetId:result.dataSheetId,configSheetId:result.configSheetId});
   }
  }
  checkCancelled(signal);assertReady();if(bytes.length>20*1024*1024)throw new Error('The report exceeds 20 MB. Narrow its scope before exporting.');if(state.records!==identity.records||state.lastRefresh!==identity.refreshed)throw new Error('The source snapshot changed while preparing the report. Export again from the current snapshot.');
  return {bytes,model,meta,filename:'Roberti_'+(sample?'SAMPLE_':'')+type+'_'+asOf+'_'+meta.digest.slice(0,8)+'.'+format,mime:{csv:'text/csv;charset=utf-8',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',xlsm:'application/vnd.ms-excel.sheet.macroEnabled.12'}[format]};
 }
 async function generate(type,format,options){
  if(inFlight)throw new Error('A report is already being prepared.');inFlight=true;
  const records=state.records,refreshed=state.lastRefresh;
  const validate=()=>{
   checkCancelled(options?.signal);assertReady();
   if(state.records!==records||state.lastRefresh!==refreshed)throw new Error('The source snapshot changed while preparing the report. Export again from the current snapshot.');
  };
  try{const result=await build(type,format,options);validate();
   if(reportAPI.RobertiReportBridge?.deliver){await reportAPI.RobertiReportBridge.deliver(result,{signal:options?.signal,validate});}
   else if(reportAPI.RobertiReportBridge||window.FileMaker){const payload={action:'export',filename:result.filename,mimeType:result.mime,contentBase64:arrayBufferToBase64(result.bytes)};if(!callFileMakerScript('WEB - Export File',JSON.stringify(payload)))throw new Error('The current session could not confirm export permission or delivery.');}
   else{const url=URL.createObjectURL(new Blob([result.bytes],{type:result.mime})),a=document.createElement('a');a.href=url;a.download=result.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
   showNotice('Report download prepared. This file is a snapshot of the stated scope.');return result;
  }finally{inFlight=false;}
 }
 function open(){
  try{assertReady();}catch(error){showNotice(error.message);return;}
  const filtered=getFilteredRecords().length,selected=getFilteredRecords().filter(x=>state.selectedRecords.has(recordId(x.record))).length;
  const body=openDialog('Prepare a professional report','Management summaries, staff detail and traceable calculations from the complete report snapshot.');
  const controller=new AbortController(),dialog=reportNode('appDialog'),closeButton=reportNode('dialogClose'),abort=()=>controller.abort(),previousStyle=dialog.getAttribute('style');
  dialog.classList.add('professional-report-dialog');
  const fit=()=>{let start=0,end=innerHeight;try{if(frameElement){const r=frameElement.getBoundingClientRect();start=Math.max(0,-r.top);end=Math.min(innerHeight,parent.innerHeight-r.top);}}catch{}dialog.style.inset=(start+16)+'px 0 auto';dialog.style.margin='0 auto';dialog.style.maxHeight=Math.max(260,end-start-32)+'px';};
  fit();window.addEventListener('resize',fit);if(parent!==window){parent.addEventListener('resize',fit);parent.addEventListener('scroll',fit);}
  dialog.addEventListener('cancel',abort);closeButton.addEventListener('click',abort);dialog.addEventListener('close',()=>{abort();dialog.removeEventListener('cancel',abort);closeButton.removeEventListener('click',abort);dialog.classList.remove('professional-report-dialog');if(previousStyle==null)dialog.removeAttribute('style');else dialog.setAttribute('style',previousStyle);window.removeEventListener('resize',fit);if(parent!==window){parent.removeEventListener('resize',fit);parent.removeEventListener('scroll',fit);}},{once:true});
  const report=optionSelect('reportType','Report',[['management','Management briefing · summary and evidence'],['data','Staff detail · visible columns'],['citySummary','City and status analysis'],['fullReport','Full analysis · all accessible fields']],'management');
  const scope=optionSelect('reportScope','Scope',[['filtered','All filtered properties ('+filtered+')'],['selected','Selected within filters ('+selected+')']],'filtered');
  const format=optionSelect('reportFormat','File format',[['xlsx','Excel workbook (.xlsx) · recommended'],['csv','CSV (.csv) · clean data'],['xlsm','Macro-enabled compatibility (.xlsm)']],'xlsx');
  const description=el('div','report-delivery-help'),refresh=()=>{description.replaceChildren(el('strong','',report.select.value==='management'?'Prepared for management review':'Prepared for staff analysis'),el('p','help',format.select.value==='csv'?'CSV contains a single clean table with raw numbers and ISO dates. Spreadsheet formatting and formulas are supplied in Excel formats.':'Excel includes a management summary, property detail, reporting basis, city/status analysis, data quality and report information.'),el('p','help',format.select.value==='xlsm'?'Existing legacy VBA is preserved for compatibility. Automatic legacy routines are off; calculations do not need macros. Desktop Excel macro execution still needs qualification.':'Valuation methods remain separate. Blank values are distinct from zero; buyer rows do not multiply property totals.'));};
  report.select.addEventListener('change',refresh);format.select.addEventListener('change',refresh);refresh();
  const error=el('p','inline-error'),actions=el('div','dialog-actions'),submit=button('Download report',async()=>{submit.disabled=true;report.select.disabled=true;scope.select.disabled=true;format.select.disabled=true;submit.textContent='Preparing report…';try{await generate(report.select.value,format.select.value,{scope:scope.select.value,signal:controller.signal});closeDialog();}catch(e){if(e.name==='AbortError'||!error.closest('dialog[open]'))return;error.textContent=e.message;submit.disabled=false;report.select.disabled=false;scope.select.disabled=false;format.select.disabled=false;submit.textContent='Try again';}},'button primary');
  const fields=el('div','professional-report-fields');fields.append(report.field,scope.field,format.field,description);actions.append(button('Cancel',()=>{controller.abort();closeDialog();}),submit);body.append(fields,error,actions);
 }
 reportAPI.generateReport=generate;reportAPI.openExport=open;
 return {build,generate,csv,open,labels};
})();
