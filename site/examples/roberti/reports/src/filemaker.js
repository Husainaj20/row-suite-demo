/* Existing entry points stay stable: receiveFileMakerData, Send Page, Export File. */
let loadTimer, saveTimer;
reportAPI.updateReportLoadProgress=message=>{
  if(!state.loading||typeof message!=='string')return;
  state.loadProgress=message;
  reportNode('messageBanner').textContent=message;
};
function hasFileMaker() { return !!(window.FileMaker && typeof window.FileMaker.PerformScript === 'function') || !!reportAPI.RobertiReportBridge; }
function callFileMakerScript(name, parameter) {
  if (reportAPI.RobertiReportBridge) return reportAPI.RobertiReportBridge.perform(name, parameter);
  if (!hasFileMaker()) return false;
  try { window.FileMaker.PerformScript(name, parameter); return true; }
  catch (error) { console.error('FileMaker script could not be started:', name); return false; }
}
function requestRecords() {
  if (state.loading) return; // A refresh must not reset an in-flight load's deadline.
  if (state.demo) { showNotice('Sample data is local to this preview.'); return; }
  if (state.saving) { showNotice('Wait for the save result before refreshing.'); return; }
  state.loading = true; state.error = ''; state.loadProgress = ''; renderApp();
  clearTimeout(loadTimer);
  loadTimer = setTimeout(() => {
    reportAPI.RobertiReportBridge?.cancelLoad?.();
    state.loading = false; state.loadProgress = ''; state.error = 'Report loading timed out. Check the connection, then select Refresh to try again.'; renderApp();
  }, Math.min(180000, Math.max(20000, Number(reportAPI.RobertiReportBridge?.loadTimeoutMs) || 20000)));
  let started=false;
  try { started=callFileMakerScript('WEB - WebViewer - Send Page', ''); }
  catch(error) { clearTimeout(loadTimer); state.loading=false; state.error=error.message; renderApp(); return; }
  if (!started) {
    clearTimeout(loadTimer); state.loading = false;
    state.error = 'Open this screen in FileMaker to load records, or explore the sample data.'; renderApp();
  }
}
function parseFileMakerPayload(payload) {
  const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
  if (!data || typeof data !== 'object') throw new Error('FileMaker returned an invalid response.');
  if (data.error || data.ok === false || data.rows === '?') throw new Error(typeof data.error==='string'?data.error.slice(0,500):'FileMaker could not retrieve records.');
  let fields = Array.isArray(data.fields) ? data.fields.map(String) : typeof data.fields === 'string'
    ? data.fields.replace(/\\r/g, '\n').split(/\r\n|\r|\n/).map(s => s.trim()).filter(Boolean) : [];
  let rows;
  if (Array.isArray(data)) rows = data;
  else if (Array.isArray(data.rows)) rows = data.rows;
  else if (Array.isArray(data.records)) rows = data.records;
  else if (typeof data.rows === 'string') {
    // These names deliberately match the deployed sender, including its legacy naming.
    const recordSep = data.colSep || '|', fieldSep = data.rowSep || '\r';
    if (!fields.length) throw new Error('FileMaker did not include field names.');
    rows = data.rows ? data.rows.split(recordSep).filter(row => row !== '').map((row, index) => {
      const cells = row.split(fieldSep);
      if (cells.length !== fields.length) throw new Error(`Record ${index + 1} has an unexpected field count. Existing data was kept.`);
      return Object.fromEntries(fields.map((field, index) => [field, decodeFileMakerText(cells[index])]));
    }) : [];
  } else throw new Error('FileMaker did not include records.');
  rows = rows.map(row => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('FileMaker returned an invalid record.');
    return Object.fromEntries(Object.entries(row).map(([key, value]) => {
      if (value !== null && typeof value === 'object') throw new Error('Nested record values are not supported.');
      // Preserve the existing sender's escaped line-break conventions.
      return [key, decodeFileMakerText(value)];
    }));
  });
  fields = [...new Set([...fields, ...rows.flatMap(row => Object.keys(row))])];
  const related = populateRelatedBuyers(rows, fields, data);
  const ids = related.records.map(recordId).filter(id => id !== null);
  if (new Set(ids).size !== ids.length) throw new Error('Duplicate record IDs were received. Existing data was kept.');
  return { records: related.records, fields, buyerDiagnostics: related.diagnostics, capabilities: data.capabilities || {} };
}
reportAPI.receiveFileMakerData = function(payload) {
  try {
    const next = parseFileMakerPayload(payload);
    if (state.saving) { state.deferredPayload = payload; return; }
    clearTimeout(loadTimer);
    const indexed = new Map(next.records.map(record => [recordId(record), record]));
    for (const [key, change] of state.pendingChanges) {
      const record = indexed.get(change.recordId);
      if (record && String(record[change.field] ?? '') === String(change.value)) {
        state.pendingChanges.delete(key); // Refresh verified the desired value in FileMaker.
        continue;
      }
      change.conflict = !record || String(record[change.field] ?? '') !== String(change.previousValue);
      change.serverValue = record ? record[change.field] : undefined;
      if (record) record[change.field] = change.value;
    }
    state.selectedRecords = new Set([...state.selectedRecords].filter(id => indexed.has(id)));
    state.records = next.records;
    state.buyerDiagnostics = next.buyerDiagnostics;
    state.allFields = next.fields.map(key => ({ key, label: prettyField(key) }));
    if (!state.loaded) state.visibleFields = defaultFields(state.allFields);
    state.visibleFields = state.visibleFields.filter(key => next.fields.includes(key));
    if (!state.visibleFields.length) state.visibleFields = next.fields.filter(key => normalizeField(key) !== 'primarykey').slice(0, 6);
    state.fields = state.visibleFields.map(key => state.allFields.find(field => field.key === key)).filter(Boolean);
    const capabilities = next.capabilities;
    state.capabilities = { saveScript: capabilities.saveScript === 'WEB - Update Record Fields' || reportAPI.RobertiReportBridge && capabilities.saveScript === 'ROBERTI - Workspace - Save report' ? capabilities.saveScript : null,
      editableFields: Array.isArray(capabilities.editableFields) ? capabilities.editableFields.filter(field => next.fields.includes(field)) : [],singleRecordSaves:capabilities.singleRecordSaves===true,canExport:capabilities.canExport!==false };
    state.loaded = true; state.loading = false; state.error = ''; state.lastRefresh = new Date();
    state.saveUncertain = false; state.saveRequest = null; clearTimeout(saveTimer);
    state.saveError = [...state.pendingChanges.values()].some(change => change.conflict)
      ? 'Some records changed in FileMaker. Discard your draft to use the latest values.' : '';
    renderFilters(); renderApp();
  } catch (error) {
    clearTimeout(loadTimer); state.loading = false; state.error = error.message;
    renderApp();
  }
};

