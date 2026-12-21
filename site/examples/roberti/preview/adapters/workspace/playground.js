'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const solo = new URL(location.href).searchParams.get('task');
  const records = [
    {id:'WC-00472', title:'Willow Creek survey', type:'Survey', location:'Willow Creek', status:'In review', summary:'Boundary and site survey for planned improvements at Willow Creek.'},
    {id:'RW-00218', title:'Riverwalk permit', type:'Permit', location:'Riverwalk', status:'Awaiting review', summary:'Access permit for the public path at the river crossing.'},
    {id:'NR-00836', title:'North Ridge review', type:'Review', location:'North Ridge', status:'In progress', summary:'Review of the service access and proposed drainage works.'},
    {id:'LS-00194', title:'Lakeshore variance', type:'Variance', location:'Lakeshore', status:'In review', summary:'Setback variance for the existing lakeside operations building.'}
  ];
  const titles = {detail:'Record detail', document:'Document preview', notes:'Notes', review:'Review'};
  const pages = ['Overview','Activity','Related'];
  const store = 'civic.workspace.playground.v1';
  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(store + '.' + key)) ?? fallback; } catch { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(store + '.' + key, JSON.stringify(value)); } catch { /* Use tab state. */ }
  }
  const byId = id => records.find(r => r.id === id);
  const task = (r, type) => r.id + '/' + type;
  const saved = read('preferences', {});
  let preset = [...$('preset').options].some(o => o.value === saved.preset) ? saved.preset : 'macos-balanced';
  let tweaks = saved.tweaks || {};
  let selected = byId(read('record', null)) || records[0];
  const routes = new Map(), scrolls = new Map(), drafts = new Map(), decisions = new Map(), renders = new Map();
  function editDraft(id,value) {
    drafts.set(id,value);
    try { sessionStorage.setItem(store + '.draft.' + id,value); } catch {}
    for (const el of document.querySelectorAll('textarea[data-record]')) if (el.dataset.record === id) el.value = value;
  }
  window.playgroundDrafts = {read:id => drafts.get(id),update:editDraft};
  const motion = CivicWorkspace.createInteractionMotion({preset, tweaks, reduced: saved.reduced === true});
  $('reduced').checked = saved.reduced === true;
  const embedded = window.parent !== window && new URL(location.href).searchParams.has('embedded');
  const host = embedded ? parent.document.documentElement : null;
  function syncTheme() {
    const dark = host ? host.dataset.theme === 'dark' : $('dark').checked;
    $('dark').checked = dark;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }
  $('dark').checked = saved.dark === true;
  $('dark').disabled = embedded;
  syncTheme();
  if (host) {
    const observer = new MutationObserver(syncTheme);
    observer.observe(host, {attributes: true, attributeFilter: ['data-theme']});
    window.addEventListener('pagehide', event => {
      if (!event.persisted) observer.disconnect();
    });
  }
  $('preset').value = preset;
  if (innerWidth <= 1000) $('inspector').hidden = true;
  $('inspector-toggle').ariaExpanded = String(!$('inspector').hidden);

  const basic = CivicMotion.createMotionAdapter({preset});
  basic.mount({root: document.body, feedbackTarget: event => event.target.closest('button')});
  function applyPreferences() {
    motion.setPreferences({preset, tweaks, reduced: $('reduced').checked});
    basic.setPreferences({preset, enabled: !$('reduced').checked});
    syncTheme();
    write('preferences', {preset, tweaks, reduced:$('reduced').checked, dark:embedded ? saved.dark : $('dark').checked});
    updateSliders();
  }

  function onEvent(e) {
    if (e.type === 'elastic') {
      $('edge').textContent = e.boundary;
      $('displacement').textContent = e.displacement.toFixed(1) + ' px';
      $('velocity').textContent = e.velocity.toFixed(0) + ' px/s';
      $('phase').textContent = e.phase;
      return;
    }
    $('event').textContent = e.type.replaceAll('-', ' ');
    for (const b of document.querySelectorAll('button[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === e.mode));
    for (const b of document.querySelectorAll('[data-geometry]')) b.disabled = e.mode === 'standard';
  }
  const manager = CivicWorkspace.mountWorkspace({surface:$('surface'), dock:$('dock'), motion, storageKey:solo ? null : store + '.layout', onEvent, fallbackFocus:$('reset')});
  const recovery = document.createElement('div');
  recovery.className = 'cw-recovery';
  recovery.setAttribute('role','status');
  $('surface').before(recovery);
  const placements = CivicWorkspace.createViewPlacement({workspace:manager,recovery,
    titleFor:id => titles[id.split('/')[1]] + ' · ' + id.split('/')[0],
    urlFor:id => {
      const url = new URL(location.href);
      url.searchParams.delete('embedded');
      url.searchParams.set('task',id);
      url.hash = id.split('/')[0] + '/overview';
      return url;
    }});
  function place(id,choice,origin) { placements.place(id,choice,origin,task(byId(id.split('/')[0]),'detail')); }
  const pickerRecord = $('picker-record');
  pickerRecord.replaceChildren(...records.map(record => new Option(record.title,record.id)));
  const picker = CivicWorkspace.bindWorkspacePicker($('add-view'),$('view-picker'),() => {
    pickerRecord.value = selected.id;
    $('picker-placement').value = innerWidth < 640 ? 'floating' : 'side';
  });
  for (const [type,title] of Object.entries(titles)) {
    $('picker-views').append(control(title,() => {
      picker.close();
      const record = byId(pickerRecord.value);
      highlight(record);
      place(task(record,type),$('picker-placement').value,$('add-view'));
    }));
  }
  const defaults = () => [task(selected,'detail'), task(selected,'document')];
  const actions = [
    ['open','Open window'],['close','Close'],['minimize','Minimize'],['restore','Restore'],
    ['front','Bring forward'],['move','Move window'],['resize','Resize'],['left','Snap left'],
    ['right','Snap right'],['tile','Side by side'],['maximize','Maximize'],['float','Restore size']
  ];
  function control(label, callback, className) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (className) b.className = className;
    b.onclick = callback;
    return b;
  }
  for (const [name, label] of actions) {
    const b = control(label);
    b.dataset.test = name;
    if (['move','resize','left','right','maximize','float'].includes(name)) b.dataset.geometry = '';
    $('window-controls').append(b);
  }

  function highlight(r) {
    selected = r;
    write('record', r.id);
    for (const el of $('records').children) el.setAttribute('aria-current', String(el.dataset.id === r.id));
  }
  function navigate(r, page, origin, push = true) {
    if (!pages.includes(page)) return;
    const old = routes.get(r.id) || pages[0];
    const pane = renders.get(r.id);
    if (pane) scrolls.set(r.id + old, pane.viewport.scrollTop);
    routes.set(r.id, page);
    highlight(r);
    manager.open(task(r,'detail'), origin);
    const current = renders.get(r.id);
    current.paint();
    current.viewport.scrollTop = scrolls.get(r.id + page) || 0;
    motion.spatial(current.body, pages.indexOf(page) < pages.indexOf(old) ? -1 : 1);
    current.body.focus({preventScroll:true});
    if (push) history.pushState(null, '', '#' + r.id + '/' + page.toLowerCase());
  }
  function fromURL() {
    const [id, view] = location.hash.slice(1).split('/');
    const record = byId(id);
    const page = pages.find(item => item.toLowerCase() === view);
    return record && page ? {record, page} : null;
  }
  function fromHistory() {
    const route = fromURL() || {record:records[0], page:pages[0]};
    navigate(route.record, route.page, null, false);
  }

  function facts(entries) {
    const dl = document.createElement('dl');
    dl.className = 'facts';
    for (const [key,value] of entries) {
      const dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = key;
      dd.textContent = value;
      dl.append(dt, dd);
    }
    return dl;
  }
  function section(title, text) {
    const group = document.createElement('section');
    const heading = document.createElement('h3'), p = document.createElement('p');
    heading.textContent = title;
    p.textContent = text;
    group.append(heading, p);
    return group;
  }
  function detail(r, {content,viewport,signal}) {
    content.className += ' page';
    content.innerHTML = '<h2></h2><nav aria-label="Record sections"></nav><div tabindex="-1"></div>';
    content.querySelector('h2').textContent = r.title;
    const nav = content.querySelector('nav'), body = content.lastElementChild;
    for (const page of pages) nav.append(control(page, e => navigate(r,page,e.currentTarget)));
    function paint() {
      const page = routes.get(r.id) || pages[0];
      for (const b of nav.children) b.setAttribute('aria-current', b.textContent === page ? 'page' : 'false');
      body.replaceChildren();
      if (page === 'Overview') {
        body.append(facts([['Record',r.id],['Type',r.type],['Status',decisions.get(r.id) || r.status],
          ['Location',r.location],['Assigned to','Casework team'],['Summary',r.summary]]));
        const links = document.createElement('div');
        links.className = 'links';
        for (const [type,label] of [['document','Open document'],['notes','Open notes'],['review','Review record']])
          {
            const group = document.createElement('span');
            group.className = 'cw-view-action';
            group.append(control(label,e => manager.open(task(r,type),e.currentTarget),type === 'document' ? 'primary' : ''),
              CivicWorkspace.viewPlacementControl(titles[type],(choice,origin) => place(task(r,type),choice,origin)));
            links.append(group);
          }
        const disclosure = document.createElement('details');
        disclosure.innerHTML = '<summary>Casework details</summary><p>Review the supporting record and record your decision in the review panel.</p>';
        disclosure.ontoggle = () => { if (disclosure.open) motion.spatial(disclosure.lastElementChild); };
        body.append(links,disclosure);
      } else if (page === 'Activity') {
        const log = document.createElement('ol');
        log.className = 'log';
        for (const entry of ['Case opened','Supporting document added','Assigned to Casework team','Record submitted for review',decisions.get(r.id)].filter(Boolean)) {
          const li = document.createElement('li');
          li.textContent = entry;
          log.append(li);
        }
        body.append(log);
        basic.scope(r.id + '/Activity');
        basic.records(log.children, node => node.textContent);
      } else {
        body.append(section('Related records','Open a linked record to compare its details in another window.'));
        for (const other of records.filter(item => item !== r).slice(0,2)) body.append(control(other.title, e => navigate(other,'Overview',e.currentTarget)));
      }
    }
    renders.set(r.id,{paint,body,viewport});
    paint();
    signal.addEventListener('abort', () => renders.delete(r.id), {once:true});
  }
  function documentView(r, {content, signal}) {
    const paper = document.createElement('article');
    paper.className = 'sheet';
    paper.innerHTML = '<header><h2></h2><span></span></header>';
    paper.querySelector('h2').textContent = r.title;
    paper.querySelector('span').textContent = 'Record ' + r.id;
    const groups = [
      ['1. Record information', [['Record',r.id],['Type',r.type],['Location',r.location]]],
      ['2. Supporting details', [['Review date','March 12, 2026'],['Prepared by','Casework team'],['Scope',r.summary]]],
      ['3. Casework', [['Status',r.status],['Assigned to','Casework team'],['Next action','Check the supporting record before recording a decision.']]],
      ['4. Review checklist', [['Boundary','Confirm the area described in the record.'],['Access','Review the recorded site access.'],['Follow-up','Record outstanding questions in Notes.']]],
      ['5. Filing information', [['Reference',r.id + '-A'],['Collection','Fictional demonstration archive'],['Revision','Review copy 1']]]];
    for (const [name, rows] of groups) {
      const heading = document.createElement('h3');
      heading.textContent = name;
      paper.append(heading, facts(rows));
    }
    const link = document.createElement('a');
    link.href = 'documents/' + r.id + '.pdf';
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Open PDF in new tab';
    const tools = document.createElement('div');
    tools.className = 'links';
    const viewer = document.createElement('div');
    let objectURL;
    signal.addEventListener('abort', () => { if (objectURL) URL.revokeObjectURL(objectURL); }, {once:true});
    const preview = control('View PDF here', async () => {
      if (viewer.childElementCount) {
        viewer.replaceChildren();
        preview.textContent = 'View PDF here';
        return;
      }
      preview.disabled = true;
      viewer.setAttribute('role','status');
      viewer.textContent = 'Loading PDF…';
      motion.spatial(viewer);
      try {
        if (!objectURL) {
          const response = await fetch(link.href,{signal});
          if (!response.ok) throw new Error('PDF unavailable');
          const blob = await response.blob();
          if (signal.aborted) return;
          objectURL = URL.createObjectURL(blob);
        }
        const frame = document.createElement('iframe');
        frame.title = r.title + ' PDF';
        frame.src = objectURL;
        frame.style.cssText = 'width:100%;height:350px;border:0';
        viewer.removeAttribute('role');
        viewer.replaceChildren(frame);
        preview.textContent = 'Close PDF';
        motion.spatial(viewer);
      } catch (error) {
        if (!signal.aborted) viewer.textContent = 'PDF unavailable. Try again.';
      } finally { preview.disabled = false; }
    });
    tools.append(preview,link);
    paper.append(tools,viewer);
    content.append(paper);
  }
  function notes(r, {content}) {
    content.className += ' page';
    content.innerHTML = '<h2>Working notes</h2><p></p><label>Draft note<textarea rows="7"></textarea></label><small>Working draft for this review.</small>';
    content.querySelector('p').textContent = r.title;
    const area = content.querySelector('textarea');
    area.parentElement.style.display = 'block';
    area.value = drafts.get(r.id) || '';
    try { area.value ||= sessionStorage.getItem(store + '.draft.' + r.id) || ''; } catch {}
    area.dataset.record = r.id;
    try { if (solo && opener?.location.origin === location.origin) area.value = opener.playgroundDrafts?.read(r.id) ?? area.value; } catch {}
    area.oninput = () => {
      editDraft(r.id,area.value);
      try { if (solo && opener?.location.origin === location.origin) opener.playgroundDrafts?.update(r.id,area.value); } catch {}
    };
  }
  function review(r, {content}) {
    content.className += ' page';
    content.innerHTML = '<h2>Review record</h2><p></p><div class="links"></div><output aria-live="polite"></output>';
    content.querySelector('p').textContent = r.title;
    const output = content.querySelector('output');
    output.textContent = decisions.get(r.id) || r.status;
    for (const choice of ['Approved','Returned for revision']) content.querySelector('.links').append(control(choice, () => {
      decisions.set(r.id,choice);
      output.textContent = choice;
      renders.get(r.id)?.paint();
    }));
  }
  for (const r of records) {
    const b = control(r.title, event => navigate(r,'Overview',event.currentTarget));
    b.dataset.id = r.id;
    $('records').append(b);
    for (const [type, render] of Object.entries({detail,document:documentView,notes,review})) {
      manager.register({id:task(r,type), place,title:titles[type] + (r === records[0] ? '' : ' · ' + r.location),
        rect: size => {
          const doc = type === 'document', note = type === 'notes', other = records.indexOf(r) * 12;
          return {x: (doc ? size.width * .38 : note ? size.width * .19 : 9) + other,
            y: (doc ? size.height * .15 : note ? size.height * .22 : 16) + other,
            width:Math.max(350,size.width * .64), height:Math.max(340,size.height * (doc ? .78 : .7))};
        },initialFormat:'app',renderApp:ctx => render(r,ctx),render:({content}) => {
          content.classList.add('page');
          const note = drafts.get(r.id) || '';
          content.append(section(r.title, r.summary),facts([['View',titles[type]],['Record',r.id],
            ['Location',r.location],['Status',decisions.get(r.id) || r.status],...(type === 'notes' && note ? [['Working note',note]] : [])]));
        }});
    }
  }
  const route = fromURL();
  if (route) { selected = route.record; routes.set(selected.id,route.page); }
  highlight(selected);
  const [soloRecord, soloType] = (solo || '').split('/');
  const detached = byId(soloRecord) && Object.hasOwn(titles,soloType);
  manager.restore(detached ? [solo] : defaults());
  if (detached) { manager.setMode('standard'); document.title = titles[soloType] + ' · ' + selected.title; }
  if (!route) history.replaceState(null,'','#' + selected.id + '/overview');
  window.addEventListener('popstate',fromHistory);

  $('inspector').onclick = event => {
    const b = event.target.closest('button[data-test]');
    if (!b) return;
    const action = b.dataset.test, id = task(selected,$('target').value);
    if (action === 'close') return manager.close(id);
    if (action === 'minimize') return manager.minimize(id);
    if (action === 'tile') return manager.tile(task(selected,'detail'), task(selected,'document'));
    if (['forward','back','expand'].includes(action)) {
      const page = routes.get(selected.id) || pages[0];
      const index = pages.indexOf(page) + (action === 'back' ? -1 : 1);
      navigate(selected,action === 'expand' ? 'Overview' : pages[(index + pages.length) % pages.length], b);
      if (action === 'expand') {
        const d = renders.get(selected.id).body.querySelector('details');
        d.open = !(b.dataset.expanded === 'true');
        b.dataset.expanded = String(d.open);
      }
      return;
    }
    if (action === 'top' || action === 'bottom') {
      const doc = task(selected,'document');
      manager.open(doc,b);
      manager.triggerRebound(doc,action);
      return;
    }
    manager.open(id,b);
    const w = manager.snapshot().windows.find(item => item.id === id);
    const direction = b.dataset.reverse === 'true' ? -1 : 1;
    if (action === 'move') manager.move(id,{x:w.rect.x + 48 * direction,y:w.rect.y + 36 * direction});
    if (action === 'resize') manager.move(id,{width:w.rect.width - 66 * direction,height:w.rect.height - 45 * direction});
    if (['move','resize'].includes(action)) b.dataset.reverse = String(direction === 1);
    if (['left','right','maximize','float'].includes(action)) manager.arrange(id, {maximize:'maximized',float:'floating'}[action] || action);
  };
  for (const b of document.querySelectorAll('button[data-mode]')) b.onclick = () => placements.changeMode(b.dataset.mode);
  $('reset').onclick = () => manager.reset(defaults());
  $('inspector-toggle').onclick = () => {
    $('inspector').hidden = !$('inspector').hidden;
    $('inspector-toggle').ariaExpanded = String(!$('inspector').hidden);
    if (!$('inspector').hidden) motion.spatial($('inspector'));
  };
  $('preset').onchange = () => { preset = $('preset').value; tweaks = {}; applyPreferences(); };
  $('reduced').onchange = $('dark').onchange = applyPreferences;
  const controls = [
    ['stiffness','Stiffness',100,400,1], ['damping','Damping',14,45,1], ['duration','Duration (ms)',0,600,10],
    ['distance','Travel (px)',0,40,1], ['resistance','Resistance',.05,.75,.01], ['displacement','Elastic limit (px)',0,120,1]
  ];
  for (const [name,label,min,max,step] of controls) {
    const row = document.createElement('label');
    row.textContent = label;
    const slider = document.createElement('input'), value = document.createElement('output');
    Object.assign(slider,{type:'range',min,max,step});
    slider.dataset.token = name;
    slider.oninput = () => { tweaks[name] = Number(slider.value); applyPreferences(); };
    row.append(slider,value);
    $('sliders').append(row);
  }
  function updateSliders() {
    for (const slider of $('sliders').querySelectorAll('input')) {
      slider.value = motion.settings[slider.dataset.token];
      slider.nextElementSibling.value = slider.value;
    }
  }
  $('defaults').onclick = () => { tweaks = {}; applyPreferences(); };
  $('settings').onclick = () => {
    $('preferences').showModal();
    motion.spatial($('preferences'));
  };
  function dismiss(event) {
    event.preventDefault();
    motion.play($('preferences'),[{opacity:1},{opacity:0}],{duration:110,done:() => $('preferences').close()});
  }
  $('preferences').querySelector('form').onsubmit = dismiss;
  $('preferences').oncancel = dismiss;
  applyPreferences();
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    picker.dispose(); manager.dispose(); motion.dispose(); basic.unmount();
  },{once:true});
})();

