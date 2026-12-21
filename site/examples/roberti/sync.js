/* Revalidate the identity, then refresh only the active list when it is stale. */
window.RobertiSync=(()=>{
  const interval=120000;
  let checkedAt=0,pending=null;
  function reset(){checkedAt=Date.now();pending=null;}
  async function refresh(){
    if(pending||!app.session||app.busy||app.loading.size||MaintenanceUI.state.loading||document.hidden||document.querySelector('dialog[open]')||MaintenanceUI.state.reportBusy||SectionEditors.hasChanges())return false;
    if(RobertiNative.active())return false;
    const owner=app.session;
    const job={owner};pending=job;checkedAt=Date.now();
    try{
      const identity=await api('/session',{cache:'no-store'});
      if(app.session!==owner||pending!==job)return false;
      if(identity.account?.toLowerCase()!==owner.account.toLowerCase()||identity.csrf!==owner.csrf){sessionExpired();return false;}
      return true;
    }catch(error){
      if(app.session===owner&&pending===job&&[401,403].includes(error.status))sessionExpired();
      return false;
    }finally{if(pending===job)pending=null;}
  }
  async function check(){
    if(Date.now()-checkedAt<interval)return;
    if(!await refresh())return;
    if(['reports','maintenance'].includes(currentPage)||currentPage==='parcel'&&tab==='maintenance')return;
    const visible=currentPage==='parcel'?tab:currentPage;
    const entity=({documents:'documents',tenancy:'tenancy',diary:'diary',history:'diary',admin:'staff'})[visible]||'parcels';
    const page=app.entities[entity];
    if(page?.checkedAt&&Date.now()-page.checkedAt>=interval&&!app.errors[entity]&&!app.busy&&!document.querySelector('dialog[open]'))void loadEntity(entity,true);
  }
  setInterval(check,interval);
  window.addEventListener('focus',check);
  return {refresh,reset};
})();
