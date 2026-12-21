/* Responsive UI. Data enters exclusively through filemaker.js. */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
function icon(name) {
  const template = document.createElement('template');
  template.innerHTML = ROBERTI_ICONS[name] || ROBERTI_ICONS['warning-circle'];
  const svg = template.content.firstElementChild;
  svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
  return svg;
}
function button(text, onClick, className = 'button', iconName) {
  const node = el('button', className); node.type = 'button';
  if (workspaceReport && node.classList.contains('button')) {
    node.classList.add('ui-button');
    node.classList.toggle('ui-button--primary', node.classList.contains('primary'));
  }
  if (iconName) node.append(icon(iconName));
  if (text) node.append(el('span', '', text));
  if (onClick) node.addEventListener('click', onClick);
  return node;
}
function setText(id, value) { const node = reportNode(id); if (node) node.textContent = value; }
function checkbox(label, checked, onChange) {
  const target = el('label', 'check-target');
  const input = document.createElement('input'); input.type = 'checkbox'; input.checked = checked;
  input.setAttribute('aria-label', label); input.addEventListener('change', () => onChange(input.checked));
  target.append(input); return target;
}
function statusBadge(value) {
  const kind = { 'in escrow':'escrow', closed:'closed', 'eligibility being processed':'eligibility' }[classifyStatus(value)] || '';
  return el('span', 'status-badge ' + kind, statusLabel(value));
}
function draftDot(record, field) {
  if (!state.pendingChanges.has(changeKey(recordId(record), field))) return null;
  const dot = el('span', 'pending-dot'); dot.title = 'Unsaved change';
  dot.append(el('span', 'sr-only', 'Unsaved change')); return dot;
}

const workspaceReport = inlineReport || !!window.CivicUI && window.frameElement?.id === 'workspaceReports' && !!parent.RobertiNextReports;

function configureWorkspaceReport() {
  const heading = document.querySelector('.page-heading');
  const actions = document.createElement('div');
  actions.className = 'ui-actions';
  const refresh = reportNode('refreshBtn');
  const exportButton = reportNode('exportBtn');
  refresh.className = 'ui-button';
  exportButton.className = 'ui-button ui-button--primary';
  actions.append(refresh, exportButton);
  heading.className = 'ui-page-header';
  heading.querySelector('p').className = 'ui-muted';
  heading.append(actions);
  document.querySelector('.app-header').remove();
  document.querySelectorAll('.button').forEach(node => {
    node.classList.add('ui-button');
    node.classList.toggle('ui-button--primary', node.classList.contains('primary'));
  });
  document.querySelectorAll('#sort, #q').forEach(node => node.classList.add('ui-control'));
  document.documentElement.classList.add('workspace-report');
  const host = parent.document.documentElement;
  const syncTheme = () => {
    document.documentElement.dataset.theme = host.dataset.theme === 'dark' ? 'dark' : 'light';
  };
  syncTheme();
  const observer = new MutationObserver(syncTheme);
  observer.observe(host,{attributes:true,attributeFilter:['data-theme']});
  window.addEventListener('pagehide', event => {
    if (!event.persisted) observer.disconnect();
  });
}

let themeChoice = 'system';
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
function setTheme(value) {
  themeChoice = ['light', 'dark', 'system'].includes(value) ? value : 'system';
  document.documentElement.dataset.theme = themeChoice === 'system' ? (systemTheme.matches ? 'dark' : 'light') : themeChoice;
  try { localStorage.setItem('roberti-theme', themeChoice); } catch (_) { /* Storage is optional in embedded viewers. */ }
  document.querySelectorAll('input[name="theme"]').forEach(input => { input.checked = input.value === themeChoice; });
  reportNode('mobileTheme').value = themeChoice;
}
let noticeTimer;
function showNotice(message) {
  if (inlineReport) { if (reportContext.current()) reportContext.notice(message); return; }
  const toast = reportNode('toast'); toast.textContent = message; toast.hidden = false;
  clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { toast.hidden = true; }, 5000);
}

