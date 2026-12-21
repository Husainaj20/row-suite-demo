/* Offline exports. No data is sent to an external report service. */
globalThis.MaintenanceReports = (() => {
  const columns = ['MAR','Address','City','Parcel','Unit','Request','Inspection status','Service approved','Inspection completed'];
  const xml = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  function rows(records, parcels, links) {
    return records.map(row => {
      const f=row.fieldData, ps=MaintenanceModel.parents(row,parcels,links);
      const distinct = name => [...new Set(ps.map(p=>String(p[name] || 'Not recorded')))].join('; ');
      return [String(f.marNumber || row.recordId),distinct('address') || 'Property link unavailable',distinct('city'),distinct('parcel'),distinct('unit'),MaintenanceModel.description(row),MaintenanceModel.completed(row)?'Complete':'Open',String(f.dateServiceApproved || ''),String(f['date Complete Inspection'] || '')];
    });
  }
  function csv(data, meta) {
    const values=meta?[[...columns,'Report address scope','Report coverage'],...data.map(row=>[...row,meta.Address,meta.Coverage])]:[columns,...data];
    return new TextEncoder().encode('\ufeff' + values.map(row=>row.map(MaintenanceModel.csvCell).join(',')).join('\r\n'));
  }
  function xlsx(data, meta) {
    if (data.some(row=>row.some(v=>String(v).length>32767))) throw new Error('A request exceeds Excel’s cell length limit. Export CSV or PDF to retain the full text.');
    const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const sheet = (values, filter=false) => `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="16" customWidth="1"/><col min="2" max="5" width="24" customWidth="1"/><col min="6" max="6" width="65" customWidth="1"/><col min="7" max="9" width="23" customWidth="1"/></cols><sheetData>${values.map((row,i)=>`<row r="${i+1}">${row.map((v,j)=>`<c r="${String.fromCharCode(65+j)}${i+1}" t="inlineStr" s="${i?0:1}"><is><t xml:space="preserve">${xml(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData>${filter?`<autoFilter ref="A1:I${values.length}"/>`:''}</worksheet>`;
    const files={
      '[Content_Types].xml':'<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
      '_rels/.rels':'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml':`<?xml version="1.0"?><workbook xmlns="${ns}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Maintenance" sheetId="1" r:id="rId1"/><sheet name="Report scope" sheetId="2" r:id="rId2"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels':'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
      'xl/styles.xml':`<?xml version="1.0"?><styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
      'xl/worksheets/sheet1.xml':sheet([columns,...data],true),
      'xl/worksheets/sheet2.xml':sheet([['Report scope','Value'],...Object.entries(meta),['Matching requests',String(data.length)]])
    };
    return fflate.zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,fflate.strToU8(v)])),{level:6});
  }
  function pdf(data, meta) {
    const doc = new jspdf.jsPDF({unit:'pt',format:'letter',compress:true,putOnlyUsedFonts:true});
    doc.addFileToVFS('LiberationSans.ttf',window.ROBERTI_REPORT_FONT);
    doc.addFont('LiberationSans.ttf','Report','normal'); doc.setFont('Report');
    doc.setProperties({title:'Roberti maintenance report',subject:meta.Address,creator:'Roberti'});
    let y=56, page=1;
    const head=()=>{doc.setFontSize(17);doc.setTextColor(20,30,45);doc.text('Roberti | Maintenance report',40,42);doc.setFontSize(9);doc.setTextColor(90);doc.text('Page '+page,540,42,{align:'right'});y=65;};
    const line=(text,size=10,color=35)=>{
      doc.setFontSize(size);doc.setTextColor(color);
      const lines=doc.splitTextToSize(String(text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,''),532);
      for(const value of lines){if(y>738){doc.addPage();page++;head();doc.setFontSize(size);doc.setTextColor(color);}doc.text(value,40,y);y+=size*1.45;}
    };
    head();
    for(const [key,value] of Object.entries(meta))line(key+': '+value,10,75);
    line('Matching requests: '+data.length,10);y+=15;
    if(!data.length)line('No maintenance requests match this report scope.');
    for(const r of data){
      if(y>645){doc.addPage();page++;head();}
      line('MAR '+r[0]+' | '+r[6],12);
      line(r[1]+' | '+r[2]+' | Parcel '+r[3]+' | Unit '+r[4]);
      line('Service approved: '+(r[7]||'Not recorded')+' | Inspection completed: '+(r[8]||'Not completed'),10,75);
      line(r[5]);y+=14;
      if(y<735){doc.setDrawColor(220);doc.line(40,y-5,572,y-5);}
    }
    return new Uint8Array(doc.output('arraybuffer'));
  }
  async function save(format, data, meta) {
    const bytes=format==='csv'?csv(data,meta):format==='xlsx'?xlsx(data,meta):pdf(data,meta);
    const mime={pdf:'application/pdf',csv:'text/csv;charset=utf-8',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}[format];
    const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const filename='Roberti-maintenance-'+meta.Address.replace(/[^a-z0-9_-]/gi,'-').slice(0,65)+'-'+day+'.'+format;
    if(RobertiNative.active()){RobertiNative.exportBytes(bytes,filename,mime);return 'Report sent to FileMaker to open. Save a copy from the opened file.';}
    const url=URL.createObjectURL(new Blob([bytes],{type:mime})),a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    return 'Report download started.';
  }
  return {rows,csv,xlsx,pdf,save,columns};
})();
