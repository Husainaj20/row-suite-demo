/* Shared visual walkthrough for the combined preview and Roberti design gallery. */
(() => {
  const assets = new URL('mockup-images/', document.currentScript.src);
  const steps = [
    ['navigation','Back and Forward','Open All parcels, then open a property. Use Back to return to the list and Forward to reopen that property. On a phone, open the navigation menu to find both buttons.','Open All parcels'],
    ['workspaces','Saved workspaces','Create a named workspace for a property. Open Workspaces and choose View existing workspaces to open one by name or cycle through them with Previous and Next.','Browse workspaces'],
    ['dropdowns','Dropdowns','Choose a view here, or try the city and status filters on All parcels.','Open All parcels'],
    ['scroll-list','List scrolling','Scroll the parcel rows and read their column labels. Open a parcel to see how a detail page keeps its place.','Open All parcels'],
    ['scroll-detail','Detail scrolling','Scroll past the property map or jump to a section from navigation. The address and current section stay visible while you read.','Open property overview'],
    ['workflow','Workflow review','Try a difficult request or a repeated project choice and review the local findings in this mockup.','Open workflow review'],
    ['analyzer','Design review','Compare the generated revisions, select one, then choose Apply to 4289 to implement it in this mockup.','Try design review'],
    ['sketch','Canvas','Choose Shapes, pick a shape, then tap to place it or drag to size it. After drawing or selecting a shape, choose Add note. The note opens beside the mark and is assigned to the signed-in person.','Open Canvas'],
    ['home','Home','On desktop or laptop, choose a parcel on Home to preview it, open the property, add a diary entry or upload a document.','Open Home'],
    ['picker','Add a view','Choose Manage views in an open workspace. Click a view to open it, or drag it onto the page to place it as a window.','Try the picker'],
    ['property','Property','Review files from the current property in its regular Documents tab.','Open property'],
    ['files','Files','Choose Manage views and add Documents to read files alongside the current page.','Review files'],
    ['app','App view','Switch between Text view and App view in the Documents title bar. Close the other pane to continue on the full Documents page.','Try App view'],
    ['diary','Diary','Open the current property’s diary alongside its details.','Review diary'],
    ['floating','Movable window','Drag a view from the picker onto the page. A preview follows you and expands when released. Drag the title bar to reposition the window.','Try a movable window'],
    ['standard','Standard','Choose Standard under Layout and tools. The other open views move to browser windows and the last screen opens as a regular Roberti page.','Try Standard'],
    ['browser','Browser window','A detached view opens directly on its Roberti page with the same property selected.','Open a browser window'],
    ['phone','Phone','Opening a single screen on a phone takes you directly to that property’s page.','Review files']
  ];
  class PropertyReviewMockup extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      const root = this.attachShadow({mode:'open'});
      root.innerHTML = `<style>
        :host{display:block;color:inherit;font:inherit}
        nav,.caption{display:flex;align-items:center;flex-wrap:wrap;gap:7px}
        nav{margin-bottom:12px} button{font:inherit;font-size:14px;color:inherit;background:white;border:1px solid #bfccdb;border-radius:6px;padding:7px 13px;cursor:pointer}
        button[aria-pressed=true]{background:#e6eff9;border-color:#6489af;color:#173d69} button:focus-visible{outline:3px solid #3681d1}
        .caption{justify-content:space-between;margin-bottom:10px}.caption p{margin:0;flex:1 1 210px}
        figure{margin:0;padding:8px;background:#edf2f7;border:1px solid #cbd7e2;border-radius:8px;display:grid;place-items:start center}
        img{display:block;max-width:100%;height:auto}img.phone{width:min(390px,100%)}
      </style><nav aria-label="Mockup screens"></nav><div class="caption"><p aria-live="polite"></p><button type="button"></button></div><figure><img alt=""></figure><slot name="dropdown-example" hidden></slot>`;
      const nav = root.querySelector('nav'), image = root.querySelector('img');
      const tryButton = root.querySelector('.caption button');
      const example = document.createElement('div');
      example.slot = 'dropdown-example';
      example.innerHTML = '<label>Portfolio view <select><option>Assigned parcels</option><option>All parcels</option></select></label>';
      this.append(example);
      let current;
      const show = key => {
        const [id,label,description,action] = steps.find(step => step[0] === key) || steps[0];
        current = id;
        for (const button of nav.children) button.setAttribute('aria-pressed',String(button.dataset.step === id));
        root.querySelector('p').textContent = description;
        tryButton.textContent = action;
        image.alt = 'Roberti ' + label + ' screen. ' + description;
        image.classList.toggle('phone',id === 'phone');
        root.querySelector('slot').hidden = id !== 'dropdowns';
        const hasImage = !['workflow','dropdowns','navigation'].includes(id);
        image.closest('figure').hidden = !hasImage;
        image.closest('figure').style.display = hasImage ? '' : 'none';
        if (hasImage) {
          const scene = id === 'workspaces' ? 'home' : id;
          image.src = new URL(scene + '.png',assets).href;
        }
      };
      for (const [id,label] of steps) {
        const button = document.createElement('button');
        button.type = 'button'; button.textContent = label; button.dataset.step = id;
        button.onclick = () => show(id); nav.append(button);
      }
      tryButton.onclick = () => this.dispatchEvent(new CustomEvent('try-review-step',{bubbles:true,detail:current}));
      show(this.getAttribute('start') || 'app');
    }
  }
  customElements.define('property-review-mockup',PropertyReviewMockup);
})();

