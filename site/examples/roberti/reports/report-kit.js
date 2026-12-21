/* Local, reusable spreadsheet primitives. Domain rules and authorization are callers. */
(function(root){
 'use strict';
 function money(raw){
  if(raw==null||String(raw).trim()==='')return {value:null,cents:null,missing:true};
  let s=String(raw).trim(),negative=false;
  if(s.startsWith('(')&&s.endsWith(')')){negative=true;s=s.slice(1,-1).trim();}
  if(s.startsWith('-')){if(negative)return {error:'Invalid currency sign'};negative=true;s=s.slice(1);}
  if(s.startsWith('$'))s=s.slice(1).trim();
  if(s.startsWith('-')){if(negative)return {error:'Invalid currency sign'};negative=true;s=s.slice(1);}
  if(!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(s))return {error:'Expected a USD amount with at most two decimal places'};
  const [whole,fraction='']=s.replaceAll(',','').split('.');let exact=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));if(negative)exact=-exact;
  if(exact>BigInt(Number.MAX_SAFE_INTEGER)||exact<-BigInt(Number.MAX_SAFE_INTEGER))return {error:'Amount exceeds exact reporting precision'};
  return {value:Number(exact)/100,cents:Number(exact),missing:false};
 }
 function date(raw){
  if(raw==null||String(raw).trim()==='')return {value:null,iso:'',missing:true};
  const s=String(raw).trim(),iso=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s),us=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if(!iso&&!us)return {error:'Expected a valid YYYY-MM-DD or M/D/YYYY date'};
  const [y,m,d]=iso?[+iso[1],+iso[2],+iso[3]]:[+us[3],+us[1],+us[2]],value=new Date(Date.UTC(y,m-1,d));
  if(y<1900||y>9999||value.getUTCFullYear()!==y||value.getUTCMonth()!==m-1||value.getUTCDate()!==d)return {error:'Invalid calendar date'};
  return {value,iso:[y,String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('-'),missing:false};
 }
 function sumCents(items){let total=0n;for(const n of items)if(n!=null)total+=BigInt(n);if(total>BigInt(Number.MAX_SAFE_INTEGER)||total<-BigInt(Number.MAX_SAFE_INTEGER))throw new Error('The total exceeds exact reporting precision. Narrow the report scope.');return Number(total)/100;}
 function csv(rows){return '\ufeff'+rows.map(row=>row.map(value=>{let s=value instanceof Date?value.toISOString().slice(0,10):String(value??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(s)&&!(typeof value==='number'&&Number.isFinite(value)))s="'"+s;return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;}).join(',')).join('\r\n')+'\r\n';}
 const currency='"$"#,##0.00;[Red]("$"#,##0.00);"$"0.00',palette={navy:'FF17304D',blue:'FF175DA8',muted:'FF596B80',line:'FFDCE5EF',soft:'FFF1F5FA',white:'FFFFFFFF'};
 function workbook(ExcelJS,meta){
  if(!ExcelJS?.Workbook)throw new Error('The local Excel library is unavailable. Reload or choose CSV.');
  const book=new ExcelJS.Workbook();book.creator=meta.application;book.title=meta.title;book.subject=meta.scope;book.created=new Date(meta.generatedAt);book.modified=new Date(meta.generatedAt);book.calcProperties.fullCalcOnLoad=true;book.views=[{activeTab:0}];return book;
 }
 function sheet(book,name,meta,{wide=false}={}){
  const ws=book.addWorksheet(name,{properties:{defaultRowHeight:21,tabColor:{argb:palette.blue}},views:[{showGridLines:false,state:'frozen',ySplit:3}],pageSetup:{paperSize:1,orientation:wide?'landscape':'portrait',fitToPage:true,fitToWidth:wide?0:1,fitToHeight:0,margins:{left:.35,right:.35,top:.55,bottom:.55,header:.2,footer:.2}}});
  const clean=s=>String(s||'').replaceAll('&','&&');ws.headerFooter.oddHeader='&L'+clean(meta.application)+'&R'+clean(meta.asOf);ws.headerFooter.oddFooter='&L'+clean(name)+'&C'+clean(meta.scope)+'&RPage &P of &N';return ws;
 }
 function title(ws,text,description,columns){
  const end=Math.max(2,columns);ws.mergeCells(1,1,1,end);const c=ws.getCell(1,1);c.value=text;c.font={name:'Calibri',size:18,bold:true,color:{argb:palette.white}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:palette.navy}};c.alignment={vertical:'middle',wrapText:true};ws.getRow(1).height=37;
  ws.mergeCells(2,1,2,end);ws.getCell(2,1).value=description;ws.getCell(2,1).font={name:'Calibri',size:10,color:{argb:palette.muted}};ws.getCell(2,1).alignment={wrapText:true,vertical:'middle'};ws.getRow(2).height=32;
 }
 function table(ws,name,fields,rows,meta){
  if(!fields.length)throw new Error('Choose at least one report column.');
  if(rows.length+3>1048576||fields.length>16384)throw new Error('The report exceeds Excel worksheet limits. Narrow its scope.');
  for(const row of rows)for(const v of row)if(typeof v==='string'&&v.length>32767)throw new Error('A field exceeds Excel’s cell limit. Use CSV to retain the full value.');
  title(ws,meta.title,meta.description,fields.length);
  // Excel repairs a header-only table/filter range. Keep a genuinely blank
  // insertion row for empty results; it is not a report record or finding.
  const tableRows=rows.length?rows:[fields.map(()=>null)];
  ws.addTable({name,ref:'A3',headerRow:true,totalsRow:false,style:{theme:'TableStyleMedium2',showRowStripes:true},columns:fields.map(f=>({name:f.label,filterButton:true})),rows:tableRows});
  fields.forEach((f,i)=>{const col=ws.getColumn(i+1);col.width=f.width||22;col.numFmt=f.type==='currency'?currency:f.type==='date'?'mmm d, yyyy':f.type==='number'?'#,##0.##':'@';col.alignment={vertical:'top',wrapText:true};col.font={name:'Calibri',size:10,color:{argb:palette.navy}};});
  ws.getRow(3).height=34;ws.getRow(3).eachCell(c=>{c.font={name:'Calibri',size:10,bold:true,color:{argb:palette.white}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:palette.navy}};c.alignment={vertical:'middle',wrapText:true};});
  ws.views=[{state:'frozen',xSplit:Math.min(2,fields.length-1),ySplit:3,showGridLines:false}];ws.pageSetup.printTitlesRow='3:3';ws.pageSetup.printArea=`A1:${ws.getColumn(fields.length).letter}${Math.max(4,rows.length+3)}`;
  rows.forEach((row,i)=>{ws.getRow(i+4).height=Math.min(105,Math.max(23,...row.map((v,j)=>Math.ceil(String(v??'').length/(fields[j].width||22))*13+8)));});return ws;
 }
 function formula(cell,expression,result,format){cell.value={formula:expression,result:result??''};if(format)cell.numFmt=format;}
 function literal(value){return '"'+String(value).replaceAll('"','""')+'"';}
 function criteria(value){return literal('='+String(value).replaceAll('~','~~').replaceAll('*','~*').replaceAll('?','~?'));}
 function withCodeName(xml,tag,name){const re=new RegExp('<'+tag+'\\b[^>]*>');if(re.test(xml))return xml.replace(re,match=>match.replace(/\s+codeName="[^"]*"/,'').replace(new RegExp('^<'+tag),'<'+tag+' codeName="'+name+'"'));throw new Error('Macro compatibility metadata is unavailable.');}
 function preserveVba(bytes,{vba,fflate,dataSheetId,configSheetId}){
  if(!vba?.length||!fflate?.unzipSync)throw new Error('The reviewed macro compatibility asset is unavailable.');
  const parts=fflate.unzipSync(bytes),read=n=>fflate.strFromU8(parts[n]),put=(n,s)=>parts[n]=fflate.strToU8(s);
  let content=read('[Content_Types].xml');content=content.replace('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml','application/vnd.ms-excel.sheet.macroEnabled.main+xml').replace('</Types>','<Override PartName="/xl/vbaProject.bin" ContentType="application/vnd.ms-office.vbaProject"/></Types>');put('[Content_Types].xml',content);
  put('xl/_rels/workbook.xml.rels',read('xl/_rels/workbook.xml.rels').replace('</Relationships>','<Relationship Id="rIdLegacyVba" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/></Relationships>'));
  let w=read('xl/workbook.xml');if(/name="(?:PostRunSave|RunPostSave)"/.test(w))throw new Error('Automatic legacy macros must remain disabled.');if(!/<workbookPr\b/.test(w))w=w.replace(/<(bookViews|sheets)\b/,'<workbookPr codeName="ThisWorkbook"/><$1');else w=withCodeName(w,'workbookPr','ThisWorkbook');put('xl/workbook.xml',w);
  for(const path of Object.keys(parts).filter(p=>/^xl\/worksheets\/sheet\d+\.xml$/.test(p))){const id=Number(/sheet(\d+)/.exec(path)[1]),name=id===dataSheetId?'Sheet1':id===configSheetId?'Sheet2':'ReportSheet'+id;let xml=read(path);if(!/<sheetPr\b/.test(xml))xml=xml.replace(/(<worksheet\b[^>]*>)/,'$1<sheetPr codeName="'+name+'"/>');else xml=withCodeName(xml,'sheetPr',name);put(path,xml);}
  parts['xl/vbaProject.bin']=vba;return fflate.zipSync(parts,{level:6});
 }
 const api={money,date,sumCents,csv,currency,palette,workbook,sheet,title,table,formula,literal,criteria,preserveVba};root.CivicReportKit=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
