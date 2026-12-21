(function(UI){
 'use strict';
 const collator=new Intl.Collator('en-US',{numeric:true,sensitivity:'base'});
 const text=v=>String(v??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('en-US');
 function typed(value,type){
  if(value==null||String(value).trim()==='')return null;
  if(type==='number'){const s=String(value).replace(/[$,]/g,'').trim();return /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(s)&&Number.isFinite(Number(s))?Number(s):null;}
  if(type==='date'){
   const s=String(value),iso=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s),us=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
   if(!iso&&!us)return null;
   const y=Number(iso?iso[1]:us[3]),m=Number(iso?iso[2]:us[1]),d=Number(iso?iso[3]:us[2]),time=Date.UTC(y,m-1,d),date=new Date(time);
   return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d?time:null;
  }
  return String(value);
 }
 function identity(row,key){const value=typeof key==='function'?key(row):row[key||'id'];if(value==null||String(value)==='')throw Error('A stable row identity is required');return String(value);}
 function state(scope={}){return {scope:JSON.stringify(scope),query:'',filters:{},sort:'',direction:1,page:0,pageSize:50,selected:new Set(),revision:0};}
 function change(view,patch){const reset=['query','filters','pageSize'].some(k=>Object.hasOwn(patch,k)&&JSON.stringify(view[k])!==JSON.stringify(patch[k]));Object.assign(view,patch);if(reset)view.page=0;view.revision++;return view;}
 function rescope(view,scope){const key=JSON.stringify(scope);if(view.scope!==key)Object.assign(view,state(scope));return view;}
 function derive(rows,view,definition){
  const key=definition.identity||'id',ids=new Set();for(const row of rows){const id=identity(row,key);if(ids.has(id))throw Error('Duplicate row identity');ids.add(id);}
  const columns=definition.columns||[],term=text(view.query).trim();
  let matching=rows.filter(row=>(!term||(definition.search?text(definition.search(row)):columns.map(c=>text(c.value?c.value(row):row[c.key])).join(' ')).includes(term))&&Object.entries(view.filters||{}).every(([field,wanted])=>wanted==null||wanted===''||(Array.isArray(wanted)?wanted.length===0||wanted.map(String).includes(String(row[field]??'')):String(row[field]??'')===String(wanted))));
  const column=columns.find(c=>c.key===view.sort),direction=view.direction===-1?-1:1;
  if(column)matching=[...matching].sort((a,b)=>{
   const av=typed(column.value?column.value(a):a[column.key],column.type),bv=typed(column.value?column.value(b):b[column.key],column.type);
   if(av===null&&bv!==null)return 1;if(bv===null&&av!==null)return -1;
   const compared=av===null?0:typeof av==='number'?av-bv:collator.compare(av,bv);
   if(compared)return Math.sign(compared)*direction;
   const ai=identity(a,key),bi=identity(b,key);return ai<bi?-1:ai>bi?1:0;
  });
  const pageSize=[25,50,100,250].includes(Number(view.pageSize))?Number(view.pageSize):50,pages=Math.max(1,Math.ceil(matching.length/pageSize));
  view.page=Math.max(0,Math.min(Number(view.page)||0,pages-1));
  const offset=view.page*pageSize;
  return {rows:matching.slice(offset,offset+pageSize),matching,total:matching.length,offset,page:view.page,pageSize,pages,complete:definition.complete!==false,scopeLabel:definition.complete===false?'loaded records':'records'};
 }
 function select(view,id,checked){id=String(id);if(checked)view.selected.add(id);else view.selected.delete(id);}
 // Each adapter fences its account/scope and request revision before adopting data.
 function requestGate(scope){let revision=0,current=JSON.stringify(scope);return {begin(nextScope){current=JSON.stringify(nextScope);return {scope:current,revision:++revision};},current(token){return token.scope===current&&token.revision===revision;},invalidate(){revision++;}};}
 UI.ListModel={state,change,rescope,derive,select,identity,typed,requestGate,locale:'en-US',nullOrder:'last'};
})(globalThis.CivicUI);
