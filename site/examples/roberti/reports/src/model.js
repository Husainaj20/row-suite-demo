/* View state stays in memory. Only appearance preferences are persisted. */
// A mounted workspace page owns its callbacks and DOM for the lifetime of its route.
const inlineReport = typeof reportContext !== 'undefined';
const reportAPI = inlineReport ? reportContext.runtime : window;
const reportRoot = inlineReport ? reportContext.root : document;
const reportNode = id => inlineReport ? reportRoot.querySelector('#' + id) : document.getElementById(id);
const DEFAULT_COLUMNS = ['Parcel Number', 'Address', 'City', 'Eligibility', 'Record Status', 'Escrow Open'];
const state = {
  records: [], allFields: [], fields: [], visibleFields: [...DEFAULT_COLUMNS],
  searchText: '', searchFields: [], sortBy: 'cityAsc', selectedRecords: new Set(),
  filters: { city: [], eligibility: [], recordStatus: [], repair: [], multipleBuyers: [],
    dateBoundary: { startDate: '', endDate: '', selectedFields: [] } },
  page: 1, pageSize: 8, view: 'records', loaded: false, loading: false, demo: false,
  lastRefresh: null, error: '', pendingChanges: new Map(), saving: false,
  saveRequest: null, saveError: '', capabilities: {}, buyerDiagnostics: [],
  activeRecord: null, notice: '', filterDraft: null
};

