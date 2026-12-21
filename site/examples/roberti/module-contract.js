/* R/W hub can request a scoped navigation target for its signed-in user. */
globalThis.RobertiModule = (() => {
  const sections = Object.freeze({
    overview: 'parcels.read',
    map: 'parcels.read',
    sales: 'parcels.read',
    tenancy: 'tenancy.read',
    diary: 'diary.read',
    documents: 'documents.read',
    maintenance: 'maintenance.read',
    related: 'parcels.read',
    history: 'diary.read',
  });
  function propertyRoute({parcelKey, section = 'overview', can}) {
    if (typeof can !== 'function' || typeof parcelKey !== 'string' || !parcelKey.trim() || parcelKey.length > 256)
      return null;
    if (!Object.hasOwn(sections, section) || can(sections[section]) !== true) return null;
    return '#parcel/' + encodeURIComponent(parcelKey) + '/' + section;
  }
  return Object.freeze({id:'roberti', version:1, propertyRoute});
})();
