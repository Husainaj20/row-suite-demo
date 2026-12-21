/* Version 2 transport for the native FileMaker workspace gateway. */
window.RobertiNativeRPC = (() => {
  const pending = new Map();
  let sequence = 0, queue = Promise.resolve(), previewQueue = Promise.resolve();
  const sessionId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  function failure(message, status = 502, code) {
    const error = new Error(message); error.status = status; error.code = code; return error;
  }
  window.receiveRobertiWorkspaceResponse = payload => {
    let data;
    try { data = typeof payload === 'string' ? JSON.parse(payload) : payload; } catch { return; }
    if (data?.version !== 2 || typeof data.requestId !== 'string') return;
    const request = pending.get(data.requestId);
    if (!request) return;
    pending.delete(data.requestId); clearTimeout(request.timer); clearInterval(request.poll);
    if (data.ok !== true) request.reject(failure(data.error || 'FileMaker could not complete this operation.', Number(data.status) || 422, data.code));
    else if (!data.result || typeof data.result !== 'object') request.reject(failure('FileMaker returned an incomplete response. Refresh before continuing.'));
    else request.resolve(data.result);
  };
  let quietAfter = 0, readGeneration = 0;
  function hasOpenEditor() {
    const editor = 'dialog[open] #recordForm';
    return !!document.querySelector(editor) || [...document.querySelectorAll('iframe.rt-route-frame')]
      .some(frame => frame.contentDocument?.querySelector(editor));
  }
  function noteInteraction() { quietAfter = performance.now() + 900; }
  async function waitForInput(signal) {
    while (performance.now() < quietAfter) {
      signal?.throwIfAborted();
      await new Promise(resolve => setTimeout(resolve, Math.min(200, quietAfter - performance.now())));
    }
    signal?.throwIfAborted();
  }
  function request(operation, args = {}, readLimit = 50, signal) {
    if (operation === 'read' && ['parcels', 'maintenance'].includes(args.entity)) {
      // Reports uses larger reads without changing interactive list batches.
      // Live 500-row parcel payloads exceed 1 MB, so keep native report pages
      // at 200 and retain the gateway's independent response-size safeguards.
      args = {...args, limit:Math.min(Number(args.limit) || 50, readLimit===200?200:50)};
    }
    const task = async () => {
      signal?.throwIfAborted();
      // FileMaker injects its bridge after the embedded document starts. Wait
      // before sending the first request; never retry an uncertain write.
      if (window.ROBERTI_NATIVE_BUILD && !window.FileMaker?.PerformScript) {
        const attempts=operation==='session'?600:100;
        for (let attempt = 0; attempt < attempts && !window.FileMaker?.PerformScript; attempt++) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }
      return new Promise((resolve, reject) => {
      if (!window.FileMaker?.PerformScript) { reject(failure('The FileMaker script connection is unavailable. Reopen Roberti using Scripts → ROBERTI - Open Workspace. If this continues, ask the administrator to check the AppViewer setting “Allow JavaScript to perform FileMaker scripts”.', 503,'native_bridge_unavailable')); return; }
      const requestId = sessionId + '-' + (++sequence);
      const timer = setTimeout(() => {
        const entry = pending.get(requestId); pending.delete(requestId); clearInterval(entry?.poll);
        reject(failure(operation === 'fileRead' ? 'The preview did not finish loading. Reopen it to try again.' : operation === 'read' || operation === 'session'
          ? 'FileMaker did not respond. Refresh to try again.'
          : 'FileMaker has not confirmed this change. Refresh and check the record before trying again.', 504));
      }, operation === 'fileExport' ? 600000 : 60000);
      pending.set(requestId, {resolve, reject, timer});
      try {
        window.FileMaker.PerformScript('ROBERTI - Workspace - Request', JSON.stringify({...args, version:2, requestId, operation}));
        // Parcel and MAR pages normally call back directly. An older server-job
        // gateway can still be collected if the expected callback doesn't arrive.
        const direct = window.RobertiFileMakerHost && operation === 'read' && ['parcels','maintenance'].includes(args.entity);
        if (['fileRead','read','session'].includes(operation) && pending.has(requestId)) pending.get(requestId).poll = setInterval(() => {
          if (!pending.has(requestId)) return;
          try { window.FileMaker.PerformScript('ROBERTI - Workspace - Request', JSON.stringify({version:2, requestId, operation:'fileReadPoll'})); }
          catch {
            clearInterval(pending.get(requestId)?.poll); pending.delete(requestId); clearTimeout(timer);
            reject(failure('The background read connection was interrupted. Refresh to reconnect.', 503));
          }
        }, direct ? 3500 : 500);
      }
      catch { clearInterval(pending.get(requestId)?.poll); pending.delete(requestId); clearTimeout(timer); reject(failure('The FileMaker request could not be started.', 503)); }
      });
    };
    // Only one attachment part runs at a time. Ordinary reads and writes can
    // proceed while its server job runs; uncertain writes are never retried.
    const preview = operation === 'fileRead';
    function enqueue() {
      const next = (preview ? previewQueue : queue).then(task, task);
      if (preview) previewQueue = next.catch(() => {}); else queue = next.catch(() => {});
      return next;
    }
    if (window.RobertiFileMakerHost && operation === 'read' && args.offset > 1 && ['parcels','maintenance'].includes(args.entity)) {
      // Waiting outside the script queue lets an explicit action or save take its turn.
      return waitForInput(signal).then(enqueue);
    }
    return enqueue();
  }
  function record(row) {
    if (!row || !/^\d+$/.test(String(row.recordId)) || !/^\d+$/.test(String(row.modId)) || !row.fieldData || typeof row.fieldData !== 'object' || Array.isArray(row.fieldData)) {
      throw failure('FileMaker returned a record without a usable record ID or modification ID. Existing data was kept.');
    }
    return {...row, recordId:String(row.recordId), modId:String(row.modId)};
  }
  async function records(entity, parcelKey = '', readLimit = 50) {
    const rows = [], ids = new Set(); let offset = 1, total, capability;
    while (true) {
      const page = await request('read', {entity, offset, limit:500,...(parcelKey?{parcelKey}:{})},readLimit);
      if (!Array.isArray(page.records) || !Number.isInteger(page.total) || page.total < 0 || page.offset !== offset || !Array.isArray(page.editableFields) || page.records.length > 500) {
        throw failure('FileMaker returned an incomplete record page. Existing data was kept.');
      }
      if (parcelKey && page.parcelKey !== parcelKey) throw failure('FileMaker did not confirm the requested parcel scope. Existing data was kept.');
      if (total !== undefined && total !== page.total) throw failure('The record set changed while loading. Refresh to load it again.');
      total = page.total; capability ||= page;
      for (const value of page.records) {
        const row = record(value);
        if (ids.has(row.recordId)) throw failure('FileMaker returned a duplicate record while paging. Existing data was kept.');
        ids.add(row.recordId); rows.push(row);
      }
      window.dispatchEvent(new CustomEvent('roberti-record-progress',{detail:{entity,parcelKey,loaded:rows.length,total}}));
      if (rows.length === total) return {...capability, records:rows};
      if (!page.records.length || rows.length > total || rows.length >= 100000) throw failure('FileMaker returned an incomplete record set. Existing data was kept.');
      offset += page.records.length;
    }
  }
  // A single verified page: callers can paint it immediately and request more
  // only when needed. Full-collection reads also use batches of up to 500.
  async function page(entity, {parcelKey = '', offset = 1, limit = 500} = {}, readLimit = 50, signal) {
    if (!['parcels','maintenance','tenancy','diary','documents','staff','households'].includes(entity) || !Number.isInteger(offset) || offset < 1 || !Number.isInteger(limit) || limit < 1 || limit > 500) throw failure('Invalid record page.', 400);
    const data = await request('read', {entity, offset, limit, ...(parcelKey ? {parcelKey} : {})}, readLimit, signal);
    if (!Array.isArray(data.records) || !Number.isInteger(data.total) || data.total < 0 || data.offset !== offset || (data.parcelKey || '') !== parcelKey || !Array.isArray(data.editableFields) || data.records.length > limit) throw failure('FileMaker did not confirm this record page. Refresh before continuing.');
    const rows = data.records.map(record);
    if (new Set(rows.map(r => r.recordId)).size !== rows.length || offset - 1 + rows.length > data.total || (!rows.length && offset <= data.total)) throw failure('FileMaker returned an inconsistent record page. Refresh before continuing.');
    return {...data, records:rows};
  }
  let authenticatedAccount='';
  async function currentIdentity(){
    const identity=await request('session');
    return window.RobertiFileMakerHost?RobertiFileMakerHost.identity(identity):identity;
  }
  async function api(path, options = {}) {
    const resets = path === '/session' || path === '/logout' || (options.method || 'GET').toUpperCase() !== 'GET';
    if (resets) readGeneration++;
    try { return await execute(path, options); }
    catch (error) {
      if (error.status === 401 || error.status === 403) readGeneration++;
      throw error;
    }
    finally { if (resets) readGeneration++; }
  }
  async function execute(path, options) {
    const method = (options.method || 'GET').toUpperCase();
    if (path === '/session' && method === 'GET') {
      const result = await currentIdentity();
      if (!result.account || result.transport !== 'filemaker') throw failure('FileMaker did not identify the current account.');
      authenticatedAccount=result.account;
      return {...result, csrf:''};
    }
    if (path === '/logout') return {ok:true};
    if (path === '/gis' && method === 'GET') {
      if(window.RobertiFileMakerHost)return RobertiFileMakerHost.geometry();
      if(!window.ROBERTI_NATIVE_GIS&&window.ROBERTI_NATIVE_GIS_PACKED){
        window.ROBERTI_NATIVE_GIS=JSON.parse(fflate.strFromU8(fflate.gunzipSync(Uint8Array.from(atob(window.ROBERTI_NATIVE_GIS_PACKED),c=>c.charCodeAt(0)))));
      }
      if(window.ROBERTI_NATIVE_GIS)return window.ROBERTI_NATIVE_GIS;
    }
    const url = new URL(path, 'https://roberti.invalid');
    const match = /^\/records\/(parcels|tenancy|diary|documents|maintenance|staff|households)(?:\/(\d+))?(\/file|\/remove|\/related)?$/.exec(url.pathname);
    if (!match) throw failure('This workspace request is not supported.', 400);
    const [,entity,recordId,suffix] = match,file=suffix==='/file',removing=suffix==='/remove',linking=suffix==='/related';
    if(linking&&(entity!=='parcels'||!recordId||method!=='POST'))throw failure('Unsupported related-parcel request.',400);
    if(removing&&(entity!=='diary'||!recordId||method!=='POST'))throw failure('Unsupported diary removal request.',400);
    const body = options.body || {};
    if(method!=='GET'){
      const identity=await currentIdentity();
      if(!authenticatedAccount||identity.account!==authenticatedAccount)throw failure('The FileMaker account changed. Reopen the workspace before saving.',401);
      if(typeof acceptAuthorization==='function')acceptAuthorization(identity);
      const cap=linking?'parcels.link':removing?'diary.remove':file?'documents.upload':entity+'.'+(method==='DELETE'?'delete':recordId?'edit':'create');
      if(identity.authorization?.schemaVersion!==1||identity.authorization?.capabilities?.[cap]!==true)throw failure(identity.authorization?.reason||'Your current role does not permit this action.',403);
      if(window.RobertiFileMakerHost&&body.fieldData&&!Object.keys(body.fieldData).every(key=>identity.writeFields?.[entity]?.includes(key)))throw failure('FileMaker has not enabled these fields for your account.',403);
      if(Object.hasOwn(body,'diaryRecordId')||Object.hasOwn(body,'diaryModId')){
        if(entity!=='documents'||method!=='POST'||recordId||!/^\d+$/.test(body.diaryRecordId)||!/^\d+$/.test(body.diaryModId))throw failure('A saved diary entry and its current version are required.',400);
        if(identity.features?.diaryAttachments!==1||!identity.authorization.capabilities['diary.edit']||!identity.authorization.capabilities['documents.upload'])throw failure('Diary attachment access is unavailable for this account.',403);
      }
      if(removing&&identity.features?.diaryRemoval!==1)throw failure('The retained diary-removal gateway must be qualified and installed first.',409);
      if(linking&&identity.features?.relatedParcels!==1)throw failure('The related-parcels gateway must be qualified and installed first.',409);
      if(entity==='parcels'&&options.body?.fieldData&&Object.hasOwn(options.body.fieldData,'Agent Name')&&identity.authorization.capabilities['assignment.manage']!==true)throw failure('FileMaker has not granted assignment access to this account.',403);
    }
    if (method === 'GET' && !recordId && url.searchParams.get('page') === '1') {
      const spec = {parcelKey:url.searchParams.get('parcelKey') || '', offset:Number(url.searchParams.get('offset') || 1), limit:Number(url.searchParams.get('limit') || 500)};
      const readLimit = options.reportRead === true ? 200 : 50;
      const fetchPage = signal => page(entity, spec, readLimit, signal);
      if (entity !== 'parcels' || !window.RobertiFileMakerHost || !authenticatedAccount || !window.RecordCache) return fetchPage(options.signal);
      if (options.cache === 'no-store' && spec.offset === 1) readGeneration++;
      const key = new URLSearchParams({parcelKey:spec.parcelKey,offset:spec.offset,limit:spec.limit,readLimit,generation:readGeneration});
      return RecordCache.read('/records/'+entity+'?'+key, fetchPage, {signal:options.signal,fresh:options.cache==='no-store'});
    }
    if (method === 'GET' && !recordId) return records(entity, url.searchParams.get('parcelKey') || '',options.reportRead===true?200:50);
    if(linking){
      if(Object.keys(body).sort().join(',')!=='confirmRecordIds,modId,relatedModId,relatedRecordId'||[body.modId,body.relatedModId,body.relatedRecordId].some(v=>typeof v!=='string'||!/^\d+$/.test(v))||recordId===body.relatedRecordId||JSON.stringify(body.confirmRecordIds)!==JSON.stringify([recordId,body.relatedRecordId]))throw failure('Confirm two different parcel records and their source versions.',400);
      const result=await request('linkParcels',{entity,recordId,body});
      if(result.linked!==true||!Array.isArray(result.records)||result.records.length!==2||!Array.isArray(result.diaryRecords)||result.diaryRecords.length!==2)throw failure('FileMaker did not confirm both parcel links and diaries. Refresh before trying again.',503);
      result.records=result.records.map(record);result.diaryRecords=result.diaryRecords.map(record);
      if(new Set(result.records.map(r=>r.recordId)).size!==2||new Set(result.diaryRecords.map(r=>r.recordId)).size!==2||!result.records.some(r=>r.recordId===recordId&&r.modId!==body.modId)||!result.records.some(r=>r.recordId===body.relatedRecordId&&r.modId!==body.relatedModId))throw failure('FileMaker returned an inconsistent parcel-link receipt. Refresh before trying again.',503);
      return result;
    }
    if(removing){
      if(Object.keys(body).sort().join(',')!=='confirmRecordId,modId'||typeof body.modId!=='string'||!/^\d+$/.test(body.modId)||body.confirmRecordId!==recordId)throw failure('Refresh and confirm this exact diary entry before removing it.',409);
      const result=await request('remove',{entity,recordId,body});result.record=record(result.record);
      if(result.removed!==true||result.retained!==true||result.record.recordId!==recordId||result.record.modId===body.modId||Number(result.record.fieldData.confirmation)!==2)throw failure('FileMaker did not confirm retained removal. Refresh and check the diary before trying again.',503);
      return result;
    }
    if (file) {
      if (entity !== 'documents') throw failure('Only document attachments can use this operation.', 400);
      if (method === 'GET') return request('fileRead', {entity, recordId});
      if (method === 'POST') return request('fileWrite', {entity, recordId, body});
    }
    if (method === 'PATCH' && recordId) {
      if (!/^\d+$/.test(String(body.modId))) throw failure('Refresh this record before saving; its modification ID is missing.', 409);
      const result = await request('update', {entity, recordId, body});
      result.record = record(result.record);
      if (result.record.recordId !== recordId) throw failure('FileMaker confirmed a different record. Refresh before continuing.');
      return result;
    }
    if (method === 'POST' && !recordId) { const result = await request('create', {entity, body}); result.record = record(result.record); return result; }
    if (method === 'DELETE' && recordId) {
      if (!/^\d+$/.test(String(body.modId)) || body.confirmRecordId !== recordId) throw failure('Refresh and confirm this exact record before deleting.', 409);
      return request('delete', {entity, recordId, body});
    }
    throw failure('This operation is not supported for the selected record.', 400);
  }
  async function file(id,{signal}={}) {
    const parts=[];let offset=1,total,digest,filename;
    do {
      signal?.throwIfAborted();
      const data=await request('fileRead',{entity:'documents',recordId:String(id),fileChunkOffset:offset});
      signal?.throwIfAborted();
      const part=data.contentBase64;
      if(typeof part!=='string'||!part.length||part.length>29_000_000)throw failure('FileMaker did not return a supported attachment.');
      // Compatibility with older installed workers returning a complete file.
      if(data.totalCharacters===undefined&&offset===1){parts.push(part);filename=String(data.filename||'Roberti-document');break;}
      if(!Number.isInteger(data.totalCharacters)||data.totalCharacters<1||data.totalCharacters>27_962_028||data.fileChunkOffset!==offset||part.length!==Math.min(900000,data.totalCharacters-offset+1)||!/^[a-f0-9]{64}$/i.test(data.contentDigest||''))throw failure('FileMaker returned an incomplete attachment. Reopen the preview to try again.');
      if(total!==undefined&&(total!==data.totalCharacters||digest!==data.contentDigest||filename!==data.filename))throw failure('This attachment changed while loading. Reopen the preview to load the current version.',409);
      total=data.totalCharacters;digest=data.contentDigest;filename=data.filename;parts.push(part);offset+=part.length;
    }while(offset<=total);
    const contentBase64=parts.join(''),decoded=[];let size=0;
    // Decode bounded blocks and yield between them so large files cannot
    // monopolize the WebViewer's main thread during base64 conversion.
    for(let start=0;start<contentBase64.length;start+=900000){
      signal?.throwIfAborted();
      let text;try{text=atob(contentBase64.slice(start,start+900000));}catch{throw failure('FileMaker returned an invalid attachment.');}
      const bytes=new Uint8Array(text.length);for(let i=0;i<text.length;i++)bytes[i]=text.charCodeAt(i);
      size+=bytes.length;if(size>20*1024*1024)throw failure('This attachment exceeds the preview limit. Use Download.',413);
      decoded.push(bytes);await new Promise(resolve=>setTimeout(resolve,0));
    }
    if(!size)throw failure('FileMaker returned an invalid attachment.');
    return {blob:new Blob(decoded,{type:'application/octet-stream'}),filename:String(filename||'Roberti-document'),contentBase64};
  }

  return {api, request, file, page, noteInteraction, hasOpenEditor, generation:()=>readGeneration};
})();
