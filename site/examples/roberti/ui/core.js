/* Civic UI 1.4 — framework-free, data-source-independent components. */
(function(root){
 'use strict';
 const UI=root.CivicUI=root.CivicUI||{};
 UI.version='1.4.0';
 UI.escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 UI.attributes=values=>Object.entries(values||{}).filter(([,v])=>v!==false&&v!=null).map(([k,v])=>{
  if(!/^(?:[a-z][a-z0-9-]*|aria-[a-z-]+|data-[a-z0-9-]+)$/.test(k)||k.startsWith('on'))throw Error('Unsupported UI attribute');
  return v===true?k:`${k}="${UI.escape(v)}"`;
 }).join(' ');
 UI.Button=({label,action,variant='',disabled=false,attributes={},icon=''})=>`<button ${UI.attributes({...attributes,type:attributes.type||'button','data-action':action,class:['ui-button',variant&&'ui-button--'+variant,attributes.class].filter(Boolean).join(' '),disabled})}>${icon}<span>${UI.escape(label)}</span></button>`;
 UI.Badge=({label,tone='neutral'})=>`<span class="ui-badge ui-badge--${UI.escape(tone)}">${UI.escape(label||'Not recorded')}</span>`;
 UI.DataState=({kind='empty',title,description='',actions=''})=>`<div class="ui-data-state ui-data-state--${UI.escape(kind)}" role="${kind==='error'?'alert':'status'}"><strong>${UI.escape(title)}</strong>${description?`<p>${UI.escape(description)}</p>`:''}${actions}</div>`;
 UI.Notice=({message,kind='info',content=''})=>`<div class="ui-notice ui-notice--${UI.escape(kind)}" role="${kind==='error'?'alert':'status'}">${UI.escape(message)}${content}</div>`;
 UI.PageHeader=({title,description='',eyebrow='',actions=''})=>`<header class="ui-page-header"><div>${eyebrow?`<p class="ui-eyebrow">${UI.escape(eyebrow)}</p>`:''}<h1>${UI.escape(title)}</h1>${description?`<p class="ui-muted">${UI.escape(description)}</p>`:''}</div><div class="ui-actions">${actions}</div></header>`;
 UI.SaveBar=({label='Save',pending=false,disabled=false,cancelAction='close-dialog',message=''})=>`<div class="ui-save-bar"><span role="status">${UI.escape(message)}</span><div class="ui-actions">${UI.Button({label:'Cancel',action:cancelAction,disabled:pending})}${UI.Button({label:pending?'Saving…':label,variant:'primary',disabled:pending||disabled,attributes:{type:'submit'}})}</div></div>`;
 UI.Table=({headers,rows='',className='',label='Records'})=>`<div class="ui-table-wrap table-wrap ${UI.escape(className)}" tabindex="0" role="region" aria-label="${UI.escape(label)}"><table class="ui-table"><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows||`<tr><td colspan="${headers.length}">${UI.DataState({title:'No matching records',description:'Change your search or filters.'})}</td></tr>`}</tbody></table></div>`;
 UI.FactGrid=({items,className=''})=>`<dl class="ui-facts ${UI.escape(className)}">${items.map(([label,value])=>`<div><dt>${UI.escape(label)}</dt><dd>${UI.escape(value===''||value==null?'Not recorded':value)}</dd></div>`).join('')}</dl>`;
 UI.FieldDetails=({fields,open=false})=>`<details class="all-record-fields" ${open?'open':''}><summary>All fields <span>${fields.length}</span></summary><p class="ui-muted">All fields returned for this record. Use Edit for changes your account permits.</p><input type="search" data-all-fields-search aria-label="Search fields in this record" placeholder="Find a field or value" class="ui-control"><dl>${fields.map(([name,value])=>`<div data-field-filter="${UI.escape((name+' '+String(value??'')).toLocaleLowerCase('en-US'))}"><dt>${UI.escape(name)}</dt><dd>${UI.escape(value===''||value==null?'Not recorded':value)}</dd></div>`).join('')}</dl></details>`;
 UI.ConflictReview=({reason,draft={},source=null})=>`<section class="ui-conflict" role="alert"><strong>Your draft is retained</strong><p>${UI.escape(reason||'The source changed before this save could be confirmed.')}</p><details><summary>Review your unsaved changes</summary>${UI.FactGrid({items:Object.entries(draft)})}</details>${source?`<details><summary>Current source values</summary>${UI.FactGrid({items:Object.entries(source)})}</details>`:'<p>Refresh and review the source before attempting another save.</p>'}</section>`;
 UI.enhance=root=>{
  root.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]),select,textarea').forEach(el=>el.classList.add('ui-control'));
  root.querySelectorAll('input[type=checkbox],input[type=radio]').forEach(el=>el.classList.add('ui-check'));
  root.querySelectorAll('button:not(.ui-button)').forEach(el=>el.classList.add('ui-button'));
 };
})(globalThis);
