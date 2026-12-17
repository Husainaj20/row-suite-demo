import{c as A,s as O,r as a,k as D,f as M,j as t,P as N,b as T,L as F,l as $,A as z}from"./index-DxYf80uj.js";const B=".hx-shell .hx-shell__brand,.hx-topbar .hx-lookbtn,.hx-topbar__end>span[title],.xn-top .xn-brand,.xn-top .xn-who,.xn-top .xn-look,.xl-brand{display:none}.hx-shell .hx-shell__nav{grid-row:1 / 4}.hx-shell .hx-topbar{height:100%;background:#fff;color:#152d47;box-shadow:inset 0 -1px #d8e1e7}.hx-shell .hx-topbar__crumbs{color:#4a6076}.hx-topbar .hx-search input,.hx-topbar .hx-search>button,.hx-topbar .hx-ractions{color:#294761;background:#f4f7fa;border:1px solid #d8e1e7}.hx-topbar .hx-search input::placeholder,.hx-topbar .hx-search>svg,.hx-topbar .hx-topbar__end>button,.hx-topbar .hx-ibtn{color:#335674}.hx-topbar .hx-search kbd{background:#fff;color:#53687b;border-color:#d8e1e7}html[data-suite=classic] .xl-app,html[data-suite=classic] .hx-shell{--chrome: #f4f7fa;--chrome-text: #152d47;--chrome-faint: #4a6076;--chrome-2: #e9eef3;--chrome-3: #e0edf9;--accent: #0066ef;--accent-strong: #0052c2;--accent-soft: #e0edf9;--canvas: #fff;--line: #d8e1e7;--nav-w: 240px;font-family:Segoe UI,sans-serif}html[data-suite=classic] .hx-shell.is-collapsed{--nav-w: 64px}html[data-suite=classic] .hx-nav{border-right:1px solid #d8e1e7}html[data-suite=classic] .hx-nav :is(button,svg,.hx-navgroup__head span,.hx-navitem__label){color:#152d47}html[data-suite=classic] .hx-nav .hx-navgroup__head{color:#152d47!important}html[data-suite=classic] .hx-nav button[aria-current=page]{color:#18569a;box-shadow:inset 3px 0 #18569a}html[data-suite=classic] .hx-nav button:hover{color:#18569a;background:#e0edf9}@media(max-width:700px){.hx-shell .hx-topbar{gap:6px;padding-inline:8px}.hx-topbar .hx-topbar__title{display:none}.hx-topbar .hx-search{min-width:0}.el-tour .tour-card{max-width:calc(100vw - 32px)}}";function H(e,o,c){const s=/<head>\s*<script>[^<]*location\.replace\([^<]*<\/script>/;if(!s.test(e))return"";const h=`<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; worker-src blob:; frame-src blob: data:; connect-src blob: data:; form-action 'none'; base-uri 'none'">`,l=`
    const rowURL = new URL("https://viewer.invalid/excessland/?view=app&sample=1&sampleKind=excess&guide=1" + ${JSON.stringify(o)});
    document.documentElement.dataset.suite = "${c}";
    function rowOpenFile(file) {
      parent.postMessage({type:"excess-file", file}, "*");
    }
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
    // Overview exists only in the source app's Standard drill-down. Both
    // preferences must be present before the source resolves its first route.
    if (new URLSearchParams(rowURL.hash.slice(1)).get("screen") === "overview") {
      localStorage.setItem("excessLand.view", "new");
      localStorage.setItem("excessLand.look", "standard");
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
  `;return e.replace(s,()=>h).replace(/window\.open\(URL\.createObjectURL\((new Blob\(\[Uint8Array\.from\(atob\([^;]*?\))\),"_blank"\)/g,"rowOpenFile($1)").replace(/\bwindow\.(location|history)\b/g,"$1").replace(/allowStandaloneSample\(\w+\.location\.href,/g,"allowStandaloneSample(location.href,").replace(/<script type="module"[^>]*>/,u=>u+l).replace("</head>",()=>"<style>"+B+"</style></head>")}const W="excess-land/workspace/viewer",Z=/^[a-zA-Z0-9_-]{1,100}$/;function P(e){const o=new URLSearchParams;for(const[c,s]of[["screen","home"],["pk","sample-1"],["auctionDate",""]]){const h=e.get(c);h&&Z.test(h)?o.set(c,h):s&&o.set(c,s)}return"#"+o.toString()}function K(){A([O({id:"excess-land",name:"Excess Land"})]);const[e,o]=a.useState(),[c,s]=a.useState(),[h,l]=a.useState(""),[u,E]=a.useState(0),p=a.useRef(void 0),[m,x]=a.useState("loading"),b=m==="ready",[U,g]=a.useState(),R=a.useRef(null),[C,_]=D(),I=M(),w=P(C),y=a.useRef(w),j=I?"heritage":"classic";a.useEffect(()=>{let n=!0,r=!1;async function f(){if(!(r||document.hidden)){r=!0;try{const d=p.current,i=await $(W+(d?"?revision="+encodeURIComponent(d):""));if(!n)return;p.current=i.revision,e?i.revision===e.revision?s(void 0):i.html&&(i.revision.split("-")[1]!==e.revision.split("-")[1]?(x("loading"),g(void 0),o(i),s(void 0)):s(i.html===e.html?void 0:i)):o(i),l("")}catch(d){if(!n)return;d instanceof z&&[401,403].includes(d.status)&&(p.current=void 0,s(void 0),o(void 0),x("loading"),g(void 0)),l(d instanceof Error?d.message:"Unable to check Excess Land.")}finally{r=!1}}}const L=!e||u?window.setTimeout(f,0):void 0,S=window.setInterval(f,6e4);return document.addEventListener("visibilitychange",f),()=>{n=!1,window.clearTimeout(L),window.clearInterval(S),document.removeEventListener("visibilitychange",f)}},[e,u]);const v=a.useMemo(()=>e&&H(e.html,y.current,j),[e]),k=h||(v===""?"This edition is incompatible with the workspace. You can still use Suite disposals.":m==="timeout"?"This edition did not finish opening. Retry or return to Disposals.":"");return a.useEffect(()=>{if(!v||m!=="loading")return;const n=window.setTimeout(()=>x("timeout"),15e3);return()=>clearTimeout(n)},[v,m,e]),a.useEffect(()=>{function n(r){var L,S,d,i;if(r.source!==((L=R.current)==null?void 0:L.contentWindow)||r.origin!=="null"||(((S=r.data)==null?void 0:S.type)==="excess-ready"&&x("ready"),((d=r.data)==null?void 0:d.type)==="excess-file"&&r.data.file instanceof Blob&&g(r.data.file),((i=r.data)==null?void 0:i.type)!=="excess-place"||typeof r.data.hash!="string"))return;const f=P(new URLSearchParams(r.data.hash.slice(1)));y.current!==f&&(y.current=f,_(f.slice(1)))}return window.addEventListener("message",n),()=>window.removeEventListener("message",n)},[_]),a.useEffect(()=>{var n,r;y.current=w,b&&((r=(n=R.current)==null?void 0:n.contentWindow)==null||r.postMessage({type:"row-workspace",look:j,hash:w},"*"))},[j,w,b]),t.jsxs("div",{className:"el-workspace",children:[(k||c)&&t.jsxs("div",{className:"el-update",role:"status",children:[k?t.jsxs(t.Fragment,{children:[t.jsx(N,{message:k}),t.jsx("button",{className:"btn",onClick:()=>{l(""),b||(p.current=void 0,s(void 0),o(void 0),x("loading")),E(n=>n+1)},children:"Retry"})]}):t.jsxs(t.Fragment,{children:[t.jsx("span",{children:"A newer Excess Land version is ready. Reloading clears practice edits."}),t.jsx("button",{className:"btn",onClick:()=>{o(c),s(void 0),g(void 0),x("loading")},children:"Load update"})]}),t.jsx(T,{to:"/s/excess-land",children:"Suite disposals"})]}),!b&&!k&&t.jsx(F,{}),v&&t.jsx("iframe",{title:"Excess Land workspace",ref:R,sandbox:"allow-scripts allow-downloads allow-modals",referrerPolicy:"no-referrer",srcDoc:v,hidden:!b},e==null?void 0:e.revision),U&&b&&t.jsx(q,{file:U,close:()=>g(void 0)})]})}function q({file:e,close:o}){const c=a.useRef(null),[s,h]=a.useState(""),l=e.type==="application/pdf",u=e.type==="image/jpeg"||e.type==="image/png",E=l?"pdf":u?e.type.slice(6):"bin";return a.useEffect(()=>{const p=c.current,m=URL.createObjectURL(e.slice(0,e.size,l||u?e.type:"application/octet-stream"));return h(m),p.showModal(),()=>URL.revokeObjectURL(m)},[e,l,u]),t.jsxs("dialog",{ref:c,className:"el-file","aria-label":"Practice attachment",onClose:o,children:[t.jsxs("header",{children:[t.jsx("strong",{children:"Practice attachment"}),s&&t.jsx("a",{className:"btn",href:s,download:"Excess Land attachment."+E,children:"Download"}),t.jsx("button",{className:"btn",type:"button",onClick:()=>{var p;return(p=c.current)==null?void 0:p.close()},children:"Close"})]}),s&&(l?t.jsx("iframe",{title:"Practice PDF",src:s}):u?t.jsx("img",{src:s,alt:"Practice attachment"}):t.jsx("p",{children:"Download this file to open it on your computer."}))]})}export{K as default};