function renderApp() {
  const filtered = getFilteredRecords(), records = filtered.map(item => item.record);
  const count = records.length;
  setText('sd_filteredCount', count.toLocaleString());
  setText('sd_filteredMeta', state.loaded ? `${count} of ${state.records.length} parcels` : 'No data loaded');
  setText('sd_unitsTotal', records.reduce((sum, record) => sum + numberValue(getRecordValue(record, 'Units')), 0).toLocaleString());
  const amount = records.reduce((sum, record) => sum + numberValue(getRecordValue(record, 'Appraised Value')), 0);
  setText('sd_appraisedSum', new Intl.NumberFormat('en-US', { style:'currency', currency:'USD', notation: amount >= 1e6 ? 'compact' : 'standard', maximumFractionDigits:amount >= 1e6 ? 1 : 0 }).format(amount));
  reportNode('sd_appraisedSum').title = new Intl.NumberFormat('en-US', { style:'currency', currency:'USD' }).format(amount);
  setText('sd_openEscrows', records.filter(record => classifyStatus(getRecordValue(record, 'Record Status')) === 'in escrow').length.toLocaleString());
  const status = reportNode('connectionStatus');
  const connected=reportAPI.RobertiReportBridge?reportAPI.RobertiReportBridge.connected:hasFileMaker();
  status?.classList.toggle('connected', connected);
  setText('connectionText', state.demo ? 'Sample preview · not connected' : connected ? 'FileMaker connected' : 'Not connected to FileMaker');
  const sampleBadge = reportNode('sampleBadge'); if (sampleBadge) sampleBadge.hidden = !state.demo;
  reportNode('refreshBtn').disabled = state.loading || state.saving;
  const banner = reportNode('messageBanner');
  banner.hidden = !state.error && !state.loading;
  banner.classList.toggle('error', !!state.error);
  banner.textContent = state.loading ? state.loadProgress || 'Loading the latest records from FileMaker…' : state.error;
  reportNode('recordsView').hidden = state.view !== 'records';
  reportNode('summaryView').hidden = state.view !== 'summary';
  for (const [id, view] of [['recordsTab','records'], ['summaryTab','summary']]) {
    const node = reportNode(id); node.setAttribute('aria-selected', String(state.view === view)); node.tabIndex = state.view === view ? 0 : -1;
  }
  setText('countPill', `${count.toLocaleString()} parcel${count === 1 ? '' : 's'}`);
  setText('selectedPill', state.selectedRecords.size ? `${state.selectedRecords.size} selected` : '');
  const exportBtn = reportNode('exportBtn');
  exportBtn.disabled = !count || state.loading || !!state.error || state.saving || state.pendingChanges.size > 0 || state.capabilities.canExport===false;
  const mobileExport = reportNode('mobileExportBtn'); if (mobileExport) mobileExport.disabled = exportBtn.disabled;
  exportBtn.title = state.pendingChanges.size ? 'Save or discard changes before exporting.' : 'Export all filtered records';
  setText('refreshTime', state.lastRefresh ? `${state.demo ? 'Sample data loaded' : 'Last refreshed'} ${state.lastRefresh.toLocaleString([], { dateStyle:'medium', timeStyle:'short' })}` : 'Waiting for FileMaker data');
  setText('draftHint', state.demo ? 'Changes stay in this preview.' : state.loaded && !state.capabilities.saveScript ? 'Read-only connection' : '');
  renderActiveFilters(); renderRecords(filtered); renderSummary(records); renderSaveBar();
}
function renderActiveFilters() {
  const target = reportNode('activeFilters'); target.replaceChildren();
  const count = filterCount();
  setText('filterCount', count); const badge=reportNode('filterCount'); if(badge)badge.hidden = !count;
  if (inlineReport) reportNode('filtersBtn').querySelector('span').textContent = count ? 'Filters ('+count+')' : 'Filters';
  for (const [key, name] of [['city','City'],['eligibility','Eligibility'],['recordStatus','Status'],['repair','Repair'],['multipleBuyers','Multiple buyers']]) {
    state.filters[key].forEach(value => {
      const chip = button(`${name}: ${key === 'eligibility' ? value.toUpperCase() : toTitleCase(value)}`, () => {
        state.filters[key] = state.filters[key].filter(item => item !== value); state.page = 1; renderFilters(); renderApp();
      }, 'filter-chip');
      chip.append(icon('x')); chip.setAttribute('aria-label', 'Remove filter: ' + chip.textContent); target.append(chip);
    });
  }
  if (state.filters.dateBoundary.startDate || state.filters.dateBoundary.endDate) {
    const chip = button(`${state.filters.dateBoundary.startDate || 'Any date'} – ${state.filters.dateBoundary.endDate || 'Today onward'}`, () => {
      state.filters.dateBoundary.startDate = ''; state.filters.dateBoundary.endDate = ''; renderFilters(); renderApp();
    }, 'filter-chip'); chip.append(icon('x')); target.append(chip);
  }
}

