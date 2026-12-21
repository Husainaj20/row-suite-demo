/* Shared presentation capabilities. Server/native source remains authoritative. */
window.RobertiAccess=(()=>{
  const valid=a=>a&&a.schemaVersion===1&&typeof a.version==='string'&&typeof a.role==='string'&&a.capabilities&&typeof a.capabilities==='object';
  const authorization=session=>valid(session?.authorization)?session.authorization:null;
  const can=(session,key)=>authorization(session)?.capabilities[key]===true;
  function apply(session,data){
    if(!session||!data||!Object.hasOwn(data,'authorization'))return false;
    if(!valid(data.authorization)){const changed=!!session.authorization;delete session.authorization;session.canAssign=false;session.canManageStaff=false;return changed;}
    const changed=JSON.stringify(session.authorization)!==JSON.stringify(data.authorization);
    session.authorization=data.authorization;
    session.canAssign=can(session,'assignment.manage');
    session.canManageStaff=can(session,'staff.edit');
    return changed;
  }
  function page(session,entity,data){
    return {...data,editableFields:can(session,entity+'.edit')?(data.editableFields||[]).filter(f=>f!=='Agent Name'||can(session,'assignment.manage')):[],
      canCreate:data.canCreate===true&&can(session,entity+'.create'),
      canDelete:data.canDelete===true&&can(session,entity+'.delete'),
      canRemove:entity==='diary'&&data.canRemove===true&&can(session,'diary.remove'),
      canLink:entity==='parcels'&&data.canLink===true&&can(session,'parcels.link'),
      canUpload:data.canUpload===true&&entity==='documents'&&can(session,'documents.upload')};
  }
  function reason(session){return authorization(session)?.reason||'Role metadata is unavailable. This session is read only until the workspace gateway is updated.';}
  return {authorization,can,apply,page,reason};
})();
