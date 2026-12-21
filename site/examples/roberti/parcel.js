/* Roberti Next domain feature: parcel.js */
function detailPage(){const p=app.records.find(x=>x.id===activeId);if(!p)return entityState('parcels')||'<h1>Parcel not found</h1><a href="#parcels">Return to all parcels</a>';let body='';
 if(tab==='overview')body=WorkspaceDesign.overview(p);
 else if(tab==='map')body='<section class="selected-property-map"><h2>Parcel map</h2>'+`<div class="detail-map-tools">${mapStyleButtons(detailAppearance)}<button data-action="map-refit">${detailMapFitLabel(p)}</button></div><div id="detailMap" class="detail-map" role="region" aria-label="Selected property map"></div><p id="detailTileWarning" role="status" hidden>ArcGIS tiles unavailable. <button data-action="map-retry">Retry basemap</button></p><p>${esc(detailMapLabel(p))}</p>`+'<a href="#parcels/map">View all properties on map</a></section>';
 else if(tab==='sales')body=WorkspaceDesign.propertyFields(p,'sales')+note('Review the buyer selection and eligibility before closing a parcel.');
 else if(['tenancy','diary','documents'].includes(tab))body='<div class="property-record-list">'+entityPage(tab,p)+'</div>';
 else if(tab==='related')body=RelatedParcelsUI.html(p);
 else if(tab==='maintenance')body=WorkspaceDesign.propertyFields(p,'repairs')+entityPage('maintenance',p);
 else body=savedHistory(p);
 return WorkspaceDesign.parcel(p,body+allFieldsDisclosure(p.record));
}
function assignments(){
 const scope=location.hash==='#assignments/all'?'all':'recorded';
 const recorded=app.records.filter(p=>p.agentLoaded!==false&&p.agent);
 const complete=app.entities.parcels?.complete===true;
 const views=[['recorded','Recorded assignments',recorded.length],['all','All parcels',app.records.length]];
 const links=views.map(([key,label,total])=>`<a class="ui-button" href="#assignments/${key}" ${scope===key?'aria-current="page"':''}>${label}${complete?' ('+total.toLocaleString()+')':''}</a>`).join('');
 const assign=app.session.canAssign===true;
 const description=assign?'Choose All parcels to assign a property or change an existing assignment.':'Agent names recorded on the FileMaker parcel. Choose All parcels to include properties without a recorded name.';
 const list=filtered(scope==='all'?app.records:recorded);
 const selection=assign?`<div class="selection-bar"><strong>${app.selected.size} selected</strong>${button('Review assignment','assign',true,app.selected.size?'':'disabled')}</div>`:'';
 return header('Agent assignments',description)+`<nav class="ui-actions assignment-views" aria-label="Assignment views">${links}</nav>`+entityState('parcels')+filters()+parcelTable(list,assign)+selection;
}
function salesPage(){const page=parcelWindow(filtered(app.records));return header('Sales & escrow','Review milestones for the current parcel portfolio.')+entityState('parcels')+filters()+page.controls+table(['Parcel','Address','Status','Escrow opened','Actual close'],page.rows.map(p=>`<tr ${progressiveRowKey("parcels",p.id)}><td><a href="#parcel/${encodeURIComponent(p.id)}/sales">${esc(p.parcel)}</a></td><td>${esc(p.address)}</td><td>${badge(p.status)}</td>${['escrow open','escrow close'].map(f=>`<td>${esc(dateText(field(p.record.fieldData,f)))}</td>`).join('')}</tr>`).join(''))+page.footer;}
function reportsPage(){
 if(location.protocol !== 'data:') return RobertiWorkspaceReports.page();

 if(RobertiNative.active()&&(window.RobertiFileMakerHost||window.ROBERTI_NATIVE_REPORT_HTML))return '<section class="ui-report-workbench integrated-reports" aria-label="Property reports"><iframe id="workspaceReports" title="Roberti property reports"></iframe></section>';
 return CivicUI.ReportWorkbench({src:'/reports/',title:'Roberti property reports'});
}