/* Shared disclosure and drawer controls for the review. */
const CivicReviewUI = (() => {
  const escape = value => CivicUI.escape(value);
  const fullDate = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', year:'numeric'});
  const shortDate = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric'});

  function navigationGroup(label, content) {
    return `<section class="sidebar-mockup-group"${label ? ` aria-label="${escape(label)}"` : ''}>
      ${label ? `<h2>${escape(label)}</h2>` : ''}${content}</section>`;
  }

  function sectionChoices({label, view, options, selected}) {
    return `<div class="ui-section-index review-section-choices" role="group" aria-label="${escape(label)}"><div>${
      options.map(({value, label, anchor}) => `<button type="button" data-review-section="${escape(view)}"
        value="${escape(value)}" aria-pressed="${value === selected}"${anchor
          ? ` data-section-anchor="${escape(anchor)}" aria-controls="${escape(anchor)}"` : ''}>${escape(label)}</button>`).join('')
    }</div></div>`;
  }

  function recentActivity({events, subject, notice = '', footer = '', complete}) {
    const dateAtNoon = date => new Date(date + 'T12:00:00');
    const first = events[0];
    const latest = first
      ? shortDate.format(dateAtNoon(first.date)) + ' · ' + first.title
      : (complete ? 'No dated updates' : 'Activity is incomplete');
    const count = events.length ? `<span class="rt-activity-count">${events.length}${complete ? '' : ' loaded'}
      ${events.length === 1 ? 'update' : 'updates'}</span>` : '';
    const list = events.length ? `<ol aria-label="${escape(subject)}">${events.map(event =>
      `<li><time datetime="${escape(event.date)}">${fullDate.format(dateAtNoon(event.date))}</time>
        <div><strong>${escape(event.title)}</strong><span class="rt-activity-meta">${escape(event.detail)}</span>
        ${event.action || ''}</div></li>`).join('')}</ol>` : '';
    return `<details id="property-recent-activity" class="rt-recent-activity"><summary>
      <strong>Recent activity</strong><span class="rt-activity-latest">${escape(latest)}</span>${count}
      </summary>${list}${notice || footer ? `<div class="rt-activity-footer">${notice}${footer}</div>` : ''}</details>`;
  }

  return {navigationGroup, sectionChoices, recentActivity};
})();

