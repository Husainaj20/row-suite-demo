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

/* Roberti report definitions: pure, deterministic, independent of DOM and transport. */
(function(root){
 'use strict';const K=root.CivicReportKit;
 const normalize=s=>String(s??'').replace(/[\s_-]/g,'').toLowerCase();
 const indexes=new WeakMap();
 function read(row,...names){if(!row||typeof row!=='object')return '';for(const name of names){if(Object.hasOwn(row,name))return row[name];let index=indexes.get(row);if(!index){index=new Map();for(const key of Object.keys(row)){const n=normalize(key.split('::').pop());if(!index.has(n))index.set(n,key);}indexes.set(row,index);}const k=index.get(normalize(name));if(k!==undefined)return row[k];}return '';}
 function status(raw){const s=String(raw||'').trim().replace(/[_-]/g,' ').replace(/\s+/g,' '),key=s.toLowerCase();if(['closed','escrow closed','closed escrow'].includes(key))return 'Closed';if(['in escrow','escrow','open escrow'].includes(key))return 'In escrow';if(['pre nos','prenos','pre notice of sale'].includes(key))return 'Pre NOS';if(key.startsWith('eligibility'))return 'Eligibility in progress';return s||'Not recorded';}
 const moneyFields=[['appraised','Appraised Value'],['calculated','Calculated Value'],['viu','Value in use']];
 const dateFields=[['escrowOpen','Escrow open'],['escrowClose','Escrow close'],['repairStart','Repair start'],['repairEnd','Repair end']];
 function propertyType(raw){const key=normalize(raw).replace(/[^a-z0-9]/g,'');return ['sfr','mfr','singlefamily','singlefamilyresidence','multifamily','multifamilyresidence','singlefamilyresidential','multifamilyresidential','residential'].includes(key)?'Residential (SFR/MFR)':['nonres','nonresidential','commercial','industrial','vacantland','land'].includes(key)?'Nonresidential':'Unclassified';}
 function build(records,{asOf,readValue=read}={}){
  const asOfDate=K.date(asOf);if(!asOfDate.value)throw new Error('A valid report as-of date is required.');
  const ids=new Set(),issues=[],rows=records.map(source=>{
   const value=(...keys)=>readValue(source,...keys),id=String(value('PrimaryKey','id')||'').trim();if(!id||ids.has(id))throw new Error('Report property identities are missing or duplicated. Refresh before exporting.');ids.add(id);
   const city=String(value('City')||'').trim().replace(/\s+/g,' ')||'Not recorded',recordStatus=status(value('Record Status','Escrow calculation Text','Escrow'));
   const eligibility=String(value('Eligibility','Eligibility calculation')||'').trim().toUpperCase();
   const row={id,source,parcel:String(value('Parcel Number','Parcel')||''),address:String(value('Address')||''),city,cityKey:city.toLowerCase(),status:recordStatus,statusKey:recordStatus.toLowerCase(),eligibility:['FMV','HRE','ASP'].includes(eligibility)?eligibility:'Unclassified',issues:[]};
   const issue=(field,message,raw)=>{const item={id,parcel:row.parcel,field,message,raw:String(raw??'')};row.issues.push(item);issues.push(item);};
   if(city==='Not recorded')issue('City','City is not recorded','');if(recordStatus==='Not recorded')issue('Record Status','Status is not recorded','');if(row.eligibility==='Unclassified')issue('Eligibility','Eligibility is not FMV, HRE or ASP',eligibility);
   for(const [key,field] of moneyFields){const raw=key==='viu'?value('valueinUse','Value in use','VIU'):value(field),parsed=K.money(raw);row[key]=parsed.error?null:parsed.value;row[key+'Cents']=parsed.error?null:parsed.cents;if(parsed.error)issue(field,parsed.error,raw);}
   for(const [key,field] of dateFields){const raw=value(field),parsed=K.date(raw);row[key]=parsed.error?null:parsed.value;if(parsed.error)issue(field,parsed.error,raw);}
   row.propertyType=propertyType(value('Residence','Property Type'));
   const milestones=[['NOS',['Offer Made Date','offers made date','Offer Made']],['Sales Agreement Signed',['Sale Date','purchaseSale Date']],['Scheduled for Future CTC',['CTC Scheduled','Scheduled for Future CTC']],['Approved by CTC',['CTC Approved','Approved by CTC']]];row.milestone='Not recorded';let invalidMilestone=false;
   for(const [label,keys] of milestones){const raw=value(...keys),parsed=K.date(raw);if(parsed.error){invalidMilestone=true;issue(keys[0],parsed.error,raw);}else if(parsed.value)row.milestone=label;}
   if(row.milestone==='Not recorded'&&invalidMilestone)row.milestone='Needs review';
   if(row.escrowOpen&&row.escrowClose&&row.escrowClose<row.escrowOpen)issue('Escrow dates','Escrow close precedes open',value('Escrow close'));
   if(row.repairStart&&row.repairEnd&&row.repairEnd<row.repairStart)issue('Repair dates','Repair end precedes start',value('Repair end'));
   if(row.repairEnd&&!row.repairStart)issue('Repair start','Repair end is recorded without a valid start',value('Repair start'));
   row.repair=row.eligibility!=='ASP'?'Not applicable':row.issues.some(i=>/Repair/.test(i.field))?'Needs review':row.repairEnd?'Complete':row.repairStart?'In construction':'Pending';
   row.escrowAge=row.status==='In escrow'&&row.escrowOpen&&row.escrowOpen<=asOfDate.value?Math.floor((asOfDate.value-row.escrowOpen)/86400000):null;
   if(row.status==='In escrow'&&row.escrowOpen&&row.escrowOpen>asOfDate.value)issue('Escrow open','Open escrow date is after the report as-of date',value('Escrow open'));
   row.buyers=String(value('Buyer Name','buyerName')||'').split(/[\r\n]+/).map(s=>s.trim()).filter(Boolean);return row;
  });
  const labels=new Map();for(const r of rows){const prev=labels.get(r.cityKey);if(!prev||r.city.localeCompare(prev,'en-US')<0)labels.set(r.cityKey,r.city);}
  const groups=new Map();for(const r of rows){const key=JSON.stringify([r.cityKey,r.statusKey]);if(!groups.has(key))groups.set(key,{city:labels.get(r.cityKey),cityKey:r.cityKey,status:r.status,statusKey:r.statusKey,rows:[]});groups.get(key).rows.push(r);}
  const summaries=[...groups.values()].sort((a,b)=>a.cityKey.localeCompare(b.cityKey,'en-US')||a.statusKey.localeCompare(b.statusKey,'en-US')).map(g=>({...g,count:g.rows.length,closed:g.rows.filter(r=>r.status==='Closed').length,...Object.fromEntries(moneyFields.map(([key])=>[key,{known:g.rows.filter(r=>r[key]!=null).length,total:g.rows.some(r=>r[key]!=null)?K.sumCents(g.rows.map(r=>r[key+'Cents'])):null}]))}));
  const totals={properties:rows.length,closed:rows.filter(r=>r.status==='Closed').length,escrow:rows.filter(r=>r.status==='In escrow').length,quality:rows.filter(r=>r.issues.length).length};
  for(const [key] of moneyFields){const known=rows.filter(r=>r[key]!=null);totals[key]={known:known.length,total:known.length?K.sumCents(known.map(r=>r[key+'Cents'])):null};}
  return {version:'2026-11-14.2',asOf,rows,issues,groups:summaries,totals};
 }
 function kind(key){const k=normalize(key);return ['appraisedvalue','calculatedvalue','valueinuse','viu','acquisitionprice'].includes(k)?'currency':['escrowopen','escrowclose','ctcscheduled','ctcapproved','offersmadedate','offermadedate','saledate','purchasesaledate','dateinspected','repairstart','repairend','escrowpendingclose'].includes(k)?'date':['units','stories','bedrooms','bathrooms','cargarage','carport','area','numberoftenants'].includes(k)?'number':'text';}
 function typed(value,type){if(value==null||value==='')return null;if(type==='currency'){const p=K.money(value);return p.error?String(value):p.value;}if(type==='date'){const p=K.date(value);return p.error?String(value):p.value;}if(type==='number'&&/^[-+]?\d+(\.\d+)?$/.test(String(value).trim())){const n=Number(value);if(Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER)return n;}return String(value);}
 const api={build,read,kind,typed,moneyFields,dateFields,propertyType};root.RobertiReportModel=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);

/* Roberti workbook presentation. Uses generic CivicReportKit spreadsheet primitives. */
(function(root){
 'use strict';const K=root.CivicReportKit,M=root.RobertiReportModel;
 const basisFields=[['id','Record ID'],['parcel','Parcel'],['city','City'],['cityKey','City key'],['status','Status'],['statusKey','Status key'],['eligibility','Eligibility'],['repair','ASP repair status'],['appraised','Appraised value','currency'],['calculated','Calculated value','currency'],['viu','Value in use','currency'],['escrowOpen','Escrow opened','date'],['escrowClose','Escrow closed','date'],['escrowAge','Open escrow age (days)','number'],['issueCount','Quality issues','number'],['propertyType','Property type group'],['milestone','Sale milestone']].map(([key,label,type='text'])=>({key,label,type,width:key==='id'?39:key==='city'?26:22}));
 function fields(input){const used=new Set();return input.map(f=>{let label=String(f.label||f.key||'Column'),base=label,n=1;while(used.has(label.toLowerCase()))label=base+' ('+(++n)+')';used.add(label.toLowerCase());return {...f,label,type:f.type||M.kind(f.key),width:f.width||(/notes|description|entry|buyer/i.test(f.key)?42:/address/i.test(f.key)?32:/primary|recordid/i.test(f.key)?39:22)};});}
 function build(model,inputFields,meta,ExcelJS,{includeBuyers=false,macro=false}={}){
  const book=K.workbook(ExcelJS,meta),management=K.sheet(book,'Management summary',meta),data=K.sheet(book,'Data',meta,{wide:inputFields.length>12}),basis=K.sheet(book,'Reporting basis',meta,{wide:true});
  const sourceFields=fields(inputFields);
  K.table(data,'PropertyData',sourceFields,model.rows.map(r=>sourceFields.map(f=>M.typed(M.read(r.source,f.key),f.type))),{title:meta.title,description:meta.scope+' | Source refreshed: '+(meta.refreshedLabel||meta.refreshedAt)});
  K.table(basis,'ReportBasis',basisFields,model.rows.map(r=>basisFields.map(f=>f.key==='issueCount'?r.issues.length:r[f.key]??null)),{title:'Reporting basis · one row per property',description:'Auditable normalization; separate valuation methods; '+model.asOf});
  const last=Math.max(4,model.rows.length+3),range=col=>`'Reporting basis'!$${col}$4:$${col}$${last}`;
  function count(conditions=[]){return conditions.length?'COUNTIFS('+conditions.flatMap(([col,val])=>[range(col),K.criteria(val)]).join(',')+')':'COUNTA('+range('A')+')';}
  function known(col,conditions=[]){return 'COUNTIFS('+[...conditions.flatMap(([c,v])=>[range(c),K.criteria(v)]),range(col),'"<>"'].join(',')+')';}
  function sum(col,conditions=[]){const expression=conditions.length?'SUMIFS('+[range(col),...conditions.flatMap(([c,v])=>[range(c),K.criteria(v)])].join(',')+')':'SUM('+range(col)+')';return 'IF('+known(col,conditions)+'=0,"",'+expression+')';}
  management.columns=Array.from({length:8},()=>({width:18}));management.views=[{showGridLines:false}];management.pageSetup.orientation='landscape';
  K.title(management,'ROBERTI | Management briefing'+(meta.sample?' · SAMPLE':''),meta.scope+' | As of '+model.asOf+' | Source refreshed '+(meta.refreshedLabel||meta.refreshedAt),8);
  management.mergeCells('A3:H3');management.getCell('A3').value='Counts are unique properties. Valuations are separate measures, not recorded cash proceeds.';management.getCell('A3').font={size:10,color:{argb:K.palette.muted}};management.getRow(3).height=26;
  if(meta.workspaceUrl){management.mergeCells('G4:H4');management.getCell('G4').value={text:'Open Roberti workspace',hyperlink:meta.workspaceUrl};management.getCell('G4').font={name:'Calibri',size:10,color:{argb:K.palette.blue},underline:true};management.getCell('G4').alignment={horizontal:'right'};}
  function card(column,row,label,expression,value,format,note){
   management.mergeCells(row,column,row,column+1);const l=management.getCell(row,column);l.value=label;l.font={size:10,bold:true,color:{argb:K.palette.muted}};
   management.mergeCells(row+1,column,row+2,column+1);const v=management.getCell(row+1,column);K.formula(v,value==null?expression.replace('=0,"",','=0,"—",'):expression,value==null?'—':value,format);v.font={size:23,bold:true,color:{argb:K.palette.navy}};v.alignment={vertical:'middle'};v.fill={type:'pattern',pattern:'solid',fgColor:{argb:K.palette.soft}};
   management.mergeCells(row+3,column,row+3,column+1);const n=management.getCell(row+3,column);n.value=note;n.font={size:9,color:{argb:K.palette.muted}};n.alignment={wrapText:true,vertical:'top'};management.getRow(row+3).height=30;
  }
  card(1,5,'Properties in scope',count(),model.totals.properties,'#,##0','One source identity per property');
  card(3,5,'Closed properties',count([['F','closed']]),model.totals.closed,'#,##0','Based on recorded status');
  card(5,5,'Properties in escrow',count([['F','in escrow']]),model.totals.escrow,'#,##0','Based on recorded status');
  card(7,5,'Properties needing review','COUNTIF('+range('O')+',">0")',model.totals.quality,'#,##0',model.issues.length+' recorded data-quality findings');
  for(const [i,key,col,label] of [[1,'appraised','I','Appraised value'],[3,'calculated','J','Calculated value'],[5,'viu','K','Value in use']])card(i,11,label,sum(col),model.totals[key].total,K.currency,model.totals[key].known+' of '+model.rows.length+' properties have valid amounts');
  card(7,11,'Closed share','IF('+count()+'=0,"",'+count([['F','closed']])+'/'+count()+')',model.rows.length?model.totals.closed/model.rows.length:null,'0.0%','Closed properties / properties in scope');
  management.mergeCells('A16:H17');management.getCell('A16').value='No combined “sales value” is calculated from appraisal, calculated value and value-in-use. Missing amounts remain blank; valid zero amounts are included. Open the breakdown and reporting-basis sheets to trace every figure.';management.getCell('A16').font={size:10,color:{argb:K.palette.muted}};management.getCell('A16').alignment={wrapText:true,vertical:'middle'};
  function heading(ref,text){const c=management.getCell(ref);c.value=text;c.font={size:11,bold:true,color:{argb:K.palette.blue}};}
  heading('A19','Recorded status');heading('D19','Properties');heading('E19','Cities · top 8 by property count');heading('H19','Properties');
  const statusGroups=[...new Map(model.rows.map(r=>[r.statusKey,r.status])).entries()].sort((a,b)=>a[0].localeCompare(b[0],'en-US'));
  const cities=new Map();for(const r of model.rows){if(!cities.has(r.cityKey))cities.set(r.cityKey,{label:r.city,rows:[]});cities.get(r.cityKey).rows.push(r);}
  statusGroups.forEach(([key,label],i)=>{management.mergeCells(20+i,1,20+i,3);management.getCell(20+i,1).value=label;K.formula(management.getCell(20+i,4),count([['F',key]]),model.rows.filter(r=>r.statusKey===key).length,'#,##0');});
  [...cities.entries()].sort((a,b)=>b[1].rows.length-a[1].rows.length||a[0].localeCompare(b[0],'en-US')).slice(0,8).forEach(([key,g],i)=>{management.mergeCells(20+i,5,20+i,7);management.getCell(20+i,5).value=g.label;K.formula(management.getCell(20+i,8),count([['D',key]]),g.rows.length,'#,##0');});
  const ageStart=22+Math.max(8,statusGroups.length);heading('A'+ageStart,'Open escrow age · calendar days');
  const ageGroups=[[0,30,'0–30 days'],[31,60,'31–60 days'],[61,90,'61–90 days'],[91,1000000,'91+ days']];
  ageGroups.forEach(([from,to,label],i)=>{const row=ageStart+1+i;management.mergeCells(row,1,row,3);management.getCell(row,1).value=label;K.formula(management.getCell(row,4),'COUNTIFS('+range('F')+',"in escrow",'+range('N')+',"<>",'+range('N')+',">='+from+'",'+range('N')+',"<='+to+'")',model.rows.filter(r=>r.escrowAge!=null&&r.escrowAge>=from&&r.escrowAge<=to).length,'#,##0');});
  management.mergeCells(ageStart+1,5,ageStart+4,8);management.getCell(ageStart+1,5).value='Age uses the report as-of date and a valid recorded escrow-open date. It is not an overdue/compliance determination. '+model.rows.filter(r=>r.status==='In escrow'&&r.escrowAge==null).length+' open escrows lack a usable age.';management.getCell(ageStart+1,5).alignment={wrapText:true,vertical:'top'};management.getCell(ageStart+1,5).font={size:10,color:{argb:K.palette.muted}};
  management.pageSetup.printArea='A1:H'+(ageStart+5);management.eachRow(row=>row.eachCell(cell=>{if(!cell.font?.name)cell.font={...cell.font,name:'Calibri'};}));
  const breakdown=K.sheet(book,'City and status',meta,{wide:true});
  const groupFields=fields(['City','Recorded status','Properties','FMV','HRE','ASP','Unclassified','ASP pending','ASP in construction','ASP complete','ASP needs review','Appraised value','Appraised coverage','Calculated value','Calculated coverage','Value in use','Value-in-use coverage'].map((label,i)=>({key:label,label,type:i<2?'text':/[Vv]alue$/.test(label)?'currency':'number',width:i<2?26:21})));
  const retainedFields=[['Residential (SFR/MFR)','P','Residential (SFR/MFR)'],['Nonresidential','P','Nonresidential'],['Type unclassified','P','Unclassified'],['NOS','Q','NOS'],['Agreement signed','Q','Sales Agreement Signed'],['CTC scheduled','Q','Scheduled for Future CTC'],['CTC approved','Q','Approved by CTC'],['Milestone not recorded','Q','Not recorded'],['Milestone needs review','Q','Needs review']];
  const expanded=groupFields.concat(retainedFields.map(([label])=>({key:label,label,type:'number',width:24})));
  K.table(breakdown,'CityStatus',expanded,model.groups.map(g=>[g.city,g.status,g.count,...['FMV','HRE','ASP','Unclassified'].map(v=>g.rows.filter(r=>r.eligibility===v).length),...['Pending','In construction','Complete','Needs review'].map(v=>g.rows.filter(r=>r.eligibility==='ASP'&&r.repair===v).length),g.appraised.total,g.appraised.known,g.calculated.total,g.calculated.known,g.viu.total,g.viu.known,...retainedFields.map(([,col,value])=>g.rows.filter(r=>(col==='P'?r.propertyType:r.milestone)===value).length)]),{title:'City and status breakdown',description:'Property types, eligibility, ASP repairs and sale milestones; all counts are property records.'});
  model.groups.forEach((g,i)=>{
   const row=i+4,conditions=[['D',g.cityKey],['F',g.statusKey]];
   K.formula(breakdown.getCell(row,3),count(conditions),g.count,'#,##0');
   ['FMV','HRE','ASP','Unclassified'].forEach((v,j)=>K.formula(breakdown.getCell(row,j+4),count([...conditions,['G',v]]),g.rows.filter(r=>r.eligibility===v).length,'#,##0'));
   ['Pending','In construction','Complete','Needs review'].forEach((v,j)=>K.formula(breakdown.getCell(row,j+8),count([...conditions,['G','ASP'],['H',v]]),g.rows.filter(r=>r.eligibility==='ASP'&&r.repair===v).length,'#,##0'));
   for(const [key,col,pos] of [['appraised','I',12],['calculated','J',14],['viu','K',16]]){K.formula(breakdown.getCell(row,pos),sum(col,conditions),g[key].total,K.currency);K.formula(breakdown.getCell(row,pos+1),known(col,conditions),g[key].known,'#,##0');}
   retainedFields.forEach(([,col,value],j)=>K.formula(breakdown.getCell(row,18+j),count([...conditions,[col,value]]),g.rows.filter(r=>(col==='P'?r.propertyType:r.milestone)===value).length,'#,##0'));
  });
  const quality=K.sheet(book,'Data quality',meta,{wide:true});K.table(quality,'QualityFindings',fields(['Record ID','Parcel','Field','Finding','Source value'].map((label,i)=>({key:label,label,width:i===3?55:i===4?40:26}))),model.issues.map(i=>[i.id,i.parcel,i.field,i.message,i.raw]),{title:'Data quality review',description:model.issues.length?'Invalid inputs are retained here and excluded from numeric/date calculations. Missing valuation coverage appears on the management sheet.':'No reporting-basis validation findings in this scope. The empty table row is reserved for Excel; it is not a finding. Missing valuation coverage still appears on the management sheet.'});
  const definitions=K.sheet(book,'Field definitions',meta);K.table(definitions,'ExportFieldDefinitions',fields([{key:'Header',label:'Exported header',width:36},{key:'Source',label:'Source field',width:42},{key:'Type',label:'Excel type',width:20}]),sourceFields.map(f=>[f.label,f.key,f.type]),{title:'Export field definitions',description:'Source-to-column mapping for the Data sheet. Property identifiers remain text; validated dates and amounts have native Excel types.'});
  if(includeBuyers){const buyers=K.sheet(book,'Buyer detail',meta,{wide:true});K.table(buyers,'BuyerDetail',fields(['Record ID','Parcel','Buyer order','Buyer name'].map(label=>({key:label,label,type:label==='Buyer order'?'number':'text',width:label==='Buyer name'?45:30}))),model.rows.flatMap(r=>r.buyers.map((name,i)=>[r.id,r.parcel,i+1,name])),{title:'Buyer detail',description:'One row per buyer. No valuations are duplicated onto buyer rows; property totals use the reporting basis.'});}
  const info=K.sheet(book,'Report information',meta);
  const notes=[['Report definition',model.version],['Report type',meta.title],['Scope',meta.scope],['Source',meta.source],['Source refreshed at',meta.refreshedAt],['Generated at',meta.generatedAt],['As-of date',model.asOf],['Time zone','America/Los_Angeles'],['Currency','USD'],['Source projection SHA-256',meta.digest||'Not supplied'],['Filters and search',meta.filters],['Identity rule','Exactly one reporting-basis row per stable source property ID; missing/duplicate IDs block generation.'],['Valuation rule','Appraised, calculated and value-in-use totals are separate, not sales proceeds. No cross-method sum or silent fallback.'],['Missing vs zero','Missing/invalid numeric values are blank in reporting basis. Valid zero is numeric and included in coverage.'],['Formula policy','Formula cells have cached results and full recalculation on opening. Opened files are independent snapshots, not live FileMaker connections.'],['Calculation inputs','Management formulas use Reporting basis. Data is the exported source view. Filtering or editing Data does not redefine the stated snapshot scope or update FileMaker.'],['Validation coverage','Data quality validates the reporting-basis currency, escrow/repair dates, city, status and eligibility. Additional exported fields are preserved, not certified as complete business-rule validation.'],['Buyer rule','Property counts/values are never multiplied by the number of buyers. Buyer names, when included, have a separate sheet.'],['Scope policy','Source must be complete and export authorized; drafts and failed/in-progress refreshes block exports.'],['Print guidance','Management summary fits Letter landscape. Very wide detail sheets paginate across columns to preserve readable text.'],['Official completion','An export does not establish a ROWMIS submission or transaction approval.'],['Macro compatibility',macro?'Existing legacy VBA bytes are preserved for compatibility. No PostRunSave/RunPostSave name is defined; legacy automatic routines are disabled. Management figures use the documented formulas, not legacy macros. Desktop Excel macro execution remains unqualified.':'Macro-free workbook; calculations do not need VBA.']];
  K.table(info,'ReportInformation',fields([{key:'Item',label:'Item',width:29},{key:'Definition',label:'Definition',width:100}]),notes,{title:'Report information and calculation rules',description:'Keep this sheet with the exported report for traceability.'});
  const config=macro?book.addWorksheet('Config',{state:'veryHidden'}):null;if(config)config.getCell('A1').value='DONE';
  return {book,dataSheetId:data.id,configSheetId:config?.id};
 }
 const api={build,fields,basisFields};root.RobertiWorkbooks=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);

export function mountPropertyReport(reportContext) {
/* View state stays in memory. Only appearance preferences are persisted. */
// A mounted workspace page owns its callbacks and DOM for the lifetime of its route.
const inlineReport = typeof reportContext !== 'undefined';
const reportAPI = inlineReport ? reportContext.runtime : window;
const reportRoot = inlineReport ? reportContext.root : document;
const reportNode = id => inlineReport ? reportRoot.querySelector('#' + id) : document.getElementById(id);
const DEFAULT_COLUMNS = ['Parcel Number', 'Address', 'City', 'Eligibility', 'Record Status', 'Escrow Open'];
const state = {
  records: [], allFields: [], fields: [], visibleFields: [...DEFAULT_COLUMNS],
  searchText: '', searchFields: [], sortBy: 'cityAsc', selectedRecords: new Set(),
  filters: { city: [], eligibility: [], recordStatus: [], repair: [], multipleBuyers: [],
    dateBoundary: { startDate: '', endDate: '', selectedFields: [] } },
  page: 1, pageSize: 8, view: 'records', loaded: false, loading: false, demo: false,
  lastRefresh: null, error: '', pendingChanges: new Map(), saving: false,
  saveRequest: null, saveError: '', capabilities: {}, buyerDiagnostics: [],
  activeRecord: null, notice: '', filterDraft: null
};

function normalizeField(value) { return String(value).replace(/[\s_-]/g, '').toLowerCase(); }
const FIELD_ALIASES = {
  parcelnumber: ['parcel', 'parcelnumber'],
  eligibility: ['eligibilitycalculation', 'eligibility'],
  recordstatus: ['recordstatus', 'escrowcalculationtext', 'escrow'],
  buyername: ['buyername', 'buyer'],
  offermadedate: ['offermadedate', 'offersmadedate'],
  saledate: ['saledate', 'purchasesaledate'],
  propertytype: ['propertytype', 'residence']
};
function getFieldKey(record, name) {
  if (Object.prototype.hasOwnProperty.call(record, name)) return name;
  const normalized = normalizeField(name);
  const direct = Object.keys(record).find(key => normalizeField(key) === normalized);
  if (direct !== undefined) return direct;
  const aliases = FIELD_ALIASES[normalized] || [];
  for (const alias of aliases) {
    const key = Object.keys(record).find(key => normalizeField(key) === alias);
    if (key !== undefined) return key;
  }
}
function recordId(record) {
  const key = getFieldKey(record, 'PrimaryKey') || getFieldKey(record, 'id');
  return key !== undefined && record[key] != null && String(record[key]) !== '' ? String(record[key]) : null;
}
function prettyField(key) {
  const fixed = { parcel: 'Parcel Number', eligibilitycalculation: 'Eligibility',
    recordstatus: 'Escrow status', buyername: 'Buyer Name', primarykey: 'Record ID',
    ctcapproved: 'CTC Approved', ctcscheduled: 'CTC Scheduled' };
  return fixed[normalizeField(key)] || key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\b\w/g, x => x.toUpperCase());
}
function displayValue(record, field) {
  const value = getRecordValue(record, field);
  if (value === '' || value == null) return '—';
  if (isDateField(field)) return formatDate(value);
  if (isCurrencyField(field)) return formatCurrency(value);
  return String(value);
}
function classifyStatus(value) {
  const status = String(value || '').trim().toLowerCase().replace(/[_-]/g, ' ').replace(/\s+/g, ' ');
  if (['closed', 'escrow closed', 'closed escrow'].includes(status)) return 'closed';
  if (['in escrow', 'escrow', 'open escrow'].includes(status)) return 'in escrow';
  if (['pre nos', 'prenos', 'pre notice of sale'].includes(status)) return 'pre nos';
  if (status.startsWith('eligibility')) return 'eligibility being processed';
  return 'unknown';
}
function statusLabel(value) {
  return { 'pre nos': 'Pre NOS', 'eligibility being processed': 'Eligibility in progress',
    'in escrow': 'In escrow', closed: 'Closed', unknown: String(value || '').trim() || 'Unknown' }[classifyStatus(value)];
}
function numberValue(value) {
  const parsed = Number(String(value == null ? '' : value).replace(/[$,\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}
function getSortedRecords(records) {
  const result = [...records];
  const direction = state.sortBy.endsWith('Desc') ? -1 : 1;
  result.sort((a, b) => {
    if (state.sortBy.startsWith('city')) {
      return direction * String(getRecordValue(a.record, 'City') || '').localeCompare(String(getRecordValue(b.record, 'City') || ''), undefined, { numeric: true });
    }
    const date = record => parseDateAsLocal(getRecordValue(record, 'Escrow Open') || getRecordValue(record, 'Date Inspected') || getRecordValue(record, 'Sale Date'));
    const da = date(a.record), db = date(b.record);
    if (!da) return db ? 1 : 0;
    if (!db) return -1;
    return direction * (da - db);
  });
  return result;
}
function getFilteredRecords() {
  const f = state.filters;
  const query = state.searchText.toLocaleLowerCase();
  return state.records.map((record, originalIndex) => ({ record, originalIndex })).filter(({ record }) => {
    if (query && !(state.searchFields.length ? state.searchFields : Object.keys(record)).some(key =>
      String(getRecordValue(record, key) ?? '').toLocaleLowerCase().includes(query))) return false;
    for (const [filter, field] of [['city', 'City'], ['eligibility', 'Eligibility'], ['recordStatus', 'Record Status']]) {
      if (f[filter].length && !f[filter].includes(String(getRecordValue(record, field) || '').trim().toLowerCase())) return false;
    }
    if (f.repair.length && !f.repair.includes(calculateRepairStatus(record).toLowerCase())) return false;
    if (f.multipleBuyers.length && !f.multipleBuyers.includes(hasMultipleBuyers(record) ? 'yes' : 'no')) return false;
    const bounds = f.dateBoundary;
    if (bounds.startDate || bounds.endDate) {
      const start = bounds.startDate ? parseDateAsLocal(bounds.startDate) : null;
      const end = bounds.endDate ? parseDateAsLocal(bounds.endDate) : null;
      const fields = bounds.selectedFields.length ? bounds.selectedFields : state.allFields.filter(f => isDateField(f.key)).map(f => f.key);
      if (!fields.some(field => {
        const date = parseDateAsLocal(getRecordValue(record, field));
        return date && (!start || date >= start) && (!end || date <= end);
      })) return false;
    }
    return true;
  });
}
function resetFilters() {
  state.filters = { city: [], eligibility: [], recordStatus: [], repair: [], multipleBuyers: [],
    dateBoundary: { startDate: '', endDate: '', selectedFields: [] } };
  state.searchText = ''; state.page = 1;
  const search = reportRoot.querySelector('#q'); if (search) search.value = '';
  renderFilters(); renderApp();
}
function filterCount() {
  const f = state.filters;
  return ['city','eligibility','recordStatus','repair','multipleBuyers'].reduce((n,k) => n+f[k].length, 0)
    + Number(!!f.dateBoundary.startDate) + Number(!!f.dateBoundary.endDate);
}
function defaultFields(fields) {
  const record = Object.fromEntries(fields.map(f => [f.key, '']));
  return DEFAULT_COLUMNS.map(name => getFieldKey(record, name)).filter(Boolean);
}
function changeKey(id, field) { return JSON.stringify([id, field]); }
function editableField(record, field) {
  if (!recordId(record)) return false;
  if (state.capabilities.singleRecordSaves && state.pendingChanges.size && [...state.pendingChanges.values()].some(change=>change.recordId!==recordId(record))) return false;
  if (['primarykey','id','recordmodificationcount','modid'].includes(normalizeField(field))) return false;
  return Array.isArray(state.capabilities.editableFields) && state.capabilities.editableFields.includes(field);
}
function stageChange(record, field, value) {
  if (state.saving || !editableField(record, field)) throw new Error('This field is read-only.');
  const id = recordId(record), key = changeKey(id, field);
  const existing = state.pendingChanges.get(key);
  const previousValue = existing ? existing.previousValue : (record[field] ?? '');
  if (String(value) === String(previousValue)) state.pendingChanges.delete(key);
  else state.pendingChanges.set(key, { recordId: id, field, previousValue, value, conflict: false });
  record[field] = value;
  state.saveError = ''; renderApp();
}
function discardChanges() {
  if (state.saving) return;
  for (const change of state.pendingChanges.values()) {
    const record = state.records.find(record => recordId(record) === change.recordId);
    if (record) record[change.field] = change.conflict ? change.serverValue : change.previousValue;
  }
  state.pendingChanges.clear(); state.saveError = ''; renderFilters(); renderApp();
}

// Role changes preserve report drafts while removing revoked edit/export controls.
reportAPI.applyRobertiReportAuthorization=auth=>{
 state.capabilities.canExport=auth?.capabilities?.['reports.export']===true;
 if(auth?.capabilities?.['parcels.edit']!==true){state.capabilities.editableFields=[];state.capabilities.saveScript='';if(state.pendingChanges.size)state.saveError='Editing access changed. Your draft is retained; sign in with permitted access before saving.';}
 if (inlineReport && reportContext.current()) renderApp();
};

/* Roberti data formatting and existing CSV / Excel reports. UI lives in ui.js. */

// Helper functions
const qs = (selector) => document.querySelector(selector);
const qsa = (selector) => Array.from(document.querySelectorAll(selector));

// Parse a date string into a Date treated as LOCAL date when the string
// is a date-only ISO string (YYYY-MM-DD). This avoids the browser
// interpreting date-only strings as UTC and shifting the day for
// timezones west of UTC.
function parseDateAsLocal(dateInput) {
  if (!dateInput && dateInput !== 0) return null;
  const s = String(dateInput).trim();

  // Match YYYY-MM-DD (no time component) and construct as local date
  const isoDateOnly = /^(\d{4})-(\d{2})-(\d{2})$/;
  const m = s.match(isoDateOnly);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    const d = Number(m[3]);
    const dt = new Date(y, mo, d);
    return isNaN(dt.getTime()) || dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== d ? null : dt;
  }

  // Fallback to normal Date parsing for other formats (includes datetimes)
  const dt = new Date(s);
  return isNaN(dt.getTime()) ? null : dt;
}

// (Previously had an addOneDay helper here; no longer needed)

// Convert string to Title Case
function toTitleCase(str) {
  if (!str) return '';
  return String(str)
    .toLowerCase()
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

// Format currency with thousand separators
function formatCurrency(value) {
  if (value == null || value === '') return '';
  
  // Remove non-numeric characters except decimal and minus
  const numStr = String(value).replace(/[^0-9.-]/g, '');
  const num = parseFloat(numStr);
  
  if (isNaN(num)) return value;
  
  // Format with thousand separators
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
  
  return '$' + formatted;
}

// Format date as MM/DD/YYYY
function formatDate(value) {
  if (!value || value === '') return '';
  
  const dateStr = String(value).trim();
  const date = parseDateAsLocal(dateStr);

  if (!date) return value; // Return original if invalid
  
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const year = date.getFullYear();
  
  return `${month}/${day}/${year}`;
}

// Check if field is a currency field
function isCurrencyField(fieldKey) {
  const currencyFields = [
    'appraised value', 'calculated value', 'acquisition price', 'valueinuse',
    'appraisedvalue', 'calculatedvalue', 'acquisitionprice'
  ];
  return currencyFields.includes(fieldKey.toLowerCase());
}

// Check if field is a date field
function isDateField(fieldKey) {
  const dateFields = [
    'repair start', 'repair end', 'escrow open', 'escrow close',
    'ctc scheduled', 'ctc approved', 'offer made date', 'sale date',
    'date inspected', 'purchasesale date', 'escrow pending close',
    'repairstart', 'repairend', 'escrowopen', 'escrowclose',
    'ctcscheduled', 'ctcapproved', 'offermadedate', 'saledate',
    'dateinspected', 'purchasesaledate', 'escrowpendingclose',
    'offers made date'
  ];
  return dateFields.includes(fieldKey.toLowerCase());
}

// Calculate repair status based on eligibility and repair dates
function calculateRepairStatus(record) {
  const eligibility = String(getRecordValue(record, 'Eligibility') || '').toLowerCase();
  
  // Only calculate repair status if eligibility is ASP
  if (eligibility !== 'asp') {
    return '';
  }
  
  const repairStart = String(getRecordValue(record, 'Repair Start') || '').trim();
  const repairEnd = String(getRecordValue(record, 'Repair End') || '').trim();
  
  // If repair end date is filled, status is Complete
  if (repairEnd) {
    return 'Complete';
  }
  
  // If repair start date is filled (but not end), status is In Construction
  if (repairStart) {
    return 'In Construction';
  }
  
  // If neither date is filled, status is Pending
  return 'Pending';
}

// Check if record has multiple buyers
function hasMultipleBuyers(record) {
  const buyerName = String(getRecordValue(record, 'Buyer Name') || '');
  const buyers = buyerName.split(/\r?\n/).map(b => b.trim()).filter(b => b.length > 0);
  return buyers.length > 1;
}


function expandRowsForMultipleBuyers(dataRows, buyerNameColumnIndex) {
  const expandedRows = [];
  
  // Skip header row (first row)
  const headerRow = dataRows[0];
  expandedRows.push(headerRow);
  
  // Process data rows
  for (let i = 1; i < dataRows.length; i++) {
    const row = dataRows[i];
    const buyerNameValue = row[buyerNameColumnIndex] || '';
    
    // Split by newline (\n), carriage return (\r), or carriage return + newline (\r\n)
    const buyers = String(buyerNameValue).split(/\r?\n/).map(b => b.trim()).filter(b => b.length > 0);
    
    if (buyers.length === 0) {
      // No buyers, add row as-is
      expandedRows.push(row);
    } else if (buyers.length === 1) {
      // Single buyer, add row as-is
      expandedRows.push(row);
    } else {
      // Multiple buyers - first buyer gets full row
      const firstRow = [...row];
      firstRow[buyerNameColumnIndex] = buyers[0];
      expandedRows.push(firstRow);
      
      // Additional buyers get empty row except buyer name
      for (let j = 1; j < buyers.length; j++) {
        const emptyRow = row.map(() => '');
        emptyRow[buyerNameColumnIndex] = buyers[j];
        expandedRows.push(emptyRow);
      }
    }
  }
  
  return expandedRows;
}

// Helper function to format a value for export based on field type
function formatExportValue(value, fieldKey) {
  if (!value || value === '') return value;
  
  if (isCurrencyField(fieldKey)) {
    return formatCurrency(value);
  } else if (isDateField(fieldKey)) {
    return formatDate(value);
  }
  
  return value;
}

// Helper function to get a field value with flexible name matching
function getRecordValue(record, fieldName) {
  const key = getFieldKey(record, fieldName);
  return key === undefined ? null : record[key];
}

// Generate report based on type and format
async function generateReport(reportType, format) {

  const filtered = getFilteredRecords();

  
  // Extract just the records (getFilteredRecords returns {record, originalIndex})
  const records = filtered.map(item => item.record);
  
  try {
    if (reportType === 'data') {
      await exportData(records, format);
    } else if (reportType === 'citySummary') {
      await exportCitySummary(records, format);
    } else if (reportType === 'fullReport') {
      await exportFullReport(records, format);
    }

  } catch (err) {
    console.error('Report generation error:', err);
    throw err;
  }
}

// 1. Export Data - Clean export of filtered records
async function exportData(records, format) {

  const exportFields = state.fields.map(f => f.key); // Use currently visible columns
  const data = [];
  
  // Header row
  const headers = state.fields.map(f => f.label);
  data.push(headers);
  
  // Data rows
  records.forEach(record => {
    const row = exportFields.map(field => {
      const value = getRecordValue(record, field);
      const rawValue = value !== undefined && value !== null ? String(value) : '';
      return formatExportValue(rawValue, field);
    });
    data.push(row);
  });
  
  if (format === 'csv') {
    downloadCSV(data, '710_Sales_Data_Export');
  } else if (format === 'xlsx') {
    // Find Buyer Name column index
    const buyerNameIndex = exportFields.findIndex(f => 
      f === 'Buyer Name' || f === 'buyerName' || f.toLowerCase() === 'buyer name'
    );
    
    // Expand rows for multiple buyers if Buyer Name column exists
    const expandedData = buyerNameIndex >= 0 
      ? expandRowsForMultipleBuyers(data, buyerNameIndex)
      : data;
    
    await downloadXLSX(expandedData, '710_Sales_Data_Export', 'Data');
  } else if (format === 'pdf') {
    downloadPDF_Data(data, '710_Sales_Data_Export');
  }
}

// 2. City Summary Report - Summary tables by city
async function exportCitySummary(records, format) {
  // Group records by city (normalize to title case to avoid duplicates)
  const cities = {};
  records.forEach(record => {
    const rawCity = String(record.City || record.city || 'Unknown');
    // Normalize to title case: "SOUTH PASADENA" -> "South Pasadena"
    const city = rawCity.toLowerCase().replace(/\b\w/g, l => l.toUpperCase());
    if (!cities[city]) {
      cities[city] = [];
    }
    cities[city].push(record);
  });
  
  // Calculate summary for each city
  const citySummaries = [];
  const allCities = Object.keys(cities).sort();
  
  // Overall summary
  const overallSummary = calculateCitySummary('Summary Total (All Cities)', records);
  citySummaries.push(overallSummary);
  
  // Individual city summaries
  allCities.forEach(city => {
    const summary = calculateCitySummary(city, cities[city]);
    citySummaries.push(summary);
  });
  
  if (format === 'csv') {
    downloadCSV_CitySummary(citySummaries, '710_Sales_City_Summary');
  } else if (format === 'xlsx') {
    await downloadXLSX_CitySummary(citySummaries, '710_Sales_City_Summary');
  } else if (format === 'pdf') {
    downloadPDF_CitySummary(citySummaries, '710_Sales_City_Summary');
  }
}

// Helper: Calculate summary statistics for a group of records
function calculateCitySummary(cityName, records) {
  const summary = {
    city: cityName,
    total: records.length,
    byStatus: {} // Data broken down by sale status
  };
  
  // Define standard status keys
  const statusKeys = ['pre nos', 'eligibility being processed', 'in escrow', 'closed', 'unknown'];
  
  // Define standard tenant status keys (always show these)
  const standardTenantStatuses = ['NOS', 'Sales Agreement Signed', 'Scheduled for Future CTC', 'Approved by CTC'];
  
  // Initialize each status
  statusKeys.forEach(statusKey => {
    summary.byStatus[statusKey] = {
      count: 0,
      propertyType: { MFR_SFR: 0, NonRes: 0 },
      saleType: { FMV: 0, HRE: 0, ASP: 0 },
      repairs: { Pending: 0, InConst: 0, Complete: 0 },
      tenantStatus: {}
    };
    // Initialize all tenant statuses to 0
    standardTenantStatuses.forEach(ts => {
      summary.byStatus[statusKey].tenantStatus[ts] = 0;
    });
  });
  
  // Also track overall totals
  summary.totals = {
    count: records.length,
    propertyType: { MFR_SFR: 0, NonRes: 0 },
    saleType: { FMV: 0, HRE: 0, ASP: 0 },
    repairs: { Pending: 0, InConst: 0, Complete: 0 },
    tenantStatus: {}
  };
  // Initialize all tenant statuses to 0 in totals
  standardTenantStatuses.forEach(ts => {
    summary.totals.tenantStatus[ts] = 0;
  });
  
  records.forEach(record => {
    // Determine sale status
    const statusKey = classifyStatus(getRecordValue(record, 'Record Status'));

    const statusData = summary.byStatus[statusKey];
    statusData.count++;
    
    // Property Type - check Residence field
    const residence = String(record['Residence'] || record.residence || record['Property Type'] || record.propertyType || '').toLowerCase();
    if (residence.includes('mfr') || residence.includes('sfr')) {
      statusData.propertyType.MFR_SFR++;
      summary.totals.propertyType.MFR_SFR++;
    } else if (residence.trim() !== '') {
      // Anything that's not MFR/SFR is NonRes (only if field has a value)
      statusData.propertyType.NonRes++;
      summary.totals.propertyType.NonRes++;
    }
    
    // Sale Type
    const eligibility = String(getRecordValue(record, 'Eligibility') || '').toLowerCase();
    if (eligibility === 'fmv') {
      statusData.saleType.FMV++;
      summary.totals.saleType.FMV++;
    } else if (eligibility === 'hre') {
      statusData.saleType.HRE++;
      summary.totals.saleType.HRE++;
    } else if (eligibility === 'asp') {
      statusData.saleType.ASP++;
      summary.totals.saleType.ASP++;
    }
    
    // Repairs (ASP only)
    if (eligibility === 'asp') {
      const repairStatus = calculateRepairStatus(record);
      if (repairStatus === 'Pending') {
        statusData.repairs.Pending++;
        summary.totals.repairs.Pending++;
      } else if (repairStatus === 'In Construction') {
        statusData.repairs.InConst++;
        summary.totals.repairs.InConst++;
      } else if (repairStatus === 'Complete') {
        statusData.repairs.Complete++;
        summary.totals.repairs.Complete++;
      }
    }
    
    // Tenant Status - based on date fields (check all possible field name variations)
    const getFieldValue = (record, fieldNames) => {
      for (const name of fieldNames) {
        const value = getRecordValue(record, name);
        if (value != null && String(value).trim()) return String(value).trim();
      }
      return '';
    };

    const offerMadeDate = getFieldValue(record, ['Offer Made Date', 'offerMadeDate', 'Offer Made', 'offer made date', 'offer made']);
    const saleDate = getFieldValue(record, ['Sale Date', 'saleDate', 'sale date']);
    const ctcScheduled = getFieldValue(record, ['CTC Scheduled', 'ctcScheduled', 'Scheduled for Future CTC', 'ctc scheduled']);
    const ctcApproved = getFieldValue(record, ['CTC Approved', 'ctcApproved', 'Approved by CTC', 'ctc approved']);
    
    if (ctcApproved) {
      const key = 'Approved by CTC';
      statusData.tenantStatus[key]++;
      summary.totals.tenantStatus[key]++;
    } else if (ctcScheduled) {
      const key = 'Scheduled for Future CTC';
      statusData.tenantStatus[key]++;
      summary.totals.tenantStatus[key]++;
    } else if (saleDate) {
      const key = 'Sales Agreement Signed';
      statusData.tenantStatus[key]++;
      summary.totals.tenantStatus[key]++;
    } else if (offerMadeDate) {
      const key = 'NOS';
      statusData.tenantStatus[key]++;
      summary.totals.tenantStatus[key]++;
    }
  });
  
  return summary;
}

// 3. Full Report - All parcels with summary at bottom
async function exportFullReport(records, format) {

  
  // Use all fields from state.allFields
  const detailFields = state.allFields.map(f => f.key);
  
  const data = [];
  
  // Header
  const headers = state.allFields.map(f => f.label);
  data.push(headers);
  
  // Detail rows
  records.forEach(record => {
    const row = detailFields.map(field => {
      const value = getRecordValue(record, field);
      const rawValue = value !== undefined && value !== null ? String(value) : '';
      return formatExportValue(rawValue, field);
    });
    data.push(row);
  });
  
  // Summary section (grouped by city)
  const cities = {};
  records.forEach(record => {
    const city = String(record.City || record.city || 'Unknown');
    if (!cities[city]) {
      cities[city] = [];
    }
    cities[city].push(record);
  });
  
  const citySummaries = [];
  const allCities = Object.keys(cities).sort();
  
  allCities.forEach(city => {
    const summary = calculateCitySummary(city, cities[city]);
    citySummaries.push(summary);
  });
  
  // Calculate total sales value
  const totalSales = records.reduce((sum, record) => {
    const value = parseFloat(String(record['Calculated Value'] || record['calculatedValue'] || record['Appraised Value'] || record['appraisedValue'] || '0').replace(/[^0-9.-]/g, ''));
    return sum + (isNaN(value) ? 0 : value);
  }, 0);

  
  if (format === 'csv') {

    downloadCSV_FullReport(data, citySummaries, totalSales, '710_Sales_Full_Report');
  } else if (format === 'xlsx') {

    
    // Find Buyer Name column index
    const buyerNameIndex = detailFields.findIndex(f => 
      f === 'Buyer Name' || f === 'buyerName' || f.toLowerCase() === 'buyer name'
    );
    
    // Expand rows for multiple buyers if Buyer Name column exists
    const expandedData = buyerNameIndex >= 0 
      ? expandRowsForMultipleBuyers(data, buyerNameIndex)
      : data;
    
    await downloadXLSX_FullReport(expandedData, citySummaries, totalSales, '710_Sales_Full_Report');
  } else if (format === 'pdf') {

    downloadPDF_FullReport(data, citySummaries, totalSales, '710_Sales_Full_Report');
  }

}

// ============================================================================
// EXPORT HELPERS - CSV
// ============================================================================

function csvCell(value) {
  let str = String(value == null ? '' : value);
  if (/^[\s]*[=+@-]/.test(str) && !/^-?\d+(\.\d+)?$/.test(str.trim())) str = "'" + str;
  return /[,"\r\n]/.test(str) ? '"' + str.replace(/"/g, '""') + '"' : str;
}
function downloadCSV(data, filename) {
  downloadFile(data.map(row => row.map(csvCell).join(',')).join('\r\n'), filename + '.csv', 'text/csv');
}

function downloadCSV_CitySummary(summaries, filename) {
  const lines = [];
  lines.push('710 Sales Report - City Summary');
  lines.push('Generated: ' + new Date().toLocaleDateString());
  lines.push('');
  
  summaries.forEach(summary => {
    lines.push(csvCell(summary.city));
    lines.push('');
    
    // Headers
    lines.push('sale status,,Property Type,,Sale Type,,,Repairs (ASP),,,Tenants in Escrow Status,');
    lines.push(',,,MFR/SFR,Non Res,FMV,HRE,ASP,Pending,In Const,Complete,Name,Count');
    
    // Data rows
    const statusOrder = ['Totals', 'pre nos', 'eligibility being processed', 'in escrow', 'closed', 'unknown'];
    const tenantStatuses = ['NOS', 'Sales Agreement Signed', 'Scheduled for Future CTC', 'Approved by CTC'];
    
    for (let i = 0; i < Math.max(statusOrder.length, tenantStatuses.length); i++) {
      const row = [];
      
      // Sale status section
      if (i < statusOrder.length) {
        const statusKey = statusOrder[i];
        const isTotal = statusKey === 'Totals';
        const statusData = isTotal ? summary.totals : summary.byStatus[statusKey];
        
        row.push(statusKey);
        row.push(isTotal ? summary.total : (statusData.count || 0));
        row.push(statusData.propertyType.MFR_SFR || 0);
        row.push(statusData.propertyType.NonRes || 0);
        row.push(statusData.saleType.FMV || 0);
        row.push(statusData.saleType.HRE || 0);
        row.push(statusData.saleType.ASP || 0);
        row.push(statusData.repairs.Pending || 0);
        row.push(statusData.repairs.InConst || 0);
        row.push(statusData.repairs.Complete || 0);
      } else {
        row.push('', '', '', '', '', '', '', '', '', '');
      }
      
      // Tenant status section
      if (i < tenantStatuses.length) {
        const tenantKey = tenantStatuses[i];
        const tenantCount = summary.totals.tenantStatus[tenantKey] || 0;
        row.push(tenantKey);
        row.push(tenantCount);
      }
      
      lines.push(row.map(csvCell).join(','));
    }
    
    lines.push('');
  });
  
  downloadFile(lines.join('\n'), filename + '.csv', 'text/csv');
}

function downloadCSV_FullReport(detailData, summaries, totalSales, filename) {
  const lines = [];
  lines.push('710 Sales Report - Full Report');
  lines.push('Generated: ' + new Date().toLocaleDateString());
  lines.push('');
  lines.push('PARCEL DETAILS');
  lines.push('');
  
  // Add detail data
  detailData.forEach(row => {
    lines.push(row.map(csvCell).join(','));
  });
  
  lines.push('');
  lines.push('');
  lines.push('SUMMARY BY CITY');
  lines.push('');
  
  // Add summary
  summaries.forEach(summary => {
    lines.push(csvCell(summary.city));
    lines.push(`Total Records: ${summary.total}`);
    lines.push(`Sale Types - FMV: ${summary.totals.saleType.FMV}, HRE: ${summary.totals.saleType.HRE}, ASP: ${summary.totals.saleType.ASP}`);
    lines.push(`Repairs - Pending: ${summary.totals.repairs.Pending}, In Construction: ${summary.totals.repairs.InConst}, Complete: ${summary.totals.repairs.Complete}`);
    lines.push('');
  });
  
  lines.push('');
  lines.push('TOTAL SALES VALUE');
  lines.push(`$${Math.round(totalSales).toLocaleString()}`);
  
  downloadFile(lines.join('\n'), filename + '.csv', 'text/csv');
}

// ============================================================================
// EXPORT HELPERS - XLSX (using ExcelJS)
// ============================================================================

async function downloadXLSX(data, filename, sheetName) {
  if (typeof ExcelJS === 'undefined') {
    throw new Error('Excel export is unavailable. Reload the app or choose CSV.');
  }

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(sheetName || 'Data');
  
  // Add data
  worksheet.addRows(data);
  
  // Style header row (green background, white text, bold)
  const headerRow = worksheet.getRow(1);
  headerRow.height = 25;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF059669' } // Green
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'medium', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    };
  });
  
  // Auto-size columns
  worksheet.columns.forEach((column, idx) => {
    let maxLength = 10;
    column.eachCell({ includeEmpty: false }, (cell) => {
      const cellLength = cell.value ? cell.value.toString().length : 10;
      maxLength = Math.max(maxLength, cellLength);
    });
    column.width = Math.min(maxLength + 2, 50);
  });
  
  // Style data rows with alternating colors and conditional formatting
  for (let i = 2; i <= worksheet.rowCount; i++) {
    const row = worksheet.getRow(i);
    const isEven = i % 2 === 0;
    
    row.eachCell((cell, colNumber) => {
      const value = cell.value ? cell.value.toString().toLowerCase() : '';
      
      // Base style - alternating rows
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isEven ? 'FFF0F9FF' : 'FFFFFFFF' } // Light blue alternating
      };
      
      // Conditional color coding based on values
      if (value.includes('complete') || value.includes('closed') || value.includes('approved')) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFD1FAE5' } // Light green
        };
        cell.font = { color: { argb: 'FF065F46' }, bold: true }; // Dark green text
      } else if (value.includes('pending') || value.includes('pre nos')) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFEF3C7' } // Light yellow
        };
        cell.font = { color: { argb: 'FF92400E' } }; // Dark yellow text
      } else if (value.includes('in escrow') || value.includes('in construction')) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFDBEAFE' } // Light blue
        };
        cell.font = { color: { argb: 'FF1E40AF' } }; // Dark blue text
      } else if (value.includes('processing') || value.includes('eligibility')) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE0E7FF' } // Light indigo
        };
        cell.font = { color: { argb: 'FF3730A3' } }; // Dark indigo text
      }
      
      cell.alignment = { vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        right: { style: 'thin', color: { argb: 'FFE5E7EB' } }
      };
    });
  }
  
  // Add autofilter
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: data[0].length }
  };
  
  // Freeze header row
  worksheet.views = [
    { state: 'frozen', xSplit: 0, ySplit: 1 }
  ];
  
  // Generate Excel file
  const buffer = await workbook.xlsx.writeBuffer();
  const base64 = arrayBufferToBase64(buffer);
  downloadFile(base64, filename + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

async function downloadXLSX_CitySummary(summaries, filename) {
  if (typeof ExcelJS === 'undefined') {
    throw new Error('Excel export is unavailable. Reload the app or choose CSV.');
  }
  
  try {

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('710 Sales Report');
    
    let currentRow = 1;
    
    // Main title
    worksheet.mergeCells(`A${currentRow}:R${currentRow}`);
    const mainTitle = worksheet.getCell(`A${currentRow}`);
    mainTitle.value = '710 Sales Report';
    mainTitle.font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
    mainTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
    mainTitle.alignment = { vertical: 'middle', horizontal: 'center' };
    worksheet.getRow(currentRow).height = 30;
    currentRow += 2;
    
    summaries.forEach((summary, idx) => {
      // City header row
      worksheet.mergeCells(`A${currentRow}:R${currentRow}`);
      const cityHeader = worksheet.getCell(`A${currentRow}`);
      cityHeader.value = summary.city;
      cityHeader.font = { bold: true, size: 14, color: { argb: 'FF000000' } };
      cityHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD3D3D3' } };
      cityHeader.alignment = { vertical: 'middle', horizontal: 'center' };
      worksheet.getRow(currentRow).height = 25;
      currentRow++;
      
      // Column headers - Row 1: Main categories
      const headerRow1 = currentRow;
      worksheet.getCell(`A${headerRow1}`).value = 'sale status';
      worksheet.getCell(`B${headerRow1}`).value = '';
      worksheet.mergeCells(`C${headerRow1}:D${headerRow1}`);
      worksheet.getCell(`C${headerRow1}`).value = 'Property Type';
      worksheet.mergeCells(`E${headerRow1}:G${headerRow1}`);
      worksheet.getCell(`E${headerRow1}`).value = 'Sale Type';
      worksheet.mergeCells(`H${headerRow1}:J${headerRow1}`);
      worksheet.getCell(`H${headerRow1}`).value = 'Repairs (ASP)';
      worksheet.mergeCells(`K${headerRow1}:L${headerRow1}`);
      worksheet.getCell(`K${headerRow1}`).value = 'Tenants in Escrow Status';
      
      // Style header row 1
      ['A', 'B', 'C', 'E', 'H', 'K'].forEach((col, i) => {
        const cell = worksheet.getCell(`${col}${headerRow1}`);
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
        // Different colors per section
        const colors = ['FFB0B0B0', 'FFB0B0B0', 'FFFF6B9D', 'FFBD10E0', 'FFFFA500', 'FF4169E1'];
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors[i] } };
      });
      currentRow++;
      
      // Column headers - Row 2: Sub-categories
      const headerRow2 = currentRow;
      worksheet.getCell(`A${headerRow2}`).value = '';
      worksheet.getCell(`B${headerRow2}`).value = '';
      worksheet.getCell(`C${headerRow2}`).value = 'MFR/SFR';
      worksheet.getCell(`D${headerRow2}`).value = 'Non Res';
      worksheet.getCell(`E${headerRow2}`).value = 'FMV';
      worksheet.getCell(`F${headerRow2}`).value = 'HRE';
      worksheet.getCell(`G${headerRow2}`).value = 'ASP';
      worksheet.getCell(`H${headerRow2}`).value = 'Pending';
      worksheet.getCell(`I${headerRow2}`).value = 'In Const';
      worksheet.getCell(`J${headerRow2}`).value = 'Complete';
      worksheet.getCell(`K${headerRow2}`).value = 'Name';
      worksheet.getCell(`L${headerRow2}`).value = 'Count';
      
      // Style header row 2
      for (let col = 65; col <= 76; col++) { // A to L
        const colLetter = String.fromCharCode(col);
        const cell = worksheet.getCell(`${colLetter}${headerRow2}`);
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
        // Inherit colors from sections
        let color = 'FFB0B0B0';
        if (col >= 67 && col <= 68) color = 'FFFF6B9D'; // C-D: Property Type
        else if (col >= 69 && col <= 71) color = 'FFBD10E0'; // E-G: Sale Type
        else if (col >= 72 && col <= 74) color = 'FFFFA500'; // H-J: Repairs
        else if (col >= 75) color = 'FF4169E1'; // K+: Tenants
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
      }
      currentRow++;
      
      // Data rows - Totals first, then each sale status
      const statusOrder = ['Totals', 'pre nos', 'eligibility being processed', 'in escrow', 'closed', 'unknown'];
      const tenantStatuses = ['NOS', 'Sales Agreement Signed', 'Scheduled for Future CTC', 'Approved by CTC'];
      
      let maxRows = Math.max(statusOrder.length, tenantStatuses.length);
      
      for (let i = 0; i < maxRows; i++) {
        const rowNum = currentRow + i;
        
        // Sale status section (columns A-J) - always show all rows
        if (i < statusOrder.length) {
          const statusKey = statusOrder[i];
          const isTotal = statusKey === 'Totals';
          const statusData = isTotal ? summary.totals : summary.byStatus[statusKey];
          
          worksheet.getCell(`A${rowNum}`).value = statusKey;
          worksheet.getCell(`B${rowNum}`).value = isTotal ? summary.total : (statusData.count || 0);
          worksheet.getCell(`C${rowNum}`).value = statusData.propertyType.MFR_SFR || 0;
          worksheet.getCell(`D${rowNum}`).value = statusData.propertyType.NonRes || 0;
          worksheet.getCell(`E${rowNum}`).value = statusData.saleType.FMV || 0;
          worksheet.getCell(`F${rowNum}`).value = statusData.saleType.HRE || 0;
          worksheet.getCell(`G${rowNum}`).value = statusData.saleType.ASP || 0;
          worksheet.getCell(`H${rowNum}`).value = statusData.repairs.Pending || 0;
          worksheet.getCell(`I${rowNum}`).value = statusData.repairs.InConst || 0;
          worksheet.getCell(`J${rowNum}`).value = statusData.repairs.Complete || 0;
          
          // Style the sale status cells
          for (let col = 65; col <= 74; col++) { // A to J
            const cell = worksheet.getCell(`${String.fromCharCode(col)}${rowNum}`);
            if (isTotal) {
              cell.font = { bold: true };
            }
            cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
            cell.alignment = { horizontal: 'center' };
          }
        }
        
        // Tenant status section (columns K-L)
        if (i < tenantStatuses.length) {
          const tenantKey = tenantStatuses[i];
          const tenantCount = summary.totals.tenantStatus[tenantKey] || 0;
          
          worksheet.getCell(`K${rowNum}`).value = tenantKey;
          worksheet.getCell(`L${rowNum}`).value = tenantCount;
          
          // Style tenant cells
          ['K', 'L'].forEach(col => {
            const cell = worksheet.getCell(`${col}${rowNum}`);
            cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
            cell.alignment = { horizontal: 'center' };
          });
        }
      }
      
      currentRow += maxRows;
      
      currentRow += 1; // Space between cities
    });
    
    // Set column widths
    worksheet.getColumn(1).width = 28; // sale status
    worksheet.getColumn(2).width = 10; // count
    worksheet.getColumn(3).width = 12; // MFR/SFR
    worksheet.getColumn(4).width = 12; // Non Res
    worksheet.getColumn(5).width = 10; // FMV
    worksheet.getColumn(6).width = 10; // HRE
    worksheet.getColumn(7).width = 10; // ASP
    worksheet.getColumn(8).width = 12; // Pending
    worksheet.getColumn(9).width = 12; // In Const
    worksheet.getColumn(10).width = 12; // Complete
    worksheet.getColumn(11).width = 28; // Tenant Name
    worksheet.getColumn(12).width = 10; // Tenant Count
  
  // Generate Excel file
  const buffer = await workbook.xlsx.writeBuffer();
  const base64 = arrayBufferToBase64(buffer);
  downloadFile(base64, filename + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  
  } catch (err) {
    console.error('Error in downloadXLSX_CitySummary:', err);
    throw err;
    throw err;
  }
}

