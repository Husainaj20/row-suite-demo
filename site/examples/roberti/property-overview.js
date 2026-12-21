/* Property facts and related activity composed from the existing scoped reads. */
const PropertyOverview = (() => {
  const UI = CivicUI;
  const sections = [
    ['notes','Record notes','file-text'],
    ['sales-summary','Sales & escrow','chart-bar'],
    ['people','Tenants & buyers','users'],
    ['diary','Diary','calendar-blank'],
    ['documents','Documents','file-text'],
    ['repairs-summary','Maintenance','wrench'],
    ['facts','Property facts','house'],
  ];
  const entities = ['documents', 'diary', 'tenancy'];
  const sectionId = name => 'property-section-' + name;
  function route(property, section, label) {
    const href = RobertiModule.propertyRoute({
      parcelKey:property.id, section, can:capability => RobertiAccess.can(app.session, capability),
    });
    return href ? '<a class="property-workspace-link" href="' + esc(href) + '">' + esc(label) + '</a>' : '';
  }
  const navigation = ({collapsible = true} = {}) => UI.SectionIndex({
    label: collapsible ? 'On this page' : 'Overview sections',
    collapsible,
    open: false,
    items: sections.map(([name, label, symbol]) => ({id: sectionId(name), label, icon: icon(symbol)})),
  });
  function section(name, body, action = '') {
    const [, title, symbol] = sections.find(([key]) => key === name);
    return UI.DetailSection({id: sectionId(name), title, icon: icon(symbol), action, body});
  }

  function related(property, entity, empty, renderRows) {
    if (!RobertiAccess.can(app.session, entity + '.read'))
      return '<p class="property-overview-feedback">Access to these records is restricted.</p>';
    const data = app.entities[entity];
    const scoped = data && (!data.scopeKey || data.scopeKey === property.id);
    const rows = scoped ? relatedRows(entity, property) : [];
    const active = entityRequests.get(entity);
    const error = active?.scope !== property.id && app.errors[entity];
    const warning = error
      ? '<p class="property-overview-feedback" role="alert">' + esc(error) + ' ' +
        button('Retry', 'retry', false, 'data-entity="' + entity + '"') + '</p>'
      : '';
    if (error) return (rows.length ? renderRows(rows, data.complete) : '') + warning;
    if (rows.length) return renderRows(rows, data.complete) + (data.complete ? '' :
      '<p class="property-overview-feedback">Showing records received so far.</p>');
    return '<p class="property-overview-feedback">' +
      (scoped && data.complete ? esc(empty) : 'Loading property records…') + '</p>';
  }

  function recent(rows, dateField, limit) {
    const sort = {key:'date', type:'date', value:row => field(row.fieldData, dateField)};
    return UI.ListModel.derive(rows, {
      query:'', filters:{}, sort:'date', direction:-1, page:0, pageSize:limit,
    }, {identity:'recordId', columns:[sort]}).rows;
  }

  function files(rows) {
    return '<ul class="property-file-list">' + recent(rows, 'document creation date', 3).map(row => {
      const fields = row.fieldData;
      const name = field(fields, 'Filename') || field(fields, 'Description') || 'Untitled document';
      const id = esc(row.recordId);
      const canPreview = !!field(fields, 'Media Entry') && RobertiAccess.can(app.session, 'documents.download');
      const label = canPreview ? '<button class="doc-name-button" type="button" data-action="preview-document" data-id="' +
        id + '">' + esc(name) + '</button>' : '<span>' + esc(name) + '</span>';
      return '<li>' + label + '<small>' + esc(dateText(field(fields, 'document creation date'))) + '</small></li>';
    }).join('') + '</ul>';
  }

  function diary(rows) {
    return '<ul class="property-diary-summary">' + recent(rows, 'Diary Date', 2).map(row =>
      '<li><small>' + esc(dateText(field(row.fieldData, 'Diary Date'))) + '</small><span>' +
      esc(field(row.fieldData, 'Diary Entry') || 'No note recorded.') + '</span></li>'
    ).join('') + '</ul>';
  }

  function render(property, propertyFields) {
    const data = property.record.fieldData;
    const facts = (names, labels) => UI.FactGrid({
      items: names.map((name, index) => [labels[index], hasField(data,name)
        ? dateText(field(data, name)) : 'Unavailable from source']),
    });
    const sales = facts(['escrow open', 'escrow pending close', 'escrow close'],
      ['Escrow opened', 'Expected escrow close', 'Actual close']);
    // FileMaker stores buyer selection on a linked tenancy record.
    const buyers = related(property, 'tenancy', 'No linked tenants or buyers.', (rows, complete) => {
      const selected = rows.filter(row => Number(field(row.fieldData, 'buyer')) === 1).map(row =>
        field(row.fieldData, 'Full Name') || field(row.fieldData, 'housing entity name')
      ).filter(Boolean);
      return UI.FactGrid({items:[
        ['Selected buyer', selected.join(', ') || '—'],
        [complete ? 'Linked records' : 'Linked records loaded', rows.length.toLocaleString()],
      ]});
    });
    const documents = related(property, 'documents', 'No linked documents.', files);
    const activity = related(property, 'diary', 'No diary entries recorded.', diary);
    const propertyFacts = ['address', 'building', 'valuation'].map(id => propertyFields(property, id)).join('') +
      UI.FactGrid({items:[['Parcel number',property.parcel],['Eligibility',property.eligibility],
        ['Repair status',field(data, 'repair status')]]});
    const salesActions = '<div class="guide-section-actions">' + route(property, 'sales', 'Review sales milestones') +
      (WorkspaceDesign.canEditProperty('sales') ? button('Update escrow dates', 'edit-parcel', false,
        'data-id="' + esc(property.id) + '" data-group="sales"') : '') + '</div>';
    const body = propertyFields(property, 'notes', {inWorkspace:true}) +
      section('sales-summary', sales + '<div class="section-edit-slot" data-slot="sales"></div>', salesActions) +
      section('people', buyers, route(property, 'tenancy', 'Review tenants & buyers')) +
      section('diary', activity, route(property, 'diary', 'View diary')) +
      section('documents', '<p class="property-overview-feedback">Attachments and document details for this property.</p>',
        route(property, 'documents', 'View documents')) +
      section('repairs-summary', facts(['repair start','repair end'], ['Repair start','Repair end']),
        route(property, 'maintenance', 'View maintenance')) +
      section('facts', propertyFacts);
    const context = UI.DetailSection({id:'property-recent-documents', title:'Recent documents',
      icon:icon('file-text'), body:documents + route(property, 'documents', 'Open document records')});
    return UI.DetailWorkspace({body,context,contextLabel:'Property documents'});
  }

  return {entities, navigation, render};
})();