function renderRecords(filtered) {
  const surface = reportNode('recordsSurface'), pagination = reportNode('pagination');
  surface.replaceChildren(); pagination.replaceChildren();
  if (!filtered.length) {
    const empty = el('div','empty-state'); empty.append(icon(state.loaded ? 'funnel' : 'buildings'));
    empty.append(el('h2','',state.loading ? 'Loading your records' : state.loaded ? 'No parcels match these filters' : 'Your property workspace'));
    empty.append(el('p','',state.loaded ? 'Try a different search or reset the filters.' : 'Connect through FileMaker to review records and prepare reports.'));
    if (state.loaded) empty.append(button('Reset filters', resetFilters));
    else if (!hasFileMaker()) empty.append(button('Explore sample data', loadDemoData, 'button primary'));
    surface.append(empty); return;
  }
  const sorted = getSortedRecords(filtered), pages = Math.ceil(sorted.length / state.pageSize);
  state.page = Math.min(Math.max(state.page, 1), pages);
  const offset = (state.page - 1) * state.pageSize, rows = sorted.slice(offset, offset + state.pageSize);
  const wrap = el('div',inlineReport?'table-scroll ui-table-wrap':'table-scroll'), table = el('table',inlineReport?'records-table ui-table':'records-table');
  const defaults = defaultFields(state.allFields);
  const isDefault = state.visibleFields.length === defaults.length && defaults.every(key => state.visibleFields.includes(key));
  if (isDefault) table.classList.add('default-columns');
  table.append(el('caption','sr-only','Property records. Open a parcel to view details and available edits.'));
  const head = el('thead'), header = el('tr'), selection = el('th','selection-cell'); selection.scope = 'col';
  const availableIds = filtered.map(({ record }) => recordId(record)).filter(Boolean);
  const allSelected = availableIds.length > 0 && availableIds.every(id => state.selectedRecords.has(id));
  const selectAll = checkbox('Select all filtered records', allSelected, checked => {
    availableIds.forEach(id => checked ? state.selectedRecords.add(id) : state.selectedRecords.delete(id)); renderApp();
  });
  selectAll.firstChild.indeterminate = !allSelected && availableIds.some(id => state.selectedRecords.has(id));
  selectAll.firstChild.disabled = !availableIds.length;
  selection.append(selectAll); header.append(selection);
  state.fields = state.visibleFields.map(key => state.allFields.find(field => field.key === key)).filter(Boolean);
  state.fields.forEach(field => {
    const th = el('th', normalizeField(field.key) === 'city' ? 'city-column' : '', field.label); th.scope='col'; header.append(th);
  });
  head.append(header); table.append(head);
  const body = el('tbody');
  rows.forEach(({ record, originalIndex }) => {
    const id = recordId(record), parcel = displayValue(record, 'Parcel Number');
    const tr = el('tr', state.selectedRecords.has(id) ? 'selected' : '');
    const cell = el('td','selection-cell');
    const check = checkbox('Select parcel ' + parcel, state.selectedRecords.has(id), checked => {
      if (id) checked ? state.selectedRecords.add(id) : state.selectedRecords.delete(id); renderApp();
    }); check.firstChild.disabled = !id; cell.append(check); tr.append(cell);
    state.fields.forEach((field, fieldIndex) => {
      const key = normalizeField(field.key), td = el('td', key === 'city' ? 'city-column' : isDateField(field.key) ? 'cell-date' : '');
      if (key === 'recordstatus' || key === 'escrowcalculationtext') td.append(statusBadge(record[field.key]));
      else if (['eligibility','eligibilitycalculation'].includes(key)) td.append(el('span','eligibility-badge',String(record[field.key] || '—').toUpperCase()));
      else if (['parcel','parcelnumber'].includes(key) || fieldIndex === 0) {
        const link = button(displayValue(record, field.key), () => openRecord(originalIndex), 'record-link'); link.setAttribute('aria-label', 'Open parcel ' + parcel); td.append(link);
      } else td.append(el('span','',displayValue(record, field.key)));
      if (key === 'address') td.append(el('div','property-city',displayValue(record, 'City')));
      const dot = draftDot(record, field.key); if (dot) td.append(dot);
      tr.append(td);
    });
    body.append(tr);
  });
  table.append(body); wrap.append(table); surface.append(wrap);
  const cards = el('div','mobile-records');
  rows.forEach(({ record, originalIndex }) => {
    const id = recordId(record), parcel = displayValue(record,'Parcel Number');
    const card = el('article', 'record-card' + (state.selectedRecords.has(id) ? ' selected' : ''));
    const check = checkbox('Select parcel '+parcel, state.selectedRecords.has(id), checked => {
      if (id) checked ? state.selectedRecords.add(id) : state.selectedRecords.delete(id); renderApp();
    }); check.firstChild.disabled = !id; card.append(check);
    const main = button('', () => openRecord(originalIndex), 'card-main'); main.setAttribute('aria-label','Open parcel '+parcel);
    main.append(el('span','card-parcel',parcel),el('span','card-address',displayValue(record,'Address')),el('span','card-city',displayValue(record,'City')));
    const open = button('',() => openRecord(originalIndex),'icon-button card-open','caret-right'); open.setAttribute('aria-label','View details for '+parcel);
    const badges = el('div','card-status'); badges.append(statusBadge(getRecordValue(record,'Record Status')));
    const meta = el('div','card-meta',displayValue(record,'Eligibility').toUpperCase() + ' · ' + (getRecordValue(record,'Escrow Open') ? 'Escrow open '+displayValue(record,'Escrow Open') : 'No escrow open date'));
    const dot = draftDot(record,getFieldKey(record,'Escrow Open')); if (dot) meta.append(dot);
    card.append(main,open,badges,meta); cards.append(card);
  }); surface.append(cards);
  pagination.append(el('span','',`${offset + 1}–${Math.min(offset + state.pageSize, sorted.length)} of ${sorted.length} parcels`));
  const buttons = el('div','page-buttons');
  const go = page => { state.page=page; renderApp(); reportNode('recordsView').scrollIntoView({block:'start'}); };
  const prev = button('',()=>go(state.page-1),'','caret-left'); prev.setAttribute('aria-label','Previous page'); prev.disabled=state.page===1; buttons.append(prev);
  const numbers = [...new Set([1, state.page-1, state.page, state.page+1, pages])].filter(page=>page>=1 && page<=pages).sort((a,b)=>a-b);
  numbers.forEach((page,index) => {
    if (index && page > numbers[index-1]+1) buttons.append(el('span','','…'));
    const node = button(String(page),()=>go(page),''); node.setAttribute('aria-label','Page '+page); if(page===state.page)node.setAttribute('aria-current','page'); buttons.append(node);
  });
  const next = button('',()=>go(state.page+1),'','caret-right'); next.setAttribute('aria-label','Next page'); next.disabled=state.page===pages; buttons.append(next); pagination.append(buttons);
}

