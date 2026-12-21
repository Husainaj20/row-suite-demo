/* Roberti Next domain feature: households.js */
function householdMembers(tenant){return (app.entities.households?.records||[]).filter(row=>String(field(row.fieldData,'TenantID'))===String(field(tenant.fieldData,'PrimaryKey')));}
async function showHousehold(tenantId){
 const tenant=app.entities.tenancy?.records.find(row=>row.recordId===tenantId);if(!tenant)return;
 await loadEntity('households');const config=app.entities.households;
 if(!config){info('Household members',`<p>${esc(app.errors.households||'The household records could not be loaded. Retry from the tenant list.')}</p>`);return;}
 const members=householdMembers(tenant);const title=field(tenant.fieldData,'Full Name')||field(tenant.fieldData,'housing entity name')||'Tenant household';
 info('Household members',`<p>${esc(title)}</p><p class="muted">Additional people linked to this tenant. The main tenant is recorded separately.</p>${table(['Name','Actions'],members.map(row=>`<tr><td>${esc([field(row.fieldData,'First Name'),field(row.fieldData,'Last Name')].filter(Boolean).join(' ')||'Name not recorded')}</td><td>${config.editableFields.length?button('Edit','edit-household',false,`data-id="${esc(row.recordId)}"`):''}${config.canDelete?button('Delete','delete-household',false,`data-id="${esc(row.recordId)}"`):''}</td></tr>`).join(''))}<div class="form-footer">${config.canCreate?button('Add household member','create-household',true,`data-id="${esc(tenant.recordId)}"`):''}</div>`);
}
async function householdAction(name,id,target){
 if(name==='delete-tenant'){
  const row=app.entities.tenancy?.records.find(row=>row.recordId===id);if(!row)return true;
  const members=householdMembers(row);if(members.length){info('Household members are still linked',`<p>Remove the ${members.length} additional household member${members.length===1?'':'s'} before deleting this tenant.</p>${button('Manage household','manage-household',true,`data-id="${esc(id)}"`)}`);return true;}
  info('Delete tenant?',`<p>${esc(field(row.fieldData,'Full Name')||field(row.fieldData,'housing entity name')||'Tenant record')}</p><p>This deletes the tenant record and updates the parcelâ€™s buyer and eligibility information. The parcel and diary history remain available.</p><p id="tenantDeleteError" class="field-error" role="alert"></p><div class="form-footer">${button('Cancel','close-dialog')}${button('Delete tenant','confirm-delete-tenant',true,`data-id="${esc(id)}"`)}</div>`);return true;
 }
 if(name==='confirm-delete-tenant'){
  if(app.busy)return true;const row=app.entities.tenancy?.records.find(row=>row.recordId===id);if(!row)return true;
  app.busy=true;target.disabled=true;
  try{const result=await api('/records/tenancy/'+id,{method:'DELETE',body:{modId:row.modId,confirmRecordId:id}});if(result.ok!==true||result.recordId!==id)throw new Error('FileMaker did not confirm deletion. Refresh before continuing.');app.entities.tenancy.records=app.entities.tenancy.records.filter(row=>row.recordId!==id);$('#dialog').close();loadEntity('parcels',true);delete app.entities.diary;render();toast('Tenant deletion confirmed by FileMaker.');}
  catch(error){$('#tenantDeleteError').textContent=error.message+' Refresh to check the saved record before trying again.';}
  finally{app.busy=false;}return true;
 }
 if(name==='manage-household'){await showHousehold(id);return true;}
 if(name==='create-household'){
  const tenant=app.entities.tenancy?.records.find(row=>row.recordId===id);
  if(tenant)editForm('households',null,relatedParcel(tenant),tenant);return true;
 }
 if(name==='edit-household'){
  const row=app.entities.households?.records.find(row=>row.recordId===id);if(row)editForm('households',row,null);return true;
 }
 if(name==='delete-household'){
  const row=app.entities.households?.records.find(row=>row.recordId===id);if(!row)return true;
  info('Delete household member?',`<p>${esc([field(row.fieldData,'First Name'),field(row.fieldData,'Last Name')].filter(Boolean).join(' '))}</p><p>This removes the additional member and updates the household size.</p><p id="householdDeleteError" class="field-error" role="alert"></p><div class="form-footer">${button('Cancel','close-dialog')}${button('Delete member','confirm-delete-household',true,`data-id="${esc(id)}"`)}</div>`);return true;
 }
 if(name==='confirm-delete-household'){
  if(app.busy)return true;const row=app.entities.households?.records.find(row=>row.recordId===id);if(!row)return true;
  app.busy=true;target.disabled=true;
  try{const result=await api('/records/households/'+id,{method:'DELETE',body:{modId:row.modId,confirmRecordId:id}});if(result.ok!==true||result.recordId!==id)throw new Error('FileMaker did not confirm deletion. Refresh before continuing.');app.entities.households.records=app.entities.households.records.filter(row=>row.recordId!==id);$('#dialog').close();loadEntity('tenancy',true);delete app.entities.diary;render();toast('Household member deletion confirmed by FileMaker.');}
  catch(error){$('#householdDeleteError').textContent=error.message+' Refresh to check the saved record before trying again.';}
  finally{app.busy=false;}return true;
 }
 return false;
}
