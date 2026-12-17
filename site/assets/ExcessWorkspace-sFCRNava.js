import{c as j,s as P,r as a,l as I,u as T,j as r,P as A,e as C,L as M,m as D,A as N}from"./index-BUKTz3T9.js";const $=".hx-shell .hx-shell__brand,.hx-topbar .hx-lookbtn,.hx-topbar__end>span[title],.xn-top .xn-brand,.xn-top .xn-who,.xn-top .xn-look,.xl-brand{display:none}.hx-shell .hx-shell__nav{grid-row:1 / 4}.hx-shell .hx-topbar{height:100%;background:#fff;color:#152d47;box-shadow:inset 0 -1px #d8e1e7}.hx-shell .hx-topbar__crumbs{color:#4a6076}.hx-topbar .hx-search input,.hx-topbar .hx-search>button,.hx-topbar .hx-ractions{color:#294761;background:#f4f7fa;border:1px solid #d8e1e7}.hx-topbar .hx-search input::placeholder,.hx-topbar .hx-search>svg,.hx-topbar .hx-topbar__end>button,.hx-topbar .hx-ibtn{color:#335674}.hx-topbar .hx-search kbd{background:#fff;color:#53687b;border-color:#d8e1e7}html[data-suite=classic] .xl-app,html[data-suite=classic] .hx-shell{--chrome: #f4f7fa;--chrome-text: #152d47;--chrome-faint: #4a6076;--chrome-2: #e9eef3;--chrome-3: #e0edf9;--accent: #0066ef;--accent-strong: #0052c2;--accent-soft: #e0edf9;--canvas: #fff;--line: #d8e1e7;--nav-w: 240px;font-family:Segoe UI,sans-serif}html[data-suite=classic] .hx-shell.is-collapsed{--nav-w: 64px}html[data-suite=classic] .hx-nav{border-right:1px solid #d8e1e7}html[data-suite=classic] .hx-nav :is(button,svg,.hx-navgroup__head span,.hx-navitem__label){color:#152d47}html[data-suite=classic] .hx-nav .hx-navgroup__head{color:#152d47!important}html[data-suite=classic] .hx-nav button[aria-current=page]{color:#18569a;box-shadow:inset 3px 0 #18569a}html[data-suite=classic] .hx-nav button:hover{color:#18569a;background:#e0edf9}@media(max-width:700px){.hx-shell .hx-topbar{gap:6px;padding-inline:8px}.hx-topbar .hx-topbar__title{display:none}.hx-topbar .hx-search{min-width:0}.el-tour .tour-card{max-width:calc(100vw - 32px)}}";function z(e,n,l){const o=/<head>\s*<script>[^<]*location\.replace\([^<]*<\/script>/;if(!o.test(e))return"";const i=`<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; worker-src blob:; frame-src blob: data:; connect-src blob: data:; form-action 'none'; base-uri 'none'">`,h=`
    const rowURL = new URL("https://viewer.invalid/excessland/?view=app&sample=1&sampleKind=excess&guide=1" + ${JSON.stringify(n)});
    document.documentElement.dataset.suite = "${l}";
    const location = new Proxy(rowURL, {
      get(target, key) {
        if (key === "reload") return () => window.location.reload();
        const value = target[key];
        return typeof value === "function" ? value.bind(target) : value;
      },
      set(target, key, value) {
        const old = target.href;
        target[key] = value;
        if (key === "hash" && old !== target.href) {
          parent.postMessage({type:"excess-place",hash:target.hash}, "*");
          setTimeout(() => dispatchEvent(new HashChangeEvent("hashchange", {oldURL:old,newURL:target.href})), 0);
        }
        return true;
      }
    });
    const history = { state:null, replaceState(state, _, value) {
      this.state = state;
      if (value) rowURL.href = new URL(value, rowURL).href;
    }};
    for (const key of ["localStorage","sessionStorage"]) {
      const store = new Map();
      Object.defineProperty(window,key,{value:{
        getItem:k => store.get(String(k)) ?? null, setItem:(k,v) => store.set(String(k),String(v)),
        removeItem:k => store.delete(String(k)), clear:() => store.clear(),
        key:n => [...store.keys()][n] ?? null, get length(){ return store.size; }
      }});
    }
    addEventListener("message", event => {
      if (event.source !== parent || event.data?.type !== "row-workspace") return;
      const {look,hash} = event.data;
      document.documentElement.dataset.suite = look === "classic" ? "classic" : "heritage";
      if (hash !== rowURL.hash && /^#screen=[a-zA-Z0-9_-]+&pk=[a-zA-Z0-9_-]+(&auctionDate=[0-9-]+)?$/.test(hash)) {
        rowURL.hash = hash;
        dispatchEvent(new HashChangeEvent("hashchange"));
      }
    });
    const observer = new MutationObserver(() => {
      if (!document.querySelector("[data-guide-screen]")) return;
      observer.disconnect();
      parent.postMessage({type:"excess-ready"}, "*");
    });
    observer.observe(document.documentElement, {subtree:true, childList:true});
  `;return e.replace(o,()=>i).replace(/\bwindow\.(location|history)\b/g,"$1").replace(/allowStandaloneSample\(\w+\.location\.href,/g,"allowStandaloneSample(location.href,").replace(/<script type="module"[^>]*>/,x=>x+h).replace("</head>",()=>"<style>"+$+"</style></head>")}const H="excess-land/workspace/viewer",O=/^[a-zA-Z0-9_-]{1,100}$/;function S(e){const n=new URLSearchParams;for(const[l,o]of[["screen","home"],["pk","sample-1"],["auctionDate",""]]){const i=e.get(l);i&&O.test(i)?n.set(l,i):o&&n.set(l,o)}return"#"+n.toString()}function Z(){j([P({id:"excess-land",name:"Excess Land"})]);const[e,n]=a.useState(),[l,o]=a.useState(),[i,h]=a.useState(""),[x,R]=a.useState(0),m=a.useRef(void 0),[u,b]=a.useState(!1),k=a.useRef(null),[_,E]=I(),U=T(),v=S(_),g=a.useRef(v),L=U?"heritage":"classic";a.useEffect(()=>{let t=!0,s=!1;async function d(){if(!(s||document.hidden)){s=!0;try{const c=m.current,p=await D(H+(c?"?revision="+encodeURIComponent(c):""));if(!t)return;m.current=p.revision,e?p.revision===e.revision?o(void 0):p.html&&(p.revision.split("-")[1]!==e.revision.split("-")[1]?(b(!1),n(p),o(void 0)):o(p)):n(p),h("")}catch(c){if(!t)return;c instanceof N&&[401,403].includes(c.status)&&(m.current=void 0,o(void 0),n(void 0),b(!1)),h(c instanceof Error?c.message:"Unable to check Excess Land.")}finally{s=!1}}}const w=!e||x?window.setTimeout(d,0):void 0,y=window.setInterval(d,6e4);return document.addEventListener("visibilitychange",d),()=>{t=!1,window.clearTimeout(w),window.clearInterval(y),document.removeEventListener("visibilitychange",d)}},[e,x]);const f=a.useMemo(()=>e&&z(e.html,g.current,L),[e]);return a.useEffect(()=>{if(f===""){h("This edition is incompatible with the workspace. You can still use Suite disposals.");return}if(!f||u)return;const t=window.setTimeout(()=>h("This edition did not finish opening. Retry or return to Disposals."),15e3);return()=>clearTimeout(t)},[f,u]),a.useEffect(()=>{function t(s){var w,y,c;if(s.source!==((w=k.current)==null?void 0:w.contentWindow)||s.origin!=="null"||(((y=s.data)==null?void 0:y.type)==="excess-ready"&&b(!0),((c=s.data)==null?void 0:c.type)!=="excess-place"||typeof s.data.hash!="string"))return;const d=S(new URLSearchParams(s.data.hash.slice(1)));g.current!==d&&(g.current=d,E(d.slice(1)))}return window.addEventListener("message",t),()=>window.removeEventListener("message",t)},[E]),a.useEffect(()=>{var t,s;g.current=v,u&&((s=(t=k.current)==null?void 0:t.contentWindow)==null||s.postMessage({type:"row-workspace",look:L,hash:v},"*"))},[L,v,u]),r.jsxs("div",{className:"el-workspace",children:[(i||l)&&r.jsxs("div",{className:"el-update",role:"status",children:[i?r.jsxs(r.Fragment,{children:[r.jsx(A,{message:i}),r.jsx("button",{className:"btn",onClick:()=>{h(""),u||(m.current=void 0,n(void 0)),R(t=>t+1)},children:"Retry"})]}):r.jsxs(r.Fragment,{children:[r.jsx("span",{children:"A newer Excess Land version is ready. Reloading clears practice edits."}),r.jsx("button",{className:"btn",onClick:()=>{n(l),o(void 0),b(!1)},children:"Load update"})]}),r.jsx(C,{to:"/s/excess-land",children:"Suite disposals"})]}),!u&&!i&&r.jsx(M,{}),f&&r.jsx("iframe",{title:"Excess Land workspace",ref:k,sandbox:"allow-scripts allow-downloads allow-modals",referrerPolicy:"no-referrer",srcDoc:f,hidden:!u})]})}export{Z as default};
