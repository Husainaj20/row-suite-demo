// Decode legacy escaped line breaks and native FileMaker carriage returns.
function decodeFileMakerText(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(/\{\{CR\}\}/g, '\n')
    .replace(/\{\{LF\}\}/g, '\n')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\r/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n|\r/g, '\n');
}

// Existing buyer names take precedence. Related entries fill empty summaries;
// unmarked entities require an explicit policy supplied by FileMaker.
function populateRelatedBuyers(records, fields, payload) {
  const diagnostics = [];
  if (typeof payload.buyerRows !== 'string') return { records, diagnostics };
  if (payload.buyerRows === '?') throw new Error('FileMaker could not retrieve related buyer information.');

  const normalizeKey = key => String(key).replace(/[\s_-]/g, '').toLowerCase();
  const buyerKey = fields.find(key => normalizeKey(key) === 'buyername');
  const primaryKey = fields.find(key => normalizeKey(key) === 'primarykey');
  const statusKey = fields.find(key => normalizeKey(key) === 'recordstatus');
  const parcelKey = fields.find(key => ['parcel', 'parcelnumber'].includes(normalizeKey(key)));
  if (!buyerKey || !primaryKey) return { records, diagnostics };

  const byProperty = new Map();
  const recordSep = payload.buyerRecordSep || '\u001e';
  const fieldSep = payload.buyerFieldSep || '\u001d';
  if (payload.buyerRows) {
    payload.buyerRows.split(recordSep).forEach(row => {
      const values = row.split(fieldSep);
      if (values.length !== 5) throw new Error('Related buyer information has an invalid column count.');
      const [propertyId, fullName, entityName, selected, tenancyId] = values;
      if (!propertyId) return;
      const entries = byProperty.get(propertyId) || [];
      entries.push({
        fullName: decodeFileMakerText(fullName).trim(),
        entityName: decodeFileMakerText(entityName).trim(),
        selected: selected.trim() === '1',
        tenancyId
      });
      byProperty.set(propertyId, entries);
    });
  }

  const uniqueNames = names => {
    const seen = new Set();
    return names.filter(name => {
      const key = name.toLowerCase();
      if (!name || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  const populated = records.map(record => {
    if (String(record[buyerKey] || '').trim()) return record;
    const entries = byProperty.get(String(record[primaryKey] || '')) || [];
    let names = uniqueNames(entries.filter(entry => entry.selected)
      .map(entry => entry.fullName || entry.entityName));
    let source = 'Selected buyer entries';
    const closed = String(record[statusKey] || '').trim().toLowerCase() === 'closed';
    if (!names.length && closed && payload.buyerPolicy === 'closed-single-entity') {
      const entities = uniqueNames(entries.map(entry => entry.entityName));
      if (entities.length === 1) {
        names = entities;
        source = 'Single related housing entity';
      }
    }
    if (closed || names.length) {
      diagnostics.push({
        primaryKey: record[primaryKey],
        parcel: parcelKey ? record[parcelKey] : '',
        buyerName: names.join('\n'),
        source: names.length ? source : 'Buyer confirmation required'
      });
    }
    return names.length ? { ...record, [buyerKey]: names.join('\n') } : record;
  });
  return { records: populated, diagnostics };
}

