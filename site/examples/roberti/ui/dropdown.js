/* Domain-independent dropdowns. Keep native select values, validation and form events intact. */
(() => {
  'use strict';
  const UI = window.CivicUI ||= {};
  const bound = new WeakMap();
  const opened = new Set();
  let sequence = 0;

  function position(trigger, panel, align) {
    const edge = 8, gap = 6;
    const rect = trigger.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    const below = height - rect.bottom - gap - edge;
    const above = rect.top - gap - edge;
    const up = below < Math.min(panel.scrollHeight + 2, 260) && above > below;
    panel.style.maxHeight = Math.max(1, Math.min(height * .66, up ? above : below)) + 'px';
    panel.style.minWidth = Math.min(width - edge * 2, Math.max(rect.width, 200)) + 'px';
    const left = align === 'end' ? rect.right - panel.offsetWidth : rect.left;
    panel.style.left = Math.max(edge, Math.min(left, width - edge - panel.offsetWidth)) + 'px';
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
    panel.style.top = (up ? rect.top - gap - panel.offsetHeight : rect.bottom + gap) + 'px';
  }

  function bind(trigger, panel, {align = 'start', onToggle, decorate = true} = {}) {
    if (bound.has(panel)) return bound.get(panel);
    panel.id ||= 'ui-dropdown-' + (++sequence);
    panel.classList.add('ui-dropdown-panel');
    panel.popover = 'auto';
    if (decorate) trigger.classList.add('ui-dropdown-trigger');
    trigger.setAttribute('aria-controls',panel.id);
    trigger.setAttribute('aria-expanded','false');
    const details = trigger.closest('details');
    const disclosure = trigger.tagName === 'SUMMARY' && details;
    const alignPanel = () => position(trigger,panel,align);
    const show = () => {
      if (panel.matches(':popover-open')) return;
      panel.showPopover({source:trigger});
      alignPanel();
    };
    const hide = () => { if (panel.matches(':popover-open')) panel.hidePopover(); };
    const instance = {show, hide, alignPanel, trigger, panel};
    bound.set(panel,instance);
    panel.addEventListener('beforetoggle', event => {
      if (event.target !== panel) return;
      const open = event.newState === 'open';
      trigger.setAttribute('aria-expanded',String(open));
      if (open) opened.add(instance);
      else {
        opened.delete(instance);
        if (disclosure) details.open = false;
      }
    });
    panel.addEventListener('toggle', event => {
      if (event.target !== panel) return;
      const open = panel.matches(':popover-open');
      if (open) alignPanel();
      onToggle?.(open);
    });
    if (trigger instanceof HTMLButtonElement) trigger.popoverTargetElement = panel;
    return instance;
  }

  function layout(event) {
    for (const item of opened) {
      if (!item.panel.isConnected || !item.trigger.isConnected) {
        item.hide();
        opened.delete(item);
      } else if (!item.panel.contains(event.target instanceof Node ? event.target : null)) {
        item.alignPanel();
      }
    }
  }
  window.addEventListener('resize',layout);
  document.addEventListener('scroll',layout,true);

  // Existing details retain their native summary semantics, including programmatic open and close.
  document.addEventListener('toggle', event => {
    const details = event.target;
    if (!details.matches?.('details[data-ui-dropdown]')) return;
    const summary = details.firstElementChild, panel = summary?.nextElementSibling;
    if (!panel) return;
    const menu = bind(summary,panel);
    if (details.open) menu.show();
    else menu.hide();
  },true);
  document.addEventListener('click', event => {
    const action = event.target.closest('a,button');
    const panel = action?.closest('.ui-dropdown-panel');
    if (panel && !action.disabled) bound.get(panel)?.hide();
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented) return;
    const panel = event.target.closest('.ui-dropdown-panel');
    const item = panel && bound.get(panel);
    if (!item || panel.getAttribute('role') === 'listbox') return;
    if (event.key === 'Escape') {
      event.preventDefault();
      item.hide();
      item.trigger.focus({preventScroll:true});
    } else if (['ArrowDown','ArrowUp','Home','End'].includes(event.key) &&
               !event.target.matches('select,input,textarea')) {
      const rows = [...panel.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled)')]
        .filter(row => row.getClientRects().length);
      if (!rows.length) return;
      event.preventDefault();
      const index = rows.indexOf(document.activeElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 :
        (index + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
      rows[next].focus();
    }
  });

  // Editable suggestions and browsers without customizable selects share this listbox.
  // The original input or select keeps focus and remains the submitted form control.
  const nativePicker = CSS.supports('appearance: base-select');
  let active;
  function closeList() {
    if (!active) return;
    const {control, panel, menu, observer} = active;
    active = null;
    observer.disconnect();
    menu.hide();
    panel.remove();
    control.removeAttribute('aria-activedescendant');
    control.removeAttribute('aria-controls');
    control.setAttribute('aria-expanded','false');
  }
  function highlight(list,index) {
    if (index < 0 || index >= list.rows.length) return;
    list.rows[list.index]?.classList.remove('ui-highlighted');
    list.index = index;
    const row = list.rows[index];
    row.classList.add('ui-highlighted');
    list.control.setAttribute('aria-activedescendant',row.id);
    row.scrollIntoView({block:'nearest'});
  }
  function selectRow(list,row) {
    const control = list.control;
    const option = list.options.get(row);
    if (!option || option.matches(':disabled')) return;
    const changed = list.editable ? control.value !== option.value : control.selectedIndex !== option.index;
    if (list.editable) control.value = option.value;
    else control.selectedIndex = option.index;
    closeList();
    if (changed) {
      control.dispatchEvent(new Event('input',{bubbles:true}));
      control.dispatchEvent(new Event('change',{bubbles:true}));
      if (active?.control === control) closeList();
    }
  }
  function populate(list) {
    const {control, source, editable, panel} = list;
    const term = editable ? control.value.trim().toLocaleLowerCase() : '';
    list.rows = [];
    list.options = new Map();
    list.index = -1;
    panel.replaceChildren();
    control.removeAttribute('aria-activedescendant');
    let selected = -1, group;
    for (const option of source.options) {
      if (option.hidden || option.parentElement.hidden) continue;
      const label = option.label || option.value;
      if (term && !label.toLocaleLowerCase().includes(term)) continue;
      if (option.parentElement.tagName === 'OPTGROUP' && option.parentElement !== group) {
        group = option.parentElement;
        const heading = document.createElement('strong');
        heading.textContent = group.label;
        panel.append(heading);
      }
      const row = document.createElement('div');
      row.id = panel.id + '-option-' + list.options.size;
      row.setAttribute('role','option');
      row.textContent = label;
      const current = editable ? option.value === control.value : option.selected;
      row.setAttribute('aria-selected',String(current));
      if (option.matches(':disabled')) row.setAttribute('aria-disabled','true');
      else {
        if (current) selected = list.rows.length;
        list.rows.push(row);
      }
      list.options.set(row,option);
      panel.append(row);
    }
    if (!list.options.size) { closeList(); return; }
    list.menu.show();
    list.menu.alignPanel();
    highlight(list, selected < 0 && !editable ? 0 : selected);
  }
  function openList(control) {
    if (control.disabled || control.readOnly) return;
    if (active?.control === control) { populate(active); return; }
    closeList();
    const editable = control instanceof HTMLInputElement;
    const source = editable ? document.getElementById(control.dataset.dropdownList) : control;
    if (!source?.options) return;
    const panel = document.createElement('div');
    panel.setAttribute('role','listbox');
    const label = control.getAttribute('aria-label') || control.labels?.[0]?.innerText;
    if (label) panel.setAttribute('aria-label',label);
    (control.closest('dialog[open],[popover]:popover-open') || document.body).append(panel);
    const menu = bind(control,panel,{decorate:false,onToggle(open) {
      if (!open && active?.panel === panel) closeList();
    }});
    const observer = new MutationObserver(() => {
      if (!control.isConnected) closeList();
      else if (active?.control === control) populate(active);
    });
    observer.observe(source,{subtree:true,childList:true,characterData:true,
      attributeFilter:['value','label','disabled','hidden','selected']});
    const list = active = {control,editable,source,panel,menu,observer,index:-1,rows:[]};
    panel.addEventListener('mousedown',event => event.preventDefault());
    panel.addEventListener('click',event => selectRow(list,event.target.closest('[role="option"]')));
    populate(list);
  }
  const isLegacySelect = el => !nativePicker && el instanceof HTMLSelectElement && !el.multiple && el.size <= 1;
  const isEditable = el => el.matches?.('input[data-dropdown-list]');
  document.addEventListener('mousedown', event => {
    if (event.button !== 0 || !isLegacySelect(event.target)) return;
    event.preventDefault();
    event.target.focus();
  });
  document.addEventListener('click', event => {
    if (isLegacySelect(event.target) || isEditable(event.target)) {
      event.preventDefault();
      if (active?.control === event.target) closeList(); else openList(event.target);
    }
  });
  document.addEventListener('input', event => { if (isEditable(event.target)) openList(event.target); });
  document.addEventListener('focusout', event => {
    if (active?.control === event.target && !active.panel.contains(event.relatedTarget)) closeList();
  });
  document.addEventListener('keydown', event => {
    const control = event.target;
    if (!isLegacySelect(control) && !isEditable(control)) return;
    if (!active || active.control !== control) {
      if (['ArrowDown','ArrowUp'].includes(event.key) || (isLegacySelect(control) && [' ','Enter','F4'].includes(event.key))) {
        event.preventDefault();
        openList(control);
      }
      return;
    }
    const list = active;
    if (event.key === 'Tab') { closeList(); return; }
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); closeList(); return; }
    if (event.key === 'Enter' || (!list.editable && event.key === ' ')) {
      event.preventDefault();
      if (list.index >= 0) selectRow(list,list.rows[list.index]); else closeList();
    } else if (['ArrowUp','ArrowDown'].includes(event.key) || (!list.editable && ['Home','End'].includes(event.key))) {
      event.preventDefault();
      const last = list.rows.length - 1;
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? last :
        Math.max(0,Math.min(last,list.index + (event.key === 'ArrowDown' ? 1 : -1)));
      highlight(list,index);
    } else if (!list.editable && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      const now = performance.now();
      list.prefix = (now - (list.typedAt || 0) < 700 ? list.prefix || '' : '') + event.key.toLocaleLowerCase();
      list.typedAt = now;
      highlight(list,list.rows.findIndex(row => row.textContent.toLocaleLowerCase().startsWith(list.prefix)));
    }
  },true);
  UI.Dropdown = {bind};
})();

