/* Pure maintenance helpers. No credentials, persistence, or guessed links. */
globalThis.MaintenanceModel = (() => {
  const value = (f, name) => String(f?.[name] ?? '').trim();
  const norm = v => String(v ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
  function addresses(parcels, links = {}) {
    const groups = new Map();
    for (const p of parcels) {
      const key = p.address === 'Address not recorded' ? 'unknown:' + p.id : JSON.stringify([norm(p.address), norm(p.city)]);
      if (!groups.has(key)) groups.set(key, {key, address:p.address, city:p.city, parcels:[], scopes:[], missing:[]});
      const group = groups.get(key); group.parcels.push(p);
      const property = links[p.id];
      if (!property || typeof property !== 'string') group.missing.push(p);
      else if (!group.scopes.some(s => s.property === property)) group.scopes.push({parcelKey:p.id, property});
    }
    return [...groups.values()].sort((a,b) => a.address.localeCompare(b.address, undefined, {numeric:true}) || a.city.localeCompare(b.city));
  }
  let parentIndex = {parcels:null, links:null, values:new Map()};
  function parents(row, parcels, links) {
    const key = value(row.fieldData, 'parcelPropNo');
    if (!key) return [];
    if (parentIndex.parcels !== parcels || parentIndex.links !== links) {
      const values = new Map();
      for (const p of parcels) {
        const property = links[p.id]; if (!property) continue;
        if (!values.has(property)) values.set(property, []);
        values.get(property).push(p);
      }
      parentIndex = {parcels, links, values};
    }
    return parentIndex.values.get(key) || [];
  }
  function description(row) { return value(row.fieldData, 'Maintenance request') || value(row.fieldData, 'requestDescription') || 'Maintenance request'; }
  function completed(row) { return !!value(row.fieldData, 'date Complete Inspection'); }
  function isoDate(input) {
    const text = String(input || '').trim();
    let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text), year, month, day;
    if (match) [,year,month,day] = match;
    else { match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text); if (!match) return ''; [,month,day,year] = match; }
    const date = new Date(Date.UTC(+year,+month-1,+day));
    return date.getUTCFullYear() === +year && date.getUTCMonth() === +month-1 && date.getUTCDate() === +day ? `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}` : '';
  }
  function matches(row, filters, parcels, links) {
    if (filters.status === 'open' && completed(row) || filters.status === 'complete' && !completed(row)) return false;
    const ps = parents(row, parcels, links);
    if (filters.unit && !ps.some(p => String(p.unit) === filters.unit)) return false;
    const term = (filters.query || '').trim().toLowerCase();
    if (term && ![value(row.fieldData,'marNumber'),description(row), ...ps.flatMap(p => [p.address,p.parcel,p.unit,p.city])].join(' ').toLowerCase().includes(term)) return false;
    if (filters.from || filters.to) {
      const date = isoDate(value(row.fieldData,'dateServiceApproved'));
      if (!date || filters.from && date < filters.from || filters.to && date > filters.to) return false;
    }
    return true;
  }
  class Collection {
    constructor(scopes, fetchPage) {
      this.scopes = scopes;
      this.fetchPage = fetchPage;
      this.loader = ProgressiveLoading.createLoader({
        initialPosition: scopes.length ? {index: 0, offset: 1} : null,
        batchSize: 500,
        maxRecords: 100000,
        limitMessage: 'This report is too large. Choose an address or a smaller date range.',
        rejectRepeated: true,
        getRecordId(row) {
          if (row && /^\d+$/.test(row.recordId) && /^\d+$/.test(row.modId) && row.fieldData) return row.recordId;
        },
        async readPage({position: {index, offset, total, cursor}, limit, signal}) {
          const scope = scopes[index];
          const page = await fetchPage(scope, offset, limit, signal, cursor || '');
          if (!Array.isArray(page.records) || !Number.isInteger(page.total) || page.total < 0 || page.offset !== offset || (page.parcelKey || '') !== scope || page.records.length > limit) throw new Error('The requested page was not confirmed. Refresh to try again.');
          if (total !== undefined && total !== page.total) throw new Error('The request list changed while loading. Refresh before continuing.');
          if (cursor && page.readCursor !== cursor) throw new Error('The record read plan changed. Refresh before continuing.');
          const returned = page.records.length, nextOffset = offset + returned;
          if ((!returned && offset <= page.total) || nextOffset - 1 > page.total) throw new Error('The request list is incomplete. Refresh before continuing.');
          const next = nextOffset <= page.total ? {index, offset: nextOffset, total: page.total, cursor: page.readCursor}
            : index + 1 < scopes.length ? {index: index + 1, offset: 1} : null;
          return {records: page.records, next, metadata: page, identityScope: String(index),
            onAccepted: () => fetchPage.accept?.({scope, offset, limit, returned, total: page.total, cursor: page.readCursor})};
        }
      });
    }
    get done() { return this.loader.done; }
    get rows() { return this.loader.rows; }
    get capability() { return this.loader.metadata; }
    next(limit, options) { return this.loader.loadMore(limit, options); }
  }
  const csvCell = input => {
    let s = String(input ?? '');
    if (/^[\s\u0000-\u001f]*[=+@-]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g,'""') + '"';
  };
  function clearIndexes() { parentIndex = {parcels:null, links:null, values:new Map()}; }
  return {addresses, parents, description, completed, isoDate, matches, Collection, csvCell, clearIndexes};
})();
