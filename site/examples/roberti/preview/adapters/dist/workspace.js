/* @civic-tools/motion-adapter workspace 1.4.0 */
(() => {
  const factories = Object.create(null), modules = Object.create(null);
  factories["./workspace-core.cjs"] = function(module, require) {
'use strict';

const MODES = ['standard', 'workspace'];
const PLACEMENTS = ['floating', 'left', 'right', 'maximized'];
const LIMIT = 32;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function geometry(value, fallback) {
  if (!value || !['x', 'y', 'width', 'height'].every(key => Number.isFinite(value[key]))) return fallback;
  return {
    x: clamp(value.x, 0, 10000),
    y: clamp(value.y, 0, 10000),
    width: clamp(value.width, 1, 10000),
    height: clamp(value.height, 1, 10000)
  };
}

function fit(rect, bounds) {
  const width = clamp(rect.width, Math.min(280, bounds.width), bounds.width);
  const height = clamp(rect.height, Math.min(220, bounds.height), bounds.height);
  return {
    x: clamp(rect.x, 0, bounds.width - width),
    y: clamp(rect.y, 0, bounds.height - height),
    width,
    height
  };
}

function place(rect, bounds, placement) {
  if (placement === 'floating') return fit(rect, bounds);
  const left = Math.floor((bounds.width - 12) / 2);
  if (placement === 'maximized' || left < 280) return {x: 0, y: 0, ...bounds};
  return {
    x: placement === 'right' ? left + 12 : 0,
    y: 0,
    width: placement === 'right' ? bounds.width - left - 12 : left,
    height: bounds.height
  };
}

function snapZone(x, y, bounds) {
  const edge = 28;
  if (bounds.width >= 572 && x <= edge) return 'left';
  if (bounds.width >= 572 && x >= bounds.width - edge) return 'right';
  return y <= edge ? 'maximized' : null;
}

function readLayout(storage, key) {
  try {
    const saved = JSON.parse(key && storage?.getItem(key));
    if (saved?.version !== 1 || !Array.isArray(saved.windows)) return null;
    return {
      mode: MODES.includes(saved.mode) ? saved.mode : 'workspace',
      active: typeof saved.active === 'string' ? saved.active : null,
      windows: saved.windows.slice(0, LIMIT).flatMap(item => {
        const rect = geometry(item?.rect);
        if (typeof item?.id !== 'string' || item.id.length > 160 || !rect) return [];
        return [{
          id: item.id, rect,
          placement: PLACEMENTS.includes(item.placement) ? item.placement : 'floating',
          minimized: item.minimized === true,
          scroll: clamp(Number(item.scroll) || 0, 0, 100000)
        }];
      })
    };
  } catch {
    return null;
  }
}

module.exports = {MODES, PLACEMENTS, LIMIT, clamp, geometry, fit, place, snapZone, readLayout};

  };
  factories["./interaction-motion.cjs"] = function(module, require) {
'use strict';

const profiles = {
  none: [0, 0, 0, 1, 220, 28],
  subtle: [220, 5, 32, .23, 230, 30],
  'macos-balanced': [340, 13, 62, .38, 190, 23],
  expressive: [420, 22, 88, .48, 150, 17]
};

function createInteractionMotion({preset = 'macos-balanced', tweaks = {}, reduced = false} = {}) {
  const media = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const active = new Map();
  const elastic = new Set();
  const bounded = (value, fallback, min, max) => Number.isFinite(value)
    ? Math.max(min, Math.min(max, value)) : fallback;

  function settings() {
    const [duration, distance, displacement, resistance, stiffness, damping] =
      Object.hasOwn(profiles, preset) ? profiles[preset] : profiles['macos-balanced'];
    return {
      enabled: preset !== 'none' && !reduced && !media?.matches,
      duration: bounded(tweaks.duration, duration, 0, 600),
      distance: bounded(tweaks.distance, distance, 0, 40),
      displacement: bounded(tweaks.displacement, displacement, 0, 120),
      resistance: bounded(tweaks.resistance, resistance, .05, .75),
      stiffness: bounded(tweaks.stiffness, stiffness, 100, 400),
      damping: bounded(tweaks.damping, damping, 14, 45)
    };
  }

  function finish(node) {
    const current = active.get(node);
    if (!current) return;
    active.delete(node);
    current.animation.cancel();
    current.done?.();
  }

  function cancel(node) {
    const current = active.get(node);
    if (!current) return;
    active.delete(node);
    current.animation.cancel();
  }

  function play(node, frames, {duration, easing = 'cubic-bezier(.21,.8,.24,1)', done} = {}) {
    cancel(node);
    const config = settings();
    const time = duration ?? config.duration;
    if (!config.enabled || time <= 0 || !node.animate) {
      done?.();
      return;
    }
    const animation = node.animate(frames, {duration: time, easing, fill: 'both'});
    const current = {animation, done};
    active.set(node, current);
    animation.finished.then(() => {
      if (active.get(node) === current) finish(node);
    }, () => {
      if (active.get(node) === current) finish(node);
    });
  }

  function spatial(node, direction = 1) {
    const config = settings();
    play(node, [
      {opacity: .45, translate: direction * config.distance + 'px 0'},
      {opacity: 1, translate: '0 0'}
    ], {duration: Math.min(240, config.duration * .65)});
  }

  function releaseActive() {
    for (const node of active.keys()) finish(node);
    for (const controller of elastic) controller.reset();
  }
  function preferenceChanged() {
    if (!settings().enabled) releaseActive();
  }
  media?.addEventListener('change', preferenceChanged);

  function attachElastic(viewport, content, diagnose = () => {}) {
    const listeners = new AbortController();
    const signal = listeners.signal;
    let displacement = 0, velocity = 0, frame = 0, timer = 0, last = 0, touch;
    let boundary = 'none', phase = 'idle';

    function paint() {
      content.style.translate = displacement ? '0 ' + displacement.toFixed(2) + 'px' : '';
      diagnose({boundary, displacement, velocity, phase});
    }

    function reset() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      frame = 0;
      displacement = velocity = 0;
      phase = 'idle';
      paint();
    }

    function tick(now) {
      const dt = Math.min(.025, (now - last) / 1000);
      last = now;
      const config = settings();
      velocity += (-config.stiffness * displacement - config.damping * velocity) * dt;
      displacement = Math.max(-config.displacement, Math.min(config.displacement, displacement + velocity * dt));
      if (Math.abs(displacement) < .35 && Math.abs(velocity) < 7) {
        reset();
        return;
      }
      paint();
      frame = requestAnimationFrame(tick);
    }

    function rebound() {
      phase = 'rebounding';
      last = performance.now();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(tick);
      paint();
    }

    function edge(delta) {
      const extent = viewport.scrollHeight - viewport.clientHeight;
      if (extent <= 1) return '';
      if (delta < 0 && viewport.scrollTop <= 1) return 'top';
      if (delta > 0 && viewport.scrollTop >= extent - 1) return 'bottom';
      return '';
    }

    function pull(delta, source) {
      const config = settings();
      if (!config.enabled || config.displacement === 0 || !delta) return false;
      if (displacement && Math.sign(delta) === Math.sign(displacement)) reset();
      const next = edge(delta);
      if (!next) return false;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      boundary = next;
      phase = 'resisting';
      const impulse = -Math.sign(delta) * Math.min(Math.abs(delta), 130) * config.resistance *
        (1 - Math.min(.95, Math.abs(displacement) / config.displacement));
      displacement = Math.max(-config.displacement, Math.min(config.displacement, displacement + impulse));
      velocity = impulse * 3;
      paint();
      if (source !== 'touch') timer = setTimeout(rebound, 76);
      return true;
    }

    function nested(event) {
      for (const node of event.composedPath()) {
        if (node === viewport) return false;
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches('[data-elastic-ignore],textarea,select,input')) return true;
        if (node.scrollHeight - node.clientHeight > 1 && /auto|scroll|overlay/.test(getComputedStyle(node).overflowY)) return true;
      }
      return true;
    }

    viewport.addEventListener('wheel', event => {
      if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.shiftKey ||
          Math.abs(event.deltaX) >= Math.abs(event.deltaY) || nested(event)) return;
      const scale = [1, 16, viewport.clientHeight][event.deltaMode] || 1;
      if (pull(event.deltaY * scale, 'wheel')) event.preventDefault();
    }, {passive: false, signal});

    viewport.addEventListener('touchstart', event => {
      touch = event.touches.length === 1 && !nested(event)
        ? {x: event.touches[0].clientX, y: event.touches[0].clientY, owned: false} : null;
      if (touch && displacement) reset();
    }, {passive: true, signal});
    viewport.addEventListener('touchmove', event => {
      if (!touch || event.touches.length !== 1 || event.defaultPrevented) return;
      const finger = event.touches[0];
      const delta = touch.y - finger.clientY;
      if (!touch.owned && (!event.cancelable || Math.abs(touch.x - finger.clientX) > Math.abs(delta))) {
        touch = null;
        return;
      }
      touch.x = finger.clientX;
      touch.y = finger.clientY;
      if (event.cancelable && pull(delta, 'touch')) {
        touch.owned = true;
        event.preventDefault();
      } else if (touch.owned) {
        viewport.scrollTop += delta;
        if (event.cancelable) event.preventDefault();
      }
    }, {passive: false, signal});
    for (const type of ['touchend', 'touchcancel']) {
      viewport.addEventListener(type, () => {
        touch = null;
        if (displacement) rebound();
      }, {passive: true, signal});
    }

    const controller = {
      reset,
      trigger(side) {
        viewport.scrollTop = side === 'top' ? 0 : viewport.scrollHeight;
        const direction = side === 'top' ? -1 : 1;
        pull(100 * direction, 'test');
      },
      dispose() {
        reset();
        listeners.abort();
        elastic.delete(controller);
      }
    };
    elastic.add(controller);
    return controller;
  }

  return {
    get settings() { return settings(); },
    get activeAnimations() { return active.size; },
    play, spatial, finish, cancel, attachElastic,
    setPreferences(value = {}) {
      preset = value.preset ?? preset;
      tweaks = value.tweaks ?? tweaks;
      reduced = value.reduced ?? reduced;
      preferenceChanged();
    },
    dispose() {
      media?.removeEventListener('change', preferenceChanged);
      releaseActive();
      for (const controller of elastic) controller.dispose();
    }
  };
}

