/* Shared related-parcel view and reviewed two-record command for browser/native. */
window.RelatedParcelsUI=(()=>{
  let review=null;
  const keys=value=>typeof value==='string'?value.split(/\r\n|\r|\n/).filter(Boolean):null;
  const key=row=>row?.fieldData?.PrimaryKey;
  const locationText=fields=>[fields.City,fields.Unit?'Unit '+fields.Unit:''].filter(Boolean).join(' · ');
  const contains=(row,id)=>keys(row?.fieldData?.relatedPrimaryKeys)?.some(v=>v.toLowerCase()===String(id).toLowerCase());
  const collator=new Intl.Collator('en-US',{numeric:true,sensitivity:'base'});
  function nativePeer(left,right){
    const a=left.fieldData,b=right.fieldData;
    const identifiers=[a.Parcel,b.Parcel,a['Parcel No'],b['Parcel No']];
    return identifiers.every(v=>typeof v==='string'&&v.trim()&&v.trim()!=='?')&&a.Parcel===b.Parcel&&
      a['Parcel No'].trim().toLowerCase()!==b['Parcel No'].trim().toLowerCase()&&
      Object.hasOwn(b,'Selection')&&(b.Selection===''||b.Selection===null)&&
      typeof b.Address==='string'&&b.Address.trim()!=='?';
  }
  function candidates(left,parcels,query=''){
    const term=query.normalize('NFKD').toLowerCase().trim();
    return parcels.filter(p=>nativePeer(left,p.record)&&p.record.recordId!==left.recordId&&typeof key(p.record)==='string'&&key(p.record).toLowerCase()!==String(key(left)).toLowerCase()&&keys(p.record.fieldData.relatedPrimaryKeys)&&!contains(left,p.id)&&!contains(p.record,key(left))&&(!term||[p.parcel,p.address,p.city,p.unit].some(v=>String(v||'').normalize('NFKD').toLowerCase().includes(term)))).sort((a,b)=>collator.compare(a.parcel,b.parcel)||collator.compare(a.unit||'',b.unit||'')||(a.record.recordId<b.record.recordId?-1:a.record.recordId>b.record.recordId?1:0));
  }
  const optionHTML=options=>'<option value="">Select a parcel</option>'+options.map(p=>`<option value="${esc(p.record.recordId)}">${esc(p.parcel)} · ${esc(p.address)}${p.unit?` · Unit ${esc(p.unit)}`:''} · ${esc(p.city)}</option>`).join('');
  const ready=()=>app.entities.parcels?.complete===true&&!app.loading.has('parcels')&&app.entities.parcels.canLink===true&&RobertiAccess.can(app.session,'parcels.link');
  function html(parcel){
    const list=keys(parcel.record.fieldData.relatedPrimaryKeys);
    if(!list)return '<h2>Related parcels</h2>'+note('The source relationship field is unavailable. Refresh or review this record in FileMaker.');
    const unique=[...new Set(list.map(v=>v.toLowerCase()))];
    const rows=unique.map(id=>{const other=app.records.find(p=>p.id.toLowerCase()===id);return other?`<tr><td><a href="#parcel/${encodeURIComponent(other.id)}/related">${esc(other.parcel)}</a></td><td>${esc(other.address)}</td><td>${esc(other.city)}</td><td>${contains(other.record,parcel.id)?'Linked in both directions':'One-sided link · review in FileMaker'}</td></tr>`:'<tr><td colspan="4">A linked parcel is not available in this workspace. Check its record access in FileMaker.</td></tr>';}).join('');
    return `<div class="section-title"><div><h2>Related parcels</h2><p class="muted">Existing parcel relationships recorded in FileMaker.</p></div>${ready()?button('Link existing parcel','link-parcel',true,`data-id="${esc(parcel.record.recordId)}"`):''}</div>`+(rows?table(['Parcel','Address','City','Relationship'],rows):'<div class="empty">No related parcels recorded.</div>')+(!ready()?note('Linking requires write access and the qualified related-parcels gateway. Existing relationships remain available to review.'):'');
  }
  function choose(left){
    review={left:JSON.parse(JSON.stringify(left)),right:null,session:app.session};
    const options=candidates(left,app.records);
    info('Link existing parcel',`<p>Current parcel: <strong>${esc(left.fieldData.Parcel)}</strong> · ${esc(left.fieldData.Address)}</p>${locationText(left.fieldData)?`<p class="metadata">${esc(locationText(left.fieldData))}</p>`:''}<p>Select the existing parcel to relate. FileMaker will save both links and an entry in each parcel diary together.</p><div class="form-grid"><label class="full">Find a parcel<input id="relatedParcelSearch" type="search" placeholder="Parcel, address, city or unit"></label><label class="full">Related parcel<select id="relatedParcelChoice">${optionHTML(options)}</select></label></div><p id="relatedParcelCount" class="metadata" aria-live="polite">${options.length} available parcel${options.length===1?'':'s'}</p>${!options.length?note('No unlinked parcels are available in the current list. Existing or one-sided relationships require review in FileMaker.'):''}<div id="relatedParcelReview"></div><p id="relatedParcelError" class="field-error" role="alert"></p><div class="form-footer">${button('Cancel','close-dialog')}${button('Link parcels','confirm-link-parcels',true,'disabled')}</div>`);
  }
  function selection(){
    if(!review||app.busy)return;
    const row=app.entities.parcels.records.find(r=>r.recordId===document.getElementById('relatedParcelChoice')?.value);
    review.right=row?JSON.parse(JSON.stringify(row)):null;
    document.getElementById('relatedParcelReview').innerHTML=row?`<p>Related parcel: <strong>${esc(row.fieldData.Parcel)}</strong> · ${esc(row.fieldData.Address)}</p>${locationText(row.fieldData)?`<p class="metadata">${esc(locationText(row.fieldData))}</p>`:''}<p>Both records will keep their existing parcel numbers and property information.</p><label class="check-row"><input id="relatedParcelReviewed" type="checkbox"> I reviewed both parcels and want to record this relationship.</label>`:'';
    refresh();
  }
  function refresh(){const button=document.querySelector('[data-action=confirm-link-parcels]');if(button)button.disabled=!review?.right||app.busy||review.session!==app.session||!ready()||!document.getElementById('relatedParcelReviewed')?.checked;}
  function confirmed(result,pair){
    if(result?.linked!==true||!Array.isArray(result.records)||result.records.length!==2||!Array.isArray(result.diaryRecords)||result.diaryRecords.length!==2)return false;
    const ids=new Set(result.records.map(r=>r?.recordId)),diaryIds=new Set(result.diaryRecords.map(r=>r?.recordId));
    if(ids.size!==2||diaryIds.size!==2)return false;
    const selected=pair[1].fieldData;
    const note='Filemaker Server Entry: Parcel '+selected.Parcel+' split from '+pair[0].fieldData.Parcel;
    return pair.every((old,i)=>{const saved=result.records.find(r=>r?.recordId===old.recordId),peer=pair[1-i],diaries=result.diaryRecords.filter(d=>d?.fieldData?.RID===key(old));
      if(!saved||!/^\d+$/.test(saved.modId)||saved.modId===old.modId||diaries.length!==1)return false;
      const [diary]=diaries,fields=diary.fieldData;
      return ['PrimaryKey','Parcel','Parcel No','Address','City','Unit','Agent Name'].every(k=>saved.fieldData?.[k]===old.fieldData[k])&&
        JSON.stringify(keys(saved.fieldData.relatedPrimaryKeys))===JSON.stringify([...keys(old.fieldData.relatedPrimaryKeys),key(peer)])&&
        /^\d+$/.test(diary.recordId)&&/^\d+$/.test(diary.modId)&&String(fields.confirmation)==='1'&&
        fields['Diary Entry']===note&&fields['Agent Name']===app.session.displayName&&Boolean(fields['Diary Date'])&&
        fields['Parcel Number']===selected['Parcel No']&&fields.Address===selected.Address;
    });
  }
  async function action(name,id){
    if(name==='close-dialog'&&!app.busy){review=null;return false;}
    if(name==='link-parcel'){
      if(app.busy)return true;
      const left=app.entities.parcels?.records.find(r=>r.recordId===id);
      if(!left||!ready()||!keys(left.fieldData.relatedPrimaryKeys)){info('Linking unavailable','<p>Refresh the complete parcel list and check your current source access and gateway support.</p>');return true;}
      choose(left);return true;
    }
    if(name!=='confirm-link-parcels')return false;
    const pending=review;if(app.busy||!pending?.right||pending.session!==app.session||!ready()||!document.getElementById('relatedParcelReviewed')?.checked)return true;
    app.busy=true;refresh();document.getElementById('relatedParcelChoice').disabled=true;document.getElementById('relatedParcelSearch').disabled=true;
    try{
      const [left,right]=[pending.left,pending.right];
      const result=await api('/records/parcels/'+left.recordId+'/related',{method:'POST',body:{modId:left.modId,relatedRecordId:right.recordId,relatedModId:right.modId,confirmRecordIds:[left.recordId,right.recordId]}});
      if(!confirmed(result,[left,right]))throw new Error('FileMaker did not confirm both parcel links and diary entries.');
      if(app.session!==pending.session||review!==pending)return true;
      document.getElementById('dialog').close();review=null;loadEntity('parcels',true);loadEntity('diary',true);
      toast('Both parcel links and diary entries confirmed by FileMaker.');
    }catch(error){if(app.session===pending.session&&review===pending){document.getElementById('relatedParcelError').textContent=error.message+' Close, refresh both parcels and review the relationship before another attempt.';}review=null;}
    finally{app.busy=false;}
    return true;
  }
  document.addEventListener('change',e=>{if(e.target.id==='relatedParcelChoice')selection();if(e.target.id==='relatedParcelReviewed')refresh();});
  document.addEventListener('input',e=>{if(e.target.id!=='relatedParcelSearch'||!review||app.busy)return;const options=candidates(review.left,app.records,e.target.value),select=document.getElementById('relatedParcelChoice'),prior=select.value;select.innerHTML=optionHTML(options);if(options.some(p=>p.record.recordId===prior))select.value=prior;document.getElementById('relatedParcelCount').textContent=options.length+' available parcel'+(options.length===1?'':'s');selection();});
  document.getElementById('dialog').addEventListener('cancel',e=>{if(app.busy&&review)e.preventDefault();else review=null;});
  return {html,action,keys,confirmed,candidates};
})();