/* Property and portfolio navigation for the combined sample app. */
(() => {
  if (!window.ROBERTI_NEXT_FIXTURE || window.top !== window) return;
  document.addEventListener('DOMContentLoaded', () => {
    const UI = CivicUI;
    const nav = document.getElementById('nav');
    const rail = nav.closest('.ui-global-rail');
    const motion = window.RobertiMotion;
    const standardNavigation = WorkspaceDesign.navigation;
    const compact = window.matchMedia('(max-width: 1000px)');
    const sections = RobertiSections;
    let lastContent;

    document.body.classList.add('sidebar-mockup');
    const portfolioGroups = [
      ['Portfolio', ['home', 'parcels', 'work', 'reports', 'maintenance']],
      ['Portfolio records', ['sales', 'tenancy', 'diary', 'documents']],
      ['Tools', ['assignments', 'agent-portal', 'admin']],
    ];
    const propertyOrder = ['overview', 'diary', 'documents', 'maintenance', 'sales', 'tenancy', 'related', 'history'];
    const {navigationGroup:group} = CivicReviewUI;
    const workLinks = sections.catalogue.map(([id,label]) => [id,label,id === 'work' ? 'check-circle' : 'users']);
    const portfolioOptions = new Map([...sections.navigation, ...sections.secondary, ...workLinks]
      .map(([id,label,graphic]) => [id,{id,label,graphic}]));
    const propertyOptions = new Map(sections.propertyNavigation.map(([id,label,graphic]) =>
      [id,{id,label,graphic:id === 'history' ? 'clock-counter-clockwise' : graphic}]));
    propertyOptions.set('map', {id:'map', label:'Parcel map', graphic:'map-trifold'});

    function links(ids, options, active, href) {
      return UI.Navigation({items:ids.map(id => {
        const {label, graphic} = options.get(id);
        return {id, label, icon:icon(graphic), href:href(id)};
      }), active});
    }

    function portfolio(page) {
      const href = id => id === 'reports' ? RobertiNative.reportsURL() : '#' + id;
      return portfolioGroups.map(([label,ids]) => group(label,
        links(ids.filter(id=>id!=='agent-portal'||RobertiAgentPortal.canView(app.session)), portfolioOptions, page, href)
      )).join('');
    }

    function propertyPanel(property, view) {
      const title = property?.address || (app.entities.parcels?.complete ? 'Property unavailable' : 'Loading property…');
      const header = `<div class="sidebar-mockup-property">
        <strong>${UI.escape(title)}</strong>
        ${property?`<small>Parcel ${UI.escape(property.parcel)}</small>`:''}
        <button type="button" class="sidebar-mockup-change" data-action="next-change-property">Change property</button>
      </div>`;
      if (!property) return header;
      const renderLinks = ids => links(ids, propertyOptions, view,
        id => '#parcel/' + encodeURIComponent(property.id) + '/' + id);
      const views = view === 'map' ? ['overview','map',...propertyOrder.slice(1)] : propertyOrder;
      return header + group('', renderLinks(views)) +
        (['overview','diary'].includes(view) ? '<div id="propertyViewSections" class="sidebar-mockup-group"></div>' : '');
    }

    WorkspaceDesign.navigation = page => {
      standardNavigation(page);
      if (page === 'settings' || !app.session) {
        delete nav.dataset.sidebarMockup;
        lastContent = undefined;
        return;
      }
      const isProperty = page === 'parcel';
      const property = isProperty ? app.records.find(record => record.id === activeId) : null;
      const content = isProperty ? propertyPanel(property, tab) : portfolio(page);
      nav.dataset.sidebarMockup = isProperty ? 'property' : 'portfolio';
      nav.setAttribute('aria-label', isProperty ? 'Property navigation' : 'Portfolio navigation');
      if (lastContent !== content || !nav.querySelector('#sidebarMockupPanel')) {
        const back = isProperty
          ? '<a class="sidebar-mockup-back" href="#parcels/list">' + icon('arrow-left') + '<span>Back to properties</span></a>'
          : '';
        nav.innerHTML = back + `<div id="sidebarMockupPanel">${content}</div>`;
        lastContent = content;
      }
      const slot = nav.querySelector('#propertyViewSections');
      if (window.RobertiPropertySections) window.RobertiPropertySections.paint(slot, property, tab);
      else if (slot && tab === 'overview' && !slot.hasChildNodes()) slot.innerHTML = PropertyOverview.navigation({collapsible:false});
    };

    // The sidebar owns the surfaces. The adapter starts them after the route commits.
    motion?.setRoutePresentation(({previousRoute, route, main}) => {
      if (previousRoute === undefined || !nav.dataset.sidebarMockup) return;
      if (compact.matches) return [main];
      const [previousPage, previousRecord, previousView = 'overview'] = previousRoute.slice(1).split('/');
      const [page, record, view = 'overview'] = route.slice(1).split('/');
      const inProperty = page === 'parcel';
      const changedScope = inProperty !== (previousPage === 'parcel') || previousPage === 'settings';
      const changedRecord = inProperty && previousRecord !== record;
      const changedLayout = inProperty && (view === 'overview') !== (previousView === 'overview');
      let sidebar;
      if (changedScope || changedRecord || changedLayout) {
        sidebar = nav.querySelector('#sidebarMockupPanel');
      } else if (page !== previousPage || inProperty && view !== previousView) {
        sidebar = nav.querySelector('[aria-current="page"]');
      }
      return sidebar ? [main, sidebar] : [main];
    });

    // Mount after the document listeners have added the canvas and account tools.
    window.addEventListener('DOMContentLoaded', () => mountRobertiHeader(rail, compact), {once:true});
    render();
  }, {once:true});
})();

/* Responsive header, composed from the existing app controls. */
function mountRobertiHeader(rail, compact) {
  const header = document.querySelector('.ui-topbar');
  const motion = window.RobertiMotion;
  const toolbar = header.querySelector('.ui-top-actions');
  const settings = document.getElementById('settings');
  const create = document.getElementById('sampleTaskWorkspace');
  const library = document.getElementById('rtSavedWorkspaces');
  const brand = header.querySelector('.ui-brand');
  const name = brand.lastElementChild;
  document.body.classList.add('header-review');
  name.classList.add('hr-wordmark');
  name.append(header.querySelector('.ui-product-name'));
  brand.setAttribute('aria-label','Roberti Property Ledger home');

  function control(label, graphic, className) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.title = label;
    button.setAttribute('aria-label',label);
    button.innerHTML = '<span aria-hidden="true" class="hr-icon hr-' + graphic + '"></span>';
    return button;
  }

  const workspaces = control('Workspaces','windows','hr-workspaces');
  workspaces.firstElementChild.dataset.dropdownLeading = '';
  workspaces.insertAdjacentHTML('beforeend','<span>Workspaces</span>');
  const choices = document.createElement('div');
  choices.id = 'hrWorkspaceChoices';
  choices.setAttribute('role','group');
  choices.setAttribute('aria-label','Workspace actions');
  toolbar.prepend(workspaces,choices);
  choices.append(create,library);
  CivicUI.Dropdown.bind(workspaces,choices,{align:'end',onToggle(open) {
    if (open) motion?.reveal(choices);
    else motion?.cancelReveal(choices);
  }});
  [create,library].forEach((button,i) => {
    button.insertAdjacentHTML('afterbegin','<i aria-hidden="true" class="hr-icon hr-' + (i ? 'windows' : 'plus') + '"></i>');
    document.getElementById(button.getAttribute('aria-controls')).addEventListener('close', () => {
      if (!document.querySelector('dialog[open]') && !document.activeElement?.closest('#sampleTasks')) workspaces.focus({preventScroll:true});
    });
  });

  const menu = control('Open navigation','hamburger','hr-nav-button');
  rail.id = 'hrNavigation';
  menu.popoverTargetElement = rail;
  header.prepend(menu);
  const drawerHead = document.createElement('div');
  drawerHead.className = 'hr-drawer-head';
  const close = control('Close navigation','close','hr-nav-button');
  close.autofocus = true;
  close.popoverTargetElement = rail;
  close.popoverTargetAction = 'hide';
  drawerHead.textContent = 'Navigation';
  drawerHead.append(close);
  rail.prepend(drawerHead);

  const historyControls = CivicUI.NavigationHistory({
    routeKey(url) {
      if (!url.hash) url.hash = 'home';
      return url.href;
    },
    canLeave() {
      if (app.busy || MaintenanceUI.state.reportBusy) {
        NextView.toast('Wait for the current operation to finish.');
        return false;
      }
      if (!RobertiSettings.canLeave() || !RobertiWorkspaceReports.canLeave() || SectionEditors.hasChanges()) {
        NextView.toast('Save or discard your changes before leaving this screen.');
        return false;
      }
      return true;
    }
  });
  const narrowHeader = matchMedia('(max-width: 680px)');
  function placeHistoryControls() {
    const anchor = narrowHeader.matches && !document.documentElement.classList.contains('sk-editing') ? drawerHead : brand;
    if (anchor.nextElementSibling !== historyControls) anchor.after(historyControls);
  }
  placeHistoryControls();
  narrowHeader.addEventListener('change', placeHistoryControls);
  new MutationObserver(placeHistoryControls).observe(document.documentElement,{attributes:true,attributeFilter:['class']});

  const utilities = document.createElement('div');
  utilities.className = 'hr-utilities';
  const settingsLink = document.getElementById('openAdaptiveSettings');
  settingsLink.innerHTML = icon('gear-six') + '<span>Settings</span>';
  const summary = settings.querySelector('summary');
  summary.setAttribute('aria-label','Account and tools');
  summary.children[1].textContent = 'Account and tools';
  summary.prepend(document.getElementById('accountInitials'));
  summary.firstElementChild.dataset.dropdownLeading = '';
  rail.append(utilities);
  utilities.append(settingsLink,settings);

  const setDrawerMode = () => {
    const railFocused = rail.contains(document.activeElement);
    const toggleFocused = [close,menu].includes(document.activeElement);
    rail.popover = compact.matches ? 'auto' : null;
    if (compact.matches && railFocused) menu.focus({preventScroll:true});
    if (!compact.matches && toggleFocused) {
      (rail.querySelector('a[aria-current="page"]') || settingsLink).focus({preventScroll:true});
    }
  };
  setDrawerMode();
  compact.addEventListener('change',setDrawerMode);
  rail.addEventListener('toggle', event => {
    if (event.target !== rail) return;
    if (event.newState === 'open') {
      motion?.reveal(rail);
    } else {
      motion?.cancelReveal(rail);
      settings.open = false;
    }
  });
  rail.addEventListener('click',event => {
    const destination = event.target.closest('a,button[data-section-anchor],button[data-review-section],button[data-action],button[data-guide],#workflowReviewEntry');
    if (destination && rail.matches(':popover-open')) rail.hidePopover();
  });
  window.addEventListener('hashchange',() => {
    if (choices.matches(':popover-open')) choices.hidePopover();
    if (rail.matches(':popover-open')) rail.hidePopover();
    settings.open = false;
  });
}