function renderSummary(records) {
  const target = reportNode('summaryView'); target.replaceChildren();
  if (!records.length) { target.append(el('p','message-banner','No records to summarize. Adjust your filters or load records.')); return; }
  const cities = new Map();
  records.forEach(record => { const city = toTitleCase(getRecordValue(record,'City') || 'Unknown'); if(!cities.has(city))cities.set(city,[]); cities.get(city).push(record); });
  const cards = el('div','summary-cities');
  for(const [city,rows] of [...cities].sort(([a],[b])=>a.localeCompare(b))) {
    const summary=calculateCitySummary(city,rows), card=el('article','city-summary');
    card.append(el('h2','',city),el('p','summary-total',`${rows.length} parcels · ${rows.reduce((n,r)=>n+numberValue(getRecordValue(r,'Units')),0)} units`));
    Object.entries(summary.byStatus).forEach(([key,data])=>{
      if(key==='unknown'&&!data.count)return;
      const line=el('div','summary-line');line.append(el('span','',statusLabel(key)),el('strong','',data.count));card.append(line);
    });
    card.append(el('p','summary-bottom',`FMV ${summary.totals.saleType.FMV} · HRE ${summary.totals.saleType.HRE} · ASP ${summary.totals.saleType.ASP}`));cards.append(card);
  }target.append(cards);
}
function renderSaveBar() {
  const count=state.pendingChanges.size,bar=reportNode('saveBar');bar.hidden=!count;
  if(!count)return;
  setText('saveTitle',state.saving?'Saving changes…':`${count} unsaved change${count===1?'':'s'}`);
  const first=[...state.pendingChanges.values()][0],record=state.records.find(record=>recordId(record)===first.recordId);
  setText('saveDetail',count===1?`${record?displayValue(record,'Parcel Number'):first.recordId} · ${prettyField(first.field)} updated`:`Changes across ${new Set([...state.pendingChanges.values()].map(change=>change.recordId)).size} parcels`);
  setText('saveError',state.saveError || (state.demo?'Preview only. Nothing is sent to FileMaker.':'Changes are confirmed after FileMaker saves them.'));
  reportNode('saveError').style.color=state.saveError?'var(--error)':'var(--muted)';
  const save=reportNode('saveBtn');save.disabled=state.saving||state.saveUncertain||[...state.pendingChanges.values()].some(change=>change.conflict);
  save.textContent=state.saving?'Saving…':state.demo?'Save sample changes':'Save to FileMaker';
  reportNode('discardBtn').disabled=state.saving||state.saveUncertain;
}

