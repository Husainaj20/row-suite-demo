/* Fixture-only binding for the cumulative Roberti review. */
(() => {
  if (!window.ROBERTI_NEXT_FIXTURE || !window.CivicWorkspace || !RobertiNative.active()) return;
  const base = '/row-suite-demo/examples/roberti/preview/adapters/';
  const playground = base + 'workspace/';
  const query = new URL(location.href).searchParams;
  const drafts = new Map();
  function readDraft(id) {
    try { return sessionStorage.getItem('roberti.review.draft.' + id) ?? drafts.get(id) ?? ''; }
    catch { return drafts.get(id) || ''; }
  }
  function writeDraft(id,value) {
    drafts.set(id,value);
    try { sessionStorage.setItem('roberti.review.draft.' + id,value); } catch {}
    for (const area of document.querySelectorAll('textarea[data-draft]')) if (area.dataset.draft === id && area.value !== value) area.value = value;
  }
  function draftField(id) {
    const label = document.createElement('label');
    label.className = 'rt-working-note';
    label.textContent = 'Working note';
    const area = document.createElement('textarea');
    area.rows = 4; area.dataset.draft = id; area.value = readDraft(id);
    area.oninput = () => {
      writeDraft(id,area.value);
      try {
        const peer = window.parent !== window ? window.parent : window.opener;
        if (peer?.location.origin === location.origin) peer.RobertiPropertyReview?.receiveDraft(id,area.value);
      } catch {}
    };
    label.append(area);
    return label;
  }
  window.addEventListener('storage',e => {
    if (e.storageArea === sessionStorage && e.key?.startsWith('roberti.review.draft.')) {
      for (const area of document.querySelectorAll('textarea[data-draft]')) if (e.key === 'roberti.review.draft.' + area.dataset.draft) area.value = e.newValue || '';
    }
  });
  let alignedSection, sectionRoute = location.hash;
  function alignSection() {
    const section = new URL(location.href).searchParams.get('section');
    if (section && location.hash !== sectionRoute) {
      const url = new URL(location.href);
      url.searchParams.delete('section');
      history.replaceState(history.state,'',url);
      return;
    }
    if (!section || !/^property-section-[a-z-]+$/.test(section) || !location.hash.endsWith('/overview')) return;
    const target = document.getElementById(section);
    if (!target || target.closest('[hidden]')) return;
    const id = location.hash.split('/')[1];
    if (section === 'property-section-notes' && !target.querySelector('textarea[data-draft]')) target.append(draftField(id));
    const address = location.hash + section;
    if (address !== alignedSection) {
      alignedSection = address;
      requestAnimationFrame(() => target.scrollIntoView({block:'start'}));
    }
  }
  const mainContent = document.getElementById('main');
  const sectionObserver = new MutationObserver(alignSection);
  sectionObserver.observe(mainContent,{childList:true,subtree:true});
  window.addEventListener('hashchange',alignSection);
  alignSection();
  const creationActions = ['next-create','new-record-menu','quick-diary','quick-upload','create'];
  if (creationActions.includes(query.get('compose'))) {
    const start = () => {
      if (!app.session || !app.records.length) return;
      watcher.disconnect();
      action(query.get('compose'),query.get('parent') || '',{dataset:{entity:query.get('entity')}});
    };
    const watcher = new MutationObserver(start);
    watcher.observe(mainContent,{childList:true,subtree:true});
    start();
  }
  if (query.get('pane') === '1' && window.parent !== window) {
    document.documentElement.classList.add('rt-framed');
    window.parent.RobertiBindWorkspaceDrag?.(document,window.frameElement);
    return;
  }
  document.querySelector('.ui-product-name').after(Object.assign(document.createElement('small'),{className:'rt-sample',textContent:'Sample data'}));
  let single = query.get('single');
  const switcher = document.createElement('div');
  switcher.className = 'rt-mode';
  switcher.setAttribute('role','group');
  switcher.setAttribute('aria-label','App layout');
  switcher.innerHTML = '<button type="button" data-mode="standard">Standard</button><button type="button" data-mode="workspace">Workspace</button>';
  const launcher = document.createElement('button');
  launcher.id = 'sampleTaskWorkspace';
  launcher.type = 'button';
  launcher.textContent = 'Create new workspace';
  launcher.disabled = true;
  launcher.hidden = true;
  launcher.setAttribute('aria-controls','sampleTasks');
  document.getElementById('settings').before(launcher);
  const toolbar = launcher.parentElement;
  const workspaceTrigger = () => toolbar.querySelector('.hr-workspaces') || launcher;
  const settingsPanel = document.querySelector('#settings .settings-panel');
  function collectTools() {
    for (const tool of toolbar.querySelectorAll(':scope > .guide-link,:scope > #workflowReviewEntry')) {
      settingsPanel.insertBefore(tool,settingsPanel.querySelector('hr'));
    }
  }
  const toolbarObserver = new MutationObserver(collectTools);
  toolbarObserver.observe(toolbar,{childList:true});
  collectTools();


  const main = document.getElementById('main');
  const panel = document.createElement('section');
  panel.setAttribute('role','main');
  panel.id = 'sampleTasks';
  panel.hidden = true;
  panel.tabIndex = -1;
  panel.setAttribute('aria-labelledby','propertyReviewTitle');
  panel.innerHTML = '<h1 id="propertyReviewTitle" class="rt-sr">Property review</h1><div class="rt-surface"></div>';
  main.after(panel);
  const sheet = document.createElement('dialog');
  sheet.id = 'robertiWorkspacePicker';
  sheet.className = 'cw-picker';
  sheet.setAttribute('aria-labelledby','rtPickerTitle');
  sheet.innerHTML = `
    <div class="rt-picker-head" data-picker-handle><h2 id="rtPickerTitle">Workspace views</h2><button type="button" data-dismiss-picker aria-label="Close picker">×</button></div>
    <label class="rt-field">Property<select aria-label="Task property"></select></label>
    <div class="rt-views" role="group" aria-label="Property views">
      <button data-open="detail">Property details</button><button data-open="documents">Documents</button>
      <button data-open="notes">Notes</button><button data-open="diary">Diary</button>
    </div>
    <label class="rt-field">App screens<select data-routes aria-label="Add an app screen"><option value="">Choose a screen…</option></select></label>
    <label class="rt-field">Open as<select data-placement-choice aria-label="Open as"><option value="auto">Automatic</option><option value="side">Side panel</option><option value="floating">Movable window</option><option value="browser">Browser window</option></select></label>
    <p class="rt-gesture-tip">Drag a view onto the page to open a window. On touch, hold first. With a keyboard, press Alt + Enter.</p>
    <details class="rt-current"><summary>Open views</summary><div class="rt-dock"></div></details>
    <details class="rt-options"><summary>Layout and tools</summary><div><button data-mockup>Feature mockup</button><button data-playground>Motion playground</button></div></details>
    <footer><button data-return>Back to Roberti</button></footer>`;
  document.body.append(sheet);
  sheet.querySelector('.rt-options>div').prepend(switcher);
  const property = sheet.querySelector('[aria-label="Task property"]');
  const routeSelect = sheet.querySelector('[data-routes]');
  const openAs = sheet.querySelector('[data-placement-choice]');
  const dock = sheet.querySelector('.rt-dock');
  function loadProperties() {
    const scoped = location.hash.slice(1).split('/');
    const id = scoped[0] === 'parcel' ? scoped[1] : readSelected();
    property.replaceChildren(...app.records.map(p => new Option(p.address,p.id)));
    if (app.records.some(p => p.id === id)) property.value = id;
  }
  const workspaceBar = document.createElement('div');
  workspaceBar.className = 'rt-workspace-bar';
  const workspaceName = textNode('strong','Workspace');
  const addViews = textNode('button','Manage views');
  workspaceBar.append(workspaceName,addViews);
  panel.querySelector('.rt-surface').before(workspaceBar);
  const picker = CivicWorkspace.bindWorkspacePicker(addViews,sheet,() => {
    if (!manager) loadProperties();
    routeSelect.replaceChildren(new Option('Choose a screen…',''));
    for (const [id,title] of currentRoutes()) routeSelect.add(new Option(title,id));
    openAs.value = 'auto';
    sheet.querySelector('[data-return]').hidden = !manager;
    sheet.querySelector('.rt-current').hidden = !dock.childElementCount;
    sheet.querySelector('.rt-current').open = false;
    layoutOptions.open = false;
  });
  const recovery = document.createElement('div');
  recovery.className = 'cw-recovery'; recovery.hidden = true;
  recovery.setAttribute('role','status');
  panel.querySelector('.rt-surface').before(recovery);
  let currentMode = 'standard', placement;
  function paintMode(value) {
    currentMode = value;
    for (const btn of switcher.children) btn.setAttribute('aria-pressed', String(btn.dataset.mode === value));
  }
  paintMode('standard');
  const navViews = new Map(), routeSections = new Map(), registeredRoutes = new Set();
  function titleFor(id) {
    if (navViews.has(id)) return navViews.get(id);
    const [kind, record] = id.split('/');
    return kinds[kind] + ' · ' + (app.records.find(p => p.id === record)?.parcel || '');
  }
  const frames = new Map();
  function taskURL(id,followFrame = true) {
    const url = new URL('/row-suite-demo/examples/roberti/', location.href);
    for (const key of ['role','demo']) if (query.has(key)) url.searchParams.set(key,query.get(key));
    if (id.startsWith('compose:')) {
      const [command,entity,parent] = id.slice(8).split('|');
      url.hash = parent ? 'parcel/' + encodeURIComponent(parent) + '/overview' : 'home';
      url.searchParams.set('compose',command);
      url.searchParams.set('entity',entity);
      if (parent) url.searchParams.set('parent',parent);
    } else if (id.startsWith('route:')) {
      url.hash = id.slice(6).split('|')[0];
      if (routeSections.has(id)) url.searchParams.set('section',routeSections.get(id));
    } else {
      const [kind, record] = id.split('/');
      const tab = ['documents','diary'].includes(kind) ? kind : 'overview';
      url.hash = 'parcel/' + encodeURIComponent(record) + '/' + tab;
      if (kind === 'notes') url.searchParams.set('section','property-section-notes');
    }
    const inner = frames.get(id)?.contentDocument?.location;
    if (followFrame && inner?.pathname === '/row-suite-demo/examples/roberti/' && inner.hash) {
      if (url.hash !== inner.hash) url.searchParams.delete('section');
      url.hash = inner.hash;
    }
    return url.href;
  }
  function renderApp({id,content}) {
    const frame = document.createElement('iframe');
    frame.title = titleFor(id) + ' app view';
    frame.className = 'rt-route-frame';
    const url = new URL(taskURL(id));
    url.searchParams.set('pane','1');
    frame.src = url.href;
    content.classList.add('rt-route');
    content.append(frame);
    frames.set(id,frame);
    return () => frames.delete(id);
  }
  function renderRouteText({id,content,signal}) {
    const frame = frames.get(id);
    const text = textNode('div','Loading screen…');
    text.className = 'rt-screen-text';
    content.classList.add('rt-page');
    content.append(text);
    let observer;
    function read() {
      const source = frame.contentDocument?.getElementById('main');
      if (!source) return;
      const value = source.innerText.trim();
      if (value && value !== text.textContent) text.textContent = value;
    }
    function watch() {
      observer?.disconnect();
      const source = frame.contentDocument?.getElementById('main');
      if (!source) return;
      read();
      observer = new MutationObserver(read);
      observer.observe(source,{childList:true,subtree:true,characterData:true});
    }
    frame.addEventListener('load',watch,{signal}); watch();
    return () => observer?.disconnect();
  }
  function canonicalTask(id) {
    if (!id.startsWith('route:#parcel/')) return id;
    const [route,section] = id.slice(7).split('|');
    const [,record,tab='overview'] = route.split('/');
    if (!app.records.some(p => p.id === record)) return id;
    const kind = section === 'property-section-notes' ? 'notes' : !section && ({overview:'detail',documents:'documents',diary:'diary'})[tab];
    return kind ? kind + '/' + record : id;
  }
  function registerRoute(id) {
    if (registeredRoutes.has(id)) return;
    registeredRoutes.add(id);
    manager.register({id,title:titleFor(id),place:placeView,initialFormat:'app',render:renderRouteText,renderApp});
  }
  function placeView(id, choice, origin) {
    showView('review',false);
    placement.place(id,choice,origin,task('detail'));
  }
  let manager, motion, owner, opener, entryHash, returnScroll = 0;
  const key = 'roberti.sample.tasks.v1';
  const kinds = {detail:'Property',documents:'Documents',notes:'Notes',diary:'Diary'};
  const layoutOptions = sheet.querySelector('.rt-options');
  const sections = [...sheet.querySelectorAll('[data-open]')];
  const examples = document.createElement('section');
  examples.className = 'rt-examples';
  examples.hidden = true;
  panel.append(examples);
  const mockupButton = sheet.querySelector('[data-mockup]');
  function openExample(view, updateURL = true) {
    picker.close();
    if (!manager) {
      if (panel.hidden) { returnScroll=scrollY; main.hidden=true; panel.hidden=false; }
      returnReview.textContent='Back to app';
    }
    showView(view,updateURL);
  }
  mockupButton.hidden = true;
  sheet.querySelector('[data-playground]').onclick = () => openExample('playground');
  const returnReview = textNode('button','Return to review');
  returnReview.className = 'rt-return-review';
  function closeStandardExample(keepURL = false) {
    if (manager || panel.hidden) return;
    examples.replaceChildren();
    panel.hidden=true; main.hidden=false;
    const url=new URL(location.href);
    url.searchParams.delete('view');
    if (!keepURL) {
      const state = {...history.state};
      delete state.reviewExample;
      delete state.reviewView;
      delete state.reviewStep;
      history.replaceState(state,'',url);
    }
    window.scrollTo(0,returnScroll);
    workspaceTrigger().focus({preventScroll:true});
  }
  returnReview.onclick = () => {
    if (history.state?.reviewExample) history.back();
    else if (manager) showView('review');
    else closeStandardExample();
  };
  panel.insertBefore(returnReview,examples);
  function reviewTitle(active) {
    return navViews.get(active) || 'Property review';
  }
  function showView(value, updateURL = true) {
    const view = ['playground'].includes(value) ? value : 'review';
    panel.dataset.view = view;
    layoutOptions.open = false;
    panel.querySelector('h1').textContent = {review:reviewTitle(manager?.snapshot().active), mockup:'Property review mockup',playground:'Motion playground'}[view];
    returnReview.hidden = view === 'review';
    examples.hidden = view === 'review';
    if (view === 'mockup' && !examples.querySelector('property-review-mockup')) {
      const mockup = document.createElement('property-review-mockup');
      if (history.state?.reviewStep) mockup.setAttribute('start',history.state.reviewStep);
      examples.replaceChildren(mockup);
    } else if (view === 'playground' && !examples.querySelector('iframe')) {
      const frame = document.createElement('iframe');
      frame.title = 'Interactive motion playground'; frame.src = playground + '?embedded=1';
      examples.replaceChildren(frame);
    } else if (view === 'review') {
      examples.replaceChildren();
      manager?.reflow();
      manager?.checkSingleView();
    }
    if (updateURL) {
      const url = new URL(location.href);
      if (view === 'review') url.searchParams.delete('view'); else url.searchParams.set('view',view);
      if (url.href !== location.href) {
        const state = {...history.state,reviewExample:view !== 'review',reviewView:view};
        delete state.reviewStep;
        if (manager) history.replaceState({...state,reviewExample:false},'',url);
        else CivicUI.pushHistoryEntry(url,state);
      }
      (returnReview.hidden ? workspaceTrigger() : returnReview).focus({preventScroll:true});
    }
  }
  examples.addEventListener('try-review-step', event => {
    const step = event.detail;
    if (step === 'workspaces') {
      libraryPicker.open();
      return;
    }
    if (step === 'workflow') {
      document.getElementById('workflowReviewEntry')?.click();
      return;
    }
    if (step === 'sketch' || step === 'analyzer') {
      if (manager) showView('review'); else closeStandardExample();
      if(step==='analyzer')window.RobertiSketch.analyze();else window.RobertiSketch.open();
      return;
    }
    if (['home','property','scroll-list','scroll-detail','dropdowns','navigation'].includes(step)) {
      const oldURL = location.href;
      const url = new URL(oldURL);
      url.hash = step === 'home' ? '#home' : ['scroll-list','dropdowns','navigation'].includes(step) ? '#parcels/list' : '#parcel/' + encodeURIComponent(property.value) + '/overview';
      for (const key of ['workspace','saved','view','single','scene','section']) url.searchParams.delete(key);
      history.replaceState({...history.state,reviewStep:step},'');
      if (manager) leave(false,true); else closeStandardExample(true);
      CivicUI.pushHistoryEntry(url,{});
      window.dispatchEvent(new HashChangeEvent('hashchange',{oldURL,newURL:url.href}));
      main.focus({preventScroll:true});
    } else {
      if (!manager) {
        closeStandardExample();
        if (step === 'standard' || step === 'phone') { location.hash=new URL(taskURL(task('documents'),false)).hash; return; }
        if (step === 'picker') { picker.open(); return; }
        launch(launcher,'documents');
      }
      showView('review');
      if (step === 'app') { manager.tile(...defaults()); manager.setFormat(task('documents'),'app'); }
      else if (step === 'picker') picker.open();
      else if (step === 'standard') placement.changeMode('standard');
      else if (step === 'floating') placeView(task('notes'),'floating',mockupButton);
      else if (step === 'browser') placement.detach(task('documents'));
      else showPair(step === 'diary' ? 'diary' : 'documents',currentMode === 'standard');
    }
  });
  window.RobertiPropertyReview = {
    getDraft:id => readDraft(id),
    receiveDraft(id,value) {
      if (typeof value !== 'string' || !app.records.some(p => p.id === id)) return;
      writeDraft(id,value);
      for (const field of panel.querySelectorAll('textarea[data-draft]')) if (field.dataset.draft === id) field.value = value;
    },
    entry(kind) {
      const diary = kind === 'diary';
      if (!RobertiAccess.can(app.session,(diary ? 'diary' : 'documents') + '.read')) return '';
      const label = diary ? 'Review property diary' : 'Review property files';
      const [, , tab] = location.hash.split('/');
      if (tab === kind) return '';
      return '<button type="button" class="ui-button" data-review-task="' + kind + '">' + label + '</button>';
    }
  };
  function task(kind) { return kind + '/' + property.value; }
  function defaults() { return [task('detail'),task('documents')]; }
  function textNode(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function readSelected() {
    try { return localStorage.getItem(key + '.selected'); } catch { return ''; }
  }
  function remember() {
    try { localStorage.setItem(key + '.selected',property.value); } catch { /* Available within this tab. */ }
  }
  function propertyText(kind,record,ctx) {
    const summary = document.createElement('div');
    const currentPage = document.createElement('div');
    currentPage.hidden = true;
    ctx.content.append(summary,currentPage);
    displayRecord(kind,record,{...ctx,content:summary});
    let stopReading;
    function showCurrentPage() {
      const changedRoute = taskURL(ctx.id) !== taskURL(ctx.id,false);
      summary.hidden = changedRoute;
      currentPage.hidden = !changedRoute;
      if (changedRoute && !stopReading) stopReading = renderRouteText({...ctx,content:currentPage});
    }
    ctx.content.addEventListener('workspaceviewshown',showCurrentPage,{signal:ctx.signal});
    return () => stopReading?.();
  }
  function displayRecord(kind, p, {content,signal}) {
    content.classList.add('rt-page');
    const heading = textNode('h2',kind === 'detail' ? p.address : kinds[kind]);
    content.append(heading,textNode('p',kind === 'detail' ? 'Parcel ' + p.parcel : p.address + ' · ' + p.parcel));
    if (kind === 'detail') {
      content.append(textNode('h3','Record notes'),textNode('p',p.notes || 'No record note.'));
      const facts = document.createElement('dl');
      for (const [k,v] of [['City',p.city],['Status',p.status],['Agent',assignedAgent(p)],['Eligibility',p.eligibility]]) {
        facts.append(textNode('dt',k),textNode('dd',v || 'Not recorded'));
      }
      const link = document.createElement('a');
      link.href = '#parcel/' + encodeURIComponent(p.id) + '/overview';
      link.textContent = 'Open full property page';
      link.onclick = () => leave(false);
      content.append(facts,link);
    } else if (kind === 'notes') {
      content.append(textNode('p',p.notes || 'No record note.'));
      content.append(draftField(p.id),textNode('small','Working draft for this review.'));
    } else {
      const entity = kind === 'documents' ? 'documents' : 'diary';
      if (!RobertiAccess.can(owner,entity + '.read')) { content.append(textNode('p','Access unavailable.')); return; }
      const status = textNode('p','Loading ' + kinds[kind].toLowerCase() + '…');
      status.setAttribute('role','status');
      content.append(status);
      const session = owner;
      const current = () => !signal.aborted && app.session === session;
      RobertiNativeRPC.page(entity,{parcelKey:p.id,limit:50}).then(result => {
        if (!current()) return;
        const rows = RobertiAccess.page(session,entity,result).records;
        status.textContent = rows.length ? '' : 'No related ' + (kind === 'documents' ? 'documents.' : 'diary entries.');
        for (const row of rows) {
          const data = row.fieldData;
          if (kind === 'diary') {
            content.append(textNode('h3',field(data,'Diary Date')),textNode('p',field(data,'Diary Entry')));
          } else {
            content.append(textNode('h3',field(data,'Filename')),textNode('p',field(data,'Description')));
            if (!field(data,'Media Entry') || !RobertiAccess.can(session,'documents.download')) continue;
            const preview = textNode('button','Read attachment');
            preview.type = 'button';
            const text = textNode('pre','');
            preview.onclick = async () => {
              preview.disabled = true;
              try {
                const blob = await readDocumentFile(row.recordId,session,signal);
                const value = await blob.text();
                if (current()) { text.textContent = value; motion.spatial(text); }
              } catch (error) {
                if (current()) { text.textContent = error.message; preview.disabled = false; }
              }
            };
            content.append(preview,text);
          }
        }
      }).catch(error => { if (current()) status.textContent = error.message; });
    }
  }
  function showPair(kind, single = false) {
    const id = task(kind);
    if (single || panel.querySelector('.rt-surface').clientWidth < 640) {
      manager.setMode('standard');
      manager.open(id);
    } else {
      manager.tile(task('detail'), id);
    }
  }
  function launch(origin, kind, push = true, savedWorkspace = null) {
    if (!app.session || !app.records.length || manager) return;
    closeStandardExample(!push);
    returnReview.textContent='Return to review';
    owner = app.session;
    savedId = savedWorkspace?.id || null;
    workspaceName.textContent = savedWorkspace?.name || 'Workspace';
    savedSignature = '';
    knownLayouts = new Map(preferences().items.map(item => [signature(item.layout,item.formats || {}),item]));
    combination = '';
    saveForm.reset();
    message.textContent = '';
    opener = origin;
    loadProperties();
    const scoped = location.hash.split('/');
    const wanted = scoped[0] === '#parcel' ? decodeURIComponent(scoped[1] || '') : readSelected();
    if (app.records.some(p => p.id === wanted)) property.value = wanted;
    const preset = document.getElementById('motionPreset')?.value || 'macos-balanced';
    entryHash = location.hash;
    returnScroll = window.scrollY;
    if (push || savedWorkspace) {
      const url = new URL(location.href);
      url.searchParams.set('workspace','1');
      if (kind === 'current') {
        for (const param of ['saved','scene','view','single']) url.searchParams.delete(param);
      }
      if (savedWorkspace) {
        for (const param of ['scene','view','single']) url.searchParams.delete(param);
        url.searchParams.set('saved',savedWorkspace.id);
      }
      const state = {...history.state,propertyReview:push};
      if (push) CivicUI.pushHistoryEntry(url,state);
      else history.replaceState(state,'',url);
    }
    main.hidden = true;
    panel.dataset.view = 'review';
    panel.hidden = false;
    document.documentElement.classList.toggle('rt-in-workspace',!panel.hidden);
    window.scrollTo(0,0);
    motion = CivicWorkspace.createInteractionMotion({preset});
    manager = CivicWorkspace.mountWorkspace({surface:panel.querySelector('.rt-surface'),dock,motion,compactControls:true,
      onSingleView:openRemainingPage,storageKey:single ? null : key + '.layout',
      ...(savedWorkspace ? {storage:{getItem:() => JSON.stringify(savedWorkspace.layout),
        setItem:(name,value) => localStorage.setItem(name,value)}} : {}),fallbackFocus:launcher,onEvent:e => {
        if (!e.mode) return;
        paintMode(e.mode);
        syncPhoneViews();
        if (panel.dataset.view === 'review') panel.querySelector('h1').textContent = reviewTitle(e.active);
        const [section, record] = (e.active || '').split('/');
        if (record && Object.hasOwn(kinds,section)) property.value = record;
        for (const button of sections) button.setAttribute('aria-pressed', String(button.dataset.open === section));
      }});
    placement = CivicWorkspace.createViewPlacement({workspace:manager,urlFor:taskURL,titleFor,recovery});
    currentRoutes();
    registeredRoutes.clear();
    for (const id of navViews.keys()) registerRoute(id);
    for (const p of app.records) for (const [kind,title] of Object.entries(kinds)) {
      manager.register({id:kind + '/' + p.id,title:title + ' · ' + p.parcel,place:placeView,
        rect: size => ({x:kind === 'documents' ? size.width*.42 : kind === 'detail' ? 12 : size.width*.23,
          y:kind === 'detail' ? 12 : kind === 'documents' ? 52 : 80,width:Math.max(320,size.width*.53),height:Math.max(260,size.height*.79)}),
        renderApp,render:ctx => propertyText(kind,p,ctx)});
    }
    const requested = property.value;
    if (savedWorkspace) {
      for (const view of savedWorkspace.layout.windows) {
        if (!view.id.startsWith('route:') && !view.id.startsWith('compose:')) continue;
        navViews.set(view.id,savedWorkspace.labels[view.id] || 'App screen');
        if (view.id.includes('|property-section-')) routeSections.set(view.id,view.id.split('|')[1]);
        registerRoute(view.id);
      }
    }
    manager.restore([]);
    if (savedWorkspace) {
      for (const [id,format] of Object.entries(savedWorkspace.formats)) manager.setFormat(id,format);
    } else if (kind === 'current') {
      manager.reset([]);
      const id = canonicalTask('route:' + (location.hash || '#home'));
      if (id.startsWith('route:') && !navViews.has(id)) navViews.set(id,document.querySelector('#nav [aria-current="page"]')?.textContent || 'Current page');
      if (id.startsWith('route:')) registerRoute(id);
      manager.setMode('workspace');
      manager.open(id);
      manager.setFormat(id,'app');
      manager.arrange(id,'maximized');
    } else if (kind || !manager.snapshot().active) {
      property.value = requested;
      if (single && Object.hasOwn(kinds,single)) {
        manager.setMode('standard'); manager.open(task(single));
        document.title = titleFor(task(single)) + ' | Roberti';
      } else {
        let preferred;
        try { preferred = sessionStorage.getItem(key + '.mode'); } catch {}
        showPair(kind || 'documents',preferred === 'standard');
      }
    } else {
      const record = manager.snapshot().active.split('/')[1];
      if (app.records.some(p=>p.id===record)) property.value=record;
    }
    remember();
    if (savedWorkspace) {
      saveForm.elements.name.value = savedWorkspace.name;
      savedSignature = signature(manager.snapshot(),viewFormats());
    }
    syncSave();
    showView(new URL(location.href).searchParams.get('view') || 'review',false);
    if (!panel.contains(document.activeElement)) panel.focus({preventScroll:true});
  }
  panel.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (!manager) closeStandardExample();
    else if (panel.dataset.view !== 'review') showView('review');
    else back();
    event.preventDefault();
  });
  for (const btn of switcher.children) btn.onclick = () => {
    const value = btn.dataset.mode;
    picker.close();
    try { sessionStorage.setItem(key + '.mode',value); } catch {}
    if (!manager && value === 'workspace') launch(launcher,'current');
    if (manager) placement.changeMode(value);
    else paintMode(value);
  };
  const nav = document.getElementById('nav');
  function currentRoutes() {
    const routes = new Map();
    const add = (hash, title, section) => {
      const id = 'route:' + hash + (section ? '|' + section : '');
      if (routes.has(id)) return;
      if (section) routeSections.set(id,section);
      routes.set(id,title);
      navViews.set(id,title);
    };

    // The workspace picker can open any screen even when the sidebar shows one property.
    const property = currentPage === 'parcel' && app.records.find(record => record.id === activeId);
    const propertyPages = new Set(RobertiSections.propertyNavigation.map(([id]) => id));
    for (const [id,label] of [...RobertiSections.navigation,...RobertiSections.toolCatalogue(app.session),...RobertiSections.secondary]) {
      const route = id === 'parcels' && property ? '#parcels/list' : '#' + id;
      add(route, property && propertyPages.has(id) ? label + ' · All properties' : label);
    }
    if (property) {
      const prefix = '#parcel/' + encodeURIComponent(property.id) + '/';
      for (const [id,label] of RobertiSections.propertyNavigation) add(prefix + id,label);
    }
    for (const link of nav.querySelectorAll('a[href^="#"],button[data-section-anchor]')) {
      const title = link.getAttribute('aria-label') || link.textContent.trim();
      const section = link.dataset.sectionAnchor;
      add(link.hash || location.hash,section ? title + ' · Overview' : title,section);
    }
    return routes;
  }
  function addView(kind, route, source) {
    const record = property.value, choice = openAs.value;
    const origin = source.getBoundingClientRect();
    picker.close();
    if (!manager) launch(launcher,'current');
    if (!manager) return;
    showView('review');
    property.value = record;
    remember();
    const id = route ? canonicalTask(route) : task(kind);
    if (id.startsWith('route:')) registerRoute(id);
    if (choice !== 'auto') placeView(id,choice,origin);
    else if (panel.clientWidth < 640 || currentMode === 'standard') {
      manager.open(id,origin,{placement: currentMode === 'workspace' ? 'maximized' : undefined});
    } else {
      const state = manager.snapshot();
      const left = state.windows.find(w => w.placement === 'left' && !w.minimized)?.id || state.active;
      if (left && left !== id) manager.tile(left,id,origin);
      else manager.open(id,origin);
    }
  }
  for (const b of sections) b.onclick = () => addView(b.dataset.open,null,b);
  routeSelect.onchange = () => { if (routeSelect.value) addView(null,routeSelect.value,routeSelect); };
  dock.addEventListener('click',e => {
    if (e.target.closest('button')) { picker.close(); showView('review'); }
  },true);
  sheet.querySelector('[data-return]').onclick = () => { picker.close(); back(); };
  function leave(restoreFocus = true, keepHistory = false) {
    if (!manager) return;
    document.documentElement.classList.remove('rt-show-rail'); navToggle.setAttribute('aria-expanded','false');
    picker.close();
    manager?.dispose(); motion?.dispose(); manager = motion = owner = null;
    layoutOptions.open = false;
    paintMode('standard');
    recovery.hidden = true;
    panel.hidden = true;
    document.documentElement.classList.toggle('rt-in-workspace',!panel.hidden);
    main.hidden = false;
    panel.querySelector('iframe')?.remove();
    const url = new URL(location.href);
    url.searchParams.delete('workspace'); url.searchParams.delete('saved'); url.searchParams.delete('view'); url.searchParams.delete('single'); url.searchParams.delete('scene');
    const state = {...history.state}; delete state.propertyReview;
    if (!keepHistory) history.replaceState(state,'',url);
    const returnTo = opener?.isConnected ? opener : main.querySelector('[data-review-task]');
    if (restoreFocus) {
      (returnTo === launcher ? workspaceTrigger() : returnTo || main).focus({preventScroll:true});
      window.scrollTo(0,returnScroll);
    }
    opener = null; single = null;
  }
  function openRemainingPage(id) {
    if (!manager || panel.dataset.view !== 'review' || !recovery.hidden) return;
    const url = new URL(taskURL(id));
    // Consume the single saved pane so the next workspace starts on the current app page.
    manager.reset([]);
    leave(false);
    const pageURL = new URL(location.href);
    for (const key of ['section','scene','pane']) pageURL.searchParams.delete(key);
    if (url.searchParams.has('section')) pageURL.searchParams.set('section',url.searchParams.get('section'));
    history.replaceState(history.state,'',pageURL);
    sectionRoute = url.hash; alignedSection = null;
    if (location.hash !== url.hash) location.replace(url.hash);
    else alignSection();
    main.focus({preventScroll:true});
  }
  function back() {
    if (history.state?.propertyReview) history.back();
    else leave();
  }
  window.addEventListener('popstate', () => {
    const url = new URL(location.href);
    if (url.searchParams.get('workspace') === '1' && (!manager || entryHash === location.hash)) {
      const saved = workspaceItems().find(i=>i.id===url.searchParams.get('saved'));
      if (saved && (!manager || saved.id !== savedId)) openSaved(saved,false);
      else if (!manager) launch(main.querySelector('[data-review-task]'),null,false);
      else showView(url.searchParams.get('view') || 'review',false);
    } else {
      if (manager) leave(entryHash === location.hash,!url.searchParams.has('workspace'));
      const view = url.searchParams.get('view');
      if (['playground'].includes(view) && history.state?.reviewView === view) openExample(view,false);
      else if (!panel.hidden) closeStandardExample(!!history.state);
    }
  });
  window.addEventListener('hashchange', () => {
    if (manager && location.hash !== entryHash) leave(false);
    else if (!manager && !history.state?.reviewView) closeStandardExample();
  });
  document.addEventListener('click', event => {
    if (manager && !panel.contains(event.target) && event.target.closest('a[href^="#"]')?.hash === location.hash) leave(false);
  });
  nav.addEventListener('click',event => {
    if (manager && event.target.closest('[data-section-anchor]')) leave(false);
  },true);
  main.addEventListener('click', event => {
    const button = event.target.closest('[data-review-task]');
    if (!button || !app.session || !app.records.length) return;
    loadProperties();
    const dest = new URL(taskURL(task(button.dataset.reviewTask),false));
    location.hash = dest.hash;
  });
  const phoneBar = document.createElement('div');
  phoneBar.className = 'rt-phone-views';
  const navToggle = textNode('button','Navigation');
  navToggle.type='button'; navToggle.setAttribute('aria-expanded','false');
  navToggle.setAttribute('aria-controls','nav');
  navToggle.onclick = () => {
    const expanded=document.documentElement.classList.toggle('rt-show-rail');
    navToggle.setAttribute('aria-expanded',String(expanded));
  };
  const phoneViews = document.createElement('select');
  phoneViews.setAttribute('aria-label','Current workspace window');
  phoneViews.onchange = () => manager?.open(phoneViews.value);
  phoneBar.append(navToggle,phoneViews); panel.prepend(phoneBar);
  function syncPhoneViews() {
    if (!manager) return;
    const state=manager.snapshot();
    const ids=state.windows.map(w=>w.id);
    const membership = JSON.stringify([...ids].sort());
    if (membership !== combination) {
      combination = membership;
      message.textContent = '';
      const input = saveForm.elements.name;
      if (!savedId && (!input.value || input.value === suggestedName)) {
        suggestedName = [...new Set(ids.map(id => titleFor(id).split(' · ')[0]))].join(' + ').slice(0,60);
        input.value = suggestedName;
      }
    }
    if (JSON.stringify(ids)!==phoneViews.dataset.order) {
      phoneViews.replaceChildren(...ids.map(id=>new Option(titleFor(id),id)));
      phoneViews.dataset.order=JSON.stringify(ids);
    }
    phoneViews.value=state.active || '';
    scheduleSaveCheck();
  }
  const saveForm = document.createElement('form');
  saveForm.className = 'rt-combination';
  saveForm.setAttribute('aria-label','Save current workspace');
  saveForm.id = 'rtWorkspaceSaveForm';
  saveForm.innerHTML = '<label>Workspace name<input name="name" required maxlength="60" autocomplete="off"></label><button>Save workspace</button><span role="status"></span>';
  layoutOptions.append(saveForm);
  const quickSave = textNode('button','Save workspace');
  quickSave.id = 'rtQuickSave';
  quickSave.hidden = true;
  workspaceBar.insertBefore(quickSave,addViews);
  quickSave.onclick = () => {
    if (!saveForm.elements.name.value.trim()) {
      picker.open(); layoutOptions.open = true; saveForm.elements.name.focus();
    } else saveForm.requestSubmit();
  };
  const message = saveForm.querySelector('[role="status"]');
  const announcement = textNode('span','');
  announcement.className = 'rt-sr';
  announcement.setAttribute('role','status');
  toolbar.append(announcement);
  let combination = '', suggestedName = '', savedId = null, savedSignature = '', saveFrame, knownLayouts;
  function viewFormats() {
    return Object.fromEntries([...panel.querySelectorAll('.cw-window')].map(node => [node.dataset.window,node.dataset.format || 'app']));
  }
  function signature(layout,formats) {
    const views = layout.windows.map(({id,rect,placement,minimized}) =>
      [id,rect.x,rect.y,rect.width,rect.height,placement,minimized,formats[id] || 'app']);
    views.sort((a,b) => a[0].localeCompare(b[0]));
    return JSON.stringify([layout.mode,views]);
  }
  function syncSave() {
    const layout = manager?.snapshot();
    const current = layout && layout.windows.length >= 2 ? signature(layout,viewFormats()) : '';
    const match = !savedId && current && knownLayouts?.get(current);
    if (match) {
      savedId = match.id;
      savedSignature = current;
      saveForm.elements.name.value = match.name;
      workspaceName.textContent = match.name;
    }
    quickSave.hidden = saveForm.hidden = !current || current === savedSignature;
  }
  function scheduleSaveCheck() {
    if (!saveFrame) saveFrame = requestAnimationFrame(() => { saveFrame = 0; syncSave(); });
  }
  const formatObserver = new MutationObserver(scheduleSaveCheck);
  formatObserver.observe(panel,{subtree:true,attributes:true,attributeFilter:['data-format']});
  const libraryButton = textNode('button','View existing workspaces');
  libraryButton.id = 'rtSavedWorkspaces';
  libraryButton.hidden = true;
  launcher.after(libraryButton);
  const library = document.createElement('dialog');
  library.id = 'rtWorkspaceLibrary';
  library.className = 'cw-picker';
  library.setAttribute('aria-labelledby','rtLibraryTitle');
  library.innerHTML = '<header><h2 id="rtLibraryTitle">Existing workspaces</h2><button type="button" data-dismiss-picker aria-label="Close existing workspaces">×</button></header><div class="rt-cycle"><button type="button" data-step="-1">Previous</button><span aria-live="polite"></span><button type="button" data-step="1">Next</button></div><div class="rt-library"></div><p role="status"></p>';
  document.body.append(library);
  const libraryPicker = CivicWorkspace.bindWorkspacePicker(libraryButton,library,refreshLibrary);
  const createDialog = document.createElement('dialog');
  createDialog.className = 'cw-picker';
  createDialog.id = 'rtCreateWorkspace';
  createDialog.setAttribute('aria-labelledby','rtCreateTitle');
  createDialog.innerHTML = '<header><h2 id="rtCreateTitle">Create new workspace</h2><button type="button" data-dismiss-picker aria-label="Close">×</button></header><form><label>Workspace name<input name="name" required maxlength="60"></label><label>Property<select name="property"></select></label><label>Open alongside property details<select name="companion"><option value="diary">Diary</option><option value="documents">Documents</option><option value="notes">Notes</option></select></label><button>Create workspace</button><p role="status"></p></form><button type="button" data-tools>Workspace views and tools</button>';
  document.body.append(createDialog);
  const createForm = createDialog.querySelector('form');
  const createPicker = CivicWorkspace.bindWorkspacePicker(launcher,createDialog,() => {
    keepCurrent();
    const names = new Set(workspaceItems().map(item => item.name.toLowerCase()));
    let n = 1;
    while (names.has('workspace '+n)) n++;
    createForm.elements.name.value = 'Workspace '+n;
    createForm.elements.property.replaceChildren(...app.records.map(p => new Option(p.address,p.id)));
    if (!manager) loadProperties();
    createForm.elements.property.value = property.value;
    createForm.querySelector('[role=status]').textContent = '';
  });
  createDialog.querySelector('[data-tools]').onclick = () => { createPicker.close(); picker.open(); };
  createForm.onsubmit = e => {
    e.preventDefault();
    const name = createForm.elements.name.value.trim();
    if (!name || workspaceItems().some(item => item.name.toLowerCase() === name.toLowerCase())) {
      createForm.querySelector('[role=status]').textContent = 'Enter a unique workspace name.';
      createForm.elements.name.select(); return;
    }
    const record = createForm.elements.property.value, kind = createForm.elements.companion.value;
    if (!app.records.some(p => p.id === record)) return;
    createPicker.close();
    keepCurrent();
    if (manager) leave(false,true);
    launch(launcher,'current');
    savedId = crypto.randomUUID();
    manager.reset([]);
    property.value = record;
    const detail = task('detail'), other = task(kind);
    manager.tile(detail,other);
    if (panel.clientWidth < 640) {
      manager.arrange(detail,'maximized'); manager.arrange(other,'maximized');
    }
    manager.setFormat(detail,'app');
    saveForm.elements.name.value = name;
    workspaceName.textContent = name;
    saveForm.requestSubmit();
  };
  const prefKey = () => key + '.library.' + app.session.account;
  function preferences() {
    try {
      const value = JSON.parse(localStorage.getItem(prefKey()));
      if (Array.isArray(value?.items)) return value;
    } catch {}
    return {items:[],startup:null};
  }
  function storePreferences(value, status = message) {
    try { localStorage.setItem(prefKey(),JSON.stringify(value)); return true; }
    catch { status.textContent = 'Could not save in this browser. Check that browser storage is available and try again.'; return false; }
  }
  const workingCopies = new Map();
  function workspaceItems() {
    const items = new Map(preferences().items.map(item => [item.id,item]));
    for (const [id,item] of workingCopies) items.set(id,item);
    return [...items.values()];
  }
  function keepCurrent() {
    if (!manager) return;
    const layout = manager.snapshot(), formats = viewFormats();
    if (layout.windows.length < 2) return;
    if (signature(layout,formats) === savedSignature) {
      workingCopies.delete(savedId); return;
    }
    savedId ||= crypto.randomUUID();
    workingCopies.set(savedId,{id:savedId,name:saveForm.elements.name.value || 'Workspace',layout,formats,
      labels:Object.fromEntries(layout.windows.map(w => [w.id,titleFor(w.id)])),baseline:savedSignature});
  }
  function openSaved(item,push=true,cycle=false) {
    if (!cycle) libraryPicker.close();
    if (manager && item.id === savedId) { showView('review'); return; }
    keepCurrent();
    picker.close();
    if (manager) leave(false,true);
    launch(launcher,'saved',push,item);
    if ('baseline' in item) { savedSignature = item.baseline; syncSave(); }
    if (cycle) refreshLibrary();
  }
  const cycleControls = library.querySelector('.rt-cycle');
  cycleControls.onclick = event => {
    const step = event.target.closest('[data-step]');
    if (!step) return;
    const items = workspaceItems(), index = items.findIndex(item => item.id === savedId);
    if (items.length < 2) return;
    const direction = Number(step.dataset.step);
    const next = index < 0 ? (direction > 0 ? 0 : items.length-1) : (index+direction+items.length)%items.length;
    openSaved(items[next],false,true);
  };
  function refreshLibrary() {
    keepCurrent();
    library.dataset.account = app.session.account;
    const list = library.querySelector('.rt-library'), prefs = preferences();
    const status = library.querySelector('[role="status"]');
    list.replaceChildren(); status.textContent = '';
    const items = workspaceItems();
    cycleControls.hidden = items.length < 2;
    const current = manager && items.find(item => item.id === savedId);
    cycleControls.querySelector('span').textContent = current ? current.name : 'Choose a workspace';
    if (!items.length) {
      const create = textNode('button','Create new workspace');
      create.onclick = () => { libraryPicker.close(); createPicker.open(); };
      list.append(textNode('p','No workspaces yet.'),create);
    }
    for (const item of items) {
      const row = document.createElement('div');
      const open = textNode('button',item.name);
      if (current && current.id === item.id) open.setAttribute('aria-current','true');
      open.onclick = () => openSaved(item);
      const start = textNode('button','Open on startup');
      start.setAttribute('aria-label','Open '+item.name+' on startup');
      start.setAttribute('aria-pressed',String(prefs.startup === item.id));
      start.onclick = () => {
        const p = preferences(); p.startup = p.startup === item.id ? null : item.id;
        if (storePreferences(p,status)) {
          for (const button of list.querySelectorAll('[aria-pressed]')) button.setAttribute('aria-pressed',String(button === start && p.startup === item.id));
        }
      };
      row.append(open);
      if (prefs.items.some(saved => saved.id === item.id)) row.append(start);
      list.append(row);
    }
  }
  saveForm.onsubmit = e => {
    e.preventDefault();
    const name = saveForm.elements.name.value.trim(), prefs = preferences();
    if (!manager || !name) {message.textContent='Enter a workspace name.'; return;}
    const existing = prefs.items.find(item => item.name.toLowerCase() === name.toLowerCase());
    if (existing && existing.id !== savedId) {
      picker.open(); layoutOptions.open = true;
      message.textContent='That name is already saved. Enter a different workspace name.';
      saveForm.elements.name.focus(); saveForm.elements.name.select(); return;
    }
    const layout = manager.snapshot(), formats = viewFormats(), labels = {};
    for (const w of layout.windows) {
      labels[w.id] = titleFor(w.id);
    }
    const draftId = prefs.items.some(item => item.id === savedId) ? null : savedId;
    const item = {id:existing?.id || draftId || crypto.randomUUID(),name,layout,formats,labels};
    if (existing) Object.assign(existing,item);
    else prefs.items.push(item);
    if (storePreferences(prefs)) {
      workingCopies.delete(item.id);
      workspaceName.textContent = name;
      savedId = item.id;
      savedSignature = signature(layout,formats);
      const url = new URL(location.href);
      url.searchParams.set('saved',item.id);
      history.replaceState(history.state,'',url);
      libraryButton.hidden = false;
      announcement.textContent = 'Saved '+name+' in this browser.';
      if (sheet.open) picker.close();
      workspaceTrigger().focus({preventScroll:true});
      syncSave();
    } else {
      const failure = message.textContent;
      picker.open(); layoutOptions.open = true; message.textContent = failure;
    }
  };
  let checkStartup = !query.size && ['','#home'].includes(location.hash);
  const dragSelector = ['#nav a[href^="#"]','#nav [data-section-anchor]','#robertiWorkspacePicker [data-open]',
    ...creationActions.map(a => '[data-action="'+a+'"]')].join(',');
  const surface = panel.querySelector('.rt-surface');
  const dragTitle = target => target.getAttribute('aria-label') || target.textContent.trim();
  const dropTarget = () => manager && panel.dataset.view === 'review' ? surface : (panel.hidden ? main : panel);
  const canDrop = ({x,y}) => {
    const bounds = dropTarget().getBoundingClientRect();
    return x >= Math.max(0,bounds.left) && x <= Math.min(innerWidth,bounds.right) &&
      y >= Math.max(0,bounds.top) && y <= Math.min(innerHeight,bounds.bottom);
  };
  function bindWorkspaceDrag(doc,frame=null) {
    let gesture, suppress = false;
    const position = e => {
      const bounds = frame?.getBoundingClientRect();
      return {x:e.clientX+(bounds?.left || 0),y:e.clientY+(bounds?.top || 0)};
    };
    const win = doc.defaultView;
    function clear() {
      if (!gesture) return;
      const {target,id,timer,preview} = gesture;
      gesture = null;
      clearTimeout(timer);
      preview?.remove();
      target.classList.remove('rt-grabbed');
      doc.documentElement.classList.remove('rt-dragging');
      if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
    }
    function movePreview(point) {
      const {preview,width,height} = gesture;
      const x = Math.max(4,Math.min(innerWidth - width - 4,point.x - 28));
      const y = Math.max(4,Math.min(innerHeight - height - 4,point.y - 19));
      preview.style.translate = `${x}px ${y}px`;
      const ready = canDrop(point);
      if (preview.dataset.ready !== String(ready)) {
        preview.dataset.ready = String(ready);
        preview.lastElementChild.textContent = ready ? 'Release to open' : 'Drag onto the page';
      }
      return {x,y};
    }
    function lift() {
      const {target,id,x,y} = gesture;
      if (!target.isConnected) { clear(); return; }
      target.setPointerCapture(id);
      target.classList.add('rt-grabbed');
      doc.documentElement.classList.add('rt-dragging');
      const preview = document.createElement('div');
      preview.className = 'rt-drag-window';
      preview.popover = 'manual';
      preview.setAttribute('aria-hidden','true');
      preview.append(textNode('strong',dragTitle(target)),textNode('small','Drag onto the page'));
      document.body.append(preview);
      preview.showPopover();
      gesture.preview = preview;
      gesture.width = preview.offsetWidth;
      gesture.height = preview.offsetHeight;
      const at = movePreview({x,y}), source = gesture.source;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches &&
          document.getElementById('motionPreset')?.value !== 'none') {
        const dx = source.left + source.width / 2 - at.x - gesture.width / 2;
        const dy = source.top + source.height / 2 - at.y - gesture.height / 2;
        preview.animate([
          {transform:`translate(${dx}px,${dy}px) scale(.85)`,opacity:.65},
          {transform:'none',opacity:1}
        ],{duration:160,easing:'cubic-bezier(.21,.8,.24,1)'});
      }
    }
    function openTarget(target,origin,drop) {
      const {action:command,sectionAnchor:section,open:kind} = target.dataset;
      const id = kind ? task(kind) : command ? 'compose:'+command+'|'+(target.dataset.entity || '')+'|'+(target.dataset.id || '') :
        canonicalTask('route:'+(target.hash || doc.location.hash)+(section ? '|'+section : ''));
      if (section) routeSections.set(id,section);
      if (kind) picker.close();
      else target.closest('dialog')?.close();
      if (!manager) launch(launcher,'current');
      if (!manager) return;
      if (id.startsWith('route:') || command) { navViews.set(id,dragTitle(target)); registerRoute(id); }
      showView('review',false);
      if (currentMode !== 'workspace') placement.changeMode('workspace');
      const bounds = surface.getBoundingClientRect();
      const where = bounds.width < 640 ? 'maximized' : 'floating';
      manager.open(id,origin,{placement:where,format:'app',
        position:drop && {x:drop.x - bounds.left - 28,y:drop.y - bounds.top - 19}});
    }
    doc.addEventListener('pointerdown',e => {
      if (!e.isPrimary) return;
      clear(); suppress=false;
      const target=e.target.closest(dragSelector);
      if (!target || target.disabled || e.button!==0 || launcher.disabled) return;
      const bounds = target.getBoundingClientRect();
      const point = position(e);
      gesture={target,id:e.pointerId,...point,source:{left:bounds.left + point.x - e.clientX,
        top:bounds.top + point.y - e.clientY,width:bounds.width,height:bounds.height}};
      gesture.timer=setTimeout(lift,280);
    },true);
    doc.addEventListener('touchmove',e => { if (gesture?.preview && e.cancelable) e.preventDefault(); },{passive:false,capture:true});
    doc.addEventListener('contextmenu',e => { if (gesture?.preview) e.preventDefault(); },true);
    doc.addEventListener('pointermove',e => {
      if (gesture?.id!==e.pointerId) return;
      const point=position(e);
      if (!gesture.moved && Math.hypot(point.x-gesture.x,point.y-gesture.y)<8) return;
      if (!gesture.preview) {
        if (e.pointerType === 'touch') { clear(); return; }
        clearTimeout(gesture.timer);
        lift();
      }
      if (!gesture?.preview) return;
      gesture.moved=true;
      movePreview(point);
      e.preventDefault();
    },{capture:true,passive:false});
    doc.addEventListener('pointerup',e => {
      if (gesture?.id!==e.pointerId) return;
      const {target,moved,preview}=gesture, point=position(e);
      const origin = preview?.getBoundingClientRect();
      clear();
      if (!moved) return;
      suppress=true;
      if (canDrop(point)) openTarget(target,origin,point);
    },true);
    doc.addEventListener('click',e => {
      if (suppress && e.detail) {suppress=false;e.preventDefault();e.stopImmediatePropagation();}
    },true);
    for (const event of ['pointercancel','lostpointercapture']) doc.addEventListener(event,e => {
      if (gesture?.id === e.pointerId) clear();
    },true);
    win.addEventListener('blur',clear);
    win.addEventListener('pagehide',clear);
    doc.addEventListener('dragstart',e => {if (gesture) e.preventDefault();},true);
    doc.addEventListener('keydown',e => {
      if (e.key==='Escape' && gesture) {suppress=!!gesture.preview;clear();e.preventDefault();e.stopImmediatePropagation();return;}
      const target=e.target.closest(dragSelector);
      if (target && !target.disabled && !launcher.disabled && e.altKey && e.key==='Enter' && !e.repeat) {
        e.preventDefault();
        const bounds = target.getBoundingClientRect();
        const {x,y} = position({clientX:bounds.left,clientY:bounds.top});
        openTarget(target,{left:x,top:y,width:bounds.width,height:bounds.height});
      }
    },true);
  }
  window.RobertiBindWorkspaceDrag = bindWorkspaceDrag;
  bindWorkspaceDrag(document);
  function showSavedWorkspaceExample() {
    const id = property.value;
    manager.reset([]); property.value=id;
    manager.tile(task('detail'),task('diary'));
    manager.setFormat(task('detail'),'app');
    showView('review',false);
  }
  let immediate = new URLSearchParams(location.search).get('workspace') === '1';
  let libraryAccount;
  let workingAccount;
  window.addEventListener('storage',event => {
    if (!app.session || (event.key !== null && event.key !== prefKey())) return;
    libraryAccount = undefined;
    available();
    if (library.open) refreshLibrary();
  });
  let initialExample = !immediate && ['playground'].includes(query.get('view')) && query.get('view');
  function available() {
    launcher.disabled = !app.session || !app.records.length;
    launcher.hidden = launcher.disabled;
    const account = launcher.disabled ? null : app.session.account;
    if (workingAccount !== account) {
      workingCopies.clear();
      workingAccount = account;
      if (createDialog.open) createPicker.close();
    }
    if (account !== libraryAccount) {
      libraryAccount = account;
      libraryButton.hidden = !account;
    }
    if (library.open && (libraryButton.hidden || library.dataset.account !== app.session.account)) libraryPicker.close();
    const entry = main.querySelector('[data-review-task]');
    if (entry) entry.disabled = launcher.disabled;
    if (owner && owner !== app.session) {
      try { for (const id of Object.keys(sessionStorage)) if (id.startsWith('roberti.review.draft.')) sessionStorage.removeItem(id); } catch {}
      drafts.clear(); workingCopies.clear(); leave(false);
    }
    if (checkStartup && !launcher.disabled) {
      checkStartup = false;
      const prefs = preferences();
      const favorite = prefs.items.find(item => item.id === prefs.startup);
      if (favorite) openSaved(favorite,false);
    }
    if (initialExample && !launcher.disabled) {
      const view = initialExample;
      initialExample = null;
      history.replaceState({...history.state,reviewView:view},'');
      loadProperties();
      openExample(view,false);
    }
    if (immediate && !launcher.disabled) {
      immediate = false;
      const scene = query.get('scene');
      const saved = preferences().items.find(i=>i.id===query.get('saved'));
      launch(entry || launcher,saved ? 'saved' : scene === 'diary' ? 'diary' : 'documents',false,saved);
      if (scene === 'workspaces') showSavedWorkspaceExample();
      if (scene === 'picker') picker.open();
      if (scene === 'app') { manager.tile(...defaults()); manager.setFormat(task('documents'),'app'); }
      if (scene === 'floating') placeView(task('notes'),'floating',mockupButton);
      if (scene === 'standard' || scene === 'browser' || scene === 'phone') {
        manager.reset([]); manager.setMode('standard'); manager.open(task(scene === 'browser' ? 'notes' : 'documents'));
      }
    }
  }
  const observer = new MutationObserver(available);
  observer.observe(document.getElementById('main'), {childList:true,subtree:true});
  available();
  window.addEventListener('pagehide', e => {
    if (!e.persisted) { observer.disconnect(); toolbarObserver.disconnect(); formatObserver.disconnect(); cancelAnimationFrame(saveFrame); picker.dispose(); createPicker.dispose(); libraryPicker.dispose(); manager?.dispose(); motion?.dispose(); }
  });
})();

