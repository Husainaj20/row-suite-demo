/* Roberti composition adapter; CivicUI itself contains no application state. */
document.body.classList.add('next-app');
document.getElementById('app').innerHTML=CivicUI.WorkspaceShell({brand:'Roberti',title:'Property Ledger',brandIcon:'<span class="address-brand" aria-hidden="true">R</span>',banner:'<span id="nextEnvironment">Live FileMaker connection · sign in to view your access</span>',account:'<details id="settings" class="settings-menu" data-ui-dropdown hidden><summary class="ui-dropdown-trigger" aria-label="Settings and account"><span id="settingsIcon"></span><span>Settings</span><span id="accountInitials"></span></summary><div class="settings-panel"><strong id="account"></strong><span id="accountRole" class="metadata"></span><a id="openAdaptiveSettings" href="#settings/parcel-browsing" hidden>Open settings</a><button data-action="view-permissions">Your access</button><a href="#admin">Administration</a><button id="refresh" hidden>Refresh records</button><label hidden>Motion <select id="motionPreset" aria-label="Motion intensity"></select></label><button id="theme" aria-label="Toggle dark appearance">Dark</button><hr><button data-action="logout">Sign out</button></div></details><span id="brandIcon" hidden></span>',footer:'<span id="workspaceDate"></span><span id="connection" role="status">Sign in required</span>'});
const NextView=(()=>{
 let toastController;
 const dialogController=CivicUI.DialogController(document.getElementById('dialog'),{canClose:()=>!app.busy,onBlocked:()=>NextView.toast('Wait for the current operation to finish. Your draft is retained.')});
 function attributes(raw){const template=document.createElement('template');template.innerHTML='<button '+raw+'></button>';return Object.fromEntries([...template.content.firstChild.attributes].map(a=>[a.name,a.value===''?true:a.value]));}
 function button(label,action,primary,extra){const cap=({'edit-parcel':'parcels.edit',assign:'assignment.manage','confirm-assign':'assignment.manage','export-csv':'reports.export'})[action],attrs=attributes(extra);const denied=cap&&!RobertiAccess.can(app.session,cap);return CivicUI.Button({label,action,variant:primary?'primary':'',icon:({'quick-diary':ROBERTI_ICONS?.['calendar-blank'],'quick-upload':ROBERTI_ICONS?.['upload-simple']})[action]||'',attributes:{...attrs,...(denied?{title:'Unavailable under your current access'}:{})},disabled:!!attrs.disabled||denied});}
 return {attributes,button,toast(text){toastController||=CivicUI.Toast(document.getElementById('toast'));toastController.show(text);},dialog(title,body){dialogController.open(CivicUI.DialogFrame({title,body}));}};
})();
window.RobertiNextReports={hasPendingWorkspaceChanges(){return app.busy||SectionEditors.hasChanges();},back(){if(this.canLeave())RobertiNative.navigate('home');},canLeave(){const frame=document.getElementById('workspaceReports');try{return frame?.contentWindow?.NextReportFrame?.canLeave?.()!==false;}catch{return false;}}};
CivicUI.bindMenus(document);
// Move focus and the viewport in the same action, even during a property refresh.
CivicUI.bindSectionIndex(document);
document.addEventListener('click',event=>{
 const link=event.target.closest('a[href^="#"]');
 if(link&&window.RobertiWorkspaceReports?.canLeave()===false){event.preventDefault();event.stopImmediatePropagation();NextView.toast('Save or discard report changes before leaving.');}
},true);
