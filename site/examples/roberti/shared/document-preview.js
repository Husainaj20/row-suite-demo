/* Shared canvas-only previews. PDF JavaScript and HTML/SVG embedding are disabled. */
window.DocPreview=(()=>{
 const assetRoot=new URL('vendor/pdfjs/',document.currentScript.src).href;
 const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let library,observer,queue=[],running=0,active=null,revision=0,cacheRevision=0;
 const thumbnailCache=new Map(),thumbnailPending=new Map();
 async function pdfLibrary(){if(!library)library=import(assetRoot+'pdf.min.mjs').then(pdf=>{pdf.GlobalWorkerOptions.workerSrc=assetRoot+'pdf.worker.min.mjs';return pdf;}).catch(error=>{library=null;throw error;});return library;}
 async function prepare(item,signal){
  const blob=await item.load(signal);if(!(blob instanceof Blob)||!blob.size)throw new Error('No file is attached to this document.');
  if(blob.size>20*1024*1024)throw new Error('This file is too large to preview. Use Download.');
  const bytes=new Uint8Array(await blob.arrayBuffer());const start=new TextDecoder().decode(bytes.slice(0,16));
  if(start.startsWith('%PDF-')){
   const pdf=await pdfLibrary();
   const task=pdf.getDocument({data:bytes,isEvalSupported:false,enableXfa:false,stopAtErrors:true,maxImageSize:24_000_000,cMapUrl:assetRoot+'cmaps/',cMapPacked:true,standardFontDataUrl:assetRoot+'standard_fonts/',wasmUrl:assetRoot+'wasm/',iccUrl:assetRoot+'iccs/'});
   try{return {kind:'pdf',pdf:await task.promise,dispose:()=>task.destroy()};}
   catch(error){await task.destroy();throw new Error(error.name==='PasswordException'?'This PDF is password protected. Download it to open it.':'This PDF could not be previewed. You can still download the original.');}
  }
  let mime='';if(bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71)mime='image/png';
  else if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)mime='image/jpeg';
  else if(start.startsWith('GIF87a')||start.startsWith('GIF89a'))mime='image/gif';
  else if(start.startsWith('RIFF')&&new TextDecoder().decode(bytes.slice(8,12))==='WEBP')mime='image/webp';
  if(mime){const url=URL.createObjectURL(new Blob([bytes],{type:mime}));const img=new Image();img.src=url;try{await img.decode();if(img.naturalWidth*img.naturalHeight>40_000_000)throw new Error('Image dimensions exceed the preview limit.');return {kind:'image',img,dispose:()=>URL.revokeObjectURL(url)};}catch(error){URL.revokeObjectURL(url);throw new Error('This image cannot be previewed. Download the original to open it.');}}
  if(/\.(txt|csv|json|log)$/i.test(item.name)&&blob.size<=1_000_000)return {kind:'text',text:new TextDecoder().decode(bytes),dispose:()=>{}};
  throw new Error('Preview is not available for this file type. Download the original to open it.');
 }
 function applyThumbnail(host,result){
  if(!host.isConnected)return;
  if(result.canvas){const canvas=document.createElement('canvas');canvas.width=result.canvas.width;canvas.height=result.canvas.height;canvas.setAttribute('aria-hidden','true');canvas.getContext('2d').drawImage(result.canvas,0,0);host.replaceChildren(canvas);host.dataset.previewState='ready';}
  else {host.innerHTML=`<span class="doc-file-symbol">${escape(result.extension)}</span><small>Preview unavailable</small>`;host.dataset.previewState='unavailable';host.title=result.error;}
 }
 async function renderThumbnail(item,signal){let source;try{
   source=await prepare(item,signal);const canvas=document.createElement('canvas');
   if(source.kind==='pdf'){const page=await source.pdf.getPage(1);const base=page.getViewport({scale:1});const viewport=page.getViewport({scale:Math.min(156/base.width,196/base.height)});canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;}
   else if(source.kind==='image'){const scale=Math.min(156/source.img.naturalWidth,196/source.img.naturalHeight);canvas.width=Math.max(1,Math.round(source.img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(source.img.naturalHeight*scale));canvas.getContext('2d').drawImage(source.img,0,0,canvas.width,canvas.height);}
   else {canvas.width=156;canvas.height=196;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,156,196);ctx.fillStyle='#34383e';ctx.font='9px monospace';source.text.split('\n').slice(0,17).forEach((line,i)=>ctx.fillText(line.slice(0,27),10,18+i*10));}
   return {canvas};
  }catch(error){return {error:error.message,extension:(item.name.split('.').pop()||'FILE').slice(0,5).toUpperCase()};}
  finally{if(source)await source.dispose();}
 }
 async function paintThumbnail(host,item){
  const key=item.cacheKey,epoch=cacheRevision,id=host.dataset.documentThumb;
  let work=key&&thumbnailPending.get(key);
  if(!work){
   const controller=new AbortController();
   work={controller,hosts:new Map(),promise:renderThumbnail(item,controller.signal)};
   if(key)thumbnailPending.set(key,work);
  }
  work.hosts.set(host,id);
  const result=await work.promise;
  if(key&&thumbnailPending.get(key)===work)thumbnailPending.delete(key);
  if(epoch!==cacheRevision||work.controller.signal.aborted||host.dataset.documentThumb!==id)return;
  if(key){thumbnailCache.delete(key);thumbnailCache.set(key,result);while(thumbnailCache.size>150)thumbnailCache.delete(thumbnailCache.keys().next().value);}
  applyThumbnail(host,result);
 }
 function pump(){while(running<2&&queue.length){const work=queue.shift();if(!work.host.isConnected)continue;
  const cached=work.item.cacheKey&&thumbnailCache.get(work.item.cacheKey);if(cached){applyThumbnail(work.host,cached);continue;}
  running++;paintThumbnail(work.host,work.item).catch(()=>{}).finally(()=>{running--;pump();});}}
 function thumbnails(root,lookup){observer?.disconnect();queue=[];
  for(const [key,work] of thumbnailPending){
   if(![...work.hosts].some(([host,id])=>host.isConnected&&host.dataset.documentThumb===id)){
    thumbnailPending.delete(key);work.controller.abort();
   }
  }
  const found=[...root.querySelectorAll('[data-document-thumb]')];if(!found.length)return;
  observer=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;observer.unobserve(entry.target);const item=lookup(entry.target.dataset.documentThumb);if(item){queue.push({host:entry.target,item});pump();}}},{rootMargin:'180px'});
  found.forEach(host=>{const item=lookup(host.dataset.documentThumb),cached=item?.cacheKey&&thumbnailCache.get(item.cacheKey);if(cached)applyThumbnail(host,cached);else observer.observe(host);});
 }
 function clearCache(){cacheRevision++;thumbnailCache.clear();for(const work of thumbnailPending.values())work.controller.abort();thumbnailPending.clear();observer?.disconnect();queue=[];close();}
 function close(){revision++;if(!active)return;const previous=active;active=null;previous.controller.abort();previous.renderTask?.cancel();previous.resize?.disconnect();previous.dialog.close();previous.dialog.remove();if(previous.source)Promise.resolve(previous.source.dispose()).catch(()=>{});if(previous.opener?.isConnected)previous.opener.focus({preventScroll:true});}
 async function draw(){const state=active;if(!state?.source)return;const seq=++state.draw;state.renderTask?.cancel();const stage=state.dialog.querySelector('.doc-preview-stage');const controls=state.dialog.querySelector('.doc-preview-controls');const source=state.source;stage.replaceChildren();controls.hidden=source.kind==='text';
  state.dialog.querySelector('[data-preview-action="previous"]').disabled=source.kind!=='pdf'||state.page<=1;
  state.dialog.querySelector('[data-preview-action="next"]').disabled=source.kind!=='pdf'||state.page>=source.pdf.numPages;
  state.dialog.querySelector('.doc-page-count').textContent=source.kind==='pdf'?`Page ${state.page} of ${source.pdf.numPages}`:source.kind==='image'?'Image':'Text';
  state.dialog.querySelector('.doc-zoom').textContent=Math.round(state.zoom*100)+'%';
  try{if(source.kind==='text'){const pre=document.createElement('pre');pre.className='doc-text';pre.textContent=source.text;stage.append(pre);return;}
   const canvas=document.createElement('canvas');canvas.className='doc-page';canvas.setAttribute('role','img');canvas.setAttribute('aria-label',state.item.name+(source.kind==='pdf'?`, page ${state.page}`:''));stage.append(canvas);
   const width=Math.max(160,stage.clientWidth-40);const ratio=Math.min(devicePixelRatio||1,2);
   if(source.kind==='pdf'){const page=await source.pdf.getPage(state.page);if(active!==state||seq!==state.draw)return;const base=page.getViewport({scale:1});const scale=Math.min(width/base.width,1.5)*state.zoom;const viewport=page.getViewport({scale});const pixels=Math.min(ratio,Math.sqrt(12_000_000/(viewport.width*viewport.height)));canvas.width=Math.ceil(viewport.width*pixels);canvas.height=Math.ceil(viewport.height*pixels);canvas.style.width=viewport.width+'px';canvas.style.height=viewport.height+'px';state.renderTask=page.render({canvasContext:canvas.getContext('2d'),viewport,transform:[pixels,0,0,pixels,0,0]});await state.renderTask.promise;const text=await page.getTextContent();if(active===state&&seq===state.draw)state.dialog.querySelector('.doc-accessible-text').textContent=text.items.map(i=>i.str).join(' ');}
   else {const scale=Math.min(width/source.img.naturalWidth,1)*state.zoom;const w=source.img.naturalWidth*scale,h=source.img.naturalHeight*scale,pixels=Math.min(ratio,Math.sqrt(12_000_000/(w*h)));canvas.width=Math.max(1,Math.round(w*pixels));canvas.height=Math.max(1,Math.round(h*pixels));canvas.style.width=w+'px';canvas.style.height=h+'px';canvas.getContext('2d').drawImage(source.img,0,0,canvas.width,canvas.height);}
  }catch(error){if(active===state&&seq===state.draw&&error.name!=='RenderingCancelledException')stage.textContent='This page could not be rendered. You can still download the original file.';}
 }
 async function open(item){const opener=document.activeElement;close();const token=revision;const dialog=document.createElement('dialog');dialog.className='document-preview';dialog.setAttribute('aria-labelledby','documentPreviewTitle');dialog.innerHTML=`<div class="doc-preview-heading"><div><span class="doc-eyebrow">DOCUMENT PREVIEW</span><h2 id="documentPreviewTitle">${escape(item.name)}</h2><p>${escape(item.subtitle||'')}</p></div><button data-preview-action="close" aria-label="Close preview">Close</button></div><div class="doc-preview-actions"><button data-preview-action="download">Download</button>${item.edit?'<button data-preview-action="edit">Edit details</button>':''}${item.remove?'<button class="danger-text" data-preview-action="delete">Delete</button>':''}</div><div class="doc-preview-controls" hidden><button data-preview-action="previous" aria-label="Previous page">←</button><span class="doc-page-count" aria-live="polite"></span><button data-preview-action="next" aria-label="Next page">→</button><span class="doc-control-divider"></span><button data-preview-action="zoom-out" aria-label="Zoom out">−</button><span class="doc-zoom">100%</span><button data-preview-action="zoom-in" aria-label="Zoom in">+</button><button data-preview-action="fit">Fit width</button></div><div class="doc-preview-stage" aria-busy="true"><p class="doc-preview-message" role="status">Loading document…</p></div><details class="doc-page-text"><summary>Accessible page text</summary><p class="doc-accessible-text"></p></details>`;
  document.body.append(dialog);active={dialog,item,opener,page:1,zoom:1,draw:0,source:null,controller:new AbortController()};const state=active;
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  dialog.addEventListener('click',event=>{const action=event.target.closest('[data-preview-action]')?.dataset.previewAction;if(!action)return;if(action==='close'){close();return;}if(action==='retry'){void load();return;}if(action==='download'){Promise.resolve(item.download()).catch(error=>{if(active===state)state.dialog.querySelector('.doc-preview-stage').textContent=error.message;});return;}if(action==='edit'||action==='delete'){close();(action==='edit'?item.edit:item.remove)?.();return;}if(!state.source)return;if(action==='previous')state.page=Math.max(1,state.page-1);if(action==='next')state.page=Math.min(state.source.pdf?.numPages||1,state.page+1);if(action==='zoom-in')state.zoom=Math.min(2.5,state.zoom+.25);if(action==='zoom-out')state.zoom=Math.max(.5,state.zoom-.25);if(action==='fit')state.zoom=1;draw();});
  async function load(){
   const stage=dialog.querySelector('.doc-preview-stage');
   stage.setAttribute('aria-busy','true');
   stage.innerHTML='<p class="doc-preview-message" role="status">Loading document…</p>';
   try{
    const source=await prepare(item,state.controller.signal);
    if(token!==revision||active!==state){await source.dispose();return;}
    if(thumbnailCache.get(item.cacheKey)?.error)thumbnailCache.delete(item.cacheKey);
    state.source=source;dialog.querySelector('.doc-page-text').hidden=source.kind!=='pdf';await draw();
    if(active!==state)return;
    let previousWidth=dialog.clientWidth;
    state.resize=new ResizeObserver(()=>{if(dialog.clientWidth!==previousWidth){previousWidth=dialog.clientWidth;draw();}});
    state.resize.observe(dialog);
   }catch(error){
    if(active===state){
     stage.innerHTML=`<div class="doc-preview-message"><strong>Preview unavailable</strong><p>${escape(error.message)}</p><button type="button" data-preview-action="retry">Retry preview</button></div>`;
     dialog.querySelector('.doc-page-text').hidden=true;
    }
   }finally{if(active===state)stage.setAttribute('aria-busy','false');}
  }
  dialog.showModal();await load();
 }

 function thumbnail(id,name){return `<span class="document-thumbnail" data-document-thumb="${escape(id)}" aria-hidden="true"><span class="doc-file-symbol">${escape((name.split('.').pop()||'FILE').slice(0,5).toUpperCase())}</span><small>Loading preview</small></span>`;}
 return {open,close,thumbnails,thumbnail,clearCache};
})();
