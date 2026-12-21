/* The established report renderer shares the current native workspace session. */
window.RobertiWorkspaceReports=(()=>{
  let frame=null,connected=false,activeLoad=null,writer;
  let mounted, library;
  const valid = source => !!app.session && (mounted?.runtime === source
    ? mounted.root.isConnected && mounted.owner === app.session
    : !!frame?.isConnected && frame.contentWindow === source);

  function page() {
    const button = (id,label,primary=false) => CivicUI.Button({label,variant:primary?'primary':'',attributes:{id,disabled:id==='exportBtn'||id==='refreshBtn'}});
    const actions = button('refreshBtn','Refresh') + button('exportBtn','Export report',true);
    return header('Property reports','Review parcels, track sales, and prepare reports.',actions) +
      `<section class="portfolio-report-totals" aria-label="Filtered totals">${[
        ['Parcels','sd_filteredCount'],['Total units','sd_unitsTotal'],['Appraised value','sd_appraisedSum'],['In escrow','sd_openEscrows']
      ].map(([label,id])=>`<div><span>${label}</span><strong id="${id}">—</strong></div>`).join('')}</section>
      <div class="view-tabs portfolio-report-tabs" role="tablist" aria-label="Report view">
        <button id="recordsTab" role="tab" aria-controls="recordsView" aria-selected="true">Records</button>
        <button id="summaryTab" role="tab" aria-controls="summaryView" aria-selected="false">City summary</button>
      </div>
      <div class="ui-filter-bar"><input id="q" type="search" class="ui-control" aria-label="Search records" placeholder="Search parcels, addresses, or buyers">
        ${button('searchFieldsBtn','Search fields')}${button('filtersBtn','Filters')}${button('columnsBtn','Columns')}
        <label class="report-sort">Sort by <select id="sort" class="ui-control" aria-label="Sort records">
          <option value="cityAsc">City: A–Z</option><option value="cityDesc">City: Z–A</option>
          <option value="dateDesc">Date: newest</option><option value="dateAsc">Date: oldest</option>
        </select></label></div>
      <div id="activeFilters" aria-label="Applied filters"></div>
      <p class="report-count"><span id="countPill"></span> <span id="selectedPill"></span></p>
      <div class="report-results">
        <div id="messageBanner" role="status">Loading report…</div>
        <section id="recordsView" role="tabpanel" aria-labelledby="recordsTab"><div id="recordsSurface"></div>
          <nav id="pagination" class="ui-pagination" aria-label="Record pages"></nav></section>
        <section id="summaryView" role="tabpanel" aria-labelledby="summaryTab" hidden></section>
        <div id="saveBar" class="ui-save-bar" hidden><div><strong id="saveTitle"></strong><p id="saveDetail"></p><small id="saveError"></small></div>
          <div class="ui-actions">${button('discardBtn','Discard')}${button('saveBtn','Save to FileMaker',true)}</div></div>
        <p class="report-source"><span id="refreshTime"></span> <span id="draftHint"></span></p>
      </div>
      <dialog id="filterPanel" aria-labelledby="filterTitle"><header><h2 id="filterTitle">Filters</h2>${button('filterClose','Close')}</header>
        <div id="filterControls"></div><footer><span id="filterDraftStatus" role="status"></span>
        ${button('resetBtn','Reset')}${button('applyBtn','Apply filters',true)}</footer></dialog>
      <dialog id="appDialog" aria-labelledby="reportDialogTitle"><header><div><h2 id="reportDialogTitle"></h2>
        <p id="reportDialogSubtitle"></p></div>${button('dialogClose','Close')}</header><div id="reportDialogBody"></div></dialog>`;
  }

  function loadLibrary() {
    if (!library) {
      window.regeneratorRuntime ||= {};
      library = new Promise((resolve,reject) => {
        if (window.ExcelJS) return resolve();
        const script = document.createElement('script');
        script.src='/row-suite-demo/examples/roberti/reports/vendor/exceljs-4.3.0.min.js';
        script.onload=resolve;
        script.onerror=()=>{script.remove();reject(new Error('Report tools could not load.'));};
        document.head.append(script);
      }).then(()=>import('/row-suite-demo/examples/roberti/property-report-runtime.js')).catch(error=>{library=null;throw error;});
    }
    return library;
  }

  function release() {
    mounted?.dispose?.();
    mounted=null; activeLoad=null; connected=false; writer=null;
  }

  function mountPage(root) {
    if (mounted?.root===root && mounted.owner===app.session) return;
    release();
    const runtime={RobertiWorkspaceReportHost:window.RobertiWorkspaceReports};
    const context={root,owner:app.session,runtime,native:RobertiNative.active(),notice:toast,current:()=>valid(runtime)};
    mounted=context;
    if (RobertiNative.active()) runtime.RobertiReportBridge={
      loadTimeoutMs:180000, perform:(name,parameter)=>perform(name,parameter,runtime),
      cancelLoad:()=>cancelLoad(runtime), get connected(){return connected;}
    };
    // The standalone fictional review may load the report library over a slow
    // connection. Do not offer tab actions before their handlers are installed.
    const previewTabs = window.ROBERTI_NEXT_FIXTURE && document.querySelector('script[src$="/row-suite-demo/examples/roberti/preview/testing/testing.js"]')
      ? Array.from(root.querySelectorAll('.portfolio-report-tabs button')) : [];
    for (const tab of previewTabs) {
      tab.disabled = true;
      tab.setAttribute('aria-busy', 'true');
    }
    loadLibrary().then(module=>{
      if (!valid(runtime)) return;
      module.mountPropertyReport(context);
      for (const tab of previewTabs) {
        tab.disabled = false;
        tab.removeAttribute('aria-busy');
      }
    }).catch(()=>{
      if (!valid(runtime)) return;
      const banner=root.querySelector('#messageBanner');
      banner.textContent='Report tools could not load. Select Refresh to try again.';
      root.querySelector('#refreshBtn').disabled=false;
      root.querySelector('#refreshBtn').onclick=event=>{event.currentTarget.onclick=null;release();mountPage(root);};
    });
  }
  function hydrate(){
    const root=document.querySelector('.next-page[data-section="reports"]');
    if (root && location.protocol!=='data:') {mountPage(root);return;}
    if (mounted) release();
    if(!RobertiNative.active()||!(window.RobertiFileMakerHost||window.ROBERTI_NATIVE_REPORT_HTML))return;
    const next=document.getElementById('workspaceReports');
    if(!next){frame=null;connected=false;writer=null;return;}
    if(next===frame)return;
    frame=next;connected=false;writer=null;
    if(window.RobertiFileMakerHost){frame.src='/filemaker/reports/';return;}
    if(window.ROBERTI_NEXT_FIXTURE){frame.src='/row-suite-demo/examples/roberti/preview/reports/';return;}
    const bytes=Uint8Array.from(atob(window.ROBERTI_NATIVE_REPORT_HTML),c=>c.charCodeAt(0));
    const html=fflate.strFromU8(fflate.gunzipSync(bytes));
    const bootstrap='<script>window.RobertiWorkspaceReportHost=parent.RobertiWorkspaceReports;window.RobertiReportBridge={loadTimeoutMs:180000,cancelLoad:()=>parent.RobertiWorkspaceReports.cancelLoad(window),perform:(name,parameter)=>parent.RobertiWorkspaceReports.perform(name,parameter,window),get connected(){return parent.RobertiWorkspaceReports.connected;},canRefresh(){return state.loaded&&!state.error&&!state.loading&&!state.saving&&!state.pendingChanges.size;},canLeave(){return !state.saving&&!state.pendingChanges.size;}};<\/script>';
    frame.srcdoc=html.replace('<head>','<head>'+bootstrap);
  }
  function perform(name,parameter,source){
    if(!valid(source))return false;
    if(name==='WEB - WebViewer - Send Page'){
      if(activeLoad?.source===source)return true;
      const session=app.session,job={source,progress:{}};activeLoad=job;
      // Initial Reports uses the complete, verified collection already shown
      // by the workspace. Later refreshes read FileMaker again. Saves retain
      // modification checks, including when the initial snapshot is reused.
      const initial=!writer;
      const loaded=async entity=>{
        const pending=entityRequests.get(entity);
        if(initial&&pending?.session===session&&pending.scope===''){
          // Keep one read owner, but promote its remaining full-scope parcel
          // pages to the reviewed Reports limit instead of waiting on 50s.
          if(entity==='parcels'&&RobertiNative.active())pending.reportRead=true;
          await pending.completion;
          if(app.session!==session||activeLoad!==job)throw new Error('The report request is no longer current.');
          if(app.errors[entity])throw new Error(app.errors[entity]);
        }
        const active=app.entities[entity],cached=(!active?.scopeKey&&!staleRecordViews.has(active)?active:null)||cachedRecordView(entity,'');
        const page=initial&&cached?.complete===true&&!cached.scopeKey
          ? cached : await api('/records/'+entity,{cache:'no-store',reportRead:true});
        progress({entity,parcelKey:'',loaded:page.records.length,total:page.total??page.records.length});
        return page;
      };
      Promise.all([loaded('parcels'),loaded('tenancy')]).then(([parcels,tenants])=>{
        if(activeLoad!==job||!valid(source)||app.session!==session)return;
        // Publish only complete, current full-scope collections. Home can reuse
        // them without a second parcel read after a report-only cold launch.
        for(const [entity,page] of [['parcels',parcels],['tenancy',tenants]]){
          app.entities[entity]={...page,scopeKey:'',complete:true};rememberRecordView(entity,app.entities[entity]);entityCollections.delete(entity);
        }
        transformRecords();
        const rows=parcels.records.map(row=>({...row.fieldData,'Buyer Name':row.fieldData['Buyer Name']||''}));
        const buyerRows=tenants.records.map(({recordId,fieldData:f})=>[f.RID||'',f['Full Name']||'',f['housing entity name']||'',String(f.buyer??''),recordId].join('\u001d')).join('\u001e');
        writer=source.createWorkspaceReportWriter({...parcels,authorization:app.session.authorization},async(row,fields)=>{
          const result=await api('/records/parcels/'+row.recordId,{method:'PATCH',body:{modId:row.modId,fieldData:fields}});
          if(app.session===session){
            const records=app.entities.parcels?.records||[],index=records.findIndex(item=>item.recordId===result.record.recordId);
            if(index>=0){records[index]=result.record;transformRecords();}
            if(result.refreshDiary)delete app.entities.diary;
          }
          return result;
        });
        connected=true;
        source.receiveFileMakerData({rows,buyerRows,buyerRecordSep:'\u001e',buyerFieldSep:'\u001d',buyerPolicy:'closed-single-entity',capabilities:writer.capabilities});
      }).catch(error=>{
        if(activeLoad===job&&valid(source)&&app.session===session)source.receiveFileMakerData({ok:false,error:error.message});
      }).finally(()=>{if(activeLoad===job)activeLoad=null;});
      return true;
    }
    if(writer&&name===writer.script){writer.submit(parameter).then(result=>{if(valid(source))source.receiveFileMakerSaveResult(result);});return true;}
    if(name==='WEB - Export File'){if(!RobertiAccess.can(app.session,'reports.export'))return false;
      if(!connected)return false;
      const payload=JSON.parse(parameter);
      const bytes=Uint8Array.from(atob(payload.contentBase64),c=>c.charCodeAt(0));
      RobertiNative.exportBytes(bytes,payload.filename,payload.mimeType);return true;
    }
    return false;
  }
  function back(source){if(valid(source))RobertiNative.navigate('home');}
  function progress(detail){
    const job=activeLoad;if(!job||!valid(job.source)||detail.parcelKey||!['parcels','tenancy'].includes(detail.entity))return;
    if(!Number.isInteger(detail.loaded)||!Number.isInteger(detail.total)||detail.loaded<0||detail.loaded>detail.total)return;
    job.progress[detail.entity]=`${detail.entity==='parcels'?'Parcels':'Tenants / buyers'}: ${detail.loaded.toLocaleString()} of ${detail.total.toLocaleString()}`;
    job.source.updateReportLoadProgress?.(Object.values(job.progress).join(' · '));
  }
  window.addEventListener('roberti-record-progress',event=>progress(event.detail));
  function cancelLoad(source){if(activeLoad?.source===source)activeLoad=null;}
  function canLeave(){if(mounted)return mounted.canLeave?.()!==false;if(!RobertiNative.active())return window.RobertiNextReports?.canLeave()!==false;return !frame?.isConnected||frame.contentWindow.RobertiReportBridge?.canLeave?.()!==false;}
  return {page,release,authorize(auth){mounted?.runtime.applyRobertiReportAuthorization?.(auth);},hasPendingWorkspaceChanges(){return app.busy||SectionEditors.hasChanges();},hydrate,perform,back,canLeave,cancelLoad,progress,get connected(){return connected;}};
})();
