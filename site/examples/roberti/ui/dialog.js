(function(UI){
 'use strict';
 UI.DialogFrame=({title,description='',body='',closeAction='close-dialog'})=>`<div class="ui-dialog-head dialog-head"><div><h2 id="dialogTitle">${UI.escape(title)}</h2>${description?`<p class="ui-muted">${UI.escape(description)}</p>`:''}</div>${UI.Button({label:'Close',action:closeAction})}</div>${body}`;
 UI.DialogController=(element,{canClose=()=>true,onBlocked=()=>{}}={})=>{
  let returnTo=null;
  element.addEventListener('cancel',event=>{if(!canClose()){event.preventDefault();onBlocked();}});
  element.addEventListener('close',()=>{if(returnTo?.isConnected)returnTo.focus({preventScroll:true});});
  return {open(content){returnTo=document.activeElement;element.innerHTML=content;UI.enhance(element);if(!element.open)element.showModal();},close(){if(!canClose()){onBlocked();return false;}element.close();return true;}};
 };
 UI.bindMenus=root=>{
  root.addEventListener('keydown',event=>{if(event.key==='Escape'){const menu=event.target.closest('details.ui-menu');if(menu?.open){menu.open=false;menu.querySelector('summary').focus();event.preventDefault();}}});
  root.addEventListener('click',event=>{root.querySelectorAll('details.ui-menu[open]').forEach(menu=>{if(!menu.contains(event.target))menu.open=false;});});
 };
 UI.Toast=(element)=>{let timer;return {show(message,{duration=5000}={}){clearTimeout(timer);element.textContent=message;element.classList.add('show');timer=setTimeout(()=>element.classList.remove('show'),duration);},clear(){clearTimeout(timer);element.textContent='';element.classList.remove('show');}};};
})(globalThis.CivicUI);
