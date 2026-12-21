let parcelView = 'list';
let parcelMap = null, parcelMapResize = null;
let parcelMapPoints = [], parcelMapMarkers = new Map(), parcelMapOutlines = new Map();
let mapAppearance = 'streets', showParcelOutlines = true;
let parcelBasemap = null, detailBasemap = null, selectedMapId = null;
const arcgisStyles = {
  minimal: {service:'Canvas/World_Light_Gray_Base',label:'Minimal',credit:'Esri, HERE, Garmin, OpenStreetMap contributors',maxNativeZoom:16},
  streets: {service:'World_Street_Map', label:'Streets', credit:'Esri, HERE, Garmin, USGS, OpenStreetMap contributors'},
  aerial: {service:'World_Imagery', label:'Aerial', credit:'Esri, Maxar, Earthstar Geographics, GIS User Community'}
};
function mapStyleButtons(style){
  return '<div class="map-style-switch" role="group" aria-label="Basemap">'+Object.entries(arcgisStyles).map(([id,layer])=>
    `<button type="button" data-action="map-${id}" aria-pressed="${style===id}">${layer.label}</button>`).join('')+'</div>';
}
function boundarySource(){
  if(app.gis?.sourceStatus==='live')return 'Caltrans ArcGIS · retrieved '+new Date(app.gis.fetchedAt).toLocaleDateString();
  if(app.gis?.sourceStatus==='cached')return 'ArcGIS unavailable · saved boundaries from '+new Date(app.gis.fetchedAt).toLocaleDateString();
  return window.ROBERTI_NEXT_FIXTURE?'Sample boundaries':'Caltrans reference boundaries';
}
function detailMapLabel(p){
  const features=gisFeatures(p);
  if(!features.length){
    if(app.gisError)return 'Boundary data unavailable · Showing the SR-710 corridor';
    return app.gis?'SR-710 corridor · No matched parcel outline':'Loading parcel boundaries…';
  }
  const source=features[0].properties.referenceSource;
  const credit=source?source+' · '+app.gis.referenceAsOf:boundarySource();
  return credit+' · Reference boundary · APN '+p.apns;
}
function detailMapFitLabel(p){return gisFeatures(p).length?'Zoom to property':'Show corridor';}
function arcgisBasemap(){ return {load(){}}; }
const hasParcelLocation = p => typeof p.latitude === 'number' && Number.isFinite(p.latitude)
  && typeof p.longitude === 'number' && Number.isFinite(p.longitude)
  && Math.abs(p.latitude) <= 85.05112878 && Math.abs(p.longitude) <= 180;

