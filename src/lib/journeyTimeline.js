// Stays only conflict with other stays. A tour during a stay is expected.
// Adjacent intervals do not overlap; a short transfer is a separate advisory.
export function journeyWarnings(events) {
  const warnings = new Map(events.map(e => [e.id, []]))
  const items = events.map(e => ({...e, start:Date.parse(e.starts_at), end:Date.parse(e.ends_at)}))
    .filter(e => Number.isFinite(e.start) && Number.isFinite(e.end) && e.end>e.start)
    .sort((a,b)=>a.start-b.start)
  for(let i=0;i<items.length;i++) for(let j=i+1;j<items.length;j++) {
    const a=items[i],b=items[j]
    if(b.start>a.end+90*60000)break
    if((a.kind==='hotel') !== (b.kind==='hotel'))continue
    const overlap=a.start<b.end && b.start<a.end
    const transfer=!overlap && a.kind!=='hotel' && (['bus','flight'].includes(a.kind)||['bus','flight'].includes(b.kind)) && b.start-a.end<90*60000
    if(!overlap && !transfer)continue
    const kind=overlap?'overlap':'transfer'
    warnings.get(a.id).push({kind,id:b.id,title:b.title})
    warnings.get(b.id).push({kind,id:a.id,title:a.title})
  }
  return warnings
}

export const JOURNEY_TIME_ZONE='Asia/Ho_Chi_Minh'
export function journeyDay(value) {
  return new Intl.DateTimeFormat('en-CA',{timeZone:JOURNEY_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value))
}
