/* Translate the FileMaker parcel and staff contract for the Agent Portal. */
const RobertiAssignmentSource = (() => {
  const fieldName = 'Agent Name';

  function canView(session) {
    const auth = RobertiAccess.authorization(session);
    return auth?.verified === true &&
      ['supervisor', 'security-admin'].includes(auth.role) &&
      RobertiAccess.can(session, 'parcels.read') && RobertiAccess.can(session, 'staff.read');
  }

  function roster(staff) {
    const names = new Map();
    for (const {fieldData, recordId} of staff) {
      const name = String(field(fieldData, 'Full Name')).trim();
      if (!name || ['?', '<no access>'].includes(name.toLowerCase())) continue;
      const key = name.toLowerCase();
      const entry = names.get(key);
      if (entry) entry.ids.add(String(recordId));
      else names.set(key, {name, ids:new Set([String(recordId)])});
    }
    return [...names.values()].sort((a,b)=>a.name.localeCompare(b.name));
  }

  function rows(records) {
    return records.map(parcel => ({
      id:String(parcel.record.recordId), key:String(field(parcel.record.fieldData,'PrimaryKey')),
      label:parcel.parcel || parcel.address,
      detail:parcel.address, owner:parcel.agent, loaded:parcel.agentLoaded !== false,
      storedOwner:field(parcel.record.fieldData,fieldName), modId:String(parcel.record.modId ?? '')
    }));
  }

  async function save(change) {
    const data = await api('/records/parcels/'+encodeURIComponent(change.id), {
      method:'PATCH', body:{modId:change.modId, fieldData:{[fieldName]:change.to}}
    });
    const saved = data.record;
    if (String(saved?.recordId) !== change.id || !/^\d+$/.test(String(saved.modId)) ||
        String(saved.modId) === change.modId ||
        saved.fieldData?.PrimaryKey !== change.key ||
        saved.fieldData?.[fieldName] !== change.to) {
      throw new Error('FileMaker did not confirm the intended parcel and assignment. Refresh to verify it.');
    }
    return saved;
  }

  return {canView, roster, rows, save, fieldName};
})();
