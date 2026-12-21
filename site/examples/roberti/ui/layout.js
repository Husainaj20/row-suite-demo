(function(UI){
 'use strict';
 // Follow the browser's entries so toolbar and browser traversal share one cursor.
 UI.NavigationHistory = ({canLeave = () => true, routeKey = url => url.href} = {}) => {
  const group = document.createElement('div');
  group.className = 'ui-history';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Navigation history');
  const navigation = window.navigation;
  const buttons = new Map();
  const scope = location.origin + location.pathname;
  function destination(direction) {
   const entries = navigation.entries();
   const current = routeKey(new URL(location.href));
   for (let index = navigation.currentEntry.index + direction; entries[index]; index += direction) {
    const entry = entries[index];
    if (!entry.url) break;
    const url = new URL(entry.url);
    if (url.origin + url.pathname !== scope) break;
    if (routeKey(url) !== current) return entry;
   }
  }
  // Older WebViews expose only the current entry. Mark entries as they are visited.
  const marker = 'civicHistory';
  const chain = history.state?.[marker]?.chain || Math.random().toString(36).slice(2);
  const storageKey = marker + '.' + scope + '.' + chain;
  let index = 0, last = 0;
  if (!navigation?.currentEntry) {
   try { last = Number(sessionStorage.getItem(storageKey)) || 0; } catch {}
  }
  const mark = () => history.replaceState({...history.state, [marker]: {chain,index}}, '');
  function changed(event) {
   if (!navigation?.currentEntry) {
    const stored = history.state?.[marker];
    if (event?.type === 'civic-history-push' || stored?.chain !== chain || !Number.isInteger(stored.index)) {
     if (event) last = ++index;
     mark();
     try { sessionStorage.setItem(storageKey, String(last)); } catch {}
    } else {
     index = stored.index;
     last = Math.max(last, index);
    }
   }
   for (const [direction, button] of buttons) {
    button.disabled = navigation?.currentEntry ? !destination(direction) : direction < 0 ? index === 0 : index >= last;
   }
  }
  for (const [direction, label, arrow] of [[-1, 'Back', '←'], [1, 'Forward', '→']]) {
   const button = document.createElement('button');
   button.type = 'button';
   button.title = label;
   button.innerHTML = '<span aria-hidden="true">' + arrow + '</span><span>' + label + '</span>';
   button.onclick = () => {
    if (button.disabled || !canLeave()) return;
    if (navigation?.currentEntry) {
     const entry = destination(direction);
     if (entry) navigation.traverseTo(entry.key).finished.catch(() => changed());
    } else history.go(direction);
   };
   buttons.set(direction, button);
   group.append(button);
  }
  if (navigation?.currentEntry) navigation.addEventListener('currententrychange', changed);
  else {
   window.addEventListener('popstate', changed);
   window.addEventListener('hashchange', changed);
   window.addEventListener('civic-history-push', changed);
  }
  changed();
  return group;
 };
 UI.pushHistoryEntry = (url, state = history.state) => {
  history.pushState(state, '', url);
  window.dispatchEvent(new Event('civic-history-push'));
 };
 UI.WorkspaceShell=({brand,title,brandIcon='',banner='',account='',navigationLabel='Main navigation',footer=''})=>`${banner?`<div class="ui-environment">${banner}</div>`:''}<header class="ui-topbar topbar"><a href="#home" class="ui-brand brand">${brandIcon}<span>${UI.escape(brand)}</span></a><span class="ui-product-name">${UI.escape(title)}</span><div class="ui-top-actions">${account}</div></header><div class="ui-workspace-shell"><aside class="ui-global-rail"><nav id="nav" aria-label="${UI.escape(navigationLabel)}"></nav><div class="ui-rail-footer" id="railFooter"></div></aside><main id="main" tabindex="-1"></main></div><footer class="workspace-footer">${footer}</footer><dialog id="dialog" aria-labelledby="dialogTitle"></dialog><div id="toast" role="status" aria-live="polite"></div>`;
 UI.Navigation=({items,active,secondary=[],footer=''})=>{const link=item=>`<a ${UI.attributes({href:item.href,'aria-label':item.label,title:item.label,'aria-current':item.id===active?'page':null,class:item.id===active?'active':null})}>${item.icon||''}<span>${UI.escape(item.label)}</span></a>`;return items.map(link).join('')+(secondary.length?`<div class="ui-navigation-secondary">${secondary.map(link).join('')}</div>`:'')+footer;};
 UI.NavigationContext=({label,title,description='',action=''})=>`<header class="ui-navigation-context"><span>${UI.escape(label)}</span><strong>${UI.escape(title)}</strong>${description?`<small>${UI.escape(description)}</small>`:''}${action}</header>`;
 UI.NavigationGroup=({label,items,active,collapsible=false,open=false})=>{const links=UI.Navigation({items,active});return collapsible?`<details class="ui-navigation-group ui-navigation-group--collapsible ui-menu" ${open?'open':''}><summary>${UI.escape(label)}<span class="ui-nav-disclosure-marker" aria-hidden="true">▾</span></summary><div role="group" aria-label="${UI.escape(label)}">${links}</div></details>`:`<section class="ui-navigation-group" role="group" aria-label="${UI.escape(label)}"><h2>${UI.escape(label)}</h2>${links}</section>`;};
 UI.RecordHeader=({title,subtitle='',badge='',actions='',breadcrumb=''})=>`${breadcrumb?`<div class="ui-breadcrumb">${breadcrumb}</div>`:''}<header class="ui-record-header"><div><div class="ui-record-title"><h1>${UI.escape(title)}</h1>${badge}</div><p>${subtitle}</p></div><div class="ui-actions">${actions}</div></header>`;
 UI.Tabs=({items,active,more=[],actions='',label='Record sections'})=>`<div class="ui-detail-tabs"><nav aria-label="${UI.escape(label)}">${items.map(item=>`<a href="${UI.escape(item.href)}" ${item.id===active?'class="active" aria-current="page"':''}>${UI.escape(item.label)}</a>`).join('')}${more.length?`<details class="ui-menu" data-ui-dropdown><summary class="ui-dropdown-trigger ${more.some(i=>i.id===active)?'active':''}">More</summary><nav class="ui-menu-panel" aria-label="More record sections">${more.map(item=>`<a href="${UI.escape(item.href)}" ${item.id===active?'aria-current="page"':''}>${item.icon||''}${UI.escape(item.label)}</a>`).join('')}</nav></details>`:''}</nav><div class="ui-tab-actions">${actions}</div></div>`;
 UI.SplitPane=({browser='',detail,browserLabel='Record browser',detailLabel='Record details',hideBrowserOnMobile=false})=>`<div class="ui-split-pane${browser?(hideBrowserOnMobile?' ui-split-pane--detail':''):' ui-split-pane--single'}">${browser?`<aside class="ui-record-browser" aria-label="${UI.escape(browserLabel)}">${browser}</aside>`:''}<section class="ui-record-detail" aria-label="${UI.escape(detailLabel)}">${detail}</section></div>`;
 UI.RecordBrowser=({title,search,filters='',summary='',columns=[],rows=[],selectedId,empty='No matching records',footer=''})=>`<h2>${UI.escape(title)}</h2>${search}<div class="ui-browser-filters">${filters}</div><div class="ui-browser-summary">${summary}</div><div class="ui-browser-column-head">${columns.map(label=>`<span>${UI.escape(label)}</span>`).join('')}</div><div class="ui-browser-rows">${rows.map(row=>`<a href="${UI.escape(row.href)}" class="ui-browser-row ${row.id===selectedId?'selected':''}" ${row.id===selectedId?'aria-current="true"':''}><strong>${UI.escape(row.title)}</strong><span>${UI.escape(row.subtitle)}</span>${row.badge||''}</a>`).join('')||UI.DataState({title:empty})}</div>${footer}`;
 UI.FilterBar=({query,searchId='search',placeholder='Search records',filters=[],actions=''})=>`<div class="ui-filter-bar">${UI.Field({type:'search',id:searchId,value:query,attributes:{'aria-label':placeholder,placeholder}})}${filters.map(UI.Select).join('')}<div class="ui-actions">${actions}</div></div>`;
 UI.Pagination=({page,pages,total,pageSize,offset=page*pageSize,label='records',action='page',attributes={}})=>`<div class="ui-pagination"><span>${total?offset+1:0}–${Math.min(offset+pageSize,total)} of ${Number(total).toLocaleString('en-US')} ${UI.escape(label)}</span><div class="ui-actions">${UI.Button({label:'Previous',action,disabled:page===0,attributes:{...attributes,'data-page':page-1}})}<span>Page ${page+1} of ${pages}</span>${UI.Button({label:'Next',action,disabled:page+1>=pages,attributes:{...attributes,'data-page':page+1}})}</div></div>`;
 UI.RecordLinks=({items})=>`<div class="ui-record-links">${items.map(item=>`<a href="${UI.escape(item.href)}">${item.icon||''}<strong>${UI.escape(item.label)}</strong><span>${UI.escape(item.description||'')}</span></a>`).join('')}</div>`;
 UI.ReportWorkbench=({src,title='Reports'})=>`<section class="ui-report-workbench"><iframe src="${UI.escape(src)}" title="${UI.escape(title)}" id="workspaceReports"></iframe></section>`;
 UI.DataList=({records,state,definition})=>{
  const model=UI.ListModel.derive(records,state,definition);
  return {model,render({headers,renderRow,toolbar='',className='',pagination=true,pageAction='page',pageAttributes={}}){return toolbar+UI.Table({headers:headers||definition.columns.map(c=>UI.escape(c.label||c.key)),rows:model.rows.map(renderRow).join(''),className})+(pagination?UI.Pagination({...model,label:model.scopeLabel,action:pageAction,attributes:pageAttributes}):'');},exportRows(scope='filtered'){
   if(scope==='selected'){const keys=new Set(records.map(row=>UI.ListModel.identity(row,definition.identity)));if([...state.selected].some(id=>!keys.has(String(id))))throw Error('Some selected records are no longer available');return records.filter(row=>state.selected.has(UI.ListModel.identity(row,definition.identity)));}
   if(!model.complete)throw Error('A complete collection is required for this export scope');
   if(scope==='all')return [...records];if(scope==='filtered')return [...model.matching];throw Error('Unknown export scope');
  }};
 };
 UI.ReportToolbar=UI.PageHeader;
 UI.SummaryGrid=({items,label='Summary'})=>`<dl class="ui-summary-grid" aria-label="${UI.escape(label)}">${items.map(item=>`<div><dt>${item.icon?`<span class="ui-summary-icon" aria-hidden="true">${item.icon}</span>`: ''}${UI.escape(item.label)}</dt><dd class="ui-summary-value">${UI.escape(item.value??'—')}</dd><dd class="ui-summary-detail">${UI.escape(item.detail||'')}</dd></div>`).join('')}</dl>`;
 UI.SummaryBreakdown=({items,label='Breakdown',empty='No records to summarize'})=>items.length?`<ul class="ui-summary-breakdown" aria-label="${UI.escape(label)}">${items.map(item=>`<li>${item.href?`<a href="${UI.escape(item.href)}">`:'<span>'}<span>${UI.escape(item.label)}</span><strong>${UI.escape(item.value)}</strong>${item.href?'</a>':'</span>'}</li>`).join('')}</ul>`:UI.DataState({title:empty});
 UI.RecordList=({items,label='Records',empty='No records available'})=>items.length?`<ul class="ui-record-list" aria-label="${UI.escape(label)}">${items.map(item=>`<li><a href="${UI.escape(item.href)}"><span><strong>${UI.escape(item.title)}</strong><small>${UI.escape(item.subtitle||'')}</small></span>${item.badge||''}</a></li>`).join('')}</ul>`:UI.DataState({title:empty});
 UI.DashboardSection=({title,description='',action='',body=''})=>`<section class="ui-dashboard-section"><header><div><h2>${UI.escape(title)}</h2>${description?`<p class="ui-muted">${UI.escape(description)}</p>`:''}</div>${action}</header>${body}</section>`;
 // Partition a list before reconciliation so the original controls, rows and focus survive updates.
 UI.prepareScrollList = (page, resultSelector) => {
  if (!page) return;
  const firstResult = page.querySelector(resultSelector);
  if (!firstResult || firstResult.parentElement !== page) return;
  const controls = document.createElement('div');
  controls.className = 'ui-scroll-controls';
  while (page.firstChild !== firstResult) controls.append(page.firstChild);
  const results = document.createElement('div');
  results.className = 'ui-scroll-results';
  results.tabIndex = 0;
  results.setAttribute('role', 'region');
  results.setAttribute('aria-label', (controls.querySelector('h1,h2')?.textContent || 'List') + ' results');
  while (page.firstChild) results.append(page.firstChild);
  page.append(controls, results);
 };
})(globalThis.CivicUI);
