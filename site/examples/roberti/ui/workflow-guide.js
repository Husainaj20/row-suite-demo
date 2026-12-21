/* Workflow Guide 1.0.0. The host supplies authorized topics and navigation. */
window.WorkflowGuide = (() => {
  let sequence = 0;
  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function button(label, run) {
    const node = el('button', label);
    node.type = 'button';
    node.onclick = run;
    return node;
  }
  function markRegion(image, region) {
    const frame = el('span','','wg-frame');
    frame.append(image);
    if (region) {
      const mark = el('span','','wg-region');
      const [x,y,width,height] = region;
      Object.assign(mark.style, {left:x+'%',top:y+'%',width:width+'%',height:height+'%'});
      mark.setAttribute('aria-hidden','true');
      frame.append(mark);
    }
    return frame;
  }
  function mount({container, title = 'Workflow guide', topics, id = 'workflow-guide-' + ++sequence, onDock}) {
    const keys = Object.keys(topics);
    for (const key of keys) {
      const topic = topics[key];
      if (!topic.title || !topic.action || (topic.children || []).some(k => !Object.hasOwn(topics,k))) {
        throw new Error('Invalid workflow topic ' + key);
      }
      const ref = topic.evidence;
      const box = ref?.region;
      if (box && (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite) ||
          box[0]<0 || box[1]<0 || box[2]<=0 || box[3]<=0 || box[0]+box[2]>100 || box[1]+box[3]>100)) {
        throw new Error('Invalid source region for ' + key);
      }
      if (ref && (!ref.image || !ref.title || !ref.path || !ref.provenance || topic.pending ||
          new URL(ref.image, document.baseURI).origin !== location.origin)) {
        throw new Error('Invalid source reference for ' + key);
      }
    }
    const panel = el('dialog', '', 'wg-panel');
    panel.id = id;
    panel.setAttribute('aria-label', title);
    const head = el('header', '', 'wg-head');
    const close = button('Close', () => panel.close());
    close.dataset.guide = 'close';
    close.setAttribute('aria-label','Close comparison');
    head.append(el('h2', title), close);
    const body = el('div', '', 'wg-body guide-body');
    panel.append(head, body);
    container.append(panel);

    const zoom = el('dialog', '', 'wg-zoom');
    zoom.id = id + 'Zoom';
    const zoomHead = el('header', '', 'wg-head');
    const zoomTitle = el('h2');
    const scale = button('Actual size', () => {
      const actual = zoom.classList.toggle('wg-actual');
      scale.textContent = actual ? 'Fit to screen' : 'Actual size';
    });
    const back = button('Back to comparison', () => zoom.close());
    const resume = button('View current screen', () => { zoom.close(); panel.close(); });
    zoomHead.append(zoomTitle, scale, resume, back);
    const viewport = el('div', '', 'wg-viewport');
    viewport.tabIndex = 0;
    const large = el('img');
    viewport.append(large);
    zoom.append(zoomHead, viewport);
    document.body.append(zoom);
    let key, section, trigger, forceModal, docked;
    const wide = matchMedia('(min-width:1200px)');

    function render() {
      const topic = topics[section || key];
      body.replaceChildren();
      if (topics[key].children?.length) {
        const label = el('label', 'Screen area', 'wg-area');
        const select = el('select');
        for (const item of [key, ...topics[key].children]) {
          select.add(new Option(topics[item].title, item));
        }
        select.value = section || key;
        select.onchange = () => { section = select.value; render(); body.querySelector('select').focus(); };
        label.append(select);
        body.append(label);
      }
      body.append(el('h3',topic.title), el('p',topic.action,'wg-action'));
      if (topic.locate) body.append(button('Show this section on the current screen', () => {
        if (panel.matches(':modal')) {
          trigger?.setAttribute('aria-expanded','false');
          trigger = null;
          panel.close();
        }
        topic.locate();
      }));
      if (topic.evidence) {
        const ref = topic.evidence;
        const fig = el('figure');
        const preview = button('', () => {
          large.src = ref.image;
          large.alt = ref.title;
          viewport.replaceChildren(markRegion(large,ref.region));
          zoomTitle.textContent = ref.title;
          zoom.setAttribute('aria-label', ref.title);
          zoom.classList.remove('wg-actual');
          scale.textContent = 'Actual size';
          zoom.showModal();
          viewport.scrollTo(0,0);
          back.focus();
        });
        preview.className = 'wg-image guide-image';
        preview.setAttribute('aria-label','Enlarge ' + ref.title);
        preview.setAttribute('aria-haspopup','dialog');
        const img = el('img');
        img.alt = ref.title;
        img.onerror = () => preview.replaceWith(el('p','Reference image unavailable.','wg-pending'));
        img.src = ref.image;
        preview.append(markRegion(img,ref.region),el('span','Full screen','wg-enlarge'));
        const caption = el('figcaption');
        caption.append(el('strong',ref.title),el('span',ref.path),el('small',ref.provenance));
        fig.append(preview,caption);
        body.append(fig);
      } else {
        body.append(el('p',topic.pending || 'Current app workflow','wg-pending guide-web-only'));
      }
      if (topic.workflow) body.append(el('h4','Workflow'),el('p',topic.workflow));
      if (topic.gap) body.append(el('h4','Still to verify'),el('p',topic.gap));
    }

    function closeAll() {
      if (zoom.open) zoom.close();
      if (panel.open) panel.close();
    }
    function place() {
      const nextDocked = Boolean(onDock && wide.matches && !forceModal);
      if (panel.open && docked === nextDocked) return;
      closeAll();
      docked = nextDocked;
      onDock?.(docked);
      if (docked) panel.show(); else panel.showModal();
      close.focus({preventScroll:true});
    }
    function resize() { if (panel.open) place(); }
    wide.addEventListener('change',resize);
    panel.addEventListener('close', () => {
      if (panel.open) return;
      onDock?.(false);
      trigger?.setAttribute('aria-expanded','false');
      if (trigger?.isConnected) trigger.focus({preventScroll:true});
    });
    return {
      panel, zoom, close: closeAll,
      open(next, options = {}) {
        if (!Object.hasOwn(topics,next)) { closeAll(); return; }
        key = next;
        section = Object.hasOwn(topics,options.section) ? options.section : '';
        trigger?.setAttribute('aria-expanded','false');
        trigger = options.trigger;
        trigger?.setAttribute('aria-expanded','true');
        forceModal = options.modal;
        render(); place();
      },
      sync(next) {
        if (!Object.hasOwn(topics,next)) { closeAll(); key = undefined; return; }
        if (key === next) return;
        key = next; section = '';
        if (zoom.open) zoom.close();
        if (panel.open) render();
      },
      destroy() {
        closeAll();
        wide.removeEventListener('change',resize);
        panel.remove(); zoom.remove();
      }
    };
  }
  return {mount};
})();
