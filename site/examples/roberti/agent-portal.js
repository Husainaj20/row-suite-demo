/* Roberti collection plugin. Selection and batch outcomes belong to the signed-in session. */
const RobertiAgentPortal = (() => {
  const source = RobertiAssignmentSource;
  const route = 'agent-portal';
  const pageSize = 50;
  const ownerLabel = name => name || 'Unassigned';
  const scopeKey = name => 'agent:'+name.toLowerCase();
  let state;

  function sessionState() {
    if (!state || state.session !== app.session) {
      state = {session:app.session, picked:new Set(), group:'all', query:'', page:0, destination:'',
        plan:null, undo:[], results:[], busy:false, needsRefresh:false, message:''};
    }
    return state;
  }

  function reset() {
    if (state?.busy) app.busy = false;
    state = null;
  }

  function data(model) {
    const parcels = app.entities.parcels, staff = app.entities.staff;
    const directory = source.roster(staff?.records || []);
    const records = source.rows(app.records);
    const counts = new Map();
    const names = new Map(directory.map(agent => [scopeKey(agent.name), agent.name]));
    for (const row of records) {
      if (!row.loaded) continue;
      const key = row.owner ? scopeKey(row.owner) : 'unassigned';
      counts.set(key, (counts.get(key) || 0) + 1);
      if (row.owner && !names.has(key)) names.set(key, row.owner);
    }
    const complete = parcels?.complete === true && staff?.complete === true;
    const ready = complete && !app.errors.parcels && !app.errors.staff &&
      !app.loading.has('parcels') && !app.loading.has('staff');
    const writable = ready && !model.needsRefresh && source.canView(app.session) &&
      RobertiAccess.can(app.session, 'assignment.manage') && parcels.editableFields?.includes(source.fieldName);
    const groups = [
      {key:'all',label:'All parcels',count:records.length},
      {key:'unassigned',label:'Unassigned',count:counts.get('unassigned') || 0},
      ...[...names].sort((a,b)=>a[1].localeCompare(b[1])).map(([key,label])=>({key,label,count:counts.get(key)||0}))
    ];
    const scope = groups.find(group=>group.key===model.group) || groups[0];
    const term = model.query.trim().toLowerCase();
    const rows = records.filter(row =>
      (scope.key==='all' || row.loaded && (row.owner ? scopeKey(row.owner) : 'unassigned')===scope.key) &&
      (row.label+' '+row.detail).toLowerCase().includes(term)
    );
    const pages = Math.max(1, Math.ceil(rows.length/pageSize));
    model.page = Math.min(model.page, pages-1);
    const destinations = directory.filter(agent=>agent.ids.size===1).map(agent=>agent.name);
    return {records, groups, directory, destinations, scope, rows, pages, ready, writable};
  }

  function selectable(row) { return row.loaded && !!row.key && /^\d+$/.test(row.id) && /^\d+$/.test(row.modId); }

  function pending(model, view) {
    if (!view.destinations.includes(model.destination)) return [];
    return view.records.filter(row => selectable(row) && model.picked.has(row.id) &&
      row.owner.toLowerCase()!==model.destination.toLowerCase())
      .map(row => ({...row, from:row.storedOwner, to:model.destination,
        fromLabel:ownerLabel(row.owner), toLabel:model.destination}));
  }

  function page() {
    if (!source.canView(app.session)) {
      return header('Agent Portal') + note('This portal is available to authorized administrators and supervisors.');
    }
    const label = window.ROBERTI_NEXT_FIXTURE ? 'Sample data · Changes reset on reload' : '';
    return header('Agent Portal', label, '<a class="ui-button" href="#home">Back to portfolio</a>') +
      '<div id="agent-portal-board"></div>';
  }

  function hydrate() {
    const root = document.getElementById('agent-portal-board');
    if (!root || !source.canView(app.session)) return;
    const model = sessionState();
    const view = data(model);
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    const focus = focused?.matches('[data-board]') ? {
      action:focused.dataset.board,key:focused.dataset.key,value:focused.value,
      start:focused.selectionStart,end:focused.selectionEnd
    } : null;
    const readState = ['parcels','staff'].map(entityState).join('');
    const refresh = model.needsRefresh ?
      '<button type="button" class="ui-button" data-board="refresh">Refresh FileMaker assignments</button>' : '';
    const availability = view.ready && !view.writable && !model.needsRefresh ?
      '<p class="notice">FileMaker assignment editing is unavailable for this session.</p>' : '';
    root.innerHTML = readState + refresh + availability + CivicAssignmentBoard.render({
      idPrefix:'portal-assignment',
      groups:view.groups.map(group=>({...group,count:view.ready ? group.count : '—'})),
      group:view.scope.key, scopeLabel:view.scope.key==='all'?'All parcels':view.scope.key==='unassigned'?
        'Unassigned parcels':view.scope.label+'’s parcels',
      rows:view.rows.slice(model.page*pageSize,(model.page+1)*pageSize).map(row=>({
        ...row,selectable:selectable(row),ownerLabel:row.loaded?ownerLabel(row.owner):'Assignment unavailable'
      })),
      query:model.query, page:model.page, pages:view.pages, picked:model.picked,
      destination:model.destination, destinations:view.destinations, plan:model.plan,
      results:model.results, busy:model.busy, writable:view.writable, canReview:pending(model,view).length>0,
      canUndo:view.writable && !model.busy && model.undo.length>0,
      message:model.message || (!view.ready ? 'Waiting for the FileMaker parcel and staff lists.' : ''),
      directoryLabel:'Agents', directorySummary:view.ready?`${view.directory.length} in the staff directory`:'',
      itemLabel:'Parcel', currentLabel:'Current agent', newLabel:'New agent',
      searchLabel:'Find parcels', searchPlaceholder:'Parcel number or address',
      destinationLabel:'Choose an agent', emptyLabel:'No parcels match this view.',
      reviewSummary:model.plan ? `${model.plan.rows.length} in this batch. FileMaker confirms each parcel separately.` +
        (model.plan.undo ? ' Undo records a new assignment change for each parcel.' :
          model.picked.size > model.plan.rows.length ?
            ` ${model.picked.size-model.plan.rows.length} already assigned to the chosen agent.` : '') : ''
    });
    const visible = view.rows.slice(model.page*pageSize,(model.page+1)*pageSize).filter(selectable);
    const all = root.querySelector('[data-board="page"]');
    if (all) all.indeterminate = !all.checked && visible.some(row=>model.picked.has(row.id));
    if (focus) {
      const next = [...root.querySelectorAll('[data-board]')].find(element =>
        element.dataset.board===focus.action && element.dataset.key===focus.key &&
        (focus.action!=='item' || element.value===focus.value));
      next?.focus({preventScroll:true});
      if (next?.type==='search') next.setSelectionRange(focus.start, focus.end);
    }
  }

  async function commit(model, plan) {
    if (app.busy) return;
    model.busy = app.busy = true;
    model.results = [];
    model.message = 'Saving assignments in FileMaker…';
    hydrate();
    const restored = new Set(), confirmed = [];
    const owner = model.session;
    try {
      for (const change of plan.rows) {
        if (state !== model || app.session !== owner || currentPage !== route || !source.canView(owner) ||
            !RobertiAccess.can(owner,'assignment.manage')) break;
        const live = app.entities.parcels?.records.find(row=>String(row.recordId)===change.id);
        if (String(live?.modId) !== change.modId || live.fieldData?.PrimaryKey !== change.key) {
          model.results.push({label:change.label,message:'This parcel changed after review. Refresh and review it again.'});
          model.needsRefresh = true;
          continue;
        }
        try {
          const stored = await source.save(change);
          if (state !== model || app.session !== owner) return;
          const records = app.entities.parcels?.records;
          const index = records?.findIndex(row=>String(row.recordId)===change.id);
          if (index >= 0) records[index] = stored;
          model.picked.delete(change.id);
          model.results.push({label:change.label,message:'Confirmed by FileMaker'});
          restored.add(change.id);
          confirmed.push({...change, modId:String(stored.modId), from:change.to, to:change.from,
            fromLabel:change.toLabel, toLabel:change.fromLabel});
        } catch (error) {
          if (state !== model || app.session !== owner) return;
          model.results.push({label:change.label,message:error.message});
          if (error.status===409 || !error.status || error.status>=500) model.needsRefresh = true;
          if (!error.status || error.status>=500 || [401,403].includes(error.status)) break;
        }
      }
    } finally {
      if (state === model && app.session === owner) {
        app.busy = false;
        model.busy = false;
        model.plan = null;
        if (plan.undo) model.undo = model.undo.filter(change=>!restored.has(change.id));
        else if (confirmed.length) model.undo = confirmed;
        const unattempted = plan.rows.length-model.results.length;
        model.message = `${confirmed.length} of ${plan.rows.length} assignments confirmed.` +
          (unattempted ? ` ${unattempted} not attempted.` : '') +
          (model.needsRefresh ? ' Refresh FileMaker before reviewing any further changes.' : '');
        transformRecords();
        render();
      }
    }
  }

  async function handle(event) {
    const control = event.target.closest('#agent-portal-board [data-board]');
    if (!control || currentPage!==route || !source.canView(app.session) || control.disabled) return;
    const action = control.dataset.board;
    if (event.type !== (action==='search' ? 'input' : ['item','page','destination'].includes(action) ? 'change' : 'click')) return;
    const model = sessionState();
    const view = data(model);
    if (model.busy || model.plan && !['cancel','confirm'].includes(action)) return;
    switch (action) {
      case 'refresh':
        await Promise.all(['parcels','staff'].map(entity=>loadEntity(entity,true,'all')));
        if (model.session!==app.session) return;
        if (data(model).ready) {
          model.needsRefresh = false;
          model.picked.clear();
          model.message = 'FileMaker assignments refreshed.';
        }
        break;
      case 'group': model.group = control.dataset.key; model.page = 0; break;
      case 'search': model.query = control.value; model.page = 0; break;
      case 'previous': model.page--; break;
      case 'next': model.page++; break;
      case 'clear': model.picked.clear(); break;
      case 'destination': model.destination = control.value; break;
      case 'item':
        if (!view.writable) return;
        if (control.checked) model.picked.add(control.value);
        else model.picked.delete(control.value);
        break;
      case 'page':
        if (!view.writable) return;
        for (const row of view.rows.slice(model.page*pageSize,(model.page+1)*pageSize).filter(selectable)) {
          if (control.checked) model.picked.add(row.id);
          else model.picked.delete(row.id);
        }
        break;
      case 'cancel': model.plan = null; break;
      case 'undo':
      case 'review': {
        if (!view.writable) return;
        const undo = action==='undo';
        const rows = undo ? model.undo : pending(model,view);
        if (!rows.length) return;
        model.plan = {undo,rows};
        hydrate();
        document.getElementById('portal-assignment-review')?.focus();
        return;
      }
      case 'confirm':
        if (view.writable && model.plan) await commit(model,model.plan);
        return;
      default: return;
    }
    hydrate();
  }

  for (const name of ['input','change','click']) document.addEventListener(name,handle);
  return {canView:source.canView, page, hydrate, reset};
})();