function renderFilters() {
  state.filterDraft=JSON.parse(JSON.stringify(state.filters));
  const f=state.filterDraft,target=reportNode('filterControls');target.replaceChildren();
  const unique=field=>[...new Set(state.records.map(record=>String(getRecordValue(record,field)||'').trim().toLowerCase()).filter(Boolean))].sort();
  function group(title,key,values,chips=false) {
    const fieldset=el('fieldset','filter-group');fieldset.append(el('legend','',title));
    const options=el('div',chips?'chips':'options');
    if(!values.length)options.append(el('p','help','Available after records load'));
    values.forEach(value=>{
      const label=el('label'),input=document.createElement('input');input.type='checkbox';input.checked=f[key].includes(value);
      input.addEventListener('change',()=>{ f[key]=input.checked?[...f[key],value]:f[key].filter(item=>item!==value); });
      const text=key==='eligibility'?value.toUpperCase():key==='recordStatus'?statusLabel(value):toTitleCase(value);
      label.append(input,el('span','',text));options.append(label);
    });
    if(key==='city'){
      const disclosure=el('details','city-picker'),summary=el('summary','',f.city.length?`${f.city.length} cities selected`:'All cities');
      disclosure.dataset.uiDropdown='';summary.classList.add('ui-dropdown-trigger');
      disclosure.append(summary,options);fieldset.append(disclosure);
      options.addEventListener('change',()=>{summary.textContent=f.city.length?`${f.city.length} cities selected`:'All cities';});
    }else fieldset.append(options);
    target.append(fieldset);
  }
  group('City','city',unique('City'));
  group('Eligibility','eligibility',unique('Eligibility'),true);
  group('Escrow status','recordStatus',unique('Record Status'));
  group('Repair','repair',[...new Set(state.records.map(calculateRepairStatus).filter(Boolean).map(value=>value.toLowerCase()))].sort());
  group('Multiple buyers','multipleBuyers',['yes','no'],true);
  const dates=el('fieldset','filter-group');dates.append(el('legend','','Date range'));
  const grid=el('div','date-grid');
  [['From','startDate'],['To','endDate']].forEach(([labelText,key])=>{
    const label=el('label','',labelText),input=document.createElement('input');input.type='date';input.value=f.dateBoundary[key];input.id=key==='startDate'?'filterStartDate':'filterEndDate';input.addEventListener('input',()=>{f.dateBoundary[key]=input.value;});label.append(input);grid.append(label);
  });dates.append(grid);
  const details=el('details','filter-date-fields');details.append(el('summary','','Date fields to check'));
  state.allFields.filter(field=>isDateField(field.key)).forEach(field=>{
    const label=el('label'),input=document.createElement('input');input.type='checkbox';input.checked=f.dateBoundary.selectedFields.includes(field.key);
    input.addEventListener('change',()=>{f.dateBoundary.selectedFields=input.checked?[...f.dateBoundary.selectedFields,field.key]:f.dateBoundary.selectedFields.filter(key=>key!==field.key);});label.append(input,el('span','',field.label));details.append(label);
  });dates.append(details,el('p','help','Include a parcel when any chosen date is in range. Leave fields unchecked to check all dates.'));
  const error=el('p','inline-error');error.id='filterError';dates.append(error);target.append(dates);
  updateFilterDraftStatus();
}
function updateFilterDraftStatus() {
  const pending=JSON.stringify(state.filters)!==JSON.stringify(state.filterDraft);
  setText('filterDraftStatus',pending?'Changes ready to apply':'Filters are up to date');
  reportNode('filterDraftStatus').classList.toggle('pending',pending);
}
function applyFilters() {
  const bounds=state.filterDraft.dateBoundary;
  if(bounds.startDate&&bounds.endDate&&bounds.startDate>bounds.endDate){setText('filterError','The end date must be on or after the start date.');return;}
  state.filters=JSON.parse(JSON.stringify(state.filterDraft));state.page=1;setFiltersOpen(false);renderApp();
  updateFilterDraftStatus();
}
function setFiltersOpen(open) {
  const panel=reportNode('filterPanel');
  if(open)renderFilters();
  if (inlineReport) {
    if (open) panel.showModal(); else if (panel.open) panel.close();
    reportNode('filtersBtn').setAttribute('aria-expanded',String(open));
    return;
  }
  panel.classList.toggle('open',open);document.body.classList.toggle('filters-open',open);
  reportNode('filterBackdrop').hidden=!open;
  reportNode('filtersBtn').setAttribute('aria-expanded',String(open));
  reportNode('main').inert = open;
  const header = document.querySelector('.app-header');
  if (header) header.inert = open;
  if (open) {
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-modal','true');
    reportNode('filterClose').focus();
  } else {
    panel.removeAttribute('role');
    panel.removeAttribute('aria-modal');
    if (reportNode('filtersBtn').getClientRects().length) reportNode('filtersBtn').focus();
  }
}