module.exports = {createInteractionMotion};

  };
  factories["./workspace-dom.cjs"] = function(module, require) {
'use strict';

const Core = require('./workspace-core.cjs');
const {createInteractionMotion} = require('./interaction-motion.cjs');

function button(label, glyph) {
  const item = document.createElement('button');
  item.type = 'button';
  item.title = label;
  item.setAttribute('aria-label', label);
  item.textContent = glyph || label;
  return item;
}

function box(node, rect) {
  Object.assign(node.style, {left: rect.x + 'px', top: rect.y + 'px', width: rect.width + 'px', height: rect.height + 'px'});
}

function mountWorkspace({surface, dock, storageKey, storage, motion, compactControls = false, onSingleView, onEvent = () => {}, fallbackFocus}) {
  if (!surface?.isConnected || !dock?.isConnected) throw new TypeError('Mount a connected surface and dock');
  const ownMotion = !motion;
  motion ??= createInteractionMotion();
  const registered = new Map(), windows = new Map(), previous = new Map();
  const released = new Map();
  const lifetime = new AbortController();
  const signal = lifetime.signal;
  let mode = 'workspace', active = null, order = [], timer, initializing = true, disposed = false;
  if (storageKey && storage === undefined) {
    try { storage = globalThis.localStorage; } catch { storage = null; }
  }
  const saved = Core.readLayout(storage, storageKey);
  const bounds = () => ({width: surface.clientWidth, height: surface.clientHeight});
  surface.classList.add('cw-surface');
  dock.classList.add('cw-dock');
  const hint = document.createElement('div');
  hint.className = 'cw-snap-hint';
  hint.hidden = true;
  hint.setAttribute('aria-hidden', 'true');
  surface.append(hint);

  function snapshot() {
    return {version: 1, mode, active, windows: order.flatMap(id => {
      const w = windows.get(id);
      if (!w || w.phase === 'closing') return [];
      return [{id, rect: {...w.rect}, placement: w.placement, minimized: w.minimized, scroll: w.scroll}];
    })};
  }
  function save() {
    clearTimeout(timer);
    if (initializing || !storageKey || disposed) return;
    try { storage?.setItem(storageKey, JSON.stringify(snapshot())); } catch { /* Tab-local operation remains available. */ }
  }
  let countPending = false;
  function checkSingleView() {
    if (!onSingleView || countPending || initializing || disposed) return;
    countPending = true;
    queueMicrotask(() => {
      countPending = false;
      if (disposed || windows.size !== 1) return;
      const [w] = windows.values();
      if (w.phase !== 'closing') onSingleView(w.id);
    });
  }
  function changed(type, id) {
    if (!initializing && !disposed) {
      clearTimeout(timer);
      timer = setTimeout(save, 90);
      onEvent({type, id, mode, active});
      if (['ready','open','close','closing-complete','release','reset','mode'].includes(type)) checkSingleView();
    }
  }
  function paint(w) {
    const size = bounds();
    if (size.width && size.height) box(w.node, Core.place(w.rect, size, mode === 'standard' ? 'maximized' : w.placement));
    w.node.dataset.placement = w.placement;
    w.max.title = w.max.ariaLabel = w.placement === 'floating' ? 'Maximize' : 'Restore geometry';
  }
  function sync() {
    surface.dataset.mode = mode;
    for (const [index, id] of order.entries()) {
      const w = windows.get(id);
      w.node.style.zIndex = index + 1;
      const leaving = ['closing', 'minimizing'].includes(w.phase);
      const hidden = !leaving && (w.minimized || mode === 'standard' && id !== active);
      const wasHidden = w.node.hidden;
      w.node.hidden = hidden;
      w.node.inert = leaving || hidden;
      w.node.dataset.active = String(id === active);
      w.dockButton.setAttribute('aria-pressed', String(id === active && !w.minimized));
      w.dockButton.dataset.minimized = String(w.minimized);
      paint(w);
      if (wasHidden && !hidden) w.viewport.scrollTop = w.scroll;
    }
  }
  function focus(id, transfer = true) {
    const w = windows.get(id);
    if (!w || w.minimized || w.phase === 'closing') return;
    const moved = active !== id;
    active = id;
    order = order.filter(key => key !== id).concat(id);
    sync();
    if (transfer && !w.node.contains(document.activeElement)) {
      const target = w.lastFocus?.isConnected && w.node.contains(w.lastFocus) ? w.lastFocus : w.title;
      target.focus({preventScroll: true});
    }
    if (moved) changed('focus', id);
  }

  function animate(w, phase, origin, done) {
    const interrupted = !!w.phase;
    const current = getComputedStyle(w.node);
    const sampled = {transform: current.transform, opacity: current.opacity, boxShadow: current.boxShadow};
    motion.cancel(w.node);
    const rect = {left: surface.getBoundingClientRect().left + w.node.offsetLeft,
      top: surface.getBoundingClientRect().top + w.node.offsetTop, width: w.node.offsetWidth, height: w.node.offsetHeight};
    const launch = origin?.getBoundingClientRect ? origin.getBoundingClientRect() : origin;
    const animated = mode === 'workspace' && launch?.width && launch?.height;
    const dx = animated ? launch.left + launch.width / 2 - rect.left - rect.width / 2 : 0;
    const dy = animated ? launch.top + launch.height / 2 - rect.top - rect.height / 2 : motion.settings.distance;
    const scale = animated ? Math.min(.85, Math.max(.08, launch.width / Math.max(1, rect.width))) : .98;
    const scaleY = animated ? Math.min(.85, Math.max(.08, launch.height / Math.max(1, rect.height))) : scale;
    const away = {transform: `translate(${dx}px,${dy}px) scale(${scale},${scaleY})`,
      opacity: animated ? .85 : .45};
    const rest = {transform: 'none', opacity: 1, boxShadow: getComputedStyle(w.node).boxShadow};
    const entering = phase === 'opening' || phase === 'restoring';
    const frames = entering ? [interrupted ? sampled : away, rest] : [interrupted ? sampled : rest, away];
    w.phase = phase;
    w.node.dataset.phase = phase;
    changed(phase, w.id);
    motion.play(w.node, frames, {duration: motion.settings.duration * (entering ? 1 : .74), done() {
      w.phase = '';
      w.node.dataset.phase = 'idle';
      done?.();
      changed(phase + '-complete', w.id);
    }});
  }

  function arrange(id, placement) {
    const w = windows.get(id);
    if (!w || w.minimized || w.phase === 'closing' ||
        !Core.PLACEMENTS.includes(placement) || mode !== 'workspace') return;
    if (placement === 'left' || placement === 'right') {
      const companion = order.slice().reverse().map(key => windows.get(key))
        .find(other => other !== w && !other.minimized && other.phase !== 'closing');
      if (companion) companion.placement = placement === 'left' ? 'right' : 'left';
      floatExcept(w, companion);
    }
    w.placement = placement;
    focus(id);
    changed('arrange', id);
  }

  function floatExcept(first, second) {
    for (const w of windows.values()) {
      if (w !== first && w !== second && !w.minimized && w.phase !== 'closing') {
        w.placement = 'floating';
      }
    }
  }

  function move(id, rect) {
    const w = windows.get(id);
    if (!w || mode !== 'workspace') return;
    w.placement = 'floating';
    w.rect = Core.fit(Core.geometry({...w.rect, ...rect}, w.rect), bounds());
    paint(w);
    changed('geometry', id);
  }

  function gesture(w, handle, resize) {
    let drag = null;
    handle.addEventListener('pointerdown', event => {
      if (mode !== 'workspace' || event.button !== 0 || !event.isPrimary || (!resize && event.target.closest('button'))) return;
      event.preventDefault();
      focus(w.id);
      motion.finish(w.node);
      const rect = Core.place(w.rect, bounds(), w.placement);
      drag = {id: event.pointerId, x: event.clientX, y: event.clientY, rect, zone: null, moved: false};
      handle.setPointerCapture(event.pointerId);
    }, {signal: w.signal});
    handle.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      drag.moved = true;
      const r = drag.rect;
      if (resize) move(w.id, {width: r.width + dx, height: r.height + dy, x: r.x, y: r.y});
      else {
        const area = surface.getBoundingClientRect();
        move(w.id, {x: r.x + dx, y: r.y + dy});
        drag.zone = Core.snapZone(event.clientX - area.left, event.clientY - area.top, bounds());
        hint.hidden = !drag.zone;
        if (drag.zone) box(hint, Core.place(w.rect, bounds(), drag.zone));
      }
    }, {signal: w.signal});
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      handle.addEventListener(type, event => {
        if (drag?.id !== event.pointerId) return;
        const {zone} = drag;
        drag = null;
        hint.hidden = true;
        if (type === 'pointerup' && zone) arrange(w.id, zone);
      }, {signal: w.signal});
    }
    handle.addEventListener('keydown', event => {
      const delta = {ArrowLeft: [-16,0], ArrowRight: [16,0], ArrowUp: [0,-16], ArrowDown: [0,16]}[event.key];
      if (!delta || event.target !== handle || mode !== 'workspace') return;
      event.preventDefault();
      move(w.id, resize ? {width:w.rect.width + delta[0], height:w.rect.height + delta[1]} :
        {x:w.rect.x + delta[0], y:w.rect.y + delta[1]});
    }, {signal: w.signal});
  }

  function create(id, state) {
    const def = registered.get(id);
    if (!def || windows.size >= Core.LIMIT) return;
    const owner = new AbortController();
    const node = document.createElement('section');
    node.className = 'cw-window';
    node.dataset.window = id;
    node.setAttribute('aria-label', def.title);
    node.innerHTML = '<header class="cw-title" tabindex="0"><strong></strong><span class="cw-actions"></span></header><div class="cw-scroll" tabindex="0"><div class="cw-content"></div></div>';
    const title = node.querySelector('header'), controls = node.querySelector('.cw-actions');
    const viewport = node.querySelector('.cw-scroll'), content = node.querySelector('.cw-content');
    title.querySelector('strong').textContent = def.title;
    title.title = 'Drag or use arrow keys to move';
    viewport.setAttribute('aria-label', def.title + ' content');
    const dockButton = button(def.title);
    dockButton.className = 'cw-task';
    dockButton.dataset.task = id;
    dock.append(dockButton);
    const resize = button('Resize window with pointer or arrow keys', '◢');
    resize.className = 'cw-resize';
    const max = button('Maximize', '□');
    const minimizeButton = button('Minimize', '−'), closeButton = button('Close', '×');
    const menuButton = compactControls ? button('Window options', '•••') : button('Arrange window', '▥');
    const menu = document.createElement('div');
    menu.className = 'cw-menu';
    menu.hidden = true;
    menuButton.setAttribute('aria-expanded', 'false');
    function toggleMenu(show, transfer = false) {
      menu.hidden = !show;
      menuButton.setAttribute('aria-expanded', String(show));
      if (show) {
        motion.spatial(menu);
        menu.firstElementChild.focus({preventScroll:true});
      } else if (transfer) menuButton.focus({preventScroll:true});
    }
    for (const [label, placement] of [['Snap left','left'],['Snap right','right'],['Maximize','maximized'],['Restore geometry','floating']]) {
      const action = button(label);
      action.onclick = () => { toggleMenu(false,true); arrange(id,placement); };
      menu.append(action);
    }
    menuButton.onclick = () => toggleMenu(menu.hidden);
    node.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !menu.hidden) { event.stopPropagation(); toggleMenu(false,true); }
    }, {signal:owner.signal});
    node.addEventListener('focusout', event => {
      if (!menu.hidden && event.relatedTarget !== menuButton && !menu.contains(event.relatedTarget)) toggleMenu(false);
    }, {signal:owner.signal});
    if (compactControls) {
      node.classList.add('cw-compact');
      if (def.place) {
        menu.replaceChildren();
        for (const [label, choice] of [['Side panel','side'],['Movable window','floating'],['Browser window','browser']]) {
          const item = button(label);
          item.onclick = () => { toggleMenu(false,true); def.place(id,choice,menuButton); };
          menu.append(item);
        }
        const maximize = button('Fill workspace');
        maximize.onclick = () => { toggleMenu(false,true); setMode('workspace'); arrange(id,'maximized'); };
        menu.append(maximize);
      }
      for (const [label, action] of [['Minimize',() => minimize(id)],['Close window',() => close(id)]]) {
        const item = button(label);
        item.onclick = () => { toggleMenu(false,true); action(); };
        menu.append(item);
      }
      controls.append(menuButton);
    } else {
      if (def.place) controls.append(viewPlacementControl(def.title, (choice, origin) => def.place(id, choice, origin)));
      controls.append(menuButton, minimizeButton, max, closeButton);
    }
    node.append(menu);
    node.append(resize);
    surface.append(node);
    const offset = windows.size % 6 * 28 + 16;
    const defaultRect = Core.geometry(typeof def.rect === 'function' ? def.rect(bounds()) : def.rect,
      {x: offset, y: offset, width: 510, height: 450});
    const w = {id, node, title, viewport, content, max, dockButton, owner, signal: owner.signal,
      rect: state?.rect || previous.get(id) || defaultRect, placement: state?.placement || 'floating',
      minimized: state?.minimized || false, scroll: state?.scroll || 0, phase: ''};
    windows.set(id, w);
    order.push(id);
    const options = {signal: w.signal};
    node.addEventListener('pointerdown', () => focus(id, false), {...options, capture:true});
    node.addEventListener('focusin', event => { w.lastFocus = event.target; if (active !== id) focus(id, false); }, options);
    dockButton.addEventListener('click', () => open(id, dockButton), options);
    minimizeButton.addEventListener('click', () => minimize(id), options);
    closeButton.addEventListener('click', () => close(id), options);
    max.addEventListener('click', () => arrange(id, w.placement === 'floating' ? 'maximized' : 'floating'), options);
    title.addEventListener('dblclick', e => { if (!e.target.closest('button')) max.click(); }, options);
    gesture(w, title, false);
    gesture(w, resize, true);
    viewport.addEventListener('scroll', () => {
      if (node.hidden) return;
      w.scroll = viewport.scrollTop;
      clearTimeout(timer);
      timer = setTimeout(save, 90);
    }, {passive: true, ...options});
    w.elastic = motion.attachElastic(viewport, content, data => onEvent({type:'elastic', id, ...data}));
    const context = {id, content, viewport, signal:w.signal, open, motion};
    if (def.renderApp) {
      const formats = document.createElement('div');
      formats.className = 'cw-formats';
      formats.setAttribute('role','group');
      formats.setAttribute('aria-label','View format');
      controls.before(formats);
      const mounted = new Map();
      let current;
      w.setFormat = format => {
        if (!['text','app'].includes(format) || current === format) return;
        if (current) {
          const previous = mounted.get(current);
          previous.scroll = viewport.scrollTop;
          previous.body.hidden = true;
        }
        current = format;
        node.dataset.format = format;
        if (!mounted.has(format)) {
          const body = document.createElement('div');
          body.className = 'cw-format-body';
          content.append(body);
          const render = format === 'app' ? def.renderApp : def.render;
          mounted.set(format,{body,scroll:0,cleanup:render({...context,content:body})});
        }
        const selected = mounted.get(format);
        selected.body.hidden = false;
        selected.body.dispatchEvent(new Event('workspaceviewshown'));
        viewport.scrollTop = selected.scroll;
        for (const item of formats.children) item.setAttribute('aria-pressed',String(item.dataset.format === format));
      };
      for (const [format,label] of [['text','Text view'],['app','App view']]) {
        const item = button(label);
        item.dataset.format = format;
        item.onclick = () => w.setFormat(format);
        formats.append(item);
      }
      w.setFormat(def.initialFormat || 'text');
      w.cleanup = () => { for (const entry of mounted.values()) entry.cleanup?.(); };
    } else w.cleanup = def.render(context);
    return w;
  }

  function open(id, origin, {placement, position, format} = {}) {
    let w = windows.get(id);
    const isNew = !w;
    if (!w) {
      w = create(id, released.get(id));
      if (w) released.delete(id);
    }
    if (!w) return;
    const entering = isNew || w.minimized || w.phase === 'closing' || !!position;
    w.minimized = false;
    if (origin?.isConnected && origin !== w.dockButton && !w.node.contains(origin)) w.opener = origin;
    if (position && w.phase !== 'closing') motion.finish(w.node);
    if (Core.PLACEMENTS.includes(placement)) w.placement = placement;
    if (position) w.rect = Core.fit(Core.geometry({...w.rect, ...position}, w.rect), bounds());
    if (format) w.setFormat?.(format);
    if (entering) {
      w.node.hidden = w.node.inert = false;
      active = id;
      paint(w);
      animate(w, isNew ? 'opening' : 'restoring', origin || w.dockButton);
    }
    focus(id);
    if (isNew && w.scroll) w.viewport.scrollTop = w.scroll;
    changed('open', id);
    return w.content;
  }

  function disposeWindow(w) {
    motion.cancel(w.node);
    for (const animated of w.node.querySelectorAll('*')) motion.cancel(animated);
    w.elastic.dispose();
    w.owner.abort();
    w.cleanup?.();
    w.node.remove();
    w.dockButton.remove();
    windows.delete(w.id);
    order = order.filter(id => id !== w.id);
  }

  function nextAfter(w, target) {
    if (active !== w.id) { sync(); return; }
    active = null;
    const next = [...order].reverse().find(id => id !== w.id && !windows.get(id).minimized && windows.get(id).phase !== 'closing');
    if (next) focus(next, false);
    sync();
    if (target?.isConnected && target.getClientRects().length && !target.closest('[inert]')) target.focus({preventScroll:true});
    else if (next) focus(next);
    else fallbackFocus?.focus({preventScroll:true});
  }

  function minimize(id) {
    const w = windows.get(id);
    if (!w || w.minimized || w.phase === 'closing') return;
    w.scroll = w.viewport.scrollTop;
    w.minimized = true;
    w.node.inert = true;
    animate(w, 'minimizing', w.dockButton, () => { sync(); });
    nextAfter(w, w.dockButton);
  }

  function close(id) {
    const w = windows.get(id);
    if (!w || w.phase === 'closing') return;
    previous.set(id, {...w.rect});
    const origin = w.opener?.isConnected ? w.opener : fallbackFocus;
    const wasHidden = w.node.hidden;
    w.node.inert = true;
    const cleanup = () => { disposeWindow(w); nextAfter(w, origin); };
    if (wasHidden) { cleanup(); changed('close', id); }
    else animate(w, 'closing', origin || w.dockButton, cleanup);
  }

  function release(id) {
    const w = windows.get(id);
    if (!w) return;
    released.set(id,{rect:{...w.rect},placement:w.placement,scroll:w.node.hidden ? w.scroll : w.viewport.scrollTop});
    disposeWindow(w);
    nextAfter(w, fallbackFocus);
    changed('release', id);
  }

  function setMode(value) {
    if (!Core.MODES.includes(value)) return;
    for (const w of [...windows.values()]) motion.finish(w.node);
    mode = value;
    sync();
    changed('mode', active);
  }

  function restore(defaults = []) {
    if (!initializing) return;
    if (saved) {
      mode = saved.mode;
      for (const entry of saved.windows) if (!windows.has(entry.id)) create(entry.id, entry);
      const usable = id => windows.has(id) && !windows.get(id).minimized;
      active = usable(saved.active) ? saved.active : [...order].reverse().find(usable) || null;
    } else {
      for (const id of defaults) if (!windows.has(id) && create(id)) active = id;
    }
    sync();
    for (const w of windows.values()) if (!w.node.hidden) w.viewport.scrollTop = w.scroll;
    initializing = false;
    changed('ready', active);
  }

  function reset(defaults = []) {
    for (const w of [...windows.values()]) disposeWindow(w);
    previous.clear();
    released.clear();
    mode = 'workspace';
    active = null;
    for (const id of defaults) if (!windows.has(id) && create(id)) active = id;
    sync();
    changed('reset', active);
    save();
  }

  const observer = new ResizeObserver(sync);
  observer.observe(surface);
  window.addEventListener('pagehide', save, {signal});
  return {
    register(definition) {
      if (typeof definition?.id !== 'string' || !definition.id || definition.id.length > 160 ||
          typeof definition.render !== 'function' || registered.has(definition.id)) throw new TypeError('Supply a unique task ID and render function');
      registered.set(definition.id, definition);
    },
    restore, open, close, release, minimize, focus, arrange, move, setMode, reset, snapshot, save,
    reflow: sync, checkSingleView,
    setFormat(id,format) { windows.get(id)?.setFormat?.(format); },
    triggerRebound(id, side) { windows.get(id)?.elastic.trigger(side); },
    tile(left, right, origin) {
      if (left === right || !registered.has(left) || !registered.has(right)) return;
      floatExcept(windows.get(left), windows.get(right));
      setMode('workspace');
      open(left, undefined, {placement: 'left'});
      open(right, origin, {placement: 'right'});
    },
    dispose() {
      save();
      disposed = true;
      lifetime.abort();
      observer.disconnect();
      for (const w of [...windows.values()]) disposeWindow(w);
      hint.remove();
      surface.classList.remove('cw-surface');
      delete surface.dataset.mode;
      dock.classList.remove('cw-dock');
      if (ownMotion) motion.dispose();
    }
  };
}


