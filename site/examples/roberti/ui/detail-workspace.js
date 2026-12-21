/* Generic master-detail layout with a sibling context panel and in-page navigation. */
(function(UI) {
  'use strict';
  UI.DetailWorkspace = ({body, context = '', contextLabel = 'Record context'}) =>
    '<div class="ui-detail-workspace"><div class="ui-detail-content">' + body + '</div>' +
    (context ? '<aside class="ui-detail-context" aria-label="' + UI.escape(contextLabel) + '">' + context + '</aside>' : '') + '</div>';

  UI.DetailSection = ({id, title, icon = '', action = '', body = '', className = ''}) => {
    const key = UI.escape(id);
    return '<section class="ui-detail-section ' + UI.escape(className) + '" id="' + key + '" aria-labelledby="' + key + '-heading">' +
      '<header><h2 id="' + key + '-heading">' + icon + UI.escape(title) + '</h2>' + action +
      '</header>' + body + '</section>';
  };

  UI.SectionIndex = ({label, items, collapsible = true, open = true}) => {
    const controls = '<div>' + items.map(({id, label, icon = ''}) =>
      '<button type="button" data-section-anchor="' + UI.escape(id) + '" aria-controls="' +
      UI.escape(id) + '">' + icon + UI.escape(label) + '</button>'
    ).join('') + '</div>';
    if (!collapsible) {
      return '<div class="ui-section-index" role="group" aria-label="' + UI.escape(label) + '">' + controls + '</div>';
    }
    return '<details class="ui-section-index"' + (open ? ' open' : '') + '><summary>' +
      UI.escape(label) + '</summary>' + controls + '</details>';
  };

  UI.bindSectionIndex = (root, {scroll} = {}) => {
    root.addEventListener('click', event => {
      if (event.defaultPrevented) return;
      const button = event.target.closest('.ui-section-index [data-section-anchor]');
      const target = button && root.getElementById(button.dataset.sectionAnchor);
      if (!target) return;
      target.tabIndex = -1;
      target.focus({preventScroll:true});
      if (!scroll?.(target)) target.scrollIntoView({block:'start'});
      button.closest('.ui-section-index').querySelector('[aria-current="location"]')?.removeAttribute('aria-current');
      button.setAttribute('aria-current', 'location');
    });
  };
})(globalThis.CivicUI);
