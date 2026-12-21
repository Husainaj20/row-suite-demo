/* Adapt report drafts to a single native parcel transaction and confirmed read-back.
   A save never pretends that several per-record transactions are one atomic batch. */
(typeof reportContext === 'undefined' ? window : reportContext.runtime).createWorkspaceReportWriter=(page,save)=>{
  const rows=new Map(page.records.map(row=>[String(row.fieldData.PrimaryKey),row]));
  const editable=new Set((page.editableFields||[]).filter(name=>name!=='Agent Name'));
  const script='ROBERTI - Workspace - Save report';
  async function submit(parameter){
    let request;
    try{request=JSON.parse(parameter);}catch{return {ok:false,message:'Invalid report save request.'};}
    const requestId=request?.requestId;
    try{
      if(request.version!==1||typeof requestId!=='string'||!Array.isArray(request.changes)||!request.changes.length||request.changes.length>100)throw new Error('Invalid report changes.');
      const ids=new Set(request.changes.map(change=>String(change.recordId)));
      if(ids.size!==1)throw new Error('Save one parcel at a time. Save or discard this parcel before editing another.');
      const row=rows.get([...ids][0]);
      if(!row)throw new Error('This parcel is unavailable. Refresh the report.');
      const fields={};
      for(const change of request.changes){
        if(!editable.has(change.field)||Object.hasOwn(fields,change.field)||String(row.fieldData[change.field]??'')!==String(change.previousValue??''))throw new Error('This field changed or is read-only. Refresh before saving.');
        fields[change.field]=change.value;
      }
      const result=await save(row,fields),stored=result.record;
      if(!stored||stored.recordId!==row.recordId||!stored.modId||!request.changes.every(change=>Object.hasOwn(stored.fieldData||{},change.field)))throw new Error('FileMaker did not confirm every field. Refresh before retrying.');
      rows.set([...ids][0],stored);
      return {requestId,ok:true,changes:request.changes.map(change=>({recordId:change.recordId,field:change.field,value:stored.fieldData[change.field]}))};
    }catch(error){
      return {requestId,ok:false,requiresRefresh:!error.status||error.status===409||error.status>=500,message:error.message+' Your draft is retained; refresh before retrying.'};
    }
  }
  return {script,submit,capabilities:{saveScript:editable.size?script:'',editableFields:[...editable],singleRecordSaves:true,canExport:page.authorization?.capabilities?.['reports.export']===true}};
};