// Helper function to style section headers (green background)
function styleSectionHeader(worksheet, rowNum, colCount) {
  const row = worksheet.getRow(rowNum);
  row.height = 25;
  for (let col = 1; col <= colCount; col++) {
    const cell = row.getCell(col);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF10B981' } // Green
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'medium', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    };
  }
}

// Helper function to style data rows with conditional coloring
function styleDataRow(worksheet, rowNum, colCount, statusValue = '') {
  const row = worksheet.getRow(rowNum);
  const status = statusValue.toLowerCase();
  
  // Determine color based on status
  let bgColor = 'FFFFFFFF'; // White default
  let textColor = 'FF000000'; // Black default
  
  if (status.includes('complete') || status.includes('closed') || status.includes('approved')) {
    bgColor = 'FFD1FAE5'; // Light green
    textColor = 'FF065F46'; // Dark green
  } else if (status.includes('pending') || status.includes('pre nos')) {
    bgColor = 'FFFEF3C7'; // Light yellow
    textColor = 'FF92400E'; // Dark yellow
  } else if (status.includes('in escrow') || status.includes('in construction')) {
    bgColor = 'FFDBEAFE'; // Light blue
    textColor = 'FF1E40AF'; // Dark blue
  } else if (status.includes('processing') || status.includes('eligibility')) {
    bgColor = 'FFE0E7FF'; // Light indigo
    textColor = 'FF3730A3'; // Dark indigo
  }
  
  for (let col = 1; col <= colCount; col++) {
    const cell = row.getCell(col);
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: bgColor }
    };
    if (status && col === 1) { // Apply colored text to status column
      cell.font = { color: { argb: textColor }, bold: true };
    }
    cell.alignment = { vertical: 'middle', horizontal: col > 1 ? 'center' : 'left' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      right: { style: 'thin', color: { argb: 'FFE5E7EB' } }
    };
  }
}

