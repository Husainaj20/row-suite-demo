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
