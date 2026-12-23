/** Optional NPC model upgrades never compete with entry or active movement.
 * Existing silhouettes stay visible; drain one upgrade at a time when idle. */
export function createWalkDetailQueue({ready,busy,now=()=>performance.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=clearTimeout,entryMs=4500,cooldownMs=750}) {
  const jobs=new Map()
  let timer=null,readyAt=null,lastBusy=-Infinity,nextAt=0
  function arm(){if(timer===null&&jobs.size)timer=schedule(tick,250)}
  function tick(){
    timer=null
    if(!jobs.size)return
    const at=now()
    if(!ready()){readyAt=null;arm();return}
    readyAt??=at
    if(busy()){lastBusy=at;arm();return}
    if(at-readyAt<entryMs||at-lastBusy<500||at<nextAt){arm();return}
    const [key,run]=jobs.entries().next().value
    jobs.delete(key);nextAt=at+cooldownMs
    try{run()}finally{arm()}
  }
  return {
    request(key,run){jobs.set(key,run);arm()},
    cancel(key){jobs.delete(key);if(!jobs.size&&timer!==null){cancel(timer);timer=null}},
    reset(){jobs.clear();if(timer!==null)cancel(timer);timer=null;readyAt=null;lastBusy=-Infinity;nextAt=0},
  }
}
