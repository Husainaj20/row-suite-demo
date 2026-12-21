/* Roberti adapter for the server-owned settings registry. */
const RobertiSettings = (() => {
  const labels = {
    personal: 'Personal override',
    workspace: 'Workspace override',
    'workspace-default': 'Inherited from workspace',
    application: 'Application default',
    organization: 'Locked by organization policy',
  };
  let owner, snapshot, pending, reason, status = '', sectionId, previousWorkspace = '#home';
  let changes = Object.create(null);
  let search = '';
  let saving = false;

  const active = () => Boolean(app.session && app.session === owner);
  const supported = () => Boolean(app.session?.adaptiveSettings || sampleMode());
  const section = () => snapshot?.sections.find(item => item.id === sectionId);
  const dirty = () => Object.keys(changes).length > 0;
  const busy = () => Boolean(pending || saving);
  const rows = () => snapshot?.sections.find(item => item.id === 'parcel-browsing')?.settings || [];

  function sampleMode() {
    return window.ROBERTI_NEXT_FIXTURE && document.querySelector('meta[name="roberti-adaptive-settings"][content="sample"]');
  }

  function storedTheme() {
    try { return localStorage.getItem('roberti-workspace-theme'); }
    catch { return null; }
  }

  function usePreferences() {
    const appearance = snapshot.sections.find(item => item.id === 'appearance')?.settings[0];
    if (!appearance) return;
    const theme = appearance.override ? appearance.value : storedTheme() || appearance.value;
    applyTheme(theme);
  }

  // Workspace panels use the outer app's effective preference, including server overrides.
  const hostTheme = (() => {
    if (window.parent === window || !new URLSearchParams(location.search).has('pane')) return null;
    try { return parent.document.documentElement; }
    catch { return null; }
  })();

  function applyTheme(theme) {
    theme = hostTheme?.dataset.theme ?? theme;
    document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
    document.getElementById('theme').textContent = theme === 'dark' ? 'Light' : 'Dark';
  }

  function initializeTheme() {
    applyTheme(storedTheme());
    if (!hostTheme) return;
    const observer = new MutationObserver(() => applyTheme());
    observer.observe(hostTheme, {attributes: true, attributeFilter: ['data-theme']});
    window.addEventListener('pagehide', event => {
      if (!event.persisted) observer.disconnect();
    });
  }

  async function request(method, body) {
    const csrf = snapshot?.csrf || owner?.csrf;
    const response = await fetch(sampleMode() ? '/api/preview/settings' : '/api/settings', {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { ...(csrf ? {'X-CSRF-Token': csrf} : {}), ...(body ? {'Content-Type': 'application/json'} : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Settings are temporarily unavailable.');
    return data;
  }

  function redraw() {
    if (currentPage === 'settings') render();
  }

  function clearDraft() {
    changes = Object.create(null);
    status = '';
  }

  function load() {
    if (!active() || !supported() || pending) return;
    const session = owner;
    reason = '';
    pending = request('GET').then(data => {
      if (app.session !== session) return;
      snapshot = data;
      usePreferences();
      const listView = parcelListViews.get('parcels');
      if (listView && !listView.customized) parcelListViews.delete('parcels');
      if (currentPage === 'parcels') {
        render();
        if (location.hash === '#parcels') loadRoute();
      }
    }).catch(error => {
      if (app.session === session) {
        reason = error.message;
        if (snapshot) status = reason;
      }
    }).finally(() => {
      if (app.session === session) {
        pending = null;
        redraw();
      }
    });
    redraw();
  }

  function start(session) {
    if (owner?.account !== session?.account) applyTheme(storedTheme());
    owner = session;
    snapshot = pending = reason = null;
    saving = false;
    sectionId = null;
    previousWorkspace = '#home';
    search = '';
    clearDraft();
    load();
  }

  function routeChanged(oldURL) {
    const oldHash = oldURL ? new URL(oldURL).hash : '';
    if (currentPage === 'settings' && (saving || dirty() && !confirm('Discard your unsaved settings changes?'))) {
      history.replaceState(history.state, '', oldHash || '#settings/parcel-browsing');
      return false;
    }
    if (currentPage === 'settings') {
      clearDraft();
      search = '';
    } else if (location.hash.startsWith('#settings')) {
      previousWorkspace = oldHash || '#home';
      load();
    }
    return true;
  }

  function preference(key, fallback) {
    return active() ? rows().find(row => row.key === 'parcels.browsing.' + key)?.value ?? fallback : fallback;
  }

  function sourceLabel(row, value, changed) {
    if (changed) {
      if (value === null) return labels[row.inheritedSource];
      return section().scope === 'workspace' ? 'Workspace override' : 'Personal override';
    }
    if (row.source === 'workspace' && section().scope === 'personal') return 'Inherited from workspace';
    return labels[row.source];
  }

  function control(row, value, key) {
    const display = row.choices.find(choice => choice.value === value)?.label ?? value;
    if (!row.editable) return '<span class="adaptive-value-locked" id="' + key + '">' + esc(display) + '</span>';
    if (row.control === 'select') {
      return '<select id="' + key + '" name="' + esc(row.key) + '" aria-labelledby="' + key + '-label" aria-describedby="' + key + '-source" ' +
        (busy() ? 'disabled' : '') + '>' + row.choices.map((choice, index) =>
          '<option value="' + index + '"' + (choice.value === value ? ' selected' : '') + '>' + esc(choice.label) + '</option>'
        ).join('') + '</select>';
    }
    return '<div class="adaptive-segments" role="radiogroup" aria-labelledby="' + key + '-label" aria-describedby="' + key + '-source">' +
      row.choices.map((choice, index) => '<label><input type="radio" name="' + esc(row.key) + '" value="' + index + '" ' +
        (choice.value === value ? 'checked ' : '') + (busy() ? 'disabled ' : '') + '><span>' + esc(choice.label) + '</span></label>').join('') + '</div>';
  }

  function rowMarkup(row, index) {
    const key = 'adaptive-field-' + index;
    const changed = Object.hasOwn(changes, row.key);
    const legacyAppearance = sectionId === 'appearance' && !row.override && !changed && storedTheme();
    const value = changed ? changes[row.key] ?? row.inherited : legacyAppearance || row.value;
    const source = legacyAppearance ? 'Saved in this browser' : sourceLabel(row, changes[row.key], changed);
    const description = row.source === 'organization' ? 'Your organization sets the order for this workspace.' : row.description;
    return '<div class="adaptive-row"><div><h3 id="' + key + '-label">' + esc(row.label) +
      '</h3><p>' + esc(description) + '</p></div><div class="adaptive-control">' +
      control(row, value, key) + '<p class="adaptive-source" id="' + key + '-source">' +
      (row.source === 'organization' ? icon('lock-key') : '') + esc(source) + '</p></div></div>';
  }

  function sidebar() {
    const groups = [
      ['personal', 'Personal'],
      ['workspace', 'Workspace'],
    ];
    const nav = document.getElementById('nav');
    const html = '<div class="adaptive-nav"><a class="adaptive-back" href="' + esc(previousWorkspace) + '">' + icon('arrow-left') +
      ' Back to workspace</a><label class="adaptive-search">' + icon('magnifying-glass') +
      '<input id="adaptiveSearch" type="search" aria-label="Search settings" placeholder="Search settings" value="' + esc(search) + '"></label>' +
      groups.map(([scope, label]) => {
        const items = snapshot?.sections.filter(item => item.scope === scope) || [];
        if (!items.length) return '';
        return '<div class="adaptive-nav-group"><h2>' + esc(label) + '</h2>' + items.map(item =>
          '<a href="#settings/' + esc(item.id) + '" data-settings-section="' + esc(item.id) + '"' +
          (item.id === sectionId ? ' aria-current="page"' : '') + '>' + icon(item.icon) + esc(item.label) + '</a>'
        ).join('') + '</div>';
      }).join('') + '<p id="adaptiveNoMatches" role="status" hidden>No settings match your search.</p></div>';
    if (nav.dataset.settingsMarkup !== html || !nav.querySelector('.adaptive-nav')) {
      nav.innerHTML = html;
      nav.dataset.settingsMarkup = html;
    }
    nav.setAttribute('aria-label', 'Settings navigation');
    filterNavigation();
  }

  function filterNavigation() {
    const query = search.trim().toLocaleLowerCase();
    let visible = 0;
    document.querySelectorAll('[data-settings-section]').forEach(link => {
      const item = snapshot?.sections.find(item => item.id === link.dataset.settingsSection);
      const terms = [item.label, item.scope, item.description, ...item.settings.flatMap(row => [row.label, row.description])];
      link.hidden = !query.split(/\s+/).every(word => terms.join(' ').toLocaleLowerCase().includes(word));
      if (!link.hidden) visible += 1;
    });
    document.querySelectorAll('.adaptive-nav-group').forEach(group => {
      group.hidden = !group.querySelector('a:not([hidden])');
    });
    const message = document.getElementById('adaptiveNoMatches');
    if (message) message.hidden = !query || visible > 0 || !snapshot;
  }

  function paint(route) {
    sectionId = route || 'parcel-browsing';
    sidebar();
    document.title = 'Roberti · Settings';
    const current = section();
    const heading = '<div class="adaptive-settings"><h1>Settings</h1>';
    if (!current) {
      let content = '<p role="status">Loading settings…</p>';
      if (!supported()) content = '<p role="status">Adaptive settings are unavailable in this workspace.</p>';
      else if (reason) content = '<p role="alert">' + esc(reason) + '</p><button type="button" data-settings-action="reload">Retry</button>';
      else if (snapshot) content = '<p role="status">This settings section is unavailable for your account.</p>';
      paintMain(heading + content + '</div>');
      return;
    }
    const scope = current.scope === 'personal' ? 'Personal' : 'Workspace';
    const impact = current.scope === 'personal' ? 'Applies to your account' : 'Applies to this workspace';
    const resetLabel = current.id === 'parcel-browsing' ? 'Reset to workspace defaults' : 'Reset to application defaults';
    paintMain(heading + '<p class="adaptive-breadcrumb">' + scope + ' / ' + esc(current.label) + '</p>' +
      '<section aria-labelledby="adaptiveSection"><div class="adaptive-heading"><h2 id="adaptiveSection">' + esc(current.label) +
      '</h2><span class="adaptive-scope">' + impact + '</span></div><p class="adaptive-description">' + esc(current.description) +
      '</p><form id="adaptiveForm" aria-busy="' + busy() + '"><div class="adaptive-rows">' + current.settings.map(rowMarkup).join('') +
      '</div><div class="adaptive-actions"><span class="adaptive-draft" role="status">' +
      (saving ? 'Saving…' : pending ? 'Checking settings…' : dirty() ? 'Unsaved changes' : status === 'saved' ? 'Settings saved' : '') +
      '</span><button type="button" class="adaptive-reset" data-settings-action="reset" ' +
      (!current.settings.some(row => row.editable && (row.override || Object.hasOwn(changes, row.key))) || busy() ? 'disabled' : '') +
      '>' + resetLabel + '</button><div class="adaptive-save-group"><button type="button" data-settings-action="cancel" ' +
      (!dirty() || busy() ? 'disabled' : '') + '>Cancel</button><button class="primary" type="submit" ' +
      (!dirty() || busy() ? 'disabled' : '') + '>Save changes</button></div></div>' +
      (status && status !== 'saved' ? '<p class="adaptive-error" role="alert">' + esc(status) +
      ' <button type="button" data-settings-action="reload">Reload settings</button></p>' : '') +
      '</form></section></div>');
    // Workspace rendering preserves control nodes. Reflect the model after a cancel or reset.
    document.querySelectorAll('#adaptiveForm input[type=radio]').forEach(input => {
      input.checked = input.hasAttribute('checked');
    });
    document.querySelectorAll('#adaptiveForm select').forEach(select => {
      select.selectedIndex = [...select.options].findIndex(option => option.hasAttribute('selected'));
    });
  }

  function setChange(row, value) {
    if ((value === null && !row.override) || (value === row.value && row.override)) delete changes[row.key];
    else changes[row.key] = value;
    status = '';
  }

  document.addEventListener('input', event => {
    if (event.target.id !== 'adaptiveSearch') return;
    search = event.target.value;
    filterNavigation();
  });

  document.addEventListener('change', event => {
    if (!event.target.closest('#adaptiveForm')) return;
    const name = event.target.name;
    const value = event.target.value;
    const row = section()?.settings.find(item => item.key === name);
    const choice = row?.choices[Number(value)];
    if (!row?.editable || !choice || busy()) return;
    setChange(row, choice.value);
    redraw();
    [...document.querySelectorAll('#adaptiveForm [name]')].find(input => input.name === name &&
      (input.tagName === 'SELECT' || input.value === value))?.focus({preventScroll: true});
  });

  document.addEventListener('click', event => {
    const action = event.target.closest('[data-settings-action]')?.dataset.settingsAction;
    if (!action || busy()) return;
    if (action === 'reload') {
      if (dirty() && !confirm('Discard your draft and reload settings?')) return;
      clearDraft();
      load();
    } else if (action === 'cancel') {
      clearDraft();
      redraw();
    } else if (action === 'reset') {
      for (const row of section().settings.filter(item => item.editable)) setChange(row, null);
      redraw();
    }
  });

  document.addEventListener('submit', async event => {
    if (event.target.id !== 'adaptiveForm') return;
    event.preventDefault();
    if (!dirty() || busy() || !active()) return;
    const current = section();
    if (current.scope === 'workspace' && !confirm('Save these defaults for people who inherit workspace settings?')) return;
    const session = owner;
    const payload = {section: current.id, revisions: snapshot.revisions, changes: {...changes}};
    status = '';
    saving = true;
    redraw();
    try {
      const updated = await request('PATCH', payload);
      if (app.session !== session) return;
      if (current.id === 'appearance') {
        try { localStorage.removeItem('roberti-workspace-theme'); } catch {}
      }
      snapshot = updated;
      usePreferences();
      if (current.id !== 'appearance') parcelListViews.delete('parcels');
      clearDraft();
      status = 'saved';
    } catch (error) {
      if (app.session === session) status = error.message;
    } finally {
      if (app.session === session) {
        saving = false;
        redraw();
      }
    }
  });

  return {start, applyTheme, initializeTheme, paint, supported, preference, routeChanged, canLeave: () => !active() || !(dirty() || saving)};
})();
