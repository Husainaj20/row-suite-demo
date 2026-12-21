/* Roberti supplies session, accepted route, and keyed reconciler additions. */
(() => {
  if (!window.CivicMotion) return;
  const root = document.getElementById('app');
  const settings = document.getElementById('settings');
  const dialog = document.getElementById('dialog');
  const select = document.getElementById('motionPreset');
  if (!root || !settings || !dialog || !select) return;
  const motion = CivicMotion.createMotionAdapter({features: {layout: false}});
  const names = {none: 'Off', subtle: 'Subtle', 'macos-balanced': 'Balanced', expressive: 'Expressive'};
  for (const preset of CivicMotion.settingsSchema.preset.values) {
    if (names[preset]) select.add(new Option(names[preset], preset));
  }
  let account, currentRoute, routePresentation;
  const storageKey = () => 'roberti.motion.v1.' + encodeURIComponent(account || '');
  function setPreset(value) {
    const preset = Object.hasOwn(names, value) ? value : 'macos-balanced';
    motion.setPreferences({preset});
    select.value = preset;
  }
  select.onchange = () => {
    setPreset(select.value);
    try { localStorage.setItem(storageKey(), select.value); } catch { /* Current tab still applies it. */ }
  };
  select.parentElement.hidden = false;
  const bindings = {root, feedbackTarget: e => e.target.closest?.('button[data-action], #refresh, #theme')};
  motion.mount(bindings);

  const onSettings = () => {
    const panel = settings.querySelector('.settings-panel');
    if (settings.open) motion.component(panel);
    else motion.cancel(panel);
  };
  settings.addEventListener('toggle', onSettings);
  const dialogObserver = new MutationObserver(() => {
    if (dialog.open) motion.overlay(dialog);
    else motion.cancel(dialog);
  });
  dialogObserver.observe(dialog, {attributes: true, attributeFilter: ['open']});

  window.RobertiMotion = {
    paint(owner, route, main, inserted, identify) {
      const changedAccount = account !== owner?.account;
      if (changedAccount) {
        account = owner?.account;
        let value;
        try { value = localStorage.getItem(storageKey()); } catch { /* Default preset. */ }
        setPreset(value);
      }
      if (changedAccount || currentRoute !== route) {
        const previousRoute = changedAccount ? undefined : currentRoute;
        currentRoute = route;
        const scope = {};
        const surfaces = owner && main ? routePresentation?.({previousRoute, route, main}) : undefined;
        motion.scope(scope);
        motion.route(scope, owner && !surfaces ? main : null);
        surfaces?.forEach(element => motion.component(element));
      }
      motion.records(inserted, identify);
    },
    setRoutePresentation(presentation) { routePresentation = presentation; },
    reveal: element => motion.component(element),
    cancelReveal: element => motion.cancel(element),
    scroll: (element, block) => motion.scroll(element, block)
  };
  function dispose(event) {
    if (event.persisted) return;
    settings.removeEventListener('toggle', onSettings);
    dialogObserver.disconnect();
    select.onchange = null;
    motion.unmount();
    delete window.RobertiMotion;
  }
  window.addEventListener('pagehide', dispose);
})();