function normalizeField(value) { return String(value).replace(/[\s_-]/g, '').toLowerCase(); }
const FIELD_ALIASES = {
  parcelnumber: ['parcel', 'parcelnumber'],
  eligibility: ['eligibilitycalculation', 'eligibility'],
  recordstatus: ['recordstatus', 'escrowcalculationtext', 'escrow'],
  buyername: ['buyername', 'buyer'],
  offermadedate: ['offermadedate', 'offersmadedate'],
  saledate: ['saledate', 'purchasesaledate'],
  propertytype: ['propertytype', 'residence']
};
function getFieldKey(record, name) {
  if (Object.prototype.hasOwnProperty.call(record, name)) return name;
  const normalized = normalizeField(name);
  const direct = Object.keys(record).find(key => normalizeField(key) === normalized);
  if (direct !== undefined) return direct;
  const aliases = FIELD_ALIASES[normalized] || [];
  for (const alias of aliases) {
    const key = Object.keys(record).find(key => normalizeField(key) === alias);
    if (key !== undefined) return key;
  }
}
function recordId(record) {
  const key = getFieldKey(record, 'PrimaryKey') || getFieldKey(record, 'id');
  return key !== undefined && record[key] != null && String(record[key]) !== '' ? String(record[key]) : null;
}
function prettyField(key) {
  const fixed = { parcel: 'Parcel Number', eligibilitycalculation: 'Eligibility',
    recordstatus: 'Escrow status', buyername: 'Buyer Name', primarykey: 'Record ID',
    ctcapproved: 'CTC Approved', ctcscheduled: 'CTC Scheduled' };
  return fixed[normalizeField(key)] || key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\b\w/g, x => x.toUpperCase());
}
function displayValue(record, field) {
  const value = getRecordValue(record, field);
  if (value === '' || value == null) return '—';
  if (isDateField(field)) return formatDate(value);
  if (isCurrencyField(field)) return formatCurrency(value);
  return String(value);
}
function classifyStatus(value) {
  const status = String(value || '').trim().toLowerCase().replace(/[_-]/g, ' ').replace(/\s+/g, ' ');
  if (['closed', 'escrow closed', 'closed escrow'].includes(status)) return 'closed';
  if (['in escrow', 'escrow', 'open escrow'].includes(status)) return 'in escrow';
  if (['pre nos', 'prenos', 'pre notice of sale'].includes(status)) return 'pre nos';
  if (status.startsWith('eligibility')) return 'eligibility being processed';
  return 'unknown';
}
function statusLabel(value) {
  return { 'pre nos': 'Pre NOS', 'eligibility being processed': 'Eligibility in progress',
    'in escrow': 'In escrow', closed: 'Closed', unknown: String(value || '').trim() || 'Unknown' }[classifyStatus(value)];
}
function numberValue(value) {
  const parsed = Number(String(value == null ? '' : value).replace(/[$,\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}
function getSortedRecords(records) {
  const result = [...records];
  const direction = state.sortBy.endsWith('Desc') ? -1 : 1;
  result.sort((a, b) => {
    if (state.sortBy.startsWith('city')) {
      return direction * String(getRecordValue(a.record, 'City') || '').localeCompare(String(getRecordValue(b.record, 'City') || ''), undefined, { numeric: true });
    }
    const date = record => parseDateAsLocal(getRecordValue(record, 'Escrow Open') || getRecordValue(record, 'Date Inspected') || getRecordValue(record, 'Sale Date'));
    const da = date(a.record), db = date(b.record);
    if (!da) return db ? 1 : 0;
    if (!db) return -1;
    return direction * (da - db);
  });
  return result;
}
function getFilteredRecords() {
  const f = state.filters;
  const query = state.searchText.toLocaleLowerCase();
  return state.records.map((record, originalIndex) => ({ record, originalIndex })).filter(({ record }) => {
    if (query && !(state.searchFields.length ? state.searchFields : Object.keys(record)).some(key =>
      String(getRecordValue(record, key) ?? '').toLocaleLowerCase().includes(query))) return false;
    for (const [filter, field] of [['city', 'City'], ['eligibility', 'Eligibility'], ['recordStatus', 'Record Status']]) {
      if (f[filter].length && !f[filter].includes(String(getRecordValue(record, field) || '').trim().toLowerCase())) return false;
    }
    if (f.repair.length && !f.repair.includes(calculateRepairStatus(record).toLowerCase())) return false;
    if (f.multipleBuyers.length && !f.multipleBuyers.includes(hasMultipleBuyers(record) ? 'yes' : 'no')) return false;
    const bounds = f.dateBoundary;
    if (bounds.startDate || bounds.endDate) {
      const start = bounds.startDate ? parseDateAsLocal(bounds.startDate) : null;
      const end = bounds.endDate ? parseDateAsLocal(bounds.endDate) : null;
      const fields = bounds.selectedFields.length ? bounds.selectedFields : state.allFields.filter(f => isDateField(f.key)).map(f => f.key);
      if (!fields.some(field => {
        const date = parseDateAsLocal(getRecordValue(record, field));
        return date && (!start || date >= start) && (!end || date <= end);
      })) return false;
    }
    return true;
  });
}
function resetFilters() {
  state.filters = { city: [], eligibility: [], recordStatus: [], repair: [], multipleBuyers: [],
    dateBoundary: { startDate: '', endDate: '', selectedFields: [] } };
  state.searchText = ''; state.page = 1;
  const search = reportRoot.querySelector('#q'); if (search) search.value = '';
  renderFilters(); renderApp();
}
function filterCount() {
  const f = state.filters;
  return ['city','eligibility','recordStatus','repair','multipleBuyers'].reduce((n,k) => n+f[k].length, 0)
    + Number(!!f.dateBoundary.startDate) + Number(!!f.dateBoundary.endDate);
}
function defaultFields(fields) {
  const record = Object.fromEntries(fields.map(f => [f.key, '']));
  return DEFAULT_COLUMNS.map(name => getFieldKey(record, name)).filter(Boolean);
}
function changeKey(id, field) { return JSON.stringify([id, field]); }
function editableField(record, field) {
  if (!recordId(record)) return false;
  if (state.capabilities.singleRecordSaves && state.pendingChanges.size && [...state.pendingChanges.values()].some(change=>change.recordId!==recordId(record))) return false;
  if (['primarykey','id','recordmodificationcount','modid'].includes(normalizeField(field))) return false;
  return Array.isArray(state.capabilities.editableFields) && state.capabilities.editableFields.includes(field);
}
function stageChange(record, field, value) {
  if (state.saving || !editableField(record, field)) throw new Error('This field is read-only.');
  const id = recordId(record), key = changeKey(id, field);
  const existing = state.pendingChanges.get(key);
  const previousValue = existing ? existing.previousValue : (record[field] ?? '');
  if (String(value) === String(previousValue)) state.pendingChanges.delete(key);
  else state.pendingChanges.set(key, { recordId: id, field, previousValue, value, conflict: false });
  record[field] = value;
  state.saveError = ''; renderApp();
}
function discardChanges() {
  if (state.saving) return;
  for (const change of state.pendingChanges.values()) {
    const record = state.records.find(record => recordId(record) === change.recordId);
    if (record) record[change.field] = change.conflict ? change.serverValue : change.previousValue;
  }
  state.pendingChanges.clear(); state.saveError = ''; renderFilters(); renderApp();
}

// Role changes preserve report drafts while removing revoked edit/export controls.
reportAPI.applyRobertiReportAuthorization=auth=>{
 state.capabilities.canExport=auth?.capabilities?.['reports.export']===true;
 if(auth?.capabilities?.['parcels.edit']!==true){state.capabilities.editableFields=[];state.capabilities.saveScript='';if(state.pendingChanges.size)state.saveError='Editing access changed. Your draft is retained; sign in with permitted access before saving.';}
 if (inlineReport && reportContext.current()) renderApp();
};