let dialogOpener;
function openDialog(title,subtitle='') {
  const dialog=reportNode('appDialog');dialogOpener=document.activeElement;
  setText(inlineReport?'reportDialogTitle':'dialogTitle',title);setText(inlineReport?'reportDialogSubtitle':'dialogSubtitle',subtitle);
  const body=reportNode(inlineReport?'reportDialogBody':'dialogBody');body.replaceChildren();
  if(!dialog.open)dialog.showModal();return body;
}
function closeDialog(){reportNode('appDialog').close();}
function optionSelect(id,labelText,options,value) {
  const field=el('div','dialog-field'),label=el('label','',labelText);label.htmlFor=id;
  const select=document.createElement('select');select.id=id;
  options.forEach(([key,label])=>{const option=el('option','',label);option.value=key;select.append(option);});select.value=value;
  field.append(label,select);return {field,select};
}
function openColumns(searchMode=false) {
  const body=openDialog(searchMode?'Search fields':'Visible columns',searchMode?'Leave all fields unchecked to search every field.':'Choose the columns included in the table and data export.');
  const query=document.createElement('input');query.type='search';query.placeholder='Find a field';query.setAttribute('aria-label','Find a field');query.style.width='100%';
  const options=el('div','dialog-options'),selected=new Set(searchMode?state.searchFields:state.visibleFields);
  const render=()=>{options.replaceChildren();state.allFields.filter(field=>field.label.toLowerCase().includes(query.value.toLowerCase())).forEach(field=>{
    const label=el('label'),input=document.createElement('input');input.type='checkbox';input.checked=selected.has(field.key);input.addEventListener('change',()=>input.checked?selected.add(field.key):selected.delete(field.key));label.append(input,el('span','',field.label));options.append(label);
  });};query.addEventListener('input',render);render();
  const error=el('p','inline-error'),actions=el('div','dialog-actions');
  actions.append(button('Reset',()=>{selected.clear();if(!searchMode)defaultFields(state.allFields).forEach(key=>selected.add(key));render();}),button('Apply',()=>{
    if(!searchMode&&!selected.size){error.textContent='Choose at least one column.';return;}
    if(searchMode)state.searchFields=[...selected];else state.visibleFields=[...selected];
    state.page=1;closeDialog();renderApp();
  },'button primary'));body.append(query,options,error,actions);
}
function openRecord(index) {
  const record=state.records[index];if(!record)return;
  const body=openDialog(displayValue(record,'Address'),`Parcel ${displayValue(record,'Parcel Number')} · ${displayValue(record,'City')}`);
  if (inlineReport && recordId(record)) {
    const link=el('a','ui-button','Open property');
    link.href='#parcel/'+encodeURIComponent(recordId(record))+'/overview';
    body.append(link);
  }
  const grid=el('dl','details-grid');state.allFields.filter(field=>!['primarykey','id'].includes(normalizeField(field.key))).forEach(field=>{
    const pair=el('div');pair.append(el('dt','',field.label),el('dd','',displayValue(record,field.key)));grid.append(pair);
  });body.append(grid);
  const fields=state.allFields.filter(field=>editableField(record,field.key));
  if(!fields.length||(!state.demo&&!state.capabilities.saveScript)){
    if(state.capabilities.singleRecordSaves&&state.pendingChanges.size){body.append(el('p','detail-note','Save or discard the current parcel changes before editing another parcel.'));return;}
    body.append(el('p','detail-note','This connection is read-only. FileMaker must enable an approved save script and editable fields before changes can be made.'));return;
  }
  const editor=el('form','field-editor');editor.append(el('h3','','Edit a field'));
  const choice=optionSelect('editField','Field',fields.map(field=>[field.key,field.label]),fields[0].key);
  const inputWrap=el('div','dialog-field'),error=el('p','inline-error');let input;
  function renderInput(){
    inputWrap.replaceChildren();const field=choice.select.value;const label=el('label','','New value');label.htmlFor='editValue';
    input=document.createElement(normalizeField(field)==='notes'?'textarea':'input');input.id='editValue';
    if(input.tagName==='INPUT')input.type=isDateField(field)?'date':isCurrencyField(field)||normalizeField(field)==='units'?'number':'text';
    let value=record[field]??'';
    if(isDateField(field)&&value){const date=parseDateAsLocal(value);value=date?`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`:'';}
    input.value=value;if(input.type==='number')input.step=normalizeField(field)==='units'?'1':'0.01';
    input.disabled=state.saving;inputWrap.append(label,input);error.textContent='';
  }
  choice.select.addEventListener('change',renderInput);renderInput();
  const actions=el('div','dialog-actions');const add=button('Apply to draft',null,'button primary');add.type='submit';add.disabled=state.saving;actions.append(button('Cancel',closeDialog),add);
  editor.addEventListener('submit',event=>{
    event.preventDefault();const field=choice.select.value;
    if(!input.reportValidity())return;
    if(isDateField(field)&&input.value&&!parseDateAsLocal(input.value)){error.textContent='Enter a valid date.';return;}
    try{stageChange(record,field,input.value);closeDialog();}catch(err){error.textContent=err.message;}
  });
  editor.append(choice.field,inputWrap,el('p','help','Apply creates a draft. Use the save bar to confirm changes.'),error,actions);body.append(editor);
}
function openExport() {if(state.capabilities.canExport===false){showNotice('Export is unavailable under your current role.');return;}
  if(state.loading||state.error||!state.loaded){showNotice('Refresh successfully before exporting a complete report.');return;}
  const body=openDialog('Export report','Exports include all filtered records, across every page.');
  const report=optionSelect('reportType','Report', [['data','Filtered data · visible columns'],['citySummary','City summary'],['fullReport','Full report · all fields']],state.view==='summary'?'citySummary':'data');
  const format=optionSelect('reportFormat','File format',[['xlsx','Excel workbook (.xlsx)'],['csv','CSV (.csv)']],'xlsx');
  body.append(report.field,format.field,el('p','help','PDF export is not available. Excel preserves the styled reports and separate buyer rows.'));
  const error=el('p','inline-error'),actions=el('div','dialog-actions');
  const exportButton=button('Export',async()=>{
    if(state.loading||state.error||!state.loaded){error.textContent='Refresh successfully before exporting.';return;}
    if(state.pendingChanges.size){error.textContent='Save or discard changes before exporting.';return;}
    exportButton.disabled=true;exportButton.textContent='Preparing…';
    try{await generateReport(report.select.value,format.select.value);closeDialog();}
    catch(err){error.textContent='Export failed: '+err.message;exportButton.disabled=false;exportButton.textContent='Try again';}
  },'button primary');actions.append(button('Cancel',closeDialog),exportButton);body.append(error,actions);
}

let searchTimer;
function init() {
  reportNode('filterControls').addEventListener('change',updateFilterDraftStatus);
  reportNode('filterControls').addEventListener('input',updateFilterDraftStatus);
  reportRoot.querySelectorAll('[data-icon]').forEach(node=>node.replaceChildren(icon(node.dataset.icon)));
  if (inlineReport) {
    reportNode('filterPanel').addEventListener('close',()=>reportNode('filtersBtn')?.setAttribute('aria-expanded','false'));
  } else if (workspaceReport) {
    configureWorkspaceReport();
  } else {
    let saved='system';try{saved=localStorage.getItem('roberti-theme')||'system';}catch(_){}setTheme(saved);
    document.querySelectorAll('input[name="theme"]').forEach(input=>input.addEventListener('change',()=>setTheme(input.value)));
    reportNode('mobileTheme').addEventListener('change',event=>setTheme(event.target.value));
    systemTheme.addEventListener('change',()=>{if(themeChoice==='system')setTheme('system');});
  }
  
  reportNode('q').addEventListener('input',event=>{const value=event.target.value;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{state.searchText=value.trim();state.page=1;renderApp();},140);});
  reportNode('sort').addEventListener('change',event=>{state.sortBy=event.target.value;state.page=1;renderApp();});
  for(const [id,view] of [['recordsTab','records'],['summaryTab','summary']])reportNode(id).addEventListener('click',()=>{state.view=view;renderApp();});
  reportRoot.querySelector('.view-tabs').addEventListener('keydown',event=>{
    if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const view=event.key==='Home'?'records':event.key==='End'?'summary':state.view==='records'?'summary':'records';state.view=view;renderApp();reportNode(view==='records'?'recordsTab':'summaryTab').focus();}
  });
  reportNode('filtersBtn').addEventListener('click',()=>setFiltersOpen(true));
  reportNode('filterClose').addEventListener('click',()=>setFiltersOpen(false));
  reportNode('filterBackdrop')?.addEventListener('click',()=>setFiltersOpen(false));
  reportNode('applyBtn').addEventListener('click',applyFilters);
  reportNode('resetBtn').addEventListener('click',()=>{resetFilters();reportNode('filterControls').scrollTop=0;});
  reportNode('columnsBtn').addEventListener('click',()=>openColumns(false));
  reportNode('searchFieldsBtn').addEventListener('click',()=>openColumns(true));
  reportNode('refreshBtn').addEventListener('click',requestRecords);
  reportNode('exportBtn').addEventListener('click',reportAPI.openExport || openExport);
  reportNode('mobileExportBtn')?.addEventListener('click',reportAPI.openExport || openExport);
  reportNode('saveBtn').addEventListener('click',savePendingChanges);
  reportNode('discardBtn').addEventListener('click',discardChanges);
  reportNode('dialogClose').addEventListener('click',closeDialog);
  const dialog=reportNode('appDialog');
  dialog.addEventListener('close',()=>{
    let target=dialogOpener;
    if(!target||!target.isConnected){
      const label=dialogOpener&&dialogOpener.getAttribute('aria-label');
      target=label?[...document.querySelectorAll('button[aria-label]')].find(node=>node.getAttribute('aria-label')===label&&node.getClientRects().length):null;
    }
    // Avoid focusing search on close: that would reopen the iPhone keyboard.
    (target||(inlineReport ? reportNode('q') : reportNode('main')))?.focus({preventScroll:true});
  });
  dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeDialog();}});
  if (!inlineReport) document.addEventListener('keydown',event=>{
    const panel=reportNode('filterPanel');if(!panel.classList.contains('open'))return;
    if(event.key==='Escape'){event.preventDefault();setFiltersOpen(false);}
    if(event.key==='Tab'){
      const focusable=[...panel.querySelectorAll('button,input,select,summary')].filter(node=>!node.disabled&&node.getClientRects().length);
      const first=focusable[0],last=focusable[focusable.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  });
  if (!inlineReport) matchMedia('(min-width:1200px)').addEventListener('change',event=>{if(event.matches && !workspaceReport && document.body.classList.contains('filters-open'))setFiltersOpen(false);});
  if (!inlineReport) window.addEventListener('beforeunload',event=>{if(state.pendingChanges.size){event.preventDefault();event.returnValue='';}});
  renderFilters();renderApp();
  if(hasFileMaker())requestRecords();
  else if(new URLSearchParams(location.search).get('demo')==='1')loadDemoData();
}
if (!inlineReport) document.addEventListener('DOMContentLoaded',init);
