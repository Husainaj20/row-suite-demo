/* Presentation for a directory-led bulk assignment workflow. */
globalThis.CivicAssignmentBoard = (() => {
  const escape = value => CivicUI.escape(value);
  const disabled = value => value ? ' disabled' : '';

  function render(view) {
    const {groups, rows, picked, destinations, destination, plan, results} = view;
    const lock = view.busy || !!plan;
    const prefix = escape(view.idPrefix);
    const choices = groups.map(group => `
      <button type="button" class="ui-button" data-board="group" data-key="${escape(group.key)}"
        aria-pressed="${group.key === view.group}"${disabled(lock)}>
        <span>${escape(group.label)}</span><small>${escape(group.count)}</small>
      </button>`).join('');
    const tableRows = rows.map(row => `<tr>
      <td><input type="checkbox" data-board="item" value="${escape(row.id)}"
        aria-label="Select ${escape(row.label)}" ${picked.has(row.id) ? 'checked' : ''}${disabled(!view.writable || !row.selectable)}></td>
      <td><strong>${escape(row.label)}</strong><small>${escape(row.detail)}</small></td>
      <td>${escape(row.ownerLabel)}</td></tr>`).join('');
    const table = CivicUI.Table({
      headers:['<input type="checkbox" data-board="page" aria-label="Select all rows on this page"'+
        (rows.some(row=>row.selectable) && rows.every(row=>!row.selectable || picked.has(row.id))?' checked':'')+
        disabled(!view.writable || !rows.some(row=>row.selectable))+'>', escape(view.itemLabel), escape(view.currentLabel)],
      rows:tableRows || `<tr><td colspan="3">${escape(view.emptyLabel)}</td></tr>`
    });
    const reviewRows = plan?.rows.map(row => `<tr><td><strong>${escape(row.label)}</strong>
      <small>${escape(row.detail)}</small></td><td>${escape(row.fromLabel)}</td><td>${escape(row.toLabel)}</td></tr>`).join('');
    return `<div class="assignment-board">
      <aside class="assignment-card" aria-labelledby="${prefix}-directory">
        <h2 id="${prefix}-directory">${escape(view.directoryLabel)}</h2>
        <p class="muted">${escape(view.directorySummary)}</p>
        <div class="assignment-directory">${choices}</div>
      </aside>
      <section class="assignment-card" aria-labelledby="${prefix}-list">
        <div class="assignment-toolbar"><h2 id="${prefix}-list">${escape(view.scopeLabel)}</h2>
          <label>${escape(view.searchLabel)}<input type="search" data-board="search" value="${escape(view.query)}"
            placeholder="${escape(view.searchPlaceholder)}"${disabled(lock)}></label>
        </div>
        ${view.writable || lock ? `<div class="assignment-batch">
          <strong role="status">${picked.size} selected</strong>
          <button type="button" class="ui-button" data-board="clear"${disabled(lock || !picked.size)}>Clear selection</button>
          <label>Assign to<select data-board="destination"${disabled(lock)}>
            <option value="">${escape(view.destinationLabel)}</option>
            ${destinations.map(name=>`<option value="${escape(name)}" ${name===destination?'selected':''}>${escape(name)}</option>`).join('')}
          </select></label>
          <button type="button" class="ui-button primary" data-board="review"${disabled(lock || !view.canReview)}>Review changes</button>
        </div>` : ''}
        <p class="assignment-status" role="status">${escape(view.message)}</p>
        ${plan ? `<section aria-labelledby="${prefix}-review">
          <h2 id="${prefix}-review" tabindex="-1">${plan.undo ? 'Review undo' : 'Review assignment changes'}</h2>
          <p class="muted">${escape(view.reviewSummary)}</p>
          ${CivicUI.Table({headers:[view.itemLabel,view.currentLabel,view.newLabel].map(escape),rows:reviewRows})}
          <div class="assignment-actions">
            <button type="button" class="ui-button" data-board="cancel"${disabled(view.busy)}>Back to selection</button>
            <button type="button" class="ui-button primary" data-board="confirm"${disabled(view.busy || !view.writable)}>
              ${view.busy ? 'Saving…' : plan.undo ? 'Confirm undo' : 'Confirm changes'}</button>
          </div>
        </section>` : table + (view.pages > 1 ? `<div class="assignment-actions">
          <button type="button" class="ui-button" data-board="previous"${disabled(view.page===0)}>Previous</button>
          <span>Page ${view.page+1} of ${view.pages}</span>
          <button type="button" class="ui-button" data-board="next"${disabled(view.page+1===view.pages)}>Next</button>
        </div>` : '')}
        ${results.length ? `<details open><summary>Batch results</summary><ul>${results.map(result=>
          `<li><strong>${escape(result.label)}</strong> · ${escape(result.message)}</li>`).join('')}</ul></details>` : ''}
        ${view.canUndo && !plan ? '<div class="assignment-actions"><button type="button" class="ui-button" data-board="undo">Undo last batch</button></div>' : ''}
      </section>
    </div>`;
  }
  return {render};
})();