/* Agent Portal review. All records and role changes are local to this page. */
(() => {
  if (!window.ROBERTI_NEXT_FIXTURE || window.top !== window ||
      location.pathname !== '/row-suite-demo/examples/roberti/' || location.port !== '4289') return;

  const agents = ['Elena Park', 'Marcus Reed', 'Priya Shah', 'Jordan Lee'];
  const parcels = [
    ['RW-1042', '218 Alder Court', 'Elena Park'],
    ['RW-1058', '410 Juniper Lane', 'Elena Park'],
    ['RW-1071', '92 Cypress Avenue', 'Marcus Reed'],
    ['RW-1094', '615 Laurel Drive', 'Marcus Reed'],
    ['RW-1110', '84 Fern Street', 'Priya Shah'],
    ['RW-1126', '307 Willow Way', ''],
    ['RW-1135', '163 Olive Place', ''],
    ['RW-1152', '780 Maple Court', '']
  ].map(([id, address, owner]) => ({id, address, owner}));
  const selected = new Set();
  let role = 'Supervisor';
  let scope = 'all';
  let destination = '';
  let query = '';
  let reviewing = false;
  let previous = null;
  const allowed = () => role === 'Administrator' || role === 'Supervisor';
  const ownerName = owner => owner || 'Unassigned';
  const active = () => new URLSearchParams(location.search).get('agentPortal') === '1';
  const panel = document.createElement('section');
  panel.id = 'agent-portal-preview';
  panel.setAttribute('aria-labelledby', 'agent-portal-title');
  panel.innerHTML = `
    <style>
      #main.agent-portal-open > :not(#agent-portal-preview) {display:none!important}
      #agent-portal-preview {color:var(--ui-text);font-family:var(--ui-font);padding:clamp(14px,3vw,34px);width:100%;box-sizing:border-box}
      #agent-portal-preview :is(h1,h2,p) {margin:0}
      #agent-portal-preview h1 {font-size:clamp(25px,4vw,36px);line-height:1.15}
      #agent-portal-preview h2 {font-size:18px;line-height:1.3}
      #agent-portal-preview :is(p,label,small) {color:var(--ui-muted)}
      #agent-portal-preview [hidden] {display:none!important}
      .ap-top,.ap-head,.ap-actions,.ap-batch {display:flex;flex-wrap:wrap;align-items:center;gap:10px;justify-content:space-between}
      .ap-top {margin-bottom:20px}
      .ap-top small {display:block;margin-top:5px}
      .ap-role {display:grid;gap:4px}
      .ap-grid {display:grid;grid-template-columns:minmax(215px,1fr) minmax(0,3fr);gap:16px;align-items:start}
      .ap-card {background:var(--ui-surface);border:1px solid var(--ui-line);border-radius:10px;padding:16px;min-width:0}
      .ap-directory {display:grid;gap:4px;margin-top:12px}
      #agent-portal-preview :is(button,select,input:not([type=checkbox])) {
        font:inherit;color:var(--ui-text);background:var(--ui-surface);border:1px solid var(--ui-line);border-radius:6px;
        min-height:38px;padding:6px 10px;max-width:100%
      }
      #agent-portal-preview button {cursor:pointer}
      #agent-portal-preview button:disabled {opacity:.55;cursor:default}
      #agent-portal-preview .ap-directory button {display:flex;justify-content:space-between;gap:10px;text-align:left}
      #agent-portal-preview button[aria-pressed=true] {background:var(--ui-selected);border-color:var(--ui-blue)}
      #agent-portal-preview .ap-primary {background:var(--ui-blue);color:var(--ui-surface);border-color:var(--ui-blue);font-weight:650}
      .ap-batch {margin-top:14px;padding:12px;background:var(--ui-soft);border-radius:7px;justify-content:flex-start}
      .ap-batch label,.ap-head label {display:grid;gap:4px}
      .ap-batch strong {margin-right:auto}
      .ap-scroll {overflow:auto;margin-top:12px}
      #agent-portal-preview table {border-collapse:collapse;width:100%;text-align:left}
      #agent-portal-preview :is(th,td) {padding:10px 8px;border-bottom:1px solid var(--ui-line);vertical-align:middle}
      #agent-portal-preview th {color:var(--ui-muted);font-size:13px}
      #agent-portal-preview td small {display:block}
      .ap-status {margin:12px 0!important;min-height:1.5em}
      .ap-review {margin-top:14px}
      .ap-review .ap-actions {justify-content:flex-end;margin-top:14px}
      @media (max-width:760px) {.ap-grid {grid-template-columns:minmax(0,1fr)}}
    </style>
    <div class="ap-top">
      <div><h1 id="agent-portal-title" tabindex="-1">Agent Portal</h1><small>Mockup · Sample agents and parcels</small></div>
      <label class="ap-role">Preview as
        <select id="ap-role"><option>Administrator</option><option selected>Supervisor</option><option>Agent</option></select>
      </label>
      <button type="button" id="ap-exit">Back to portfolio</button>
    </div>
    <div id="ap-denied" class="ap-card" hidden>
      <h2>Access restricted</h2><p>The Agent Portal is available to administrators and supervisors.</p>
    </div>
    <div id="ap-body">
      <div class="ap-grid">
        <aside class="ap-card" aria-labelledby="ap-directory-title">
          <h2 id="ap-directory-title">Agents</h2>
          <p id="ap-directory-summary"></p>
          <div class="ap-directory"></div>
        </aside>
        <section class="ap-card" aria-labelledby="ap-parcel-title">
          <div class="ap-head"><h2 id="ap-parcel-title">All parcels</h2>
            <label>Find parcels<input type="search" id="ap-query" placeholder="Parcel number or address"></label>
          </div>
          <div class="ap-batch">
            <strong id="ap-count" aria-live="polite">0 selected</strong>
            <button type="button" id="ap-clear">Clear selection</button>
            <label>Assign to<select id="ap-target"><option value="">Choose an agent</option>
              ${agents.map(agent => `<option>${agent}</option>`).join('')}
            </select></label>
            <button type="button" class="ap-primary" id="ap-review-button">Review changes</button>
          </div>
          <p class="ap-status" role="status"></p>
          <div id="ap-list" class="ap-scroll">
            <table aria-labelledby="ap-parcel-title"><thead><tr>
              <th scope="col"><input type="checkbox" id="ap-all" aria-label="Select all visible parcels"></th>
              <th scope="col">Parcel</th><th scope="col">Current agent</th>
            </tr></thead><tbody id="ap-rows"></tbody></table>
          </div>
          <section id="ap-review" class="ap-review" aria-labelledby="ap-review-title" hidden>
            <h2 id="ap-review-title" tabindex="-1">Review assignment changes</h2>
            <p id="ap-review-summary"></p>
            <div class="ap-scroll"><table aria-labelledby="ap-review-title"><thead><tr>
              <th scope="col">Parcel</th><th scope="col">Current agent</th><th scope="col">New agent</th>
            </tr></thead><tbody id="ap-review-rows"></tbody></table></div>
            <div class="ap-actions"><button type="button" id="ap-cancel">Back to selection</button>
              <button type="button" class="ap-primary" id="ap-confirm">Confirm changes</button></div>
          </section>
        </section>
      </div>
      <div class="ap-actions"><button type="button" id="ap-undo" hidden>Undo last batch</button></div>
    </div>`;

  const get = selector => panel.querySelector(selector);
  const message = value => { get('.ap-status').textContent = value; };
  const visible = () => parcels.filter(row => (scope === 'all' || row.owner === scope) &&
    (row.id + ' ' + row.address).toLowerCase().includes(query));
  const changes = () => destination ? parcels.filter(row => selected.has(row.id) && row.owner !== destination) : [];
  const render = () => {
    const rows = visible();
    const pending = changes();
    get('#ap-body').hidden = !allowed();
    get('#ap-denied').hidden = allowed();
    get('#ap-count').textContent = `${selected.size} selected`;
    get('#ap-clear').disabled = !selected.size || reviewing;
    get('#ap-query').disabled = reviewing;
    get('#ap-target').disabled = reviewing;
    get('#ap-review-button').disabled = !pending.length || reviewing;
    get('#ap-undo').hidden = !previous || reviewing;
    get('#ap-list').hidden = reviewing;
    get('#ap-review').hidden = !reviewing;
    get('#ap-parcel-title').textContent = scope === 'all' ? 'All parcels' :
      scope ? `${scope}’s parcels` : 'Unassigned parcels';
    get('#ap-directory-summary').textContent = `${agents.length} agents`;
    get('.ap-directory').innerHTML = [['all', 'All parcels'], ['', 'Unassigned'],
      ...agents.map(agent => [agent, agent])].map(([key, label]) =>
        `<button type="button" data-scope="${key}" aria-pressed="${scope === key}" ${reviewing ? 'disabled' : ''}>
          <span>${label}</span><small>${key === 'all' ? parcels.length : parcels.filter(row => row.owner === key).length}</small>
        </button>`).join('');
    get('#ap-rows').innerHTML = rows.map(row => `<tr>
      <td><input type="checkbox" data-parcel="${row.id}" aria-label="Select ${row.id}" ${selected.has(row.id) ? 'checked' : ''}></td>
      <td><strong>${row.id}</strong><small>${row.address}</small></td><td>${ownerName(row.owner)}</td>
    </tr>`).join('') || '<tr><td colspan="3">No parcels match this view.</td></tr>';
    const all = get('#ap-all');
    const visibleSelected = rows.filter(row => selected.has(row.id)).length;
    all.disabled = !rows.length;
    all.checked = !!rows.length && visibleSelected === rows.length;
    all.indeterminate = visibleSelected > 0 && !all.checked;
    if (reviewing) {
      const unchanged = selected.size - pending.length;
      get('#ap-review-summary').textContent = `${pending.length} parcel${pending.length === 1 ? '' : 's'} moving to ${destination}.` +
        (unchanged ? ` ${unchanged} already assigned to ${destination}.` : '');
      get('#ap-review-rows').innerHTML = pending.map(row =>
        `<tr><td><strong>${row.id}</strong><small>${row.address}</small></td><td>${ownerName(row.owner)}</td><td>${destination}</td></tr>`).join('');
    }
  };

  function refresh() {
    const main = document.getElementById('main');
    const entry = document.getElementById('agent-portal-entry');
    if (entry) {
      entry.style.display = allowed() ? '' : 'none';
      if (active() && allowed()) entry.setAttribute('aria-current', 'page');
      else entry.removeAttribute('aria-current');
    }
    if (!main) return;
    const show = active();
    main.classList.toggle('agent-portal-open', show);
    if (show && panel.parentElement !== main) main.append(panel);
    if (!show && panel.isConnected) panel.remove();
  }

  function setOpen(open) {
    const url = new URL(location.href);
    if (open) url.searchParams.set('agentPortal', '1');
    else url.searchParams.delete('agentPortal');
    history.replaceState(history.state, '', url);
    refresh();
    if (open) get('#agent-portal-title').focus();
  }

  panel.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.id === 'ap-exit') {
      setOpen(false);
      const entry = document.getElementById('agent-portal-entry');
      if (entry && allowed()) entry.focus();
      else document.getElementById('main')?.focus();
      return;
    }
    if (!allowed()) return;
    if (button.hasAttribute('data-scope')) {
      scope = button.dataset.scope;
      render();
      [...get('.ap-directory').children].find(item => item.dataset.scope === scope)?.focus();
      return;
    }
    switch (button.id) {
      case 'ap-clear':
        selected.clear();
        break;
      case 'ap-review-button':
        if (!changes().length) return;
        reviewing = true;
        render();
        get('#ap-review-title').focus();
        return;
      case 'ap-cancel':
        reviewing = false;
        render();
        get('#ap-review-button').focus();
        return;
      case 'ap-confirm': {
        if (!reviewing || !changes().length) return;
        previous = changes().map(row => ({row, owner:row.owner}));
        for (const {row} of previous) row.owner = destination;
        message(`Updated ${previous.length} sample assignment${previous.length === 1 ? '' : 's'}.`);
        selected.clear();
        reviewing = false;
        render();
        get('#ap-undo').focus();
        return;
      }
      case 'ap-undo':
        if (!previous) return;
        for (const {row, owner} of previous) row.owner = owner;
        previous = null;
        message('Last sample batch undone.');
        render();
        get('#ap-query').focus();
        return;
      default:
        return;
    }
    render();
    get('#ap-count').setAttribute('tabindex', '-1');
    get('#ap-count').focus();
  });

  panel.addEventListener('change', ({target}) => {
    if (target.id === 'ap-role') {
      role = target.value;
      selected.clear();
      reviewing = false;
      destination = '';
      get('#ap-target').value = '';
      message('');
    } else if (allowed() && !reviewing) {
      if (target.id === 'ap-target') destination = target.value;
      if (target.id === 'ap-all') {
        for (const row of visible()) target.checked ? selected.add(row.id) : selected.delete(row.id);
      }
      if (target.dataset.parcel) {
        target.checked ? selected.add(target.dataset.parcel) : selected.delete(target.dataset.parcel);
      }
    }
    render();
    refresh();
    if (target.dataset.parcel) get(`[data-parcel="${target.dataset.parcel}"]`)?.focus();
  });

  get('#ap-query').addEventListener('input', ({target}) => {
    query = target.value.trim().toLowerCase();
    render();
  });

  document.addEventListener('DOMContentLoaded', () => {
    document.addEventListener('click', event => {
      const link = event.target.closest('#nav a');
      if (link?.id === 'agent-portal-entry') {
        event.preventDefault();
        if (allowed()) setOpen(true);
      } else if (link && active()) setOpen(false);
    }, true);
    window.addEventListener('hashchange', event => {
      if (active() && new URL(event.oldURL).hash) setOpen(false);
    });
    const observer = new MutationObserver(refresh);
    observer.observe(document.getElementById('app'), {childList:true, subtree:true});
    render();
    refresh();
  }, {once:true});
})();
