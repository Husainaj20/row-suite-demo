/* Native WebViewer transport. Uses the current FileMaker account, never Data API credentials. */
window.RobertiNative = (() => {
  const requested = window.ROBERTI_NATIVE_BUILD === true || new URLSearchParams(location.search).get('native') === '1';
  // Fragment links otherwise resolve against the entire megabyte-sized data
  // URL. Chromium repeatedly processes those huge URLs during link styling.
  // A short inert base keeps that work bounded; navigation below still uses
  // same-document history and never requests this reserved invalid origin.
  if (requested && location.protocol === 'data:') {
    const base = document.createElement('base');
    base.href = 'https://roberti.invalid/'; document.head.prepend(base);
  }
  const available = () => !!window.FileMaker?.PerformScript;
  const active = () => requested || available();
  function navigate(hash) {
    if(window.RobertiWorkspaceReports?.canLeave()===false){toast('Save or discard report changes before leaving.');return;}
    const next = '#' + hash.replace(/^#/, '');
    if (location.protocol !== 'data:') { location.hash = next; return; }
    // Chromium blocks location-based navigation to data URLs, including hashes.
    // Same-document History API navigation keeps the embedded WebViewer alive.
    if (location.hash === next) return;
    history.pushState(null, '', location.href.split('#')[0] + next);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  document.addEventListener('click', event => {
    if (!active() || location.protocol !== 'data:') return;
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    if (link.getAttribute('href') === '#main') {
      event.preventDefault(); document.getElementById('main')?.focus();
      document.getElementById('main')?.scrollIntoView(); return;
    }
    event.preventDefault(); navigate(link.getAttribute('href'));
  });
  let pending = null, firstRecords = null, counter = 0;
  const error = message => new Error(message);
  function decode(value) {
    return typeof value === 'string' ? value.replace(/\{\{CR\}\}|\{\{LF\}\}|\\r\\n|\\r|\\n|\r\n|\r/g, '\n') : value;
  }
  function parse(payload) {
    const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
    if (!data || typeof data !== 'object' || data.error || data.ok === false || data.rows === '?') throw error('FileMaker could not retrieve parcels. Existing data was kept.');
    const fields = Array.isArray(data.fields) ? data.fields.map(String) : String(data.fields || '').split(/\r\n|\r|\n/).filter(Boolean);
    let rows = data.rows;
    if (typeof rows === 'string') {
      if (!fields.length) throw error('The FileMaker response has no field names.');
      rows = rows ? rows.split(data.colSep || '|').filter(row => row !== '').map(row => {
        const cells = row.split(data.rowSep || '\r');
        if (cells.length !== fields.length) throw error('The FileMaker response has an unexpected field count.');
        return Object.fromEntries(fields.map((key, i) => [key, cells[i]]));
      }) : [];
    }
    if (!Array.isArray(rows)) throw error('FileMaker did not return parcel records.');
    const ids = new Set();
    const records = rows.map(row => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw error('Invalid FileMaker record.');
      const fieldData = Object.fromEntries(Object.entries(row).map(([key, value]) => {
        if (value !== null && typeof value === 'object') throw error('Invalid FileMaker field value.');
        return [key, decode(value)];
      }));
      const key = Object.keys(fieldData).find(k => k.split('::').pop().toLowerCase() === 'primarykey');
      const id = String(fieldData[key] || '');
      if (!id || ids.has(id)) throw error('Missing or duplicate parcel identity. Existing data was kept.');
      ids.add(id);
      // These are business keys, not Data API record IDs. Native writes stay disabled.
      return {recordId:id, modId:'', fieldData};
    });
    if (!data.account || typeof data.account !== 'string') throw error('FileMaker did not identify the signed-in account.');
    return {account:data.account, records, editableFields:[], canCreate:false, canUpload:false, canDelete:false};
  }
  window.receiveRobertiWorkspaceData = payload => {
    let data;
    try { data = typeof payload === 'string' ? JSON.parse(payload) : payload; } catch { return; }
    if (!pending || data?.requestId !== pending.id) return;
    const current = pending; pending = null; clearTimeout(current.timer);
    try { current.resolve(parse(data)); } catch (e) { current.reject(e); }
  };
  function read() {
    if (pending) return pending.promise;
    if (!available()) return Promise.reject(error('Open Roberti Workspace inside FileMaker to use your existing session.'));
    const id = 'workspace-' + Date.now() + '-' + (++counter);
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    const timer = setTimeout(() => { if (pending?.id === id) { pending = null; reject(error('FileMaker did not respond. Refresh to try again.')); } }, 20000);
    pending = {id, promise, resolve, reject, timer};
    try { window.FileMaker.PerformScript('ROBERTI - Workspace - Read Parcels', JSON.stringify({version:1, requestId:id})); }
    catch { clearTimeout(timer); pending = null; reject(error('The FileMaker connection could not be started.')); }
    return promise;
  }
  async function api(path, options = {}) {
    if (window.ROBERTI_NATIVE_PROTOCOL === 2) return window.RobertiNativeRPC.api(path, options);
    const method = options.method || 'GET';
    if (path === '/logout') { firstRecords = null; return {ok:true}; }
    if (method !== 'GET') throw error('Use the existing FileMaker record screens for editing in this release.');
    if (path === '/session') { firstRecords = await read(); return {account:firstRecords.account, csrf:'', canAssign:false, transport:'filemaker'}; }
    if (path === '/records/parcels') { const result = firstRecords || await read(); firstRecords = null; return result; }
    if (path === '/gis') {
      if (window.ROBERTI_NATIVE_GIS) return window.ROBERTI_NATIVE_GIS;
      throw error('Parcel boundaries are included in the installed FileMaker workspace build.');
    }
    throw error('This section is available in the existing FileMaker screens. Its workspace connection is not installed yet.');
  }
  function exportText(text, filename, mimeType) {
    if (!available()) throw error('Open this workspace inside FileMaker to export.');
    const bytes = new TextEncoder().encode(text);
    exportBytes(bytes, filename, mimeType);
  }
  function exportBytes(bytes, filename, mimeType) {
    if(!RobertiAccess.can(app.session,'reports.export'))throw error('Export is unavailable under your current role.');
    if (!available()) throw error('Open this workspace inside FileMaker to export.');
    if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 20 * 1024 * 1024) throw error('The report must be under 20 MB. Narrow the report scope.');
    let binary = '';
    for (let i=0; i<bytes.length; i+=8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
    window.FileMaker.PerformScript('WEB - Export File', JSON.stringify({action:'export', filename, mimeType, contentBase64:btoa(binary)}));
  }
  function reportsURL() {
    return '#reports';
  }
  function openReports() {
    if (window.RobertiFileMakerHost && available()) {
      if (window.RobertiNextReports?.hasPendingWorkspaceChanges() || window.MaintenanceUI?.state?.reportBusy) {
        toast('Finish your current changes before opening Reports.');
        return;
      }
      // Keep the Web Viewer layout URL aligned when a FileMaker read changes layouts.
      window.FileMaker.PerformScript('ROBERTI - Open Workspace','reports');
      return;
    }
    navigate('reports');
  }
  document.addEventListener('click', event => {
    if (!window.RobertiFileMakerHost || !available() || event.defaultPrevented) return;
    if (!event.target.closest('a[href="/filemaker/reports/"]')) return;
    event.preventDefault();
    openReports();
  });
  return {active, available, api, exportText, exportBytes, reportsURL, openReports, navigate};
})();