function parcelViewSwitch() {
  return `<div class="parcel-view-switch" role="group" aria-label="Parcel view">
    <button data-action="parcel-list" aria-pressed="${parcelView==='list'}">List view</button>
    <button data-action="parcel-map" aria-pressed="${parcelView==='map'}">Map view</button>
  </div>`;
}
function parcelMapContent(list) {
  const mapped = list.filter(hasParcelLocation);
  const missing = list.length - mapped.length;
  if (!list.length) return `<div class="surface empty"><h2>No matching parcels</h2><p>Change your search or clear the filters to show parcels on the map.</p>${button('Clear filters','clear')}</div>`;
  return `<section class="parcel-map-workspace" aria-label="Parcel map workspace">
    <div class="parcel-map-toolbar"><div><strong>${mapped.length} of ${list.length} results mapped</strong><span>${isGIS()?'Address candidates · select a circle or outline':'Map adjusts to your search and filters'}</span></div>
      <div class="actions">${button('Show all results','map-fit',false,mapped.length?'':'disabled')}<button data-action="map-expand" aria-expanded="false">Expand map</button></div>
    </div>
    ${missing?`<div class="map-location-warning" role="status">${missing} record${missing===1?' needs':'s need'} a location match. ${isGIS()?'They remain available in List view and the results below.':'You can still open them from the results below or List view.'}</div>`:''}
    <div class="parcel-map-layout">
      <div class="parcel-map-stage">
        ${mapped.length?'<div id="parcelMap" role="region" aria-label="Interactive parcel map. Drag to pan, use plus and minus to zoom, or use the result list to select a parcel."></div>':'<div class="empty"><h2>No map locations available</h2><p>These results need verified coordinates before they can appear on the map.</p></div>'}
        ${mapped.length?`<div class="map-floating-tools">${mapStyleButtons(mapAppearance)}${isGIS()?`<button class="boundary-toggle" data-action="map-outlines" aria-pressed="${showParcelOutlines}"><i class="gis-legend-line"></i> Boundaries</button>`:''}</div>`:''}
        <div id="mapTileWarning" class="map-tile-warning" role="status" hidden>ArcGIS tiles unavailable. Property boundaries and results are still available. <button data-action="map-retry" class="small">Retry basemap</button></div>
      </div>
      <aside class="parcel-map-results" aria-label="Parcels in filtered results">
        <div class="map-results-title">RESULTS <span>${list.length}</span></div>
        ${list.map(p=>`<article class="map-result" data-parcel="${esc(p.id)}">
          ${hasParcelLocation(p)?`<button class="map-result-focus" data-action="map-focus" data-id="${esc(p.id)}" aria-pressed="false" aria-label="Locate ${esc(parcelLabel(p))} on map"><strong>${esc(p.address)}</strong><span>${esc(parcelLabel(p))} · ${esc(p.city)}</span></button>`:`<div class="map-result-focus"><strong>${esc(p.address)}</strong><span>${esc(parcelLabel(p))} · Location unavailable</span></div>`}
          <div class="map-result-footer">${badge(p.status)}${parcelDetailsLink(p)}</div>
        </article>`).join('')}
      </aside>
    </div>
    <div class="map-caption"><span>Drag to pan · Scroll or pinch to zoom · Select a circle or outline</span><strong>${isGIS()?(app.gis?.referenceAsOf?'Caltrans, Pasadena & LA County GIS':boundarySource())+' · Verify APN':'Sample locations · not parcel boundaries'}</strong></div>
  </section>`;
}
function destroyParcelMap() {
  parcelMapResize?.disconnect(); parcelMapResize = null;
  const retiring=parcelMap;parcelMap=null;
  parcelBasemap=null;selectedMapId=null;
  parcelMapMarkers.clear(); parcelMapOutlines.clear(); parcelMapPoints = [];
  retiring?.remove();
  document.body.classList.remove('map-expanded-open');
}
function fitParcelResults() {
  if (!parcelMap || !parcelMapPoints.length) return;
  parcelMap.closePopup();
  clearMapSelection();
  parcelMap.invalidateSize({pan:false});
  if (parcelMapPoints.length === 1) parcelMap.setView(parcelMapPoints[0], 15, {animate:false});
  else parcelMap.fitBounds(parcelMapPoints, {padding:[45,45], maxZoom:isGIS()?18:15, animate:false});
}
function clearMapSelection() {
  if(!selectedMapId)return;
  parcelMapMarkers.get(selectedMapId)?.getElement()?.classList.remove('is-selected');
  parcelMapOutlines.get(selectedMapId)?.resetStyle();
  const row=document.querySelector('.map-result.selected');
  row?.classList.remove('selected');
  row?.querySelector('.map-result-focus')?.setAttribute('aria-pressed','false');
  selectedMapId=null;
}
function selectMapResult(id) {
  if(selectedMapId===id)return;
  clearMapSelection();
  selectedMapId=id;
  parcelMapMarkers.get(id)?.getElement()?.classList.add('is-selected');
  const outline=parcelMapOutlines.get(id);
  if(outline){outline.setStyle({color:'#0959d4',weight:4,fillColor:'#47afff',fillOpacity:0.43});outline.bringToFront();}
  const el = [...document.querySelectorAll('.map-result')].find(el=>el.dataset.parcel===id);
  el?.classList.add('selected');
  el?.querySelector('button')?.setAttribute('aria-pressed','true');
  // Scroll the results pane, never jump the entire page away from the map.
  const rail = document.querySelector('.parcel-map-results');
  if (el && rail) rail.scrollTop = Math.max(0, el.offsetTop - rail.offsetTop - 40);
}
function mountParcelMap(list) {
  const container = document.getElementById('parcelMap');
  if (!container) return;
  if (!window.L) {
    container.innerHTML='<div class="empty">The map could not load. Use the result list to open parcels.</div>';
    return;
  }
  const located = list.filter(hasParcelLocation);
  parcelMapPoints = located.map(p=>[p.latitude,p.longitude]);
  // Use the same SVG renderer as parcel details. The pinned Canvas renderer
  // reproduced detached-context redraws during responsive resize/navigation.
  parcelMap = L.map(container, {minZoom:3,maxZoom:19,zoomControl:false,scrollWheelZoom:true,keyboard:true,preferCanvas:false});
  L.control.zoom({position:'bottomright'}).addTo(parcelMap);
  parcelBasemap=arcgisBasemap(parcelMap,mapAppearance,document.getElementById('mapTileWarning'));
  L.control.scale({imperial:true,metric:true}).addTo(parcelMap);
  located.forEach(p=>{
    const features=gisFeatures(p);
    const circleIcon=L.divIcon({className:`parcel-circle ${p.candidateIds?.length>1?'has-candidates':''}`,html:'<span class="parcel-circle-dot"></span>',iconSize:[30,30],iconAnchor:[15,15],popupAnchor:[0,-12]});
    const marker=L.marker([p.latitude,p.longitude],{icon:circleIcon,title:`${parcelLabel(p)} · ${p.address}`,alt:`Locate ${parcelLabel(p)}`,keyboard:true,riseOnHover:true});
    if(features.length){
      const outline=L.geoJSON(features,{style:{color:p.candidateIds.length>1?'#ad771e':'#127c75',weight:1.5,fillOpacity:0.09}});
      if(showParcelOutlines)outline.addTo(parcelMap);
      const bounds=outline.getBounds();
      parcelMapPoints.push(bounds.getSouthWest(),bounds.getNorthEast());
      outline.on('click',()=>focusMapParcel(p.id));
      parcelMapOutlines.set(p.id,outline);
    }
    marker.bindPopup(`<div class="parcel-popup"><span>${esc(parcelLabel(p))} · ${esc(p.city)}</span><h3>${esc(p.address)}</h3>${badge(p.status)}${p.candidateIds?`<p>${features.length} boundary candidate${features.length===1?'':'s'} · APN ${esc(p.apns||'unavailable')}</p>${parcelDetailsLink(p)}<small>${esc(features[0]?.properties.referenceSource||'Caltrans GIS')} · address match requires review</small>`:`<p>Assigned to ${esc(p.agent)}</p><a href="#parcel/${encodeURIComponent(p.id)}/overview">Open parcel details</a><small>Illustrative location only</small>`}</div>`,{maxWidth:290,minWidth:210,autoPanPaddingTopLeft:[16,70],autoPanPaddingBottomRight:[16,24]});
    marker.on('popupopen',()=>selectMapResult(p.id));
    marker.on('click',()=>focusMapParcel(p.id));
    marker.addTo(parcelMap);parcelMapMarkers.set(p.id,marker);
  });
  fitParcelResults();
  parcelMapResize=new ResizeObserver(()=>{
    parcelMap?.invalidateSize({animate:false});
    const marker=parcelMapMarkers.get(selectedMapId);
    if(marker?.isPopupOpen())marker.getPopup().update();
  });
  parcelMapResize.observe(container);
}
function focusMapParcel(id){
  const marker=parcelMapMarkers.get(id);
  if(!marker||!parcelMap)return;
  const outline=parcelMapOutlines.get(id);
  if(outline)parcelMap.fitBounds(outline.getBounds(),{padding:[45,45],maxZoom:19,animate:false});
  else parcelMap.setView(marker.getLatLng(),Math.max(parcelMap.getZoom(),16),{animate:false});
  marker.openPopup();selectMapResult(id);
}
let overviewMapId=null, overviewAppearance='aerial', frontPhotoRequest=null, frontPhotoUrl=null;
function toggleOverviewMap(){
  const toggle=document.querySelector('.property-map-open');
  if(!toggle||!detailMap)return;
  const expanded=toggle.getAttribute('aria-expanded')!=='true';
  overviewMapId=expanded?activeId:null;
  const panel=toggle.closest('.overview-reveal');
  panel.dataset.mapExpanded=String(expanded);
  panel.querySelector('.overview-lid').inert=expanded;
  detailMap.getContainer().inert=!expanded;
  toggle.setAttribute('aria-expanded',String(expanded));
  toggle.querySelector('span').textContent=expanded?'Collapse map':'Open map';
  if(overviewAppearance!=='aerial'){overviewAppearance='aerial';detailBasemap.load(overviewAppearance);}
  panel.querySelectorAll('.map-style-switch button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.action==='map-'+overviewAppearance)));
  detailMap.closePopup();
  fitDetailMap();
  if(expanded)detailMap.scrollWheelZoom.enable();
  else detailMap.scrollWheelZoom.disable();
  toggle.focus({preventScroll:true});
}
function parcelMapAction(action,id) {
  if(action==='overview-map-toggle'){toggleOverviewMap();return true;}
  if(gisAction(action,id))return true;
  if(action==='parcel-list'||action==='parcel-map') {
    parcelView=action==='parcel-map'?'map':'list';
    if(RobertiNative.active())RobertiNative.navigate(`parcels/${parcelView}/${parcelSource}`);else location.hash=`parcels/${parcelView}/${parcelSource}`;
    return true;
  }
  if(action==='map-fit'){fitParcelResults();return true;}
  if(action==='map-focus'){focusMapParcel(id);return true;}
  if(['map-minimal','map-streets','map-aerial'].includes(action)){
    const style=action.slice(4);
    if(parcelMap){mapAppearance=style;parcelBasemap.load(style);}
    else if(detailMap){
      if(detailMap.getContainer().closest('.property-map-strip')){
        overviewAppearance=style;
      }
      else detailAppearance=style;
      detailBasemap.load(style);
    }
    document.querySelectorAll('.map-style-switch button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.action===action)));
    return true;
  }
  if(action==='map-outlines'){
    showParcelOutlines=!showParcelOutlines;
    parcelMapOutlines.forEach(layer=>showParcelOutlines?layer.addTo(parcelMap):layer.remove());
    document.querySelector('.boundary-toggle')?.setAttribute('aria-pressed',String(showParcelOutlines));return true;
  }
  if(action==='map-expand'){
    const shell=document.querySelector('.parcel-map-workspace');
    if(!shell)return true;
    const expanded=shell.classList.toggle('is-expanded');
    document.body.classList.toggle('map-expanded-open',expanded);
    const b=shell.querySelector('[data-action="map-expand"]');b.textContent=expanded?'Close expanded map':'Expand map';b.setAttribute('aria-expanded',String(expanded));
    parcelMap?.invalidateSize({animate:false});return true;
  }
  if(action==='map-retry'){if(parcelMap)parcelBasemap.load(mapAppearance);else if(detailMap)detailBasemap.load(detailMap.getContainer().closest('.property-map-strip')?overviewAppearance:detailAppearance);return true;}
  if(action==='map-refit'){fitDetailMap();return true;}
  return false;
}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&overviewMapId&&!document.querySelector('dialog[open]')&&document.querySelector('.property-map-open[aria-expanded="true"]')){
    e.preventDefault();toggleOverviewMap();return;
  }
  if(e.key==='Escape'&&document.querySelector('.parcel-map-workspace.is-expanded'))parcelMapAction('map-expand');
});

