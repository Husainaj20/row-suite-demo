/* @civic-tools/motion-adapter 1.0.0 */
(() => {
  const core = {exports: {}};
  (function(module) {
'use strict';

const featureNames = Object.freeze(['scrolling', 'navigation', 'components', 'progressiveLists', 'overlays', 'layout', 'feedback']);
const presetValues = {
  none: [0, 0, 0, 0],
  subtle: [100, 100, 2, .008],
  'macos-balanced': [180, 160, 4, .016],
  expressive: [240, 200, 8, .025],
  custom: [180, 160, 4, .016]
};
const presets = Object.freeze(Object.fromEntries(Object.entries(presetValues).map(([name, [duration, listDuration, distance, compression]]) =>
  [name, Object.freeze({duration, listDuration, distance, compression})])));
const settingsSchema = Object.freeze({
  enabled: {type: 'boolean', default: true},
  preset: {type: 'enum', values: Object.keys(presets), default: 'macos-balanced'},
  features: {type: 'flags', values: featureNames}
});

function bounded(value, fallback, max) {
  return Number.isFinite(value) ? Math.max(0, Math.min(value, max)) : fallback;
}

function resolveOptions(application = {}, user = {}, reduced = false) {
  const preset = [user.preset, application.preset, 'macos-balanced'].find(name => Object.hasOwn(presets, name));
  const defaults = presets[preset];
  const custom = {...application.tokens, ...user.tokens};
  const tokens = {};
  for (const [key, max] of Object.entries({duration: 400, listDuration: 320, distance: 16, compression: .05})) {
    tokens[key] = bounded(custom[key], defaults[key], max);
  }
  const features = {}, durations = {};
  for (const name of featureNames) {
    const app = application.features?.[name], override = user.features?.[name];
    const flag = entry => typeof entry === 'boolean' ? entry : entry?.enabled;
    features[name] = (flag(override) ?? flag(app)) !== false;
    durations[name] = bounded(override?.duration ?? app?.duration,
      name === 'progressiveLists' ? tokens.listDuration : tokens.duration, 400);
  }
  return {preset, tokens, features, enabled: !reduced && preset !== 'none' && (user.enabled ?? application.enabled ?? true),
    concurrent: Math.floor(bounded(application.performance?.maxConcurrent, 16, 40)),
    listLimit: Math.floor(bounded(application.performance?.maxListAnimations, 12, 24)),
    durations, adaptive: application.performance?.adaptiveMotion !== false};
}

// Unit-step response of a critically damped spring, normalized at the final sample.
function springProgress(t) {
  const step = x => 1 - (1 + 7 * x) * Math.exp(-7 * x);
  return step(Math.max(0, Math.min(t, 1))) / step(1);
}

// Platform supplies a cancellable animation handle and completion notifications.
function createScheduler() {
  const active = new Map();
  function cancel(target) {
    const handle = active.get(target);
    if (!handle) return;
    active.delete(target);
    try { handle.cancel(); } catch { /* A detached renderer may already be disposed. */ }
  }
  function play(target, limit, start) {
    cancel(target);
    if (active.size >= limit) return false;
    try {
      const handle = start();
      if (!handle) return false;
      active.set(target, handle);
      const release = () => { if (active.get(target) === handle) active.delete(target); };
      handle.finished.then(release, release);
      return true;
    } catch {
      cancel(target);
      return false;
    }
  }
  return {play, cancel, clear() { for (const key of active.keys()) cancel(key); }, get size() { return active.size; }};
}

module.exports = {featureNames, presets, settingsSchema, resolveOptions, springProgress, createScheduler};

  })(core);
  const dom = {exports: {}};
  (function(module, require) {
'use strict';
const {resolveOptions, createScheduler, springProgress, settingsSchema, presets} = require('./core.cjs');

function createMotionAdapter(application = {}) {
  const scheduler = createScheduler();
  let root, win, media, preferences = {}, options = resolveOptions(application);
  let routeKey, listScope, observer, pending = new Map(), seen = new Set();
  let animatedIdentity = new WeakMap();
  const cleanups = [];

  function resetPending() {
    observer?.disconnect();
    observer = undefined;
    pending.clear();
  }
  function cancel() {
    resetPending();
    scheduler.clear();
  }
  function refresh() {
    cancel();
    options = resolveOptions(application, preferences, media?.matches);
  }
  function enabled(feature) {
    return Boolean(root && options.enabled && options.features[feature] && !root.ownerDocument.hidden);
  }
  function owned(node) {
    return Boolean(root && node?.isConnected && root.contains(node));
  }
  function play(feature, node, frames, duration = options.durations[feature]) {
    if (!enabled(feature) || !duration || !owned(node) || typeof node.animate !== 'function') return false;
    const limit = options.adaptive && win.navigator.hardwareConcurrency <= 2 ? Math.min(4, options.concurrent) : options.concurrent;
    return scheduler.play(node, limit, () => node.animate(frames, {duration, easing: 'cubic-bezier(.2,.7,.2,1)'}));
  }
  function listen(node, event, listener, config) {
    node.addEventListener(event, listener, config);
    cleanups.push(() => node.removeEventListener(event, listener, config));
  }
  function unmount() {
    cancel();
    for (const cleanup of cleanups.splice(0).reverse()) cleanup();
    seen.clear();
    animatedIdentity = new WeakMap();
    root = win = media = routeKey = listScope = undefined;
  }
  function mount(bindings) {
    unmount();
    if (!bindings?.root?.isConnected || !bindings.root.ownerDocument?.defaultView) throw new TypeError('Supply a connected DOM root.');
    root = bindings.root;
    win = root.ownerDocument.defaultView;
    media = win.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (media?.addEventListener) listen(media, 'change', refresh);
    else if (media?.addListener) {
      media.addListener(refresh);
      cleanups.push(() => media.removeListener(refresh));
    }
    listen(root.ownerDocument, 'visibilitychange', () => { if (root.ownerDocument.hidden) cancel(); });
    refresh();
    if (bindings.feedbackTarget) {
      const feedback = (event, hover) => {
        if (!enabled('feedback') || (hover && event.pointerType !== 'mouse')) return;
        const node = bindings.feedbackTarget(event);
        if (!owned(node) || node.disabled || node.getAttribute('aria-disabled') === 'true') return;
        if (hover && event.relatedTarget && node.contains(event.relatedTarget)) return;
        const amount = options.tokens.compression * (hover ? .35 : 1);
        const frames = [0, .2, .4, .6, .8, 1].map(t => ({scale: String(1 - amount * (1 - springProgress(t))), offset: t}));
        play('feedback', node, frames, Math.min(160, options.durations.feedback));
      };
      listen(root, 'pointerdown', e => { if (e.button === 0) feedback(e, false); }, {passive: true});
      listen(root, 'pointerover', e => feedback(e, true), {passive: true});
    }
    return api;
  }
  function scope(key) {
    if (Object.is(key, listScope)) return;
    resetPending();
    seen.clear();
    listScope = key;
  }
  function route(key, element) {
    if (key === routeKey) return false;
    cancel();
    routeKey = key;
    return play('navigation', element, [{opacity: .88}, {opacity: 1}]);
  }
  function component(element) {
    return play('components', element, [{opacity: .8, translate: '0 ' + options.tokens.distance + 'px'}, {opacity: 1, translate: '0 0'}]);
  }
  function overlay(element, phase = 'enter') {
    const frames = [{opacity: .8, scale: '.985'}, {opacity: 1, scale: '1'}];
    return play('overlays', element, phase === 'exit' ? frames.reverse() : frames);
  }
  function ensureObserver() {
    if (observer || !win.IntersectionObserver) return;
    const current = new win.IntersectionObserver(entries => {
      if (observer !== current) return;
      let count = 0;
      for (const entry of entries) {
        const item = pending.get(entry.target);
        pending.delete(entry.target);
        current.unobserve(entry.target);
        if (item && count < options.listLimit && entry.intersectionRatio > 0 && item.identify(entry.target) === item.id) {
          if (play('progressiveLists', entry.target, [{opacity: .55}, {opacity: 1}])) {
            animatedIdentity.set(entry.target, item.id);
            count++;
          }
        }
      }
      if (!pending.size) resetPending();
    });
    observer = current;
  }
  // Host calls this with additions or a bounded mounted window, including recycled nodes.
  function records(items, identify) {
    if (!root) return;
    const canAnimate = enabled('progressiveLists') && options.listLimit > 0;
    for (const element of items) {
      const id = identify(element);
      if (animatedIdentity.has(element) && animatedIdentity.get(element) !== id) {
        scheduler.cancel(element);
        animatedIdentity.delete(element);
      }
      const previous = pending.get(element);
      if (previous && id !== previous.id) {
        pending.delete(element);
        observer?.unobserve(element);
      }
      if (id == null || id === '' || seen.has(id)) continue;
      // After saturation skip decorative work until the host switches scope.
      if (seen.size >= 50000) return;
      seen.add(id);
      if (!canAnimate || pending.size >= 128 || !owned(element)) continue;
      ensureObserver();
      if (observer) {
        scheduler.cancel(element);
        pending.set(element, {id, identify});
        observer.observe(element);
      }
    }
  }
  function layout(element, before, after) {
    if (!before || !after) return false;
    const x = before.left - after.left, y = before.top - after.top;
    if (!Number.isFinite(x) || !Number.isFinite(y) || (!x && !y)) return false;
    return play('layout', element, [{translate: x + 'px ' + y + 'px'}, {translate: '0 0'}]);
  }
  function scroll(element, block = 'nearest') {
    if (!owned(element) || !element.scrollIntoView) return false;
    element.scrollIntoView({behavior: enabled('scrolling') ? 'smooth' : 'instant', block});
    return true;
  }
  const api = {mount, unmount, route, scope, records, component, overlay, layout, scroll,
    cancel: node => node ? scheduler.cancel(node) : cancel(),
    setPreferences(value = {}) { preferences = {...value}; refresh(); },
    get settings() { return resolveOptions(application, preferences, media?.matches); },
    get activity() { return {animations: scheduler.size, pending: pending.size, identities: seen.size}; }};
  return api;
}
module.exports = {createMotionAdapter, settingsSchema, presets};

  })(dom, () => core.exports);
  globalThis.CivicMotion = Object.freeze({...dom.exports, version: '1.0.0'});
})();