function savePendingChanges() {
  if (state.saving || !state.pendingChanges.size || state.saveUncertain) return;
  if ([...state.pendingChanges.values()].some(change => change.conflict)) {
    state.saveError = 'Resolve conflicting changes before saving.'; renderSaveBar(); return;
  }
  if (!state.demo && (!hasFileMaker() || !state.capabilities.saveScript)) {
    state.saveError = 'Saving is not configured in this FileMaker connection. Your draft is still available.'; renderSaveBar(); return;
  }
  const changes = [...state.pendingChanges.values()].map(({ recordId, field, previousValue, value }) => ({ recordId, field, previousValue, value }));
  const requestId = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2);
  const request = { version: 1, requestId, changes };
  state.saving = true; state.saveError = ''; state.saveRequest = request; renderApp();
  if (state.demo) {
    setTimeout(() => reportAPI.receiveFileMakerSaveResult({ requestId, ok: true, changes }), 450);
    return;
  }
  saveTimer = setTimeout(() => {
    state.saving = false; state.saveUncertain = true;
    state.saveError = 'Save confirmation did not arrive. Refresh to check FileMaker before retrying.'; renderApp();
  }, 20000);
  if (!callFileMakerScript(state.capabilities.saveScript, JSON.stringify(request))) {
    clearTimeout(saveTimer); state.saving = false; state.saveUncertain = true;
    state.saveError = 'The save could not be confirmed. Reconnect and refresh to check its result.'; renderApp();
  }
}
reportAPI.receiveFileMakerSaveResult = function(payload) {
  let result;
  try { result = typeof payload === 'string' ? JSON.parse(payload) : payload; } catch (_) { return; }
  if (!result || !state.saveRequest || result.requestId !== state.saveRequest.requestId) return;
  clearTimeout(saveTimer); state.saving = false;
  if (result.ok !== true) {
    state.saveError = String(result.message || 'FileMaker could not save your changes. Your draft was kept.');
    state.saveUncertain = result.requiresRefresh === true || result.ok !== false;
    renderApp(); return;
  }
  const confirmed = new Map((Array.isArray(result.changes) ? result.changes : []).map(change => [changeKey(String(change.recordId), change.field), change]));
  if (!state.saveRequest.changes.every(change => {
    const saved = confirmed.get(changeKey(change.recordId, change.field));
    return saved && Object.prototype.hasOwnProperty.call(saved, 'value') && (saved.value === null || ['string', 'number', 'boolean'].includes(typeof saved.value));
  })) {
    state.saveError = 'FileMaker returned an incomplete save confirmation. Refresh to check the records.';
    state.saveUncertain = true; renderApp(); return;
  }
  for (const change of state.saveRequest.changes) {
    const key = changeKey(change.recordId, change.field), saved = confirmed.get(key);
    const record = state.records.find(record => recordId(record) === change.recordId);
    if (record) record[change.field] = saved.value;
    state.pendingChanges.delete(key);
  }
  state.saveRequest = null; state.saveUncertain = false; state.saveError = '';
  showNotice(state.demo ? 'Saved in this sample session only.' : 'Changes confirmed by FileMaker.');
  renderFilters(); renderApp();
  if (state.deferredPayload) { state.deferredPayload = null; if (!state.demo) requestRecords(); }
};