let detailMap=null,detailMapResize=null,detailBounds=null,detailAppearance='aerial';
function fitDetailMap(){
  if(!detailMap||!detailBounds)return;
  const container=detailMap.getContainer(),panel=container.closest('.overview-reveal');
  if(panel&&panel.dataset.mapExpanded==='false'){
    const header=panel.querySelector('.workspace-property-header');
    detailMap.fitBounds(detailBounds,{paddingTopLeft:[container.clientWidth*(container.clientWidth < 570 ? .62 : .53),24],
      paddingBottomRight:[12,Math.max(20,container.clientHeight-header.offsetHeight+22)],maxZoom:19,animate:false});
  }else detailMap.fitBounds(detailBounds,{padding:[28,28],maxZoom:18,animate:false});
}
function destroyDetailMap(){
  frontPhotoRequest?.abort();frontPhotoRequest=null;
  if(frontPhotoUrl){URL.revokeObjectURL(frontPhotoUrl);frontPhotoUrl=null;}
  const photo=detailMap?.getContainer().closest('.overview-reveal')?.querySelector('.overview-property-photo');
  if(photo){photo.hidden=true;photo.replaceChildren();}
  detailMapResize?.disconnect();detailMapResize=null;detailMap?.remove();detailMap=null;detailBasemap=null;detailBounds=null;}
