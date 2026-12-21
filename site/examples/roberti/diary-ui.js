/* Shared diary action component. FileMaker script 13 retains removed records. */
window.DiaryUI=(()=>{
  let confirmation=null;
  const active=row=>[1,'1',1.0,'1.0'].includes(row?.fieldData?.confirmation);
  const removed=row=>[2,'2',2.0,'2.0'].includes(row?.fieldData?.confirmation);
  const own=(session,row)=>typeof session?.displayName==='string'&&session.displayName.trim()&&typeof row?.fieldData?.['Agent Name']==='string'&&row.fieldData['Agent Name'].trim()&&session.displayName.toLowerCase()===row.fieldData['Agent Name'].toLowerCase();
  const canEdit=(session,row)=>active(row)&&RobertiAccess.can(session,'diary.edit')&&!!own(session,row);
  const canRemove=(session,row,page)=>active(row)&&page?.canRemove===true&&RobertiAccess.can(session,'diary.remove')&&(!!own(session,row)||RobertiAccess.authorization(session)?.privilegeSet==='[Full Access]');
  function rowActions(session,row,page){return canRemove(session,row,page)?button('Remove','remove-diary',false,`data-id="${esc(row.recordId)}"`):'';}
  function show(row){
    confirmation={record:JSON.parse(JSON.stringify(row)),session:app.session};
    const parent=relatedParcel(row);
    info('Remove diary entry?',`<p>${esc(parent?`${parent.parcel} · ${parent.address}`:field(row.fieldData,'Parcel Number')||'Diary record')}</p><dl class="access-permissions"><div><dt>Date</dt><dd>${esc(dateText(field(row.fieldData,'Diary Date')))}</dd></div><div><dt>Agent</dt><dd>${esc(field(row.fieldData,'Agent Name'))}</dd></div></dl><p class="record-note">${esc(field(row.fieldData,'Diary Entry'))}</p><p>This entry will leave the active diary. FileMaker retains the original note, author and parcel link, and records this change in the parcel history.</p><label class="check-row"><input id="diaryRemovalReviewed" type="checkbox"> I reviewed this diary entry and want to remove it.</label><p id="diaryRemovalError" class="field-error" role="alert"></p><div class="form-footer">${button('Cancel','close-dialog')}${button('Remove entry','confirm-remove-diary',true,`data-id="${esc(row.recordId)}" disabled`)}</div>`);
  }
  function refresh(){
    if(!confirmation||app.busy)return;
    const control=document.querySelector('[data-action="confirm-remove-diary"]');
    if(control)control.disabled=!document.getElementById('diaryRemovalReviewed')?.checked||!canRemove(app.session,confirmation.record,app.entities.diary)||confirmation.session!==app.session;
  }
  async function action(name,id,target){
    if(name==='close-dialog'&&!app.busy){confirmation=null;return false;}
    if(name==='remove-diary'){
      if(app.busy)return true;
      const row=app.entities.diary?.records.find(r=>r.recordId===id);
      if(!row||!canRemove(app.session,row,app.entities.diary)){info('Removal unavailable','<p>Only the original agent or a FileMaker Full Access account can remove an active diary entry. Removal must also be enabled by the installed gateway.</p>');return true;}
      show(row);return true;
    }
    if(name!=='confirm-remove-diary')return false;
    if(app.busy)return true;
    const pending=confirmation,row=pending?.record;
    if(!row||row.recordId!==id||pending.session!==app.session||!document.getElementById('diaryRemovalReviewed')?.checked||!canRemove(app.session,row,app.entities.diary))return true;
    app.busy=true;target.disabled=true;
    try{
      const result=await api('/records/diary/'+id+'/remove',{method:'POST',body:{modId:row.modId,confirmRecordId:id}});
      const stored=result.record,keys=['PrimaryKey','RID','Diary Date','Agent Name','Diary Entry'];
      if(result.removed!==true||result.retained!==true||stored?.recordId!==id||!/^\d+$/.test(stored?.modId)||stored.modId===row.modId||!removed(stored)||keys.some(k=>stored.fieldData?.[k]!==row.fieldData[k]))throw new Error('FileMaker did not confirm retained removal.');
      if(app.session!==pending.session||confirmation!==pending)return true;
      document.getElementById('dialog').close();confirmation=null;
      // Reload through the existing request fencing; never splice an older page.
      loadEntity('diary',true);loadEntity('parcels',true);
      toast('Entry removed from the active diary and retained in FileMaker.');
    }catch(error){
      if(app.session===pending.session&&confirmation===pending){const notice=document.getElementById('diaryRemovalError');if(notice)notice.textContent=error.message+' Close this dialog, refresh and check the entry before another attempt.';}
      // Confirmation stays disabled after failure or uncertainty. No silent retry.
      confirmation=null;
    }finally{app.busy=false;}
    return true;
  }
  document.addEventListener('change',e=>{if(e.target.id==='diaryRemovalReviewed')refresh();});
  document.getElementById('dialog').addEventListener('cancel',e=>{if(app.busy&&confirmation)e.preventDefault();else confirmation=null;});
  return {active,removed,canEdit,canRemove,rowActions,action,refresh};
})();