function createViewPlacement({workspace, urlFor, titleFor = id => id, recovery}) {
  const children = new Map(), pending = new Set();
  function renderRecovery() {
    recovery.replaceChildren();
    recovery.hidden = !pending.size;
    if (!pending.size) return;
    const message = document.createElement('span');
    message.textContent = 'Your browser kept these views here. Open each window to continue.';
    recovery.append(message);
    for (const id of pending) {
      const retry = button('Open ' + titleFor(id) + ' in browser');
      retry.onclick = () => detach(id);
      recovery.append(retry);
    }
  }
  function detach(id) {
    const url = new URL(urlFor(id), location.href);
    if (url.origin !== location.origin) throw new Error('Use a same-origin view URL');
    let child = children.get(id);
    try {
      let reusable = false;
      try { reusable = child && !child.closed && child.location.href === url.href; } catch {}
      if (reusable) child.focus();
      else child = window.open(url.href, '_blank', 'popup,width=960,height=740,resizable=yes,scrollbars=yes');
    } catch { child = null; }
    if (child) {
      children.set(id, child);
      pending.delete(id);
      workspace.release(id);
    } else {
      pending.add(id);
      if (!workspace.snapshot().windows.some(w => w.id === id)) workspace.open(id);
    }
    renderRecovery();
    return !!child;
  }
  function changeMode(mode) {
    const state = workspace.snapshot();
    if (mode === 'standard' && state.mode !== 'standard') {
      const primary = state.active || state.windows.at(-1)?.id;
      for (const view of state.windows) if (view.id !== primary) detach(view.id);
      if (primary) workspace.open(primary);
    } else if (mode === 'workspace') {
      pending.clear();
      renderRecovery();
    }
    workspace.setMode(mode);
  }
  function place(id, placement, origin, companion) {
    if (placement === 'browser') return detach(id);
    changeMode('workspace');
    const left = workspace.snapshot().windows.findLast(w => w.id !== id && !w.minimized)?.id || companion;
    if (placement === 'side' && left && left !== id) workspace.tile(left,id,origin);
    else workspace.open(id, origin, {placement: placement === 'side' ? 'right' : 'floating'});
  }
  renderRecovery();
  return {changeMode, place, detach};
}

function viewPlacementControl(label, choose) {
  const group = document.createElement('label');
  group.className = 'cw-placement';
  const icon = document.createElement('span');
  icon.setAttribute('aria-hidden','true');
  icon.textContent = '▥ ▾';
  const select = document.createElement('select');
  const name = 'Open ' + label + ' as';
  select.setAttribute('aria-label', name);
  group.title = name;
  for (const [value, text] of [['','Open as…'],['side','Side panel'],['floating','Movable window'],['browser','Browser window']]) {
    select.add(new Option(text,value));
  }
  select.options[0].disabled = true;
  select.onchange = () => {
    const choice = select.value;
    select.value = '';
    choose(choice, select);
  };
  group.append(icon,select);
  return group;
}
function bindWorkspacePicker(trigger, dialog, prepare = () => {}) {
  const owner = new AbortController(), options = {signal:owner.signal};
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.setAttribute('aria-controls',dialog.id);
  trigger.setAttribute('aria-expanded','false');
  function open() {
    if (dialog.open || trigger.disabled) return;
    prepare();
    dialog.showModal();
    trigger.setAttribute('aria-expanded','true');
  }
  function close() {
    if (dialog.open) dialog.close();
    trigger.setAttribute('aria-expanded','false');
  }
  const handle = dialog.querySelector('[data-picker-handle]');
  if (handle) {
    let start = null, travel = 0;
    handle.addEventListener('pointerdown',event => {
      if (event.pointerType !== 'touch' || !event.isPrimary || event.target.closest('button') ||
          !matchMedia('(max-width:620px)').matches) return;
      start = event.clientY; travel = 0;
      handle.setPointerCapture(event.pointerId);
    },options);
    handle.addEventListener('pointermove',event => {
      if (start === null || !event.isPrimary) return;
      travel = Math.max(0,event.clientY - start);
      if (!matchMedia('(prefers-reduced-motion:reduce)').matches) dialog.style.translate = '0 ' + travel + 'px';
    },options);
    function finish(event) {
      if (start === null) return;
      start = null;
      dialog.style.removeProperty('translate');
      if (event.type === 'pointerup' && travel >= 64) close();
    }
    for (const type of ['pointerup','pointercancel','lostpointercapture']) handle.addEventListener(type,finish,options);
  }
  trigger.addEventListener('click',open,options);
  dialog.addEventListener('close',() => trigger.setAttribute('aria-expanded',String(dialog.open)),options);
  dialog.addEventListener('click',event => {
    if (event.target.closest('[data-dismiss-picker]')) return close();
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
  },options);
  return {open,close,dispose() { close(); owner.abort(); }};
}
module.exports = {mountWorkspace, createViewPlacement, viewPlacementControl, bindWorkspacePicker};

  };
  function load(name) {
    if (!modules[name]) {
      const module = {exports: {}};
      modules[name] = module;
      factories[name](module, load);
    }
    return modules[name].exports;
  }
  globalThis.CivicWorkspace = Object.freeze({...load('./interaction-motion.cjs'), ...load('./workspace-dom.cjs'), version: '1.4.0'});
})();
