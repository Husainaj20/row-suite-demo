/* Portable paging and list presentation for browsers and CommonJS. */
(() => {
  'use strict';

  const canceled = () => new DOMException('Record loading was canceled.', 'AbortError');

  /**
   * @template Record, Position, Metadata
   * @param {{initialPosition: Position, readPage: (request: {position: Position, limit: number, signal: AbortSignal}) => Promise<{records: Record[], next: Position | null, metadata?: Metadata, identityScope?: string, onAccepted?: () => void}>, getRecordId: (record: Record) => string | number, batchSize?: number, maxRecords?: number, limitMessage?: string, rejectRepeated?: boolean}} options
   */
  function createLoader({initialPosition, readPage, getRecordId, batchSize = 50, maxRecords = Infinity, limitMessage = 'The record limit was reached.', rejectRepeated = false}) {
    let position = initialPosition, metadata = null, error = null, pending = null;
    const rows = [], ids = new Set();
    let identityScope, scopeIds = new Set();

    function loadMore(limit = batchSize, {signal} = {}) {
      if (signal?.aborted) return Promise.reject(canceled());
      if (pending) return pending.promise;
      if (position === null) return Promise.resolve([]);
      if (!Number.isInteger(limit) || limit < 1) return Promise.reject(new RangeError('Page size must be a positive integer.'));

      const controller = new AbortController();
      const job = {controller};
      pending = job;
      error = null;
      const abort = () => controller.abort();
      signal?.addEventListener('abort', abort, {once: true});
      let rejectCanceled;
      const cancellation = new Promise((_, reject) => { rejectCanceled = () => reject(canceled()); });
      controller.signal.addEventListener('abort', rejectCanceled, {once: true});

      const request = {position, limit, signal: controller.signal};
      const work = Promise.resolve().then(() => {
        if (controller.signal.aborted) throw canceled();
        return readPage(request);
      });
      job.promise = Promise.race([work, cancellation]).then(page => {
        if (pending !== job || controller.signal.aborted) throw canceled();
        if (!Array.isArray(page?.records) || page.next === undefined || page.records.length > limit) {
          throw new Error('The requested page was not confirmed.');
        }

        const seen = identityScope === page.identityScope ? scopeIds : new Set();
        const batch = new Map();
        for (const row of page.records) {
          const id = getRecordId(row);
          if (id === undefined || id === null || id === '' || rejectRepeated && (seen.has(id) || batch.has(id))) {
            throw new Error('A record was missing its identity or repeated while loading. Refresh before continuing.');
          }
          if (!batch.has(id)) batch.set(id, row);
        }
        const additions = [...batch].filter(([id]) => !ids.has(id));
        if (rows.length + additions.length > maxRecords) throw new Error(limitMessage);
        page.onAccepted?.();

        const added = additions.map(([id, row]) => {
          ids.add(id);
          rows.push(row);
          return row;
        });
        if (rejectRepeated) for (const id of batch.keys()) seen.add(id);
        identityScope = page.identityScope;
        scopeIds = seen;
        metadata = page.metadata ?? null;
        position = page.next;
        return added;
      }).catch(failure => {
        if (pending === job && !controller.signal.aborted) error = failure;
        throw failure;
      }).finally(() => {
        signal?.removeEventListener('abort', abort);
        controller.signal.removeEventListener('abort', rejectCanceled);
        if (pending === job) pending = null;
      });
      return job.promise;
    }

    function cancel() {
      pending?.controller.abort();
      pending = null;
    }

    function reset(nextPosition = initialPosition) {
      cancel();
      position = nextPosition;
      metadata = error = null;
      rows.length = 0;
      ids.clear();
      scopeIds.clear();
    }

    return {
      loadMore, cancel, reset,
      get rows() { return rows; },
      get metadata() { return metadata; },
      get error() { return error; },
      get done() { return position === null; },
      get loading() { return pending !== null; }
    };
  }

  /** Keep an existing visible window when new records would insert or reorder it. */
  function createWindow(getRecordId) {
    let key, visibleIds = [], staged = false;
    function reset() { key = undefined; visibleIds = []; staged = false; }
    function select({viewKey, rows, availableRows}) {
      const ids = rows.map(getRecordId);
      if (key === viewKey && visibleIds.some((id, index) => id !== ids[index])) {
        const available = new Map(availableRows.map(row => [getRecordId(row), row]));
        if (visibleIds.every(id => available.has(id))) {
          staged = true;
          return {rows: visibleIds.map(id => available.get(id)), staged};
        }
      }
      key = viewKey;
      visibleIds = ids;
      staged = false;
      return {rows, staged};
    }
    function apply() { if (staged) reset(); }
    return {select, apply, reset};
  }

  /** Animate a bounded number of new DOM nodes visible within their scroll containers. */
  function fadeVisible(nodes, {duration = 160, maxAnimated = 12} = {}) {
    if (!nodes.length || duration <= 0 || maxAnimated <= 0 || typeof IntersectionObserver !== 'function') return;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    if (preference.matches) return;
    const observer = new IntersectionObserver(entries => {
      observer.disconnect();
      if (preference.matches) return;
      const visible = entries.filter(({target, intersectionRatio}) => target.isConnected && intersectionRatio > 0);
      for (const {target} of visible.slice(0, maxAnimated)) target.animate?.([{opacity: 0.55}, {opacity: 1}], {duration, easing: 'ease-out'});
    });
    for (const node of nodes) observer.observe(node);
  }

  const api = {createLoader, createWindow, fadeVisible};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.ProgressiveLoading = api;
})();
