/* Address directory + progressive MAR list + lazy tenancy inspector. */
globalThis.MaintenanceUI = (() => {
  const M=MaintenanceModel;
  let linksPending=false,linksError='',connectionSerial=0;
  async function connectLinks(force=false){
    if(RobertiNative.active()||!app.session||!app.entities.parcels||linksPending||linksError&&!force)return;
    const session=app.session,token=connectionSerial;linksPending=true;linksError='';
    try{
      const data=await api('/maintenance/links',{cache:'no-store'});
      if(app.session!==session||token!==connectionSerial)return;
      if(!data.propertyLinks||typeof data.propertyLinks!=='object'||Array.isArray(data.propertyLinks))throw new Error('FileMaker did not return verified maintenance links.');
      app.entities.parcels.propertyLinks=data.propertyLinks;
    }catch(error){if(app.session===session&&token===connectionSerial){linksError=error.message;if(error.status===401)sessionExpired();}}
    finally{if(app.session===session&&token===connectionSerial){linksPending=false;render();if(active()&&app.entities.parcels?.propertyLinks)route(currentPage==='parcel'?app.records.find(p=>p.id===activeId):null);}}
  }
  let state, serial=0, reportSerial=0, searchTimer,reportController,matches;
  const cachedViews=new Map();
  const emptyLinks=Object.freeze({});
  let addressDirectory={};
  const viewKey=scopes=>JSON.stringify(scopes.map(scope=>[scope,links()[scope]||'']));
  function clearCachedViews(entity){
    if(entity==='tenancy')return;
    cachedViews.clear();matches=null;
    if(state.collection)state.stale=true;
  }
  function reset(){connectionSerial++;linksPending=false;linksError='';M.clearIndexes();addressDirectory={};serial++;reportSerial++;reportController?.abort();reportController=null;state?.loadController?.abort();state?.collection?.fetchPage.pause?.();cachedViews.clear();matches=null;clearTimeout(searchTimer);state={address:null,addressQuery:'',addressLimit:250,unit:'',status:'all',query:'',selected:'',collection:null,loading:false,error:'',tenancy:null,tenantError:'',tenantLoading:false,reportAddress:null,reportUnit:'',from:'',to:'',format:'pdf',reportBusy:false,reportMessage:'',directoryScroll:0,listScroll:0,page:0,refreshCollection:null,stop:false,stale:false};}
  reset();
  const links=()=>app.entities.parcels?.propertyLinks||emptyLinks;
  function groups(){
    const parcels=app.records,propertyLinks=links();
    if(addressDirectory.parcels!==parcels||addressDirectory.propertyLinks!==propertyLinks){
      const rows=M.addresses(parcels,propertyLinks);
      addressDirectory={parcels,propertyLinks,rows,byKey:new Map(rows.map(row=>[row.key,row]))};
    }
    return addressDirectory.rows;
  }
  function group(key){groups();return addressDirectory.byKey.get(key);}
  const active=()=>currentPage==='maintenance'||currentPage==='parcel'&&tab==='maintenance';
  function scopeFor(address,unit=''){
    if(address==='*'&&!unit)return [''];
    const gs=address==='*'?groups():[group(address)].filter(Boolean),seen=new Set(),scopes=[];
    for(const g of gs)for(const p of g.parcels){if(unit&&String(p.unit)!==unit)continue;const property=links()[p.id];if(property&&!seen.has(property)){seen.add(property);scopes.push(p.id);}}
    return scopes;
  }
  function missingFor(address,unit=''){return (address==='*'?groups():[group(address)].filter(Boolean)).flatMap(g=>g.missing).filter(p=>!unit||String(p.unit)===unit);}
  function page(scope,offset,limit,entity='maintenance',fresh=false,signal,cursor=''){
    return api('/records/'+entity+'?'+new URLSearchParams({page:'1',parcelKey:scope,offset:String(offset),limit:String(limit),...(cursor?{cursor}:{})}),{...(fresh?{cache:'no-store'}:{}),...(signal?{signal}:{})});
  }
  const filtered=()=>{
    const collection=state.collection;
    if(!collection)return [];
    const propertyLinks=links(),g=group(state.address),allowed=new Set(g?.parcels.map(p=>p.id)||[]);
    const criteria=JSON.stringify([state.address,state.unit,state.status,state.query]);
    if(matches?.collection!==collection||matches.parcels!==app.records||matches.links!==propertyLinks||matches.criteria!==criteria){
      matches={collection,parcels:app.records,links:propertyLinks,criteria,loaded:0,rows:[]};
    }
    for(let i=matches.loaded;i<collection.rows.length;i++){
      const row=collection.rows[i];
      const ps=M.parents(row,app.records,propertyLinks);
      if(ps.some(p=>state.address==='*'||allowed.has(p.id))&&M.matches(row,state,app.records,propertyLinks))matches.rows.push(row);
    }
    matches.loaded=collection.rows.length;
    return matches.rows;
  };
  function adopt(){
    if(!state.collection?.capability)return;
    const {capability,rows}=state.collection,next=capability.propertyLinks,previous=links();
    if(next&&app.entities.parcels&&(Object.keys(next).length!==Object.keys(previous).length||Object.entries(next).some(([key,value])=>previous[key]!==value))){
      app.entities.parcels.propertyLinks=next;
    }
    app.entities.maintenance={...capability,records:rows,scopeKey:'maintenance-workspace'};
  }
  async function loadMore(){
    const collection=state.refreshCollection||state.collection;if(!app.session||!collection||collection.done)return;if(state.loading)return state.completion;
    const token=serial,session=app.session,key=viewKey(collection.scopes);state.stop=false;
    const controller=new AbortController();state.loadController=controller;collection.fetchPage.setSignal?.(controller.signal);
    let finish,timer;state.completion=new Promise(resolve=>{finish=resolve;});
    // All-address history is a bulk read, with an explicit bounded deadline.
    // Every individual gateway request retains its shorter network timeout.
    const deadline=Math.min(600000,Math.max(250,Number(window.ROBERTI_NEXT_MAINTENANCE_TIMEOUT_MS)||(state.address==='*'?600000:180000)));
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{reject(new Error('Maintenance records took too long to load. Known records were kept. Choose Refresh to retry.'));controller.abort();},deadline);});
    state.loading=true;state.error='';render();
    try{
      do{
        await Promise.race([collection.next(collection.rows.length?RecordCache.batchSize:RecordCache.initialBatchSize,{signal:controller.signal}),timeout]);
        if(token!==serial||session!==app.session)return;
        if(!state.refreshCollection||collection.done){state.collection=collection;state.refreshCollection=null;adopt();}
        if(collection.done){
          state.stale=false;cachedViews.delete(key);cachedViews.set(key,collection);
          if(cachedViews.size>8)cachedViews.delete(cachedViews.keys().next().value);
        }
        if(active())render();
        if(state.stop)break;
        if(!collection.done)await new Promise(resolve=>setTimeout(resolve,0));
        if(token!==serial||session!==app.session)return;
      }while(!collection.done);
    }catch(error){controller.abort();if(token===serial&&session===app.session&&!state.stop){state.error=error.message;if([403,404].includes(error.status)){state.collection=null;delete app.entities.maintenance;clearCachedViews('maintenance');}if(error.status===401)sessionExpired();}}
    finally{clearTimeout(timer);collection.fetchPage.pause?.();finish();if(token===serial&&session===app.session){state.loading=false;state.refreshCollection=null;if(active())render();}}
  }
  function reload(force=false){
    const scopes=scopeFor(state.address,state.unit),key=viewKey(scopes),activeCollection=state.refreshCollection||state.collection;
    const sameScope=!!activeCollection&&viewKey(activeCollection.scopes)===key;
    if(state.loading&&sameScope)return state.completion;
    const refreshing=force||state.stale&&sameScope;
    const cached=!refreshing&&cachedViews.get(key);
    serial++;state.loadController?.abort();state.collection?.fetchPage.pause?.();state.loading=false;state.error='';state.refreshCollection=null;
    if(refreshing){RecordCache.invalidate('maintenance');clearCachedViews();state.tenantError='';state.tenantLoading=false;}
    if(cached){
      cachedViews.delete(key);cachedViews.set(key,cached);
      state.selected='';state.tenancy=null;state.tenantError='';state.tenantLoading=false;state.listScroll=0;state.page=0;
      state.collection=cached;state.stale=false;adopt();render();return;
    }
    const owner=app.session,version=serial,fetchPage=(scope,offset,limit,signal,cursor)=>page(scope,offset,limit,'maintenance',refreshing,signal,cursor);
    const reader=!RobertiNative.active()?RecordCache.orderedPages(fetchPage,{canRead:()=>app.session===owner&&serial===version}):fetchPage;
    const collection=new M.Collection(scopes,reader);
    if(refreshing&&sameScope&&state.collection){state.refreshCollection=collection;}
    else{state.selected='';state.tenancy=null;state.tenantError='';state.tenantLoading=false;state.listScroll=0;state.page=0;state.collection=collection;}
    render();loadMore();
  }
  function route(parent=null){
    if(!app.session||!app.entities.parcels)return;
    if(!app.entities.parcels.propertyLinks){connectLinks();return;}
    const gs=groups();
    if(parent){const g=gs.find(g=>g.parcels.some(p=>p.id===parent.id));if(g&&(state.address!==g.key||state.unit!==String(parent.unit||''))){state.address=g.key;state.unit=String(parent.unit||'');state.reportAddress=g.key;state.reportUnit=state.unit;reload();return;}}
    if(state.address===null||state.address!=='*'&&!group(state.address)){
      state.address=(gs.find(g=>g.scopes.length)||gs[0])?.key||'*';state.reportAddress=state.address;
    }
    if(!state.collection||state.stale&&!state.error)reload();
    else if(state.stop&&!state.error)loadMore();
  }
  function pause(){
    if(!state.loading)return;
    state.stop=true;
    if(!RobertiNative.active())state.loadController?.abort();
    state.collection?.fetchPage.pausePrefetch?.();
  }
  function chooseAddress(key){state.address=key;state.unit='';state.reportAddress=key;state.reportUnit='';reload();}
  function capture(){if(!state)return;const d=document.querySelector('.maintenance-address-list'),l=document.querySelector('.maintenance-table-scroll');if(d)state.directoryScroll=d.scrollTop;if(l)state.listScroll=l.scrollTop;const el=document.activeElement;state.focus=el?.id?.startsWith('maintenance-')&&el.type==='search'?{id:el.id,start:el.selectionStart,end:el.selectionEnd}:null;}
  function hydrate(){const d=document.querySelector('.maintenance-address-list'),l=document.querySelector('.maintenance-table-scroll');if(d)d.scrollTop=state.directoryScroll;if(l)l.scrollTop=state.listScroll;if(state.focus){const el=document.getElementById(state.focus.id);if(el){el.focus({preventScroll:true});el.setSelectionRange(state.focus.start,state.focus.end);}}}
  function directory(){
    const term=state.addressQuery.trim().toLowerCase(),all=groups().filter(g=>[g.address,g.city,...g.parcels.map(p=>p.parcel)].join(' ').toLowerCase().includes(term)),visible=all.slice(0,state.addressLimit);
    return `<aside class="maintenance-addresses" aria-label="Property addresses"><h2>Addresses</h2><input id="maintenance-address-search" type="search" aria-label="Search addresses" placeholder="Search addresses" value="${esc(state.addressQuery)}"><button class="maintenance-address ${state.address==='*'?'selected':''}" data-action="maintenance-address" data-id="*" aria-pressed="${state.address==='*'}">${icon('buildings')}<span><strong>View all addresses</strong><small>All verified Roberti properties</small></span></button><div class="maintenance-address-list">${visible.map(g=>`<button class="maintenance-address ${state.address===g.key?'selected':''}" data-action="maintenance-address" data-id="${esc(g.key)}" aria-pressed="${state.address===g.key}">${icon('buildings')}<span><strong>${esc(g.address)}</strong><small>${esc(g.city||'City not recorded')} · ${g.parcels.length} ${g.parcels.length===1?'unit':'units'}</small>${!g.scopes.length?'<small class="maintenance-link-warning">Maintenance link not verified</small>':''}</span></button>`).join('')||'<p class="muted">No addresses match this search.</p>'}</div><div class="maintenance-directory-footer"><span>${visible.length} of ${all.length} addresses</span>${visible.length<all.length?button('Load more addresses','maintenance-address-more',false,'class="small"'):''}</div></aside>`;
  }
  function statusBadge(row){return `<span class="badge ${M.completed(row)?'green':'amber'}">${M.completed(row)?'Complete':'Open'}</span>`;}
  function list(){
    const matching=filtered(),size=RecordCache.viewSize;state.page=Math.min(state.page,Math.max(0,Math.ceil(matching.length/size)-1));const rows=matching.slice(state.page*size,(state.page+1)*size),g=group(state.address),selected=!!state.selected;
    const units=[...new Set((g?g.parcels:app.records).map(p=>String(p.unit||'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
    const missing=missingFor(state.address,state.unit),c=state.collection;
    return `<section class="maintenance-requests" aria-label="Maintenance requests"><div class="maintenance-list-heading"><div><h2>${esc(g?.address||'All addresses')}</h2><p class="muted">${esc(g?g.city+' · '+[...new Set(g.parcels.map(p=>p.parcel))].join(', '):'Requests linked to the Roberti portfolio')}</p></div><select id="maintenance-unit" aria-label="Filter requests by unit"><option value="">All units</option>${units.map(u=>`<option value="${esc(u)}" ${state.unit===u?'selected':''}>Unit ${esc(u)}</option>`).join('')}</select></div><div class="maintenance-tabs" aria-label="Request status">${[['all','All requests'],['open','Open'],['complete','Completed']].map(([k,label])=>`<button data-action="maintenance-status" data-id="${k}" aria-pressed="${state.status===k}" class="${state.status===k?'active':''}">${label}</button>`).join('')}</div><input id="maintenance-request-search" type="search" aria-label="Search requests in this address scope" placeholder="Search requests in this scope" value="${esc(state.query)}">${missing.length?`<p class="maintenance-coverage" role="note">${missing.length} ${missing.length===1?'parcel/unit has':'parcels/units have'} no verified maintenance link. Their maintenance history cannot be confirmed.</p>`:''}${state.error?`<div class="error-message" role="alert">${esc(state.error)} ${button('Refresh requests','maintenance-refresh')}</div>`:''}<div class="maintenance-table-scroll"><table class="maintenance-table"><thead><tr><th>MAR / request</th>${state.address==='*'?'<th>Address</th>':''}<th>Unit</th>${selected?'':'<th>Service approved</th>'}<th>Status</th><th><span class="sr-only">Open details</span></th></tr></thead><tbody>${rows.map(row=>{
      const ps=M.parents(row,app.records,links()),units=[...new Set(ps.map(p=>p.unit||'Not recorded'))].join(', ');
      return `<tr ${progressiveRowKey("maintenance",row.recordId)} data-action="maintenance-select" data-id="${esc(row.recordId)}" class="${state.selected===row.recordId?'selected':''}"><td><button class="maintenance-row-button" data-action="maintenance-select" data-id="${esc(row.recordId)}" aria-expanded="${state.selected===row.recordId}" ${state.selected===row.recordId?'aria-controls="maintenance-detail"':''}><span class="maintenance-mar">MAR ${esc(field(row.fieldData,'marNumber')||row.recordId)}</span><span class="maintenance-request-description">${esc(M.description(row))}</span></button></td>${state.address==='*'?`<td>${esc([...new Set(ps.map(p=>p.address))].join('; ')||'Link unavailable')}</td>`:''}<td>${esc(units)}</td>${selected?'':`<td>${esc(dateText(field(row.fieldData,'dateServiceApproved')))}</td>`}<td>${statusBadge(row)}</td><td>${icon('caret-right')}</td></tr>`;
    }).join('')}</tbody></table>${!rows.length?`<div class="empty" role="status">${state.loading?'Finding maintenance requests…':state.error?'Requests could not be loaded.':missing.length&&!c?.scopes.length?'Verify the property link in FileMaker to view its maintenance history.':c?.done?'No requests match this address and filters.':'No loaded requests match this address and filters.'}</div>`:''}</div><div class="maintenance-list-footer"><span role="status">${rows.length} of ${matching.length} matching ${c?.done?"":"loaded "}requests shown${state.loading?' · Checking '+(c?.rows.length||0)+' records…':c?.done?' · All matching requests loaded':''}</span>${button('Previous','maintenance-page',false,`data-id="${state.page-1}" ${state.page?'':'disabled'}`)} ${button('Next','maintenance-page',false,`data-id="${state.page+1}" ${(state.page+1)*size<matching.length?'':'disabled'}`)} ${c&&!c.done&&!state.loading?button('Load remaining records','maintenance-more'):''}${state.loading?button('Stop loading','maintenance-stop'):''}</div><p class="maintenance-list-hint">${selected?'Select another MAR to switch records.':'Select a MAR row to open details.'}</p></section>`;
  }
  async function loadTenancy(row){
    const token=serial,session=app.session,id=row.recordId,parents=M.parents(row,app.records,links());
    state.tenantLoading=true;state.tenancy=null;state.tenantError='';render();
    try{
      const records=[],seen=new Set();
      for(const p of parents){
        let rows;
        if(!rows){const c=new M.Collection([p.id],(scope,offset,limit)=>page(scope,offset,limit,'tenancy'));while(!c.done){await c.next(RecordCache.batchSize);if(token!==serial||session!==app.session||state.selected!==id)return;}rows=c.rows;}
        for(const r of rows)if(!seen.has(r.recordId)){seen.add(r.recordId);records.push({...r,parcel:p});}
      }
      if(token===serial&&session===app.session&&state.selected===id)state.tenancy=records;
    }catch(error){if(token===serial&&session===app.session&&state.selected===id)state.tenantError=error.message;}
    finally{if(token===serial&&session===app.session&&state.selected===id){state.tenantLoading=false;render();}}
  }
  function details(){
    const row=state.collection?.rows.find(r=>r.recordId===state.selected);if(!row)return '';
    const ps=M.parents(row,app.records,links()),f=row.fieldData;
    return `<aside id="maintenance-detail" class="maintenance-detail" aria-label="Selected MAR details"><div class="maintenance-detail-top">${button('Back to full list','maintenance-close')}<button data-action="maintenance-close" aria-label="Close MAR details">${icon('x')}</button></div><div class="maintenance-detail-body"><div class="maintenance-detail-title"><div><div class="eyebrow">MAR ${esc(field(f,'marNumber')||row.recordId)}</div><h2>${esc(M.description(row))}</h2></div>${statusBadge(row)}</div>${ps.map(p=>`<p><strong>${esc(p.address)} · Unit ${esc(p.unit||'Not recorded')}</strong><br><a href="#parcel/${encodeURIComponent(p.id)}/maintenance">Parcel ${esc(p.parcel)}</a></p>`).join('')||'<p>Property link not available.</p>'}<section class="maintenance-fact"><h3>Linked tenancy</h3>${state.tenantLoading?'<p role="status">Loading tenancy for this property…</p>':state.tenantError?`<p class="field-error" role="alert">${esc(state.tenantError)}</p>${button('Retry tenancy','maintenance-tenant-retry')}`:state.tenancy?.length?state.tenancy.map(r=>`<div class="maintenance-tenant"><strong>${esc(field(r.fieldData,'Full Name')||[field(r.fieldData,'First Name'),field(r.fieldData,'Last Name')].filter(Boolean).join(' ')||field(r.fieldData,'housing entity name')||'Name not recorded')}</strong><small>${esc(field(r.fieldData,'tenancy number')||'Tenancy record '+r.recordId)}</small><a href="#parcel/${encodeURIComponent(r.parcel.id)}/tenancy">View tenancy</a></div>`).join(''):'<p>No linked tenancy records found.</p>'}</section><section class="maintenance-fact"><h3>Description</h3><p class="record-note">${esc(M.description(row))}</p></section><section class="maintenance-fact"><div><h3>Service approved</h3><p>${esc(dateText(field(f,'dateServiceApproved')))}</p></div><div><h3>Inspection completed</h3><p>${esc(field(f,'date Complete Inspection')?dateText(field(f,'date Complete Inspection')):'Not completed')}</p></div></section><div class="actions">${state.collection?.capability?.editableFields?.length?button('Edit maintenance record','maintenance-edit',true):'<p class="metadata">Read-only under your current FileMaker access.</p>'}</div><details class="maintenance-all-fields"><summary>All MAR record fields</summary><dl>${Object.entries(f).filter(([,v])=>v!==''&&v!==null).map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></details>${allFieldsDisclosure(row)}</div></aside>`;
  }
  function report(){
    const gs=groups(),chosen=group(state.reportAddress),units=[...new Set((chosen?chosen.parcels:app.records).map(p=>String(p.unit||'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
    return `<section class="maintenance-report" aria-label="Create maintenance report"><div class="maintenance-report-heading"><h2>Create maintenance report</h2><p>Includes every matching request, including records not yet loaded.</p></div><form id="maintenance-report-form"><fieldset ${state.reportBusy?'disabled':''}><div class="maintenance-report-controls"><label>Address<select id="maintenance-report-address"><option value="*" ${state.reportAddress==='*'?'selected':''}>All Roberti addresses</option>${gs.map(g=>`<option value="${esc(g.key)}" ${state.reportAddress===g.key?'selected':''}>${esc(g.address)} · ${esc(g.city)}</option>`).join('')}</select></label><label>Unit<select id="maintenance-report-unit"><option value="">All units</option>${units.map(u=>`<option value="${esc(u)}" ${state.reportUnit===u?'selected':''}>Unit ${esc(u)}</option>`).join('')}</select></label><label>Approved from<input type="date" id="maintenance-report-from" value="${esc(state.from)}"></label><label>Approved through<input type="date" id="maintenance-report-to" value="${esc(state.to)}"></label><div><span class="maintenance-format-label">Format</span><div class="maintenance-formats">${[['pdf','PDF'],['csv','CSV'],['xlsx','Excel (.xlsx)']].map(([v,label])=>`<label><input type="radio" name="maintenance-format" value="${v}" ${state.format===v?'checked':''}>${label}</label>`).join('')}</div></div><button class="primary" type="submit" ${RobertiAccess.can(app.session,'reports.export')?'':'disabled'}>${state.reportBusy?'Preparing report…':'Generate report'}</button></div></fieldset></form><div class="maintenance-report-note"><span>Blank dates include all dates. ${state.status==='all'?'All statuses':state.status==='open'?'Open requests':'Completed requests'}${state.query?' · Search: '+esc(state.query):''}.</span>${state.reportBusy?button('Cancel report','maintenance-report-cancel'):''}</div>${state.reportMessage?`<p class="maintenance-report-progress" role="status">${esc(state.reportMessage)}</p>`:''}</section>`;
  }
  function html(parent=null){
    if(!app.entities.parcels)return header('Maintenance & repairs','Maintenance by address, with linked tenancy details.')+entityState('parcels');
    if(!app.entities.parcels.propertyLinks){connectLinks();return header('Maintenance & repairs','Maintenance by address, with linked tenancy details.')+note(esc(linksPending?'Loading verified property links from FileMaker…':linksError||app.errors.parcels||'Property links have not loaded from the server.'))+(!linksPending?button('Retry maintenance connection','maintenance-connect',true):'');}
    return header('Maintenance & repairs','Maintenance by address, with linked tenancy details.')+`${report()}<div class="maintenance-workspace ${state.selected?'has-detail':''}">${directory()}${list()}${details()}</div>`;
  }
  async function generate(){if(!RobertiAccess.can(app.session,'reports.export')){state.reportMessage=RobertiAccess.reason(app.session);render();return;}
    if(state.reportBusy)return;
    if(state.from&&state.to&&state.from>state.to){state.reportMessage='Choose an end date on or after the start date.';render();return;}
    const scope=state.reportAddress,unit=state.reportUnit,missing=missingFor(scope,unit);
    if(missing.length&&scope!=='*'){state.reportMessage='This address includes '+missing.length+' unverified parcel/unit link(s). Choose a verified unit or resolve the property links before reporting its complete maintenance history.';render();return;}
    const token=++reportSerial,session=app.session,filter={status:state.status,query:state.query,unit,from:state.from,to:state.to},format=state.format;
    const parcels=app.records.slice(),propertyLinks={...links()},address=group(scope)?.address||'All Roberti addresses';
    const controller=new AbortController();reportController=controller;
    const fetchPage=(key,offset,limit,signal,cursor)=>page(key,offset,limit,'maintenance',true,signal,cursor);
    const reader=!RobertiNative.active()?RecordCache.orderedPages(fetchPage,{signal:controller.signal,canRead:()=>session===app.session&&token===reportSerial}):fetchPage;
    const c=new M.Collection(scopeFor(scope,unit),reader),timer=setTimeout(()=>controller.abort(),600000);
    state.reportBusy=true;state.reportMessage='Reading the complete report scope…';render();
    try{
      while(!c.done){await c.next(RecordCache.batchSize,{signal:controller.signal});if(token!==reportSerial||session!==app.session)return;state.reportMessage='Preparing report · '+c.rows.length.toLocaleString()+' records checked…';render();await new Promise(resolve=>setTimeout(resolve,0));}
      const matching=c.rows.filter(r=>M.matches(r,filter,parcels,propertyLinks));
      const meta={Address:address,Unit:unit||'All units',Status:filter.status==='all'?'All statuses':filter.status==='open'?'Open':'Completed',Search:filter.query||'None','Service approval dates':(filter.from||'Beginning')+' through '+(filter.to||'Present'),Generated:new Date().toLocaleString('en-US',{timeZone:'America/Los_Angeles'})+' Pacific',Coverage:missing.length?`Verified property links only; ${missing.length} parcel/unit links unavailable.`:'All verified links in the selected address scope.'};
      if(token!==reportSerial||session!==app.session)return;
      if(!RobertiNative.active()&&!window.ROBERTI_NEXT_FIXTURE){
        const current=await api('/session',{cache:'no-store',signal:controller.signal});
        if(token!==reportSerial||session!==app.session||controller.signal.aborted)return;
        if(current.account!==session.account||current.csrf!==session.csrf||current.authorization?.verified!==true||current.authorization.capabilities?.['reports.export']!==true)throw new Error('Sign in with current report export permission and run the report again.');
      }
      if(!RobertiAccess.can(app.session,'reports.export'))throw new Error('Your current role no longer permits export.');
      state.reportMessage=await MaintenanceReports.save(format,MaintenanceReports.rows(matching,parcels,propertyLinks),meta);
      state.reportMessage+=' '+matching.length+' matching requests.'+(missing.length?' '+meta.Coverage:'');
    }catch(error){if(token===reportSerial&&session===app.session)state.reportMessage='Report not exported: '+error.message;}
    finally{clearTimeout(timer);reader.pause?.();if(reportController===controller)reportController=null;if(token===reportSerial&&session===app.session){state.reportBusy=false;render();}}
  }
  function action(name,id){
    if(!name.startsWith('maintenance-'))return false;
    if(name==='maintenance-connect'){connectLinks(true);render();return true;}
    if(name==='maintenance-address')chooseAddress(id);
    if(name==='maintenance-address-more'){state.addressLimit+=250;render();}
    if(name==='maintenance-refresh')reload(true);
    if(name==='maintenance-page'){state.page=Math.max(0,Number(id)||0);state.listScroll=0;render();}
    if(name==='maintenance-more')loadMore();
    if(name==='maintenance-stop'){pause();render();}
    if(name==='maintenance-status'){state.status=id;state.page=0;render();loadMore();}
    if(name==='maintenance-select'){
      const row=state.collection?.rows.find(r=>r.recordId===id);if(!row)return true;
      if(state.selected!==id){state.selected=id;loadTenancy(row);}else{state.selected='';render();}
    }
    if(name==='maintenance-close'){const id=state.selected;state.selected='';render();document.querySelector(`.maintenance-row-button[data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});}
    if(name==='maintenance-tenant-retry'){const row=state.collection?.rows.find(r=>r.recordId===state.selected);if(row)loadTenancy(row);}
    if(name==='maintenance-edit'){const row=state.collection?.rows.find(r=>r.recordId===state.selected);if(row){adopt();editForm('maintenance',row,M.parents(row,app.records,links())[0]);}}
    if(name==='maintenance-report-cancel'){reportSerial++;reportController?.abort();state.reportBusy=false;state.reportMessage='Report cancelled. No file was exported.';render();}
    return true;
  }
  document.addEventListener('input',event=>{
    const el=event.target;
    if(el.id==='maintenance-address-search'){
      state.addressQuery=el.value;state.addressLimit=250;const pos=el.selectionStart;render();const next=document.getElementById(el.id);next?.focus();next?.setSelectionRange(pos,pos);
    }
    if(el.id==='maintenance-request-search'){
      clearTimeout(searchTimer);state.query=el.value;searchTimer=setTimeout(()=>{const focus=document.activeElement?.id===el.id,pos=el.selectionStart;state.page=0;render();loadMore();if(focus){const next=document.getElementById(el.id);next?.focus();next?.setSelectionRange(pos,pos);}},300);
    }
  });
  document.addEventListener('change',event=>{
    const el=event.target;
    if(el.id==='maintenance-unit'){state.unit=el.value;state.reportUnit=el.value;reload();}
    if(el.id==='maintenance-report-address'){state.reportAddress=el.value;state.reportUnit='';render();}
    if(el.id==='maintenance-report-unit')state.reportUnit=el.value;
    if(el.id==='maintenance-report-from')state.from=el.value;
    if(el.id==='maintenance-report-to')state.to=el.value;
    if(el.name==='maintenance-format')state.format=el.value;
  });
  document.addEventListener('submit',event=>{if(event.target.id==='maintenance-report-form'){event.preventDefault();generate();}});
  return {html,route,action,reset,clearCachedViews,capture,hydrate,reload,generate,pause,get state(){return state;}};
})();