// USGS The National Map imagery, public SR-710 corridor. Source blocks are
// Web Mercator 2048-pixel exports on the XYZ grid at 256-pixel zoom level 13.
function corridorImagery(map,bounds){
 const scale=2**13;
 const corner=(x,y)=>[Math.atan(Math.sinh(Math.PI*(1-2*y/scale)))*180/Math.PI,x/scale*360-180];
 const coverage=L.latLngBounds(corner(1406,3272),corner(1409,3267));
 if(!coverage.intersects(bounds))return;
 const layer=L.tileLayer('/aerial/{x}-{y}.jpg',{tileSize:2048,minNativeZoom:16,maxNativeZoom:16,
  maxZoom:19,noWrap:true,className:'map-tiles-aerial',bounds:coverage.pad(-0.000001),attribution:'USGS · The National Map'});
 return layer.setZIndex(0).addTo(map);
}
function isFrontPhoto(row,parcelId){
  const fields=row.fieldData, parents=relatedKeys(row);
  if(parents.length!==1||parents[0]!==parcelId||!field(fields,'Media Entry')||!/^\d+$/.test(row.recordId))return false;
  const filename=String(field(fields,'Filename'));
  if(!/\.(?:jpe?g|png|webp)$/i.test(filename))return false;
  const labels=[field(fields,'Media Type'),field(fields,'Description'),filename.replace(/\.[^.]+$/,'')];
  return labels.some(label=>/^(?:front (?:elevation|exterior|facade)|(?:property|building|house) front)(?: (?:photo|photograph|view))?$/i.test(
    String(label).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[-_]+/g,' ').trim()));
}
async function loadFrontPhoto(panel,p){
  const slot=panel.querySelector('.overview-property-photo');
  if(!slot||RobertiNative.active()&&!window.RobertiFileMakerHost)return;
  const owner=app.session,controller=new AbortController();
  frontPhotoRequest=controller;
  const current=()=>!controller.signal.aborted&&app.session===owner&&activeId===p.id&&slot.isConnected&&RobertiAccess.can(owner,'documents.download');
  const timer=setTimeout(()=>controller.abort(),15000);
  let imageUrl;
  try{
    const files=new MaintenanceModel.Collection([p.id],(parcelKey,offset,limit)=>api('/records/documents?'+new URLSearchParams({page:'1',parcelKey,offset,limit}),{cache:'no-store',signal:controller.signal}));
    while(current()&&!files.done){
      const batch=await files.next(50);
      const row=batch.find(r=>isFrontPhoto(r,p.id));
      if(!row)continue;
      if(!current())return;
      let blob;
      if(window.RobertiFileMakerHost){
        blob=(await RobertiNativeRPC.file(row.recordId)).blob;
      }else{
        const response=await fetch('/api/records/documents/'+row.recordId+'/file',{cache:'no-store',credentials:'same-origin',signal:controller.signal});
        if(!response.ok||!current())return;
        blob=await response.blob();
      }
      if(!current())return;
      imageUrl=URL.createObjectURL(blob);
      const img=new Image();img.alt='Front exterior of '+p.address;img.src=imageUrl;
      await img.decode();
      if(!current())return;
      const caption=document.createElement('small');caption.textContent='Front exterior · FileMaker';
      slot.replaceChildren(img,caption);slot.hidden=false;
      frontPhotoUrl=imageUrl;imageUrl=null;
      return;
    }
  }catch{/* Keep the GIS view when the source cannot supply a front photo. */}
  finally{clearTimeout(timer);if(imageUrl)URL.revokeObjectURL(imageUrl);}
}
function mountDetailMap(p){
  const container=document.getElementById('detailMap');
  if(!p||!container||typeof L==='undefined')return;
  const features=gisFeatures(p);
  const outline=L.geoJSON(features,{style:{color:'#006bdf',weight:2,fillColor:'#006bdf',fillOpacity:.12}});
  const bounds=features.length?outline.getBounds():L.latLngBounds([34.085,-118.184],[34.153,-118.145]);
  if(!bounds.isValid())return;
  detailMap=L.map(container,{zoomControl:false,scrollWheelZoom:!!container.closest('.selected-property-map')||overviewMapId===p.id,minZoom:3,maxZoom:19,keyboard:true});
  const panel=container.closest('.overview-reveal');
  detailBounds=bounds;
  fitDetailMap();
  L.control.zoom({position:'bottomright'}).addTo(detailMap);
  const fullMap=!!container.closest('.selected-property-map');
  detailBasemap=arcgisBasemap(detailMap,fullMap?detailAppearance:overviewAppearance,document.getElementById('detailTileWarning'),bounds);
  if(panel)loadFrontPhoto(panel,p);
  if(features.length){
    outline.addTo(detailMap);
    const marker=L.circleMarker(bounds.getCenter(),{className:'detail-center-point',radius:8,color:'#ffffff',weight:2,fillColor:'#006bdf',fillOpacity:1}).addTo(detailMap);
    const popup=`<strong>${esc(p.address)}</strong><br>${esc(detailMapLabel(p))}`;
    marker.bindPopup(popup);outline.bindPopup(popup);
  }
  detailMapResize=new ResizeObserver(()=>{detailMap?.invalidateSize({animate:false});if(panel?.dataset.mapExpanded==='false')fitDetailMap();});detailMapResize.observe(container);
}