function loadDemoData() {
  if (hasFileMaker() || state.pendingChanges.size) return;
  state.demo = true;
  const samples = [
    ['710-001','128 Maple Avenue','Los Angeles','ASP','In escrow','2026-10-12'],
    ['710-002','240 Oak Street','Los Angeles','FMV','Pre NOS',''],
    ['710-003','86 Cypress Lane','Los Angeles','HRE','In escrow','2026-10-20'],
    ['710-004','412 Magnolia Drive','Pasadena','ASP','Eligibility being processed',''],
    ['710-005','55 Willow Avenue','Pasadena','FMV','Closed','2026-08-12'],
    ['710-006','310 Cedar Street','Pasadena','ASP','In escrow','2026-10-27'],
    ['710-007','92 Elm Court','South Pasadena','HRE','Pre NOS',''],
    ['710-008','175 Birch Avenue','South Pasadena','FMV','Closed','2026-09-08']
  ];
  const rows = Array.from({ length: 24 }, (_, index) => {
    const row = samples[index % samples.length];
    return { PrimaryKey: 'demo-' + (index+1), 'Parcel Number': index < 8 ? row[0] : '710-' + String(index+1).padStart(3,'0'),
      Address: index < 8 ? row[1] : `${200 + index * 7} ${['Cedar','Magnolia','Oak','Birch'][index % 4]} Avenue`,
      City: index < 8 ? row[2] : 'South Pasadena', Eligibility: row[3],
      'Record Status': index === 16 ? 'Pre NOS' : row[4], 'Escrow Open': index === 16 ? '' : row[5],
      'Escrow Pending Close': '', 'Escrow Close': '', 'Repair Start': '', 'Repair End': '',
      Units: index < 14 ? 2 : 1, 'Appraised Value': index === 23 ? 1150000 : 750000,
      'Buyer Name': index === 0 ? 'Alex Morgan\nTaylor Morgan' : '', Residence: 'SFR', Notes: '' };
  });
  reportAPI.receiveFileMakerData({ rows, capabilities: { saveScript: 'WEB - Update Record Fields',
    editableFields: ['Escrow Open','Escrow Pending Close','Escrow Close','Repair Start','Repair End','Notes'] } });
}
