/* Private, bounded session memory only. Never persists records or credentials. */
globalThis.RecordCache = (() => {
  const client = globalThis.RobertiQueryClient && new RobertiQueryClient({
    defaultOptions: {queries: {retry: false, gcTime: 120000, staleTime: 30000, networkMode: 'always', structuralSharing: false}}
  });
  const consumers = new Map();
  let characters = 0;
  const sizes = new Map();
  const batchSize = 500, initialBatchSize = 50, viewSize = 250;
  const aborted = () => new DOMException('Record loading was canceled.', 'AbortError');
  client?.getQueryCache().subscribe(({type,query})=>{
    if(type==='removed'){characters-=sizes.get(query)||0;sizes.delete(query);}
  });
  function clear() { client?.clear(); consumers.clear(); }
  function invalidate(entity,scope) {
    if(!client)return;
    const filters={predicate:({queryKey:[name,parcelKey]})=>name===entity&&(!scope||!parcelKey||parcelKey===scope)};
    void client.cancelQueries(filters);
    void client.invalidateQueries({...filters,refetchType:'none'});
  }
  async function read(path, fetchPage, {signal, fresh=false}={}) {
    if(signal?.aborted)throw aborted();
    if(!client)return fetchPage(signal);
    const url=new URL(path,location.origin),entity=url.pathname.split('/')[2];
    const queryKey=[entity,url.searchParams.get('parcelKey')||'',path],id=JSON.stringify(queryKey);
    const queue=consumers.get(id)||new Set(),consumer={};
    queue.add(consumer);consumers.set(id,queue);
    let onAbort;
    const release=()=>{
      if(consumers.get(id)!==queue)return;
      queue.delete(consumer);
      if(!queue.size)consumers.delete(id);
    };
    const cancellation=new Promise((_,reject)=>{
      onAbort=()=>{
        release();
        if(!queue.size&&consumers.get(id)===undefined)void client.cancelQueries({queryKey,exact:true});
        reject(aborted());
      };
      signal?.addEventListener('abort',onAbort,{once:true});
    });
    try{
      const work=client.fetchQuery({queryKey,queryFn:async({signal})=>JSON.stringify(await fetchPage(signal)),...(fresh?{staleTime:0}:{})});
      const data=await Promise.race([work,cancellation]);
      const query=client.getQueryCache().find({queryKey});
      if(query&&query.state.data===data){
        characters+=data.length-(sizes.get(query)||0);sizes.delete(query);sizes.set(query,data.length);
        while(sizes.size>128||characters>16_000_000){
          const oldest=[...sizes.keys()].find(entry=>entry.state.fetchStatus==='idle');
          if(!oldest)break;
          client.getQueryCache().remove(oldest);
        }
      }
      return JSON.parse(data);
    }finally{signal?.removeEventListener('abort',onAbort);release();}
  }
  // Read at most two future pages, consume in order, and publish only after
  // Collection validates each page. No business writes use this reader.
  function orderedPages(fetchPage,{signal,canRead=()=>true,windowSize=2}={}){
    const buffered=new Map(),controllers=new Set();let enabled=true,parentSignal=signal,readCursor='';
    const key=(scope,offset,limit)=>JSON.stringify([scope,offset,limit]);
    const aborted=()=>{const e=new Error('Record loading was canceled.');e.name='AbortError';return e;};
    function task(scope,offset,limit){
      if(parentSignal?.aborted||!canRead())return {result:Promise.resolve({error:aborted()})};
      const controller=new AbortController(),parent=parentSignal,cursor=readCursor,abort=()=>controller.abort();controllers.add(controller);parent?.addEventListener('abort',abort,{once:true});
      const result=Promise.resolve().then(()=>{if(controller.signal.aborted||!canRead())throw aborted();return fetchPage(scope,offset,limit,controller.signal,cursor);}).then(value=>({value}),error=>({error})).finally(()=>{controllers.delete(controller);parent?.removeEventListener('abort',abort);});
      return {result,abort};
    }
    function pausePrefetch(){for(const work of buffered.values())work.abort?.();buffered.clear();}
    function pause(){for(const controller of controllers)controller.abort();buffered.clear();}
    const reader=async(scope,offset,limit)=>{
      if(parentSignal?.aborted||!canRead())throw aborted();
      const k=key(scope,offset,limit),work=buffered.get(k)||task(scope,offset,limit);buffered.delete(k);
      const result=await work.result;if(result.error)throw result.error;return result.value;
    };
    reader.accept=({scope,offset,limit,returned,total,cursor})=>{
      readCursor=cursor||'';
      const next=offset+returned;
      if(returned<limit&&next<=total){enabled=false;pause();}
      if(next>total){pause();readCursor='';return;}
      if(!enabled||parentSignal?.aborted||!canRead())return;
      for(let i=0;i<Math.min(2,Math.max(0,windowSize));i++){
        const start=next+i*batchSize;if(start>total)break;
        const k=key(scope,start,batchSize);if(!buffered.has(k))buffered.set(k,task(scope,start,batchSize));
      }
    };
    reader.pause=pause;reader.pausePrefetch=pausePrefetch;reader.setSignal=value=>{parentSignal=value;};
    return reader;
  }
  return {read, clear, invalidate, orderedPages, batchSize, initialBatchSize, viewSize};
})();