async function downloadXLSX_FullReport(detailData, summaries, totalSales, filename) {
  if (typeof ExcelJS === 'undefined') {
    throw new Error('Excel export is unavailable. Reload the app or choose CSV.');
  }

  const workbook = new ExcelJS.Workbook();
  
  // Detail sheet
  const detailSheet = workbook.addWorksheet('Parcel Details');
  
  // Add total sales summary at top (will be in frozen pane)
  const totalSummaryRow = detailSheet.addRow(['TOTAL SALES VALUE:', '$' + Math.round(totalSales).toLocaleString()]);
  totalSummaryRow.height = 30;
  totalSummaryRow.getCell(1).font = { bold: true, size: 13, color: { argb: 'FF059669' } };
  totalSummaryRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
  totalSummaryRow.getCell(2).font = { bold: true, size: 13, color: { argb: 'FF059669' } };
  totalSummaryRow.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
  totalSummaryRow.getCell(2).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFD1FAE5' }
  };
  
  // Add empty row for spacing
  detailSheet.addRow([]);
  
  // Add detail data
  detailSheet.addRows(detailData);
  
  // Style header (green) - now at row 3
  const detailHeader = detailSheet.getRow(3);
  detailHeader.height = 25;
  detailHeader.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF059669' } // Green
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'medium', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    };
  });
  
  // Style data rows with conditional coloring (start from row 4, skipping total summary and header)
  for (let i = 4; i <= detailSheet.rowCount; i++) {
    const row = detailSheet.getRow(i);
    const isEven = i % 2 === 0;
    
    row.eachCell((cell) => {
      const value = cell.value ? cell.value.toString().toLowerCase() : '';
      
      // Conditional color coding
      if (value.includes('complete') || value.includes('closed') || value.includes('approved')) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFD1FAE5' } // Light green
        };
        cell.font = { color: { argb: 'FF065F46' }, bold: true };
      } else if (value.includes('pending') || value.includes('pre nos')) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFEF3C7' } // Light yellow
        };
        cell.font = { color: { argb: 'FF92400E' } };
      } else if (value.includes('in escrow') || value.includes('in construction')) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFDBEAFE' } // Light blue
        };
        cell.font = { color: { argb: 'FF1E40AF' } };
      } else {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: isEven ? 'FFECFDF5' : 'FFFFFFFF' }
        };
      }
      
      cell.alignment = { vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        right: { style: 'thin', color: { argb: 'FFE5E7EB' } }
      };
    });
  }
  
  // Add total sales at bottom
  const totalRow = detailSheet.addRow([]);
  totalRow.height = 30;
  const totalLabelCell = totalRow.getCell(1);
  totalLabelCell.value = 'TOTAL SALES VALUE:';
  totalLabelCell.font = { bold: true, size: 12 };
  totalLabelCell.alignment = { horizontal: 'right', vertical: 'middle' };
  
  const totalValueCell = totalRow.getCell(2);
  totalValueCell.value = '$' + Math.round(totalSales).toLocaleString();
  totalValueCell.font = { bold: true, size: 12, color: { argb: 'FF059669' } };
  totalValueCell.alignment = { horizontal: 'left', vertical: 'middle' };
  totalValueCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFD1FAE5' }
  };
  
  // Auto-size columns
  detailSheet.columns.forEach((column) => {
    let maxLength = 10;
    column.eachCell({ includeEmpty: false }, (cell) => {
      const cellLength = cell.value ? cell.value.toString().length : 10;
      maxLength = Math.max(maxLength, cellLength);
    });
    column.width = Math.min(maxLength + 2, 40);
  });
  
  // Add autofilter and freeze (freeze top 3 rows: total summary + blank + header)
  detailSheet.autoFilter = {
    from: { row: 3, column: 1 },
    to: { row: 3, column: detailData[0].length }
  };
  detailSheet.views = [{ state: 'frozen', xSplit: 0, ySplit: 3 }];
  
  // Summary sheet
  const summarySheet = workbook.addWorksheet('Summary');
  const summaryData = [
    ['City', 'Total', 'FMV', 'HRE', 'ASP', 'Pending', 'In Const', 'Complete']
  ];
  
  summaries.forEach(summary => {
    summaryData.push([
      summary.city,
      summary.total,
      summary.totals.saleType.FMV,
      summary.totals.saleType.HRE,
      summary.totals.saleType.ASP,
      summary.totals.repairs.Pending,
      summary.totals.repairs.InConst,
      summary.totals.repairs.Complete
    ]);
  });
  
  summarySheet.addRows(summaryData);
  
  // Style header (green)
  const summaryHeader = summarySheet.getRow(1);
  summaryHeader.height = 25;
  summaryHeader.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF10B981' } // Green
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'medium', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    };
  });
  
  // Style data rows
  for (let i = 2; i <= summarySheet.rowCount; i++) {
    const row = summarySheet.getRow(i);
    const isEven = i % 2 === 0;
    
    row.eachCell((cell, colNumber) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isEven ? 'FFF0F9FF' : 'FFFFFFFF' }
      };
      cell.alignment = { vertical: 'middle', horizontal: colNumber === 1 ? 'left' : 'center' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        right: { style: 'thin', color: { argb: 'FFE5E7EB' } }
      };
    });
  }
  
  // Set column widths
  summarySheet.getColumn(1).width = 20;
  for (let i = 2; i <= 8; i++) {
    summarySheet.getColumn(i).width = 12;
  }
  
  // Add autofilter and freeze
  summarySheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: 8 }
  };
  summarySheet.views = [{ state: 'frozen', xSplit: 0, ySplit: 1 }];
  
  // Generate Excel file
  const buffer = await workbook.xlsx.writeBuffer();
  const base64 = arrayBufferToBase64(buffer);
  downloadFile(base64, filename + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

// Helper function to convert ArrayBuffer to Base64
function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// ============================================================================
// EXPORT HELPERS - PDF (using jsPDF)
// ============================================================================

function downloadPDF_Data() { throw new Error('PDF export is not available. Choose Excel or CSV.'); }

function downloadPDF_CitySummary() { throw new Error('PDF export is not available. Choose Excel or CSV.'); }

function downloadPDF_FullReport() { throw new Error('PDF export is not available. Choose Excel or CSV.'); }

// ============================================================================
// DOWNLOAD HELPER - FileMaker WebViewer Compatible
// ============================================================================

function downloadFile(content, filename, mimeType) {

  
  // Check if we're in FileMaker WebViewer
  if (typeof window.FileMaker !== 'undefined') {

    // Use FileMaker to handle the export
    exportViaFileMaker(content, filename, mimeType);
  } else {

    // Standard browser download (fallback for testing in regular browser)
    try {
      let blob;
      
      // For XLSX files, content is already base64 encoded binary
      if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
        // Decode base64 to binary
        const binary = atob(content);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        blob = new Blob([bytes], { type: mimeType });
      } else {
        // For CSV and other text formats
        blob = new Blob([content], { type: mimeType });
      }
      
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Download failed:', err);
      throw err;
    }
  }
}

function exportViaFileMaker(content, filename, mimeType) {
  // Prepare payload for FileMaker
  let contentBase64;
  
  // For XLSX files, content is already base64
  if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    contentBase64 = content; // Already base64
  } else {
    // For CSV and text, encode to base64
    contentBase64 = btoa(unescape(encodeURIComponent(content)));
  }
  
  const payload = {
    action: 'export',
    filename: filename,
    mimeType: mimeType,
    contentBase64: contentBase64
  };
  
  // Call FileMaker script to handle the export
  const scriptName = 'WEB - Export File';
  const parameter = JSON.stringify(payload);

  
  try {
    if (!callFileMakerScript(scriptName, parameter)) throw new Error('FileMaker export bridge is unavailable.');
    showNotice(reportAPI.RobertiReportBridge ? 'Report downloaded.' : 'Export sent to FileMaker. Complete the save dialog there.');
  } catch (err) {
    console.error('FileMaker export error:', err);
    throw err;
  }
}


// Decode legacy escaped line breaks and native FileMaker carriage returns.
function decodeFileMakerText(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(/\{\{CR\}\}/g, '\n')
    .replace(/\{\{LF\}\}/g, '\n')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\r/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n|\r/g, '\n');
}

// Existing buyer names take precedence. Related entries fill empty summaries;
// unmarked entities require an explicit policy supplied by FileMaker.
function populateRelatedBuyers(records, fields, payload) {
  const diagnostics = [];
  if (typeof payload.buyerRows !== 'string') return { records, diagnostics };
  if (payload.buyerRows === '?') throw new Error('FileMaker could not retrieve related buyer information.');

  const normalizeKey = key => String(key).replace(/[\s_-]/g, '').toLowerCase();
  const buyerKey = fields.find(key => normalizeKey(key) === 'buyername');
  const primaryKey = fields.find(key => normalizeKey(key) === 'primarykey');
  const statusKey = fields.find(key => normalizeKey(key) === 'recordstatus');
  const parcelKey = fields.find(key => ['parcel', 'parcelnumber'].includes(normalizeKey(key)));
  if (!buyerKey || !primaryKey) return { records, diagnostics };

  const byProperty = new Map();
  const recordSep = payload.buyerRecordSep || '\u001e';
  const fieldSep = payload.buyerFieldSep || '\u001d';
  if (payload.buyerRows) {
    payload.buyerRows.split(recordSep).forEach(row => {
      const values = row.split(fieldSep);
      if (values.length !== 5) throw new Error('Related buyer information has an invalid column count.');
      const [propertyId, fullName, entityName, selected, tenancyId] = values;
      if (!propertyId) return;
      const entries = byProperty.get(propertyId) || [];
      entries.push({
        fullName: decodeFileMakerText(fullName).trim(),
        entityName: decodeFileMakerText(entityName).trim(),
        selected: selected.trim() === '1',
        tenancyId
      });
      byProperty.set(propertyId, entries);
    });
  }

  const uniqueNames = names => {
    const seen = new Set();
    return names.filter(name => {
      const key = name.toLowerCase();
      if (!name || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  const populated = records.map(record => {
    if (String(record[buyerKey] || '').trim()) return record;
    const entries = byProperty.get(String(record[primaryKey] || '')) || [];
    let names = uniqueNames(entries.filter(entry => entry.selected)
      .map(entry => entry.fullName || entry.entityName));
    let source = 'Selected buyer entries';
    const closed = String(record[statusKey] || '').trim().toLowerCase() === 'closed';
    if (!names.length && closed && payload.buyerPolicy === 'closed-single-entity') {
      const entities = uniqueNames(entries.map(entry => entry.entityName));
      if (entities.length === 1) {
        names = entities;
        source = 'Single related housing entity';
      }
    }
    if (closed || names.length) {
      diagnostics.push({
        primaryKey: record[primaryKey],
        parcel: parcelKey ? record[parcelKey] : '',
        buyerName: names.join('\n'),
        source: names.length ? source : 'Buyer confirmation required'
      });
    }
    return names.length ? { ...record, [buyerKey]: names.join('\n') } : record;
  });
  return { records: populated, diagnostics };
}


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

/* Existing entry points stay stable: receiveFileMakerData, Send Page, Export File. */
let loadTimer, saveTimer;
reportAPI.updateReportLoadProgress=message=>{
  if(!state.loading||typeof message!=='string')return;
  state.loadProgress=message;
  reportNode('messageBanner').textContent=message;
};
function hasFileMaker() { return !!(window.FileMaker && typeof window.FileMaker.PerformScript === 'function') || !!reportAPI.RobertiReportBridge; }
function callFileMakerScript(name, parameter) {
  if (reportAPI.RobertiReportBridge) return reportAPI.RobertiReportBridge.perform(name, parameter);
  if (!hasFileMaker()) return false;
  try { window.FileMaker.PerformScript(name, parameter); return true; }
  catch (error) { console.error('FileMaker script could not be started:', name); return false; }
}
function requestRecords() {
  if (state.loading) return; // A refresh must not reset an in-flight load's deadline.
  if (state.demo) { showNotice('Sample data is local to this preview.'); return; }
  if (state.saving) { showNotice('Wait for the save result before refreshing.'); return; }
  state.loading = true; state.error = ''; state.loadProgress = ''; renderApp();
  clearTimeout(loadTimer);
  loadTimer = setTimeout(() => {
    reportAPI.RobertiReportBridge?.cancelLoad?.();
    state.loading = false; state.loadProgress = ''; state.error = 'Report loading timed out. Check the connection, then select Refresh to try again.'; renderApp();
  }, Math.min(180000, Math.max(20000, Number(reportAPI.RobertiReportBridge?.loadTimeoutMs) || 20000)));
  let started=false;
  try { started=callFileMakerScript('WEB - WebViewer - Send Page', ''); }
  catch(error) { clearTimeout(loadTimer); state.loading=false; state.error=error.message; renderApp(); return; }
  if (!started) {
    clearTimeout(loadTimer); state.loading = false;
    state.error = 'Open this screen in FileMaker to load records, or explore the sample data.'; renderApp();
  }
}
function parseFileMakerPayload(payload) {
  const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
  if (!data || typeof data !== 'object') throw new Error('FileMaker returned an invalid response.');
  if (data.error || data.ok === false || data.rows === '?') throw new Error(typeof data.error==='string'?data.error.slice(0,500):'FileMaker could not retrieve records.');
  let fields = Array.isArray(data.fields) ? data.fields.map(String) : typeof data.fields === 'string'
    ? data.fields.replace(/\\r/g, '\n').split(/\r\n|\r|\n/).map(s => s.trim()).filter(Boolean) : [];
  let rows;
  if (Array.isArray(data)) rows = data;
  else if (Array.isArray(data.rows)) rows = data.rows;
  else if (Array.isArray(data.records)) rows = data.records;
  else if (typeof data.rows === 'string') {
    // These names deliberately match the deployed sender, including its legacy naming.
    const recordSep = data.colSep || '|', fieldSep = data.rowSep || '\r';
    if (!fields.length) throw new Error('FileMaker did not include field names.');
    rows = data.rows ? data.rows.split(recordSep).filter(row => row !== '').map((row, index) => {
      const cells = row.split(fieldSep);
      if (cells.length !== fields.length) throw new Error(`Record ${index + 1} has an unexpected field count. Existing data was kept.`);
      return Object.fromEntries(fields.map((field, index) => [field, decodeFileMakerText(cells[index])]));
    }) : [];
  } else throw new Error('FileMaker did not include records.');
  rows = rows.map(row => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('FileMaker returned an invalid record.');
    return Object.fromEntries(Object.entries(row).map(([key, value]) => {
      if (value !== null && typeof value === 'object') throw new Error('Nested record values are not supported.');
      // Preserve the existing sender's escaped line-break conventions.
      return [key, decodeFileMakerText(value)];
    }));
  });
  fields = [...new Set([...fields, ...rows.flatMap(row => Object.keys(row))])];
  const related = populateRelatedBuyers(rows, fields, data);
  const ids = related.records.map(recordId).filter(id => id !== null);
  if (new Set(ids).size !== ids.length) throw new Error('Duplicate record IDs were received. Existing data was kept.');
  return { records: related.records, fields, buyerDiagnostics: related.diagnostics, capabilities: data.capabilities || {} };
}
reportAPI.receiveFileMakerData = function(payload) {
  try {
    const next = parseFileMakerPayload(payload);
    if (state.saving) { state.deferredPayload = payload; return; }
    clearTimeout(loadTimer);
    const indexed = new Map(next.records.map(record => [recordId(record), record]));
    for (const [key, change] of state.pendingChanges) {
      const record = indexed.get(change.recordId);
      if (record && String(record[change.field] ?? '') === String(change.value)) {
        state.pendingChanges.delete(key); // Refresh verified the desired value in FileMaker.
        continue;
      }
      change.conflict = !record || String(record[change.field] ?? '') !== String(change.previousValue);
      change.serverValue = record ? record[change.field] : undefined;
      if (record) record[change.field] = change.value;
    }
    state.selectedRecords = new Set([...state.selectedRecords].filter(id => indexed.has(id)));
    state.records = next.records;
    state.buyerDiagnostics = next.buyerDiagnostics;
    state.allFields = next.fields.map(key => ({ key, label: prettyField(key) }));
    if (!state.loaded) state.visibleFields = defaultFields(state.allFields);
    state.visibleFields = state.visibleFields.filter(key => next.fields.includes(key));
    if (!state.visibleFields.length) state.visibleFields = next.fields.filter(key => normalizeField(key) !== 'primarykey').slice(0, 6);
    state.fields = state.visibleFields.map(key => state.allFields.find(field => field.key === key)).filter(Boolean);
    const capabilities = next.capabilities;
    state.capabilities = { saveScript: capabilities.saveScript === 'WEB - Update Record Fields' || reportAPI.RobertiReportBridge && capabilities.saveScript === 'ROBERTI - Workspace - Save report' ? capabilities.saveScript : null,
      editableFields: Array.isArray(capabilities.editableFields) ? capabilities.editableFields.filter(field => next.fields.includes(field)) : [],singleRecordSaves:capabilities.singleRecordSaves===true,canExport:capabilities.canExport!==false };
    state.loaded = true; state.loading = false; state.error = ''; state.lastRefresh = new Date();
    state.saveUncertain = false; state.saveRequest = null; clearTimeout(saveTimer);
    state.saveError = [...state.pendingChanges.values()].some(change => change.conflict)
      ? 'Some records changed in FileMaker. Discard your draft to use the latest values.' : '';
    renderFilters(); renderApp();
  } catch (error) {
    clearTimeout(loadTimer); state.loading = false; state.error = error.message;
    renderApp();
  }
};

function savePendingChanges() {
  if (state.saving || !state.pendingChanges.size || state.saveUncertain) return;
  if ([...state.pendingChanges.values()].some(change => change.conflict)) {
    state.saveError = 'Resolve conflicting changes before saving.'; renderSaveBar(); return;
  }
  if (!state.demo && (!hasFileMaker() || !state.capabilities.saveScript)) {
    state.saveError = 'Saving is not configured in this FileMaker connection. Your draft is still available.'; renderSaveBar(); return;
  }
  const changes = [...state.pendingChanges.values()].map(({ recordId, field, previousValue, value }) => ({ recordId, field, previousValue, value }));
  const requestId = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2);
  const request = { version: 1, requestId, changes };
  state.saving = true; state.saveError = ''; state.saveRequest = request; renderApp();
  if (state.demo) {
    setTimeout(() => reportAPI.receiveFileMakerSaveResult({ requestId, ok: true, changes }), 450);
    return;
  }
  saveTimer = setTimeout(() => {
    state.saving = false; state.saveUncertain = true;
    state.saveError = 'Save confirmation did not arrive. Refresh to check FileMaker before retrying.'; renderApp();
  }, 20000);
  if (!callFileMakerScript(state.capabilities.saveScript, JSON.stringify(request))) {
    clearTimeout(saveTimer); state.saving = false; state.saveUncertain = true;
    state.saveError = 'The save could not be confirmed. Reconnect and refresh to check its result.'; renderApp();
  }
}
reportAPI.receiveFileMakerSaveResult = function(payload) {
  let result;
  try { result = typeof payload === 'string' ? JSON.parse(payload) : payload; } catch (_) { return; }
  if (!result || !state.saveRequest || result.requestId !== state.saveRequest.requestId) return;
  clearTimeout(saveTimer); state.saving = false;
  if (result.ok !== true) {
    state.saveError = String(result.message || 'FileMaker could not save your changes. Your draft was kept.');
    state.saveUncertain = result.requiresRefresh === true || result.ok !== false;
    renderApp(); return;
  }
  const confirmed = new Map((Array.isArray(result.changes) ? result.changes : []).map(change => [changeKey(String(change.recordId), change.field), change]));
  if (!state.saveRequest.changes.every(change => {
    const saved = confirmed.get(changeKey(change.recordId, change.field));
    return saved && Object.prototype.hasOwnProperty.call(saved, 'value') && (saved.value === null || ['string', 'number', 'boolean'].includes(typeof saved.value));
  })) {
    state.saveError = 'FileMaker returned an incomplete save confirmation. Refresh to check the records.';
    state.saveUncertain = true; renderApp(); return;
  }
  for (const change of state.saveRequest.changes) {
    const key = changeKey(change.recordId, change.field), saved = confirmed.get(key);
    const record = state.records.find(record => recordId(record) === change.recordId);
    if (record) record[change.field] = saved.value;
    state.pendingChanges.delete(key);
  }
  state.saveRequest = null; state.saveUncertain = false; state.saveError = '';
  showNotice(state.demo ? 'Saved in this sample session only.' : 'Changes confirmed by FileMaker.');
  renderFilters(); renderApp();
  if (state.deferredPayload) { state.deferredPayload = null; if (!state.demo) requestRecords(); }
};

function loadDemoData() {
  if (hasFileMaker() || state.pendingChanges.size) return;
  state.demo = true;
  const samples = [
    ['710-001','128 Maple Avenue','Los Angeles','ASP','In escrow','2026-10-12'],
    ['710-002','240 Oak Street','Los Angeles','FMV','Pre NOS',''],
    ['710-003','86 Cypress Lane','Los Angeles','HRE','In escrow','2026-10-20'],
    ['710-004','412 Magnolia Drive','Pasadena','ASP','Eligibility being processed',''],
    ['710-005','55 Willow Avenue','Pasadena','FMV','Closed','2026-08-12'],
    ['710-006','310 Cedar Street','Pasadena','ASP','In escrow','2026-10-27'],
    ['710-007','92 Elm Court','South Pasadena','HRE','Pre NOS',''],
    ['710-008','175 Birch Avenue','South Pasadena','FMV','Closed','2026-09-08']
  ];
  const rows = Array.from({ length: 24 }, (_, index) => {
    const row = samples[index % samples.length];
    return { PrimaryKey: 'demo-' + (index+1), 'Parcel Number': index < 8 ? row[0] : '710-' + String(index+1).padStart(3,'0'),
      Address: index < 8 ? row[1] : `${200 + index * 7} ${['Cedar','Magnolia','Oak','Birch'][index % 4]} Avenue`,
      City: index < 8 ? row[2] : 'South Pasadena', Eligibility: row[3],
      'Record Status': index === 16 ? 'Pre NOS' : row[4], 'Escrow Open': index === 16 ? '' : row[5],
      'Escrow Pending Close': '', 'Escrow Close': '', 'Repair Start': '', 'Repair End': '',
      Units: index < 14 ? 2 : 1, 'Appraised Value': index === 23 ? 1150000 : 750000,
      'Buyer Name': index === 0 ? 'Alex Morgan\nTaylor Morgan' : '', Residence: 'SFR', Notes: '' };
  });
  reportAPI.receiveFileMakerData({ rows, capabilities: { saveScript: 'WEB - Update Record Fields',
    editableFields: ['Escrow Open','Escrow Pending Close','Escrow Close','Repair Start','Repair End','Notes'] } });
}

/* Responsive UI. Data enters exclusively through filemaker.js. */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
function icon(name) {
  const template = document.createElement('template');
  template.innerHTML = ROBERTI_ICONS[name] || ROBERTI_ICONS['warning-circle'];
  const svg = template.content.firstElementChild;
  svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
  return svg;
}
function button(text, onClick, className = 'button', iconName) {
  const node = el('button', className); node.type = 'button';
  if (workspaceReport && node.classList.contains('button')) {
    node.classList.add('ui-button');
    node.classList.toggle('ui-button--primary', node.classList.contains('primary'));
  }
  if (iconName) node.append(icon(iconName));
  if (text) node.append(el('span', '', text));
  if (onClick) node.addEventListener('click', onClick);
  return node;
}
function setText(id, value) { const node = reportNode(id); if (node) node.textContent = value; }
function checkbox(label, checked, onChange) {
  const target = el('label', 'check-target');
  const input = document.createElement('input'); input.type = 'checkbox'; input.checked = checked;
  input.setAttribute('aria-label', label); input.addEventListener('change', () => onChange(input.checked));
  target.append(input); return target;
}
function statusBadge(value) {
  const kind = { 'in escrow':'escrow', closed:'closed', 'eligibility being processed':'eligibility' }[classifyStatus(value)] || '';
  return el('span', 'status-badge ' + kind, statusLabel(value));
}
function draftDot(record, field) {
  if (!state.pendingChanges.has(changeKey(recordId(record), field))) return null;
  const dot = el('span', 'pending-dot'); dot.title = 'Unsaved change';
  dot.append(el('span', 'sr-only', 'Unsaved change')); return dot;
}

const workspaceReport = inlineReport || !!window.CivicUI && window.frameElement?.id === 'workspaceReports' && !!parent.RobertiNextReports;

function configureWorkspaceReport() {
  const heading = document.querySelector('.page-heading');
  const actions = document.createElement('div');
  actions.className = 'ui-actions';
  const refresh = reportNode('refreshBtn');
  const exportButton = reportNode('exportBtn');
  refresh.className = 'ui-button';
  exportButton.className = 'ui-button ui-button--primary';
  actions.append(refresh, exportButton);
  heading.className = 'ui-page-header';
  heading.querySelector('p').className = 'ui-muted';
  heading.append(actions);
  document.querySelector('.app-header').remove();
  document.querySelectorAll('.button').forEach(node => {
    node.classList.add('ui-button');
    node.classList.toggle('ui-button--primary', node.classList.contains('primary'));
  });
  document.querySelectorAll('#sort, #q').forEach(node => node.classList.add('ui-control'));
  document.documentElement.classList.add('workspace-report');
  const host = parent.document.documentElement;
  const syncTheme = () => {
    document.documentElement.dataset.theme = host.dataset.theme === 'dark' ? 'dark' : 'light';
  };
  syncTheme();
  const observer = new MutationObserver(syncTheme);
  observer.observe(host,{attributes:true,attributeFilter:['data-theme']});
  window.addEventListener('pagehide', event => {
    if (!event.persisted) observer.disconnect();
  });
}

let themeChoice = 'system';
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
function setTheme(value) {
  themeChoice = ['light', 'dark', 'system'].includes(value) ? value : 'system';
  document.documentElement.dataset.theme = themeChoice === 'system' ? (systemTheme.matches ? 'dark' : 'light') : themeChoice;
  try { localStorage.setItem('roberti-theme', themeChoice); } catch (_) { /* Storage is optional in embedded viewers. */ }
  document.querySelectorAll('input[name="theme"]').forEach(input => { input.checked = input.value === themeChoice; });
  reportNode('mobileTheme').value = themeChoice;
}
let noticeTimer;
function showNotice(message) {
  if (inlineReport) { if (reportContext.current()) reportContext.notice(message); return; }
  const toast = reportNode('toast'); toast.textContent = message; toast.hidden = false;
  clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { toast.hidden = true; }, 5000);
}

function renderApp() {
  const filtered = getFilteredRecords(), records = filtered.map(item => item.record);
  const count = records.length;
  setText('sd_filteredCount', count.toLocaleString());
  setText('sd_filteredMeta', state.loaded ? `${count} of ${state.records.length} parcels` : 'No data loaded');
  setText('sd_unitsTotal', records.reduce((sum, record) => sum + numberValue(getRecordValue(record, 'Units')), 0).toLocaleString());
  const amount = records.reduce((sum, record) => sum + numberValue(getRecordValue(record, 'Appraised Value')), 0);
  setText('sd_appraisedSum', new Intl.NumberFormat('en-US', { style:'currency', currency:'USD', notation: amount >= 1e6 ? 'compact' : 'standard', maximumFractionDigits:amount >= 1e6 ? 1 : 0 }).format(amount));
  reportNode('sd_appraisedSum').title = new Intl.NumberFormat('en-US', { style:'currency', currency:'USD' }).format(amount);
  setText('sd_openEscrows', records.filter(record => classifyStatus(getRecordValue(record, 'Record Status')) === 'in escrow').length.toLocaleString());
  const status = reportNode('connectionStatus');
  const connected=reportAPI.RobertiReportBridge?reportAPI.RobertiReportBridge.connected:hasFileMaker();
  status?.classList.toggle('connected', connected);
  setText('connectionText', state.demo ? 'Sample preview · not connected' : connected ? 'FileMaker connected' : 'Not connected to FileMaker');
  const sampleBadge = reportNode('sampleBadge'); if (sampleBadge) sampleBadge.hidden = !state.demo;
  reportNode('refreshBtn').disabled = state.loading || state.saving;
  const banner = reportNode('messageBanner');
  banner.hidden = !state.error && !state.loading;
  banner.classList.toggle('error', !!state.error);
  banner.textContent = state.loading ? state.loadProgress || 'Loading the latest records from FileMaker…' : state.error;
  reportNode('recordsView').hidden = state.view !== 'records';
  reportNode('summaryView').hidden = state.view !== 'summary';
  for (const [id, view] of [['recordsTab','records'], ['summaryTab','summary']]) {
    const node = reportNode(id); node.setAttribute('aria-selected', String(state.view === view)); node.tabIndex = state.view === view ? 0 : -1;
  }
  setText('countPill', `${count.toLocaleString()} parcel${count === 1 ? '' : 's'}`);
  setText('selectedPill', state.selectedRecords.size ? `${state.selectedRecords.size} selected` : '');
  const exportBtn = reportNode('exportBtn');
  exportBtn.disabled = !count || state.loading || !!state.error || state.saving || state.pendingChanges.size > 0 || state.capabilities.canExport===false;
  const mobileExport = reportNode('mobileExportBtn'); if (mobileExport) mobileExport.disabled = exportBtn.disabled;
  exportBtn.title = state.pendingChanges.size ? 'Save or discard changes before exporting.' : 'Export all filtered records';
  setText('refreshTime', state.lastRefresh ? `${state.demo ? 'Sample data loaded' : 'Last refreshed'} ${state.lastRefresh.toLocaleString([], { dateStyle:'medium', timeStyle:'short' })}` : 'Waiting for FileMaker data');
  setText('draftHint', state.demo ? 'Changes stay in this preview.' : state.loaded && !state.capabilities.saveScript ? 'Read-only connection' : '');
  renderActiveFilters(); renderRecords(filtered); renderSummary(records); renderSaveBar();
}
function renderActiveFilters() {
  const target = reportNode('activeFilters'); target.replaceChildren();
  const count = filterCount();
  setText('filterCount', count); const badge=reportNode('filterCount'); if(badge)badge.hidden = !count;
  if (inlineReport) reportNode('filtersBtn').querySelector('span').textContent = count ? 'Filters ('+count+')' : 'Filters';
  for (const [key, name] of [['city','City'],['eligibility','Eligibility'],['recordStatus','Status'],['repair','Repair'],['multipleBuyers','Multiple buyers']]) {
    state.filters[key].forEach(value => {
      const chip = button(`${name}: ${key === 'eligibility' ? value.toUpperCase() : toTitleCase(value)}`, () => {
        state.filters[key] = state.filters[key].filter(item => item !== value); state.page = 1; renderFilters(); renderApp();
      }, 'filter-chip');
      chip.append(icon('x')); chip.setAttribute('aria-label', 'Remove filter: ' + chip.textContent); target.append(chip);
    });
  }
  if (state.filters.dateBoundary.startDate || state.filters.dateBoundary.endDate) {
    const chip = button(`${state.filters.dateBoundary.startDate || 'Any date'} – ${state.filters.dateBoundary.endDate || 'Today onward'}`, () => {
      state.filters.dateBoundary.startDate = ''; state.filters.dateBoundary.endDate = ''; renderFilters(); renderApp();
    }, 'filter-chip'); chip.append(icon('x')); target.append(chip);
  }
}

function renderRecords(filtered) {
  const surface = reportNode('recordsSurface'), pagination = reportNode('pagination');
  surface.replaceChildren(); pagination.replaceChildren();
  if (!filtered.length) {
    const empty = el('div','empty-state'); empty.append(icon(state.loaded ? 'funnel' : 'buildings'));
    empty.append(el('h2','',state.loading ? 'Loading your records' : state.loaded ? 'No parcels match these filters' : 'Your property workspace'));
    empty.append(el('p','',state.loaded ? 'Try a different search or reset the filters.' : 'Connect through FileMaker to review records and prepare reports.'));
    if (state.loaded) empty.append(button('Reset filters', resetFilters));
    else if (!hasFileMaker()) empty.append(button('Explore sample data', loadDemoData, 'button primary'));
    surface.append(empty); return;
  }
  const sorted = getSortedRecords(filtered), pages = Math.ceil(sorted.length / state.pageSize);
  state.page = Math.min(Math.max(state.page, 1), pages);
  const offset = (state.page - 1) * state.pageSize, rows = sorted.slice(offset, offset + state.pageSize);
  const wrap = el('div',inlineReport?'table-scroll ui-table-wrap':'table-scroll'), table = el('table',inlineReport?'records-table ui-table':'records-table');
  const defaults = defaultFields(state.allFields);
  const isDefault = state.visibleFields.length === defaults.length && defaults.every(key => state.visibleFields.includes(key));
  if (isDefault) table.classList.add('default-columns');
  table.append(el('caption','sr-only','Property records. Open a parcel to view details and available edits.'));
  const head = el('thead'), header = el('tr'), selection = el('th','selection-cell'); selection.scope = 'col';
  const availableIds = filtered.map(({ record }) => recordId(record)).filter(Boolean);
  const allSelected = availableIds.length > 0 && availableIds.every(id => state.selectedRecords.has(id));
  const selectAll = checkbox('Select all filtered records', allSelected, checked => {
    availableIds.forEach(id => checked ? state.selectedRecords.add(id) : state.selectedRecords.delete(id)); renderApp();
  });
  selectAll.firstChild.indeterminate = !allSelected && availableIds.some(id => state.selectedRecords.has(id));
  selectAll.firstChild.disabled = !availableIds.length;
  selection.append(selectAll); header.append(selection);
  state.fields = state.visibleFields.map(key => state.allFields.find(field => field.key === key)).filter(Boolean);
  state.fields.forEach(field => {
    const th = el('th', normalizeField(field.key) === 'city' ? 'city-column' : '', field.label); th.scope='col'; header.append(th);
  });
  head.append(header); table.append(head);
  const body = el('tbody');
  rows.forEach(({ record, originalIndex }) => {
    const id = recordId(record), parcel = displayValue(record, 'Parcel Number');
    const tr = el('tr', state.selectedRecords.has(id) ? 'selected' : '');
    const cell = el('td','selection-cell');
    const check = checkbox('Select parcel ' + parcel, state.selectedRecords.has(id), checked => {
      if (id) checked ? state.selectedRecords.add(id) : state.selectedRecords.delete(id); renderApp();
    }); check.firstChild.disabled = !id; cell.append(check); tr.append(cell);
    state.fields.forEach((field, fieldIndex) => {
      const key = normalizeField(field.key), td = el('td', key === 'city' ? 'city-column' : isDateField(field.key) ? 'cell-date' : '');
      if (key === 'recordstatus' || key === 'escrowcalculationtext') td.append(statusBadge(record[field.key]));
      else if (['eligibility','eligibilitycalculation'].includes(key)) td.append(el('span','eligibility-badge',String(record[field.key] || '—').toUpperCase()));
      else if (['parcel','parcelnumber'].includes(key) || fieldIndex === 0) {
        const link = button(displayValue(record, field.key), () => openRecord(originalIndex), 'record-link'); link.setAttribute('aria-label', 'Open parcel ' + parcel); td.append(link);
      } else td.append(el('span','',displayValue(record, field.key)));
      if (key === 'address') td.append(el('div','property-city',displayValue(record, 'City')));
      const dot = draftDot(record, field.key); if (dot) td.append(dot);
      tr.append(td);
    });
    body.append(tr);
  });
  table.append(body); wrap.append(table); surface.append(wrap);
  const cards = el('div','mobile-records');
  rows.forEach(({ record, originalIndex }) => {
    const id = recordId(record), parcel = displayValue(record,'Parcel Number');
    const card = el('article', 'record-card' + (state.selectedRecords.has(id) ? ' selected' : ''));
    const check = checkbox('Select parcel '+parcel, state.selectedRecords.has(id), checked => {
      if (id) checked ? state.selectedRecords.add(id) : state.selectedRecords.delete(id); renderApp();
    }); check.firstChild.disabled = !id; card.append(check);
    const main = button('', () => openRecord(originalIndex), 'card-main'); main.setAttribute('aria-label','Open parcel '+parcel);
    main.append(el('span','card-parcel',parcel),el('span','card-address',displayValue(record,'Address')),el('span','card-city',displayValue(record,'City')));
    const open = button('',() => openRecord(originalIndex),'icon-button card-open','caret-right'); open.setAttribute('aria-label','View details for '+parcel);
    const badges = el('div','card-status'); badges.append(statusBadge(getRecordValue(record,'Record Status')));
    const meta = el('div','card-meta',displayValue(record,'Eligibility').toUpperCase() + ' · ' + (getRecordValue(record,'Escrow Open') ? 'Escrow open '+displayValue(record,'Escrow Open') : 'No escrow open date'));
    const dot = draftDot(record,getFieldKey(record,'Escrow Open')); if (dot) meta.append(dot);
    card.append(main,open,badges,meta); cards.append(card);
  }); surface.append(cards);
  pagination.append(el('span','',`${offset + 1}–${Math.min(offset + state.pageSize, sorted.length)} of ${sorted.length} parcels`));
  const buttons = el('div','page-buttons');
  const go = page => { state.page=page; renderApp(); reportNode('recordsView').scrollIntoView({block:'start'}); };
  const prev = button('',()=>go(state.page-1),'','caret-left'); prev.setAttribute('aria-label','Previous page'); prev.disabled=state.page===1; buttons.append(prev);
  const numbers = [...new Set([1, state.page-1, state.page, state.page+1, pages])].filter(page=>page>=1 && page<=pages).sort((a,b)=>a-b);
  numbers.forEach((page,index) => {
    if (index && page > numbers[index-1]+1) buttons.append(el('span','','…'));
    const node = button(String(page),()=>go(page),''); node.setAttribute('aria-label','Page '+page); if(page===state.page)node.setAttribute('aria-current','page'); buttons.append(node);
  });
  const next = button('',()=>go(state.page+1),'','caret-right'); next.setAttribute('aria-label','Next page'); next.disabled=state.page===pages; buttons.append(next); pagination.append(buttons);
}

function renderSummary(records) {
  const target = reportNode('summaryView'); target.replaceChildren();
  if (!records.length) { target.append(el('p','message-banner','No records to summarize. Adjust your filters or load records.')); return; }
  const cities = new Map();
  records.forEach(record => { const city = toTitleCase(getRecordValue(record,'City') || 'Unknown'); if(!cities.has(city))cities.set(city,[]); cities.get(city).push(record); });
  const cards = el('div','summary-cities');
  for(const [city,rows] of [...cities].sort(([a],[b])=>a.localeCompare(b))) {
    const summary=calculateCitySummary(city,rows), card=el('article','city-summary');
    card.append(el('h2','',city),el('p','summary-total',`${rows.length} parcels · ${rows.reduce((n,r)=>n+numberValue(getRecordValue(r,'Units')),0)} units`));
    Object.entries(summary.byStatus).forEach(([key,data])=>{
      if(key==='unknown'&&!data.count)return;
      const line=el('div','summary-line');line.append(el('span','',statusLabel(key)),el('strong','',data.count));card.append(line);
    });
    card.append(el('p','summary-bottom',`FMV ${summary.totals.saleType.FMV} · HRE ${summary.totals.saleType.HRE} · ASP ${summary.totals.saleType.ASP}`));cards.append(card);
  }target.append(cards);
}
function renderSaveBar() {
  const count=state.pendingChanges.size,bar=reportNode('saveBar');bar.hidden=!count;
  if(!count)return;
  setText('saveTitle',state.saving?'Saving changes…':`${count} unsaved change${count===1?'':'s'}`);
  const first=[...state.pendingChanges.values()][0],record=state.records.find(record=>recordId(record)===first.recordId);
  setText('saveDetail',count===1?`${record?displayValue(record,'Parcel Number'):first.recordId} · ${prettyField(first.field)} updated`:`Changes across ${new Set([...state.pendingChanges.values()].map(change=>change.recordId)).size} parcels`);
  setText('saveError',state.saveError || (state.demo?'Preview only. Nothing is sent to FileMaker.':'Changes are confirmed after FileMaker saves them.'));
  reportNode('saveError').style.color=state.saveError?'var(--error)':'var(--muted)';
  const save=reportNode('saveBtn');save.disabled=state.saving||state.saveUncertain||[...state.pendingChanges.values()].some(change=>change.conflict);
  save.textContent=state.saving?'Saving…':state.demo?'Save sample changes':'Save to FileMaker';
  reportNode('discardBtn').disabled=state.saving||state.saveUncertain;
}

function renderFilters() {
  state.filterDraft=JSON.parse(JSON.stringify(state.filters));
  const f=state.filterDraft,target=reportNode('filterControls');target.replaceChildren();
  const unique=field=>[...new Set(state.records.map(record=>String(getRecordValue(record,field)||'').trim().toLowerCase()).filter(Boolean))].sort();
  function group(title,key,values,chips=false) {
    const fieldset=el('fieldset','filter-group');fieldset.append(el('legend','',title));
    const options=el('div',chips?'chips':'options');
    if(!values.length)options.append(el('p','help','Available after records load'));
    values.forEach(value=>{
      const label=el('label'),input=document.createElement('input');input.type='checkbox';input.checked=f[key].includes(value);
      input.addEventListener('change',()=>{ f[key]=input.checked?[...f[key],value]:f[key].filter(item=>item!==value); });
      const text=key==='eligibility'?value.toUpperCase():key==='recordStatus'?statusLabel(value):toTitleCase(value);
      label.append(input,el('span','',text));options.append(label);
    });
    if(key==='city'){
      const disclosure=el('details','city-picker'),summary=el('summary','',f.city.length?`${f.city.length} cities selected`:'All cities');
      disclosure.dataset.uiDropdown='';summary.classList.add('ui-dropdown-trigger');
      disclosure.append(summary,options);fieldset.append(disclosure);
      options.addEventListener('change',()=>{summary.textContent=f.city.length?`${f.city.length} cities selected`:'All cities';});
    }else fieldset.append(options);
    target.append(fieldset);
  }
  group('City','city',unique('City'));
  group('Eligibility','eligibility',unique('Eligibility'),true);
  group('Escrow status','recordStatus',unique('Record Status'));
  group('Repair','repair',[...new Set(state.records.map(calculateRepairStatus).filter(Boolean).map(value=>value.toLowerCase()))].sort());
  group('Multiple buyers','multipleBuyers',['yes','no'],true);
  const dates=el('fieldset','filter-group');dates.append(el('legend','','Date range'));
  const grid=el('div','date-grid');
  [['From','startDate'],['To','endDate']].forEach(([labelText,key])=>{
    const label=el('label','',labelText),input=document.createElement('input');input.type='date';input.value=f.dateBoundary[key];input.id=key==='startDate'?'filterStartDate':'filterEndDate';input.addEventListener('input',()=>{f.dateBoundary[key]=input.value;});label.append(input);grid.append(label);
  });dates.append(grid);
  const details=el('details','filter-date-fields');details.append(el('summary','','Date fields to check'));
  state.allFields.filter(field=>isDateField(field.key)).forEach(field=>{
    const label=el('label'),input=document.createElement('input');input.type='checkbox';input.checked=f.dateBoundary.selectedFields.includes(field.key);
    input.addEventListener('change',()=>{f.dateBoundary.selectedFields=input.checked?[...f.dateBoundary.selectedFields,field.key]:f.dateBoundary.selectedFields.filter(key=>key!==field.key);});label.append(input,el('span','',field.label));details.append(label);
  });dates.append(details,el('p','help','Include a parcel when any chosen date is in range. Leave fields unchecked to check all dates.'));
  const error=el('p','inline-error');error.id='filterError';dates.append(error);target.append(dates);
  updateFilterDraftStatus();
}
function updateFilterDraftStatus() {
  const pending=JSON.stringify(state.filters)!==JSON.stringify(state.filterDraft);
  setText('filterDraftStatus',pending?'Changes ready to apply':'Filters are up to date');
  reportNode('filterDraftStatus').classList.toggle('pending',pending);
}
function applyFilters() {
  const bounds=state.filterDraft.dateBoundary;
  if(bounds.startDate&&bounds.endDate&&bounds.startDate>bounds.endDate){setText('filterError','The end date must be on or after the start date.');return;}
  state.filters=JSON.parse(JSON.stringify(state.filterDraft));state.page=1;setFiltersOpen(false);renderApp();
  updateFilterDraftStatus();
}
function setFiltersOpen(open) {
  const panel=reportNode('filterPanel');
  if(open)renderFilters();
  if (inlineReport) {
    if (open) panel.showModal(); else if (panel.open) panel.close();
    reportNode('filtersBtn').setAttribute('aria-expanded',String(open));
    return;
  }
  panel.classList.toggle('open',open);document.body.classList.toggle('filters-open',open);
  reportNode('filterBackdrop').hidden=!open;
  reportNode('filtersBtn').setAttribute('aria-expanded',String(open));
  reportNode('main').inert = open;
  const header = document.querySelector('.app-header');
  if (header) header.inert = open;
  if (open) {
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-modal','true');
    reportNode('filterClose').focus();
  } else {
    panel.removeAttribute('role');
    panel.removeAttribute('aria-modal');
    if (reportNode('filtersBtn').getClientRects().length) reportNode('filtersBtn').focus();
  }
}

let dialogOpener;
function openDialog(title,subtitle='') {
  const dialog=reportNode('appDialog');dialogOpener=document.activeElement;
  setText(inlineReport?'reportDialogTitle':'dialogTitle',title);setText(inlineReport?'reportDialogSubtitle':'dialogSubtitle',subtitle);
  const body=reportNode(inlineReport?'reportDialogBody':'dialogBody');body.replaceChildren();
  if(!dialog.open)dialog.showModal();return body;
}
function closeDialog(){reportNode('appDialog').close();}
function optionSelect(id,labelText,options,value) {
  const field=el('div','dialog-field'),label=el('label','',labelText);label.htmlFor=id;
  const select=document.createElement('select');select.id=id;
  options.forEach(([key,label])=>{const option=el('option','',label);option.value=key;select.append(option);});select.value=value;
  field.append(label,select);return {field,select};
}
function openColumns(searchMode=false) {
  const body=openDialog(searchMode?'Search fields':'Visible columns',searchMode?'Leave all fields unchecked to search every field.':'Choose the columns included in the table and data export.');
  const query=document.createElement('input');query.type='search';query.placeholder='Find a field';query.setAttribute('aria-label','Find a field');query.style.width='100%';
  const options=el('div','dialog-options'),selected=new Set(searchMode?state.searchFields:state.visibleFields);
  const render=()=>{options.replaceChildren();state.allFields.filter(field=>field.label.toLowerCase().includes(query.value.toLowerCase())).forEach(field=>{
    const label=el('label'),input=document.createElement('input');input.type='checkbox';input.checked=selected.has(field.key);input.addEventListener('change',()=>input.checked?selected.add(field.key):selected.delete(field.key));label.append(input,el('span','',field.label));options.append(label);
  });};query.addEventListener('input',render);render();
  const error=el('p','inline-error'),actions=el('div','dialog-actions');
  actions.append(button('Reset',()=>{selected.clear();if(!searchMode)defaultFields(state.allFields).forEach(key=>selected.add(key));render();}),button('Apply',()=>{
    if(!searchMode&&!selected.size){error.textContent='Choose at least one column.';return;}
    if(searchMode)state.searchFields=[...selected];else state.visibleFields=[...selected];
    state.page=1;closeDialog();renderApp();
  },'button primary'));body.append(query,options,error,actions);
}
function openRecord(index) {
  const record=state.records[index];if(!record)return;
  const body=openDialog(displayValue(record,'Address'),`Parcel ${displayValue(record,'Parcel Number')} · ${displayValue(record,'City')}`);
  if (inlineReport && recordId(record)) {
    const link=el('a','ui-button','Open property');
    link.href='#parcel/'+encodeURIComponent(recordId(record))+'/overview';
    body.append(link);
  }
  const grid=el('dl','details-grid');state.allFields.filter(field=>!['primarykey','id'].includes(normalizeField(field.key))).forEach(field=>{
    const pair=el('div');pair.append(el('dt','',field.label),el('dd','',displayValue(record,field.key)));grid.append(pair);
  });body.append(grid);
  const fields=state.allFields.filter(field=>editableField(record,field.key));
  if(!fields.length||(!state.demo&&!state.capabilities.saveScript)){
    if(state.capabilities.singleRecordSaves&&state.pendingChanges.size){body.append(el('p','detail-note','Save or discard the current parcel changes before editing another parcel.'));return;}
    body.append(el('p','detail-note','This connection is read-only. FileMaker must enable an approved save script and editable fields before changes can be made.'));return;
  }
  const editor=el('form','field-editor');editor.append(el('h3','','Edit a field'));
  const choice=optionSelect('editField','Field',fields.map(field=>[field.key,field.label]),fields[0].key);
  const inputWrap=el('div','dialog-field'),error=el('p','inline-error');let input;
  function renderInput(){
    inputWrap.replaceChildren();const field=choice.select.value;const label=el('label','','New value');label.htmlFor='editValue';
    input=document.createElement(normalizeField(field)==='notes'?'textarea':'input');input.id='editValue';
    if(input.tagName==='INPUT')input.type=isDateField(field)?'date':isCurrencyField(field)||normalizeField(field)==='units'?'number':'text';
    let value=record[field]??'';
    if(isDateField(field)&&value){const date=parseDateAsLocal(value);value=date?`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`:'';}
    input.value=value;if(input.type==='number')input.step=normalizeField(field)==='units'?'1':'0.01';
    input.disabled=state.saving;inputWrap.append(label,input);error.textContent='';
  }
  choice.select.addEventListener('change',renderInput);renderInput();
  const actions=el('div','dialog-actions');const add=button('Apply to draft',null,'button primary');add.type='submit';add.disabled=state.saving;actions.append(button('Cancel',closeDialog),add);
  editor.addEventListener('submit',event=>{
    event.preventDefault();const field=choice.select.value;
    if(!input.reportValidity())return;
    if(isDateField(field)&&input.value&&!parseDateAsLocal(input.value)){error.textContent='Enter a valid date.';return;}
    try{stageChange(record,field,input.value);closeDialog();}catch(err){error.textContent=err.message;}
  });
  editor.append(choice.field,inputWrap,el('p','help','Apply creates a draft. Use the save bar to confirm changes.'),error,actions);body.append(editor);
}
function openExport() {if(state.capabilities.canExport===false){showNotice('Export is unavailable under your current role.');return;}
  if(state.loading||state.error||!state.loaded){showNotice('Refresh successfully before exporting a complete report.');return;}
  const body=openDialog('Export report','Exports include all filtered records, across every page.');
  const report=optionSelect('reportType','Report', [['data','Filtered data · visible columns'],['citySummary','City summary'],['fullReport','Full report · all fields']],state.view==='summary'?'citySummary':'data');
  const format=optionSelect('reportFormat','File format',[['xlsx','Excel workbook (.xlsx)'],['csv','CSV (.csv)']],'xlsx');
  body.append(report.field,format.field,el('p','help','PDF export is not available. Excel preserves the styled reports and separate buyer rows.'));
  const error=el('p','inline-error'),actions=el('div','dialog-actions');
  const exportButton=button('Export',async()=>{
    if(state.loading||state.error||!state.loaded){error.textContent='Refresh successfully before exporting.';return;}
    if(state.pendingChanges.size){error.textContent='Save or discard changes before exporting.';return;}
    exportButton.disabled=true;exportButton.textContent='Preparing…';
    try{await generateReport(report.select.value,format.select.value);closeDialog();}
    catch(err){error.textContent='Export failed: '+err.message;exportButton.disabled=false;exportButton.textContent='Try again';}
  },'button primary');actions.append(button('Cancel',closeDialog),exportButton);body.append(error,actions);
}

let searchTimer;
function init() {
  reportNode('filterControls').addEventListener('change',updateFilterDraftStatus);
  reportNode('filterControls').addEventListener('input',updateFilterDraftStatus);
  reportRoot.querySelectorAll('[data-icon]').forEach(node=>node.replaceChildren(icon(node.dataset.icon)));
  if (inlineReport) {
    reportNode('filterPanel').addEventListener('close',()=>reportNode('filtersBtn')?.setAttribute('aria-expanded','false'));
  } else if (workspaceReport) {
    configureWorkspaceReport();
  } else {
    let saved='system';try{saved=localStorage.getItem('roberti-theme')||'system';}catch(_){}setTheme(saved);
    document.querySelectorAll('input[name="theme"]').forEach(input=>input.addEventListener('change',()=>setTheme(input.value)));
    reportNode('mobileTheme').addEventListener('change',event=>setTheme(event.target.value));
    systemTheme.addEventListener('change',()=>{if(themeChoice==='system')setTheme('system');});
  }
  
  reportNode('q').addEventListener('input',event=>{const value=event.target.value;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{state.searchText=value.trim();state.page=1;renderApp();},140);});
  reportNode('sort').addEventListener('change',event=>{state.sortBy=event.target.value;state.page=1;renderApp();});
  for(const [id,view] of [['recordsTab','records'],['summaryTab','summary']])reportNode(id).addEventListener('click',()=>{state.view=view;renderApp();});
  reportRoot.querySelector('.view-tabs').addEventListener('keydown',event=>{
    if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const view=event.key==='Home'?'records':event.key==='End'?'summary':state.view==='records'?'summary':'records';state.view=view;renderApp();reportNode(view==='records'?'recordsTab':'summaryTab').focus();}
  });
  reportNode('filtersBtn').addEventListener('click',()=>setFiltersOpen(true));
  reportNode('filterClose').addEventListener('click',()=>setFiltersOpen(false));
  reportNode('filterBackdrop')?.addEventListener('click',()=>setFiltersOpen(false));
  reportNode('applyBtn').addEventListener('click',applyFilters);
  reportNode('resetBtn').addEventListener('click',()=>{resetFilters();reportNode('filterControls').scrollTop=0;});
  reportNode('columnsBtn').addEventListener('click',()=>openColumns(false));
  reportNode('searchFieldsBtn').addEventListener('click',()=>openColumns(true));
  reportNode('refreshBtn').addEventListener('click',requestRecords);
  reportNode('exportBtn').addEventListener('click',reportAPI.openExport || openExport);
  reportNode('mobileExportBtn')?.addEventListener('click',reportAPI.openExport || openExport);
  reportNode('saveBtn').addEventListener('click',savePendingChanges);
  reportNode('discardBtn').addEventListener('click',discardChanges);
  reportNode('dialogClose').addEventListener('click',closeDialog);
  const dialog=reportNode('appDialog');
  dialog.addEventListener('close',()=>{
    let target=dialogOpener;
    if(!target||!target.isConnected){
      const label=dialogOpener&&dialogOpener.getAttribute('aria-label');
      target=label?[...document.querySelectorAll('button[aria-label]')].find(node=>node.getAttribute('aria-label')===label&&node.getClientRects().length):null;
    }
    // Avoid focusing search on close: that would reopen the iPhone keyboard.
    (target||(inlineReport ? reportNode('q') : reportNode('main')))?.focus({preventScroll:true});
  });
  dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeDialog();}});
  if (!inlineReport) document.addEventListener('keydown',event=>{
    const panel=reportNode('filterPanel');if(!panel.classList.contains('open'))return;
    if(event.key==='Escape'){event.preventDefault();setFiltersOpen(false);}
    if(event.key==='Tab'){
      const focusable=[...panel.querySelectorAll('button,input,select,summary')].filter(node=>!node.disabled&&node.getClientRects().length);
      const first=focusable[0],last=focusable[focusable.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  });
  if (!inlineReport) matchMedia('(min-width:1200px)').addEventListener('change',event=>{if(event.matches && !workspaceReport && document.body.classList.contains('filters-open'))setFiltersOpen(false);});
  if (!inlineReport) window.addEventListener('beforeunload',event=>{if(state.pendingChanges.size){event.preventDefault();event.returnValue='';}});
  renderFilters();renderApp();
  if(hasFileMaker())requestRecords();
  else if(new URLSearchParams(location.search).get('demo')==='1')loadDemoData();
}
if (!inlineReport) document.addEventListener('DOMContentLoaded',init);

/* The original report renderer, connected through the same browser session. */
// ExcelJS's bundled runtime can assign this global without its eval fallback.
var regeneratorRuntime = window.regeneratorRuntime || {};
const reportBridgeHost = typeof reportContext === "undefined" ? window : reportContext.runtime;
if (!reportBridgeHost.RobertiReportBridge) reportBridgeHost.RobertiReportBridge = (() => {
  let loading = false, connected = false, csrf='', writer, authorization=null, loadJob=null, snapshotSession=null;
  async function api(path,options={}) {
    const response = await fetch('/api/' + path, {...options,credentials:'same-origin', cache:'no-store',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:options.body?JSON.stringify(options.body):undefined});
    const result = await response.json();if(result.authorization){authorization=result.authorization;if(reportBridgeHost.applyRobertiReportAuthorization)reportBridgeHost.applyRobertiReportAuthorization(authorization);}
    if (!response.ok) {
      if(response.status===401){connected=false;throw new Error('Sign in to the workspace, then reopen Reports.');}
      const error=new Error(result.error || 'FileMaker could not complete the report request.');error.status=response.status;throw error;
    }
    return result;
  }
  async function collection(entity,job) {
    const collections = typeof reportContext !== "undefined" ? window.RobertiNextCollections : parent!==window && parent.RobertiNextCollections;
    if(job.initial&&collections){
      const snapshot=await collections.snapshot(entity,job.account,job.csrf);
      if(loadJob!==job)throw new Error('Report load was cancelled.');
      if(snapshot){
        job.progress[entity]=`${entity==='parcels'?'Parcels':'Tenants / buyers'}: ${snapshot.records.length.toLocaleString()} of ${snapshot.total.toLocaleString()}`;
        state.loadProgress=Object.values(job.progress).join(' · ');
        return {...snapshot,authorization};
      }
    }
    const records = [], ids = new Set(); let offset = 1, total, first;
    do {
      const page = await api(`records/${entity}?page=1&offset=${offset}&limit=500`,{signal:job.controller.signal});
      if(loadJob!==job)throw new Error('Report load was cancelled.');
      first ||= page;
      if (!Array.isArray(page.records) || !Number.isInteger(page.total) || page.total<0 || page.total>100000 || page.offset !== offset || page.records.length > 500 || (total !== undefined && total !== page.total)) throw new Error('The record set changed while loading. Refresh the report.');
      total = page.total;
      for (const row of page.records) {
        if (ids.has(String(row.recordId))) throw new Error('FileMaker returned a duplicate record. Refresh the report.');
        ids.add(String(row.recordId)); records.push(row);
      }
      if ((!page.records.length && records.length < total) || records.length > total) throw new Error('FileMaker returned an incomplete report. Refresh before exporting.');
      offset += page.records.length;
      job.progress[entity]=`${entity==='parcels'?'Parcels':'Tenants / buyers'}: ${records.length.toLocaleString()} of ${total.toLocaleString()}`;
      state.loadProgress=Object.values(job.progress).join(' · ');
      if(state.loading)reportBridgeHost.updateReportLoadProgress?.(state.loadProgress);
    } while (records.length < total);
    return {...first,records};
  }
  async function load() {
    if (loading) return;
    loading = true;
    const job={controller:new AbortController(),progress:{},initial:!writer};loadJob=job;
    try {
      const session=await api('session',{signal:job.controller.signal});
      if(loadJob!==job)return;
      csrf=session.csrf;
      job.account=session.account;
      job.csrf=session.csrf;
      connected = true;
      const [parcels, tenants] = await Promise.all([collection('parcels',job), collection('tenancy',job)]);
      if(loadJob!==job)return;
      const rows = parcels.records.map(({fieldData}) => ({...fieldData, 'Buyer Name':fieldData['Buyer Name'] || ''}));
      const buyerRows = tenants.records.map(({recordId, fieldData:f}) => [f.RID || '', f['Full Name'] || '', f['housing entity name'] || '', String(f.buyer ?? ''), recordId].join('\u001d')).join('\u001e');
      writer=reportBridgeHost.createWorkspaceReportWriter(parcels,(row,fields)=>api('records/parcels/'+row.recordId,{method:'PATCH',body:{modId:row.modId,fieldData:fields}}));
      reportBridgeHost.receiveFileMakerData({rows, buyerRows, buyerRecordSep:'\u001e', buyerFieldSep:'\u001d', buyerPolicy:'closed-single-entity',capabilities:writer.capabilities});
      snapshotSession = {account:job.account, csrf:job.csrf};
    } catch (error) {
      if(loadJob!==job)return;
      job.controller.abort();
      clearTimeout(loadTimer); state.loading = false; state.error = error.message; renderApp();
    } finally { if(loadJob===job){loadJob=null;loading=false;} }
  }
  function cancelLoad(){const job=loadJob;loadJob=null;loading=false;job?.controller.abort();}
  async function deliver({bytes, mime, filename}, {signal, validate}) {
    const owner = snapshotSession;
    if (!owner) throw new Error('Refresh Reports before downloading.');
    const timeout = AbortSignal.timeout(15000);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const session = await api('session', {signal:requestSignal});
    if (owner !== snapshotSession || session.account !== owner.account || session.csrf !== owner.csrf) {
      throw new Error('The report session changed. Refresh Reports before downloading.');
    }
    if (session.authorization?.verified !== true || session.authorization.capabilities?.['reports.export'] !== true) {
      throw new Error('Your current role does not permit export.');
    }
    requestSignal.throwIfAborted();
    validate();
    const url = URL.createObjectURL(new Blob([bytes], {type:mime}));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function perform(name, parameter) {
    if (name === 'WEB - WebViewer - Send Page') { load(); return true; }
    if(writer&&name===writer.script){writer.submit(parameter).then(reportBridgeHost.receiveFileMakerSaveResult);return true;}
    return false;
  }
  return {perform,deliver,cancelLoad,loadTimeoutMs:180000,get connected(){return connected;}};
})();

// Poll only after a successful, idle load. Errors require an explicit retry;
// automatic refresh must never hide a failure or overlap an active request.
if (typeof reportContext === "undefined") setInterval(()=>{if(!document.hidden&&typeof state!=='undefined'&&state.loaded&&!state.loading&&!state.error&&!state.saving&&!state.pendingChanges?.size&&Date.now()-Number(state.lastRefresh)>=30000&&!document.querySelector('dialog[open]'))requestRecords();},30000);

/* Secondary-only professional exports. Existing report loading/writes stay unchanged. */
reportAPI.RobertiProfessionalReports=(()=>{
 'use strict';const K=CivicReportKit,M=RobertiReportModel,W=RobertiWorkbooks;
 const vbaDigest='55e36707b09a2d40ee0d2a7142d1b0f2abd3e33a10cdd58cc714eef5744ac7d1';
 const labels={management:'Management briefing',data:'Staff detail · visible columns',citySummary:'City and status analysis',fullReport:'Full analysis · all accessible fields'};
 const managementFields=['Parcel Number','Address','City','Property Type','Record Status','Eligibility','Appraised Value','Calculated Value','valueinUse','Escrow open','Escrow close','Repair start','Repair end','Offer Made Date','Sale Date','CTC Scheduled','CTC Approved'];
 let inFlight=false;
 function assertReady(){if (inlineReport && !reportContext.current()) throw new Error('Reopen Reports to export the current session.');if(reportAPI.RobertiWorkspaceReportHost?.hasPendingWorkspaceChanges?.())throw new Error('Save or discard your property edits before exporting.');if(state.capabilities.canExport!==true)throw new Error('Your current role does not permit export.');if(!state.loaded||state.loading||state.error||state.saving||state.pendingChanges.size)throw new Error('Finish a successful refresh and save or discard drafts before exporting.');}
 function day(date){const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-');}
 async function digest(value){if(!crypto.subtle&&typeof window.sha256==='function')return window.sha256(value);return [...new Uint8Array(await crypto.subtle.digest('SHA-256',value))].map(x=>x.toString(16).padStart(2,'0')).join('');}
 function selectedScope(scope){const all=getSortedRecords(getFilteredRecords()).map(x=>x.record);if(scope!=='selected')return all;const rows=all.filter(row=>state.selectedRecords.has(recordId(row)));if(!rows.length)throw new Error('Select properties within the current filters before using this scope.');return rows;}
 function columns(type,records){const wanted=type==='data'?state.fields:type==='fullReport'?state.allFields:managementFields.map(key=>({key,label:key==='valueinUse'?'Value in use':key}));if(!wanted.length)throw new Error('Choose at least one report column.');return W.fields(wanted.map(f=>({...f,key:records.length?(getFieldKey(records[0],f.key)||f.key):f.key})));}
 function csv(model,fields,type,meta){
  if(type==='management')return K.csv([['Metric','Value','Unit','Known records','Properties in scope','As-of date','Scope','Source refreshed at','Snapshot SHA-256'],...[
   ['Properties',model.totals.properties,'properties',model.rows.length],['Closed properties',model.totals.closed,'properties',model.rows.length],['Properties in escrow',model.totals.escrow,'properties',model.rows.length],['Properties needing review',model.totals.quality,'properties',model.rows.length],
   ['Closed share',model.rows.length?model.totals.closed/model.rows.length:null,'ratio',model.rows.length],
   ...M.moneyFields.map(([key,label])=>[label,model.totals[key].total,'USD',model.totals[key].known])
  ].map(row=>[...row,model.rows.length,model.asOf,meta.scope,meta.refreshedAt,meta.digest])]);
  if(type==='citySummary')return K.csv([['City','Recorded status','Properties','FMV','HRE','ASP','Unclassified','ASP pending','ASP in construction','ASP complete','ASP needs review','Appraised value USD','Appraised coverage','Calculated value USD','Calculated coverage','Value in use USD','Value-in-use coverage','Residential (SFR/MFR)','Nonresidential','Type unclassified','NOS','Agreement signed','CTC scheduled','CTC approved','Milestone not recorded','Milestone needs review'],...model.groups.map(g=>[g.city,g.status,g.count,...['FMV','HRE','ASP','Unclassified'].map(e=>g.rows.filter(r=>r.eligibility===e).length),...['Pending','In construction','Complete','Needs review'].map(v=>g.rows.filter(r=>r.eligibility==='ASP'&&r.repair===v).length),g.appraised.total,g.appraised.known,g.calculated.total,g.calculated.known,g.viu.total,g.viu.known,...['Residential (SFR/MFR)','Nonresidential','Unclassified'].map(v=>g.rows.filter(r=>r.propertyType===v).length),...['NOS','Sales Agreement Signed','Scheduled for Future CTC','Approved by CTC','Not recorded','Needs review'].map(v=>g.rows.filter(r=>r.milestone===v).length)])]);
  return K.csv([fields.map(f=>f.label),...model.rows.map(r=>fields.map(f=>M.typed(M.read(r.source,f.key),f.type)))]);
 }
 function checkCancelled(signal){if(signal?.aborted){const error=new Error('Report preparation was canceled.');error.name='AbortError';throw error;}}
 async function build(type,format,{scope='filtered',signal}={}){
  checkCancelled(signal);
  assertReady();if(!labels[type]||!['csv','xlsx','xlsm'].includes(format))throw new Error('Choose a supported report and format.');
  const identity={records:state.records,refreshed:state.lastRefresh},records=JSON.parse(JSON.stringify(selectedScope(scope))),now=new Date(),asOf=day(now),fields=columns(type,records);
  const sample=state.demo||window.ROBERTI_NEXT_FIXTURE===true||window.parent?.ROBERTI_NEXT_FIXTURE===true;
  const model=M.build(records,{asOf}),meta={application:'Caltrans | Roberti',title:labels[type]+(sample?' · SAMPLE DATA':''),sample,scope:(scope==='selected'?'Selected properties within current filters':'All filtered properties')+' · '+model.rows.length+' properties',source:sample?'Explicit fictional sample data':'FileMaker snapshot',generatedAt:now.toISOString(),asOf,refreshedAt:state.lastRefresh?new Date(state.lastRefresh).toISOString():'Not supplied',filters:JSON.stringify({search:state.searchText,filters:state.filters})};
  meta.refreshedLabel=state.lastRefresh?new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',dateStyle:'medium',timeStyle:'short'}).format(new Date(state.lastRefresh))+' PT':'Not supplied';
  meta.workspaceUrl='https://husainaj20.github.io/row-suite-demo/examples/roberti/';
  meta.digest=await digest(new TextEncoder().encode(JSON.stringify({definition:model.version,asOf,records:records.map(r=>Object.fromEntries(Object.keys(r).sort().map(k=>[k,r[k]]))).sort((a,b)=>String(M.read(a,'PrimaryKey','id')).localeCompare(String(M.read(b,'PrimaryKey','id'))))})));
  checkCancelled(signal);
  let bytes;
  if(format==='csv')bytes=new TextEncoder().encode(csv(model,fields,type,meta));
  else{
   const result=W.build(model,fields,meta,window.ExcelJS,{includeBuyers:['data','fullReport'].includes(type)&&fields.some(f=>normalizeField(f.key)==='buyername'),macro:format==='xlsm'});
   bytes=new Uint8Array(await result.book.xlsx.writeBuffer());
   if(format==='xlsm'){
    const response=await fetch('/reports/legacy-vba.bin',{credentials:'same-origin',cache:'no-store',signal});if(!response.ok)throw new Error('The reviewed macro compatibility asset could not be loaded.');const vba=new Uint8Array(await response.arrayBuffer());
    if(vba.length!==45056||await digest(vba)!==vbaDigest)throw new Error('The macro compatibility asset does not match its reviewed version.');
    bytes=K.preserveVba(bytes,{vba,fflate:window.fflate,dataSheetId:result.dataSheetId,configSheetId:result.configSheetId});
   }
  }
  checkCancelled(signal);assertReady();if(bytes.length>20*1024*1024)throw new Error('The report exceeds 20 MB. Narrow its scope before exporting.');if(state.records!==identity.records||state.lastRefresh!==identity.refreshed)throw new Error('The source snapshot changed while preparing the report. Export again from the current snapshot.');
  return {bytes,model,meta,filename:'Roberti_'+(sample?'SAMPLE_':'')+type+'_'+asOf+'_'+meta.digest.slice(0,8)+'.'+format,mime:{csv:'text/csv;charset=utf-8',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',xlsm:'application/vnd.ms-excel.sheet.macroEnabled.12'}[format]};
 }
 async function generate(type,format,options){
  if(inFlight)throw new Error('A report is already being prepared.');inFlight=true;
  const records=state.records,refreshed=state.lastRefresh;
  const validate=()=>{
   checkCancelled(options?.signal);assertReady();
   if(state.records!==records||state.lastRefresh!==refreshed)throw new Error('The source snapshot changed while preparing the report. Export again from the current snapshot.');
  };
  try{const result=await build(type,format,options);validate();
   if(reportAPI.RobertiReportBridge?.deliver){await reportAPI.RobertiReportBridge.deliver(result,{signal:options?.signal,validate});}
   else if(reportAPI.RobertiReportBridge||window.FileMaker){const payload={action:'export',filename:result.filename,mimeType:result.mime,contentBase64:arrayBufferToBase64(result.bytes)};if(!callFileMakerScript('WEB - Export File',JSON.stringify(payload)))throw new Error('The current session could not confirm export permission or delivery.');}
   else{const url=URL.createObjectURL(new Blob([result.bytes],{type:result.mime})),a=document.createElement('a');a.href=url;a.download=result.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
   showNotice('Report download prepared. This file is a snapshot of the stated scope.');return result;
  }finally{inFlight=false;}
 }
 function open(){
  try{assertReady();}catch(error){showNotice(error.message);return;}
  const filtered=getFilteredRecords().length,selected=getFilteredRecords().filter(x=>state.selectedRecords.has(recordId(x.record))).length;
  const body=openDialog('Prepare a professional report','Management summaries, staff detail and traceable calculations from the complete report snapshot.');
  const controller=new AbortController(),dialog=reportNode('appDialog'),closeButton=reportNode('dialogClose'),abort=()=>controller.abort(),previousStyle=dialog.getAttribute('style');
  dialog.classList.add('professional-report-dialog');
  const fit=()=>{let start=0,end=innerHeight;try{if(frameElement){const r=frameElement.getBoundingClientRect();start=Math.max(0,-r.top);end=Math.min(innerHeight,parent.innerHeight-r.top);}}catch{}dialog.style.inset=(start+16)+'px 0 auto';dialog.style.margin='0 auto';dialog.style.maxHeight=Math.max(260,end-start-32)+'px';};
  fit();window.addEventListener('resize',fit);if(parent!==window){parent.addEventListener('resize',fit);parent.addEventListener('scroll',fit);}
  dialog.addEventListener('cancel',abort);closeButton.addEventListener('click',abort);dialog.addEventListener('close',()=>{abort();dialog.removeEventListener('cancel',abort);closeButton.removeEventListener('click',abort);dialog.classList.remove('professional-report-dialog');if(previousStyle==null)dialog.removeAttribute('style');else dialog.setAttribute('style',previousStyle);window.removeEventListener('resize',fit);if(parent!==window){parent.removeEventListener('resize',fit);parent.removeEventListener('scroll',fit);}},{once:true});
  const report=optionSelect('reportType','Report',[['management','Management briefing · summary and evidence'],['data','Staff detail · visible columns'],['citySummary','City and status analysis'],['fullReport','Full analysis · all accessible fields']],'management');
  const scope=optionSelect('reportScope','Scope',[['filtered','All filtered properties ('+filtered+')'],['selected','Selected within filters ('+selected+')']],'filtered');
  const format=optionSelect('reportFormat','File format',[['xlsx','Excel workbook (.xlsx) · recommended'],['csv','CSV (.csv) · clean data'],['xlsm','Macro-enabled compatibility (.xlsm)']],'xlsx');
  const description=el('div','report-delivery-help'),refresh=()=>{description.replaceChildren(el('strong','',report.select.value==='management'?'Prepared for management review':'Prepared for staff analysis'),el('p','help',format.select.value==='csv'?'CSV contains a single clean table with raw numbers and ISO dates. Spreadsheet formatting and formulas are supplied in Excel formats.':'Excel includes a management summary, property detail, reporting basis, city/status analysis, data quality and report information.'),el('p','help',format.select.value==='xlsm'?'Existing legacy VBA is preserved for compatibility. Automatic legacy routines are off; calculations do not need macros. Desktop Excel macro execution still needs qualification.':'Valuation methods remain separate. Blank values are distinct from zero; buyer rows do not multiply property totals.'));};
  report.select.addEventListener('change',refresh);format.select.addEventListener('change',refresh);refresh();
  const error=el('p','inline-error'),actions=el('div','dialog-actions'),submit=button('Download report',async()=>{submit.disabled=true;report.select.disabled=true;scope.select.disabled=true;format.select.disabled=true;submit.textContent='Preparing report…';try{await generate(report.select.value,format.select.value,{scope:scope.select.value,signal:controller.signal});closeDialog();}catch(e){if(e.name==='AbortError'||!error.closest('dialog[open]'))return;error.textContent=e.message;submit.disabled=false;report.select.disabled=false;scope.select.disabled=false;format.select.disabled=false;submit.textContent='Try again';}},'button primary');
  const fields=el('div','professional-report-fields');fields.append(report.field,scope.field,format.field,description);actions.append(button('Cancel',()=>{controller.abort();closeDialog();}),submit);body.append(fields,error,actions);
 }
 reportAPI.generateReport=generate;reportAPI.openExport=open;
 return {build,generate,csv,open,labels};
})();
/* Called inside the per-route report runtime after its shared scripts load. */
function startPropertyReport() {
  reportContext.canLeave = () => !state.saving && !state.pendingChanges.size;
  const poll = setInterval(() => {
    if (!document.hidden && reportContext.current() && state.loaded && !state.error && !state.loading &&
        !state.saving && !state.pendingChanges.size && !reportRoot.querySelector('dialog[open]') &&
        Date.now() - Number(state.lastRefresh) >= 30000 && !reportContext.native) requestRecords();
  }, 30000);
  reportContext.dispose = () => {
    clearInterval(poll); clearTimeout(loadTimer); clearTimeout(saveTimer); clearTimeout(searchTimer);
    reportAPI.RobertiReportBridge?.cancelLoad?.();
    reportRoot.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
  };
  init();
}

startPropertyReport();
}