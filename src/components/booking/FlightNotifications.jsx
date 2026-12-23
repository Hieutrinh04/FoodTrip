import {serviceDisplayName} from '../../lib/serviceDisplayName.js'
import {useCallback,useEffect,useRef} from 'react'
import {useBusResource} from '../../hooks/useBusResource.js'
import {demoFlightNotifications} from '../../lib/flights.js'

export default function FlightNotifications({id,version,lang='vi'}){
  const t=(vi,en)=>lang==='vi'?vi:en
  const load=useCallback(async()=>await demoFlightNotifications(id)??[],[id])
  const {data,error,refresh}=useBusResource(load,10000)
  const previousVersion=useRef(version)
  useEffect(()=>{if(previousVersion.current!==version){previousVersion.current=version;refresh()}},[version,refresh])
  if(data?.length===0&&!error)return null
  return <section aria-label={t('Thông báo của vé','Ticket notifications')} className="mt-6 font-display rounded-2xl border border-line bg-surface p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">{t('Thông báo của vé','Ticket notifications')}</h2><button type="button" onClick={refresh} className="min-h-11 rounded-full border border-line px-4 text-sm font-semibold">{t('Tải lại thông báo','Refresh notifications')}</button></div>
    <p className="mt-1 text-xs text-ink-muted">{t('Lịch sử sự kiện theo giờ Việt Nam. Xem trạng thái hiện tại ở đầu vé.','Event history in Vietnam time. The current status is shown above.')}</p>
    {error&&<p role="alert" className="mt-3 text-sm text-chili">{t('Chưa cập nhật được thông báo. Nội dung gần nhất vẫn được giữ; bấm tải lại để thử tiếp.','Could not refresh notifications. The last list is preserved; retry to update.')}</p>}
    {!data&&!error&&<p role="status" className="mt-3 text-sm">{t('Đang tải thông báo…','Loading notifications…')}</p>}
    <ol className="mt-4 space-y-4">{data?.map(n=><li key={n.id} className="border-l-2 border-herb/40 pl-3"><h3 className="text-sm font-semibold">{serviceDisplayName(n.title,lang)}</h3><p className="mt-1 break-words text-sm text-ink-muted">{serviceDisplayName(n.body,lang)}</p><time dateTime={n.created_at} className="mt-1 block text-xs text-ink-muted">{new Date(n.created_at).toLocaleString(lang==='vi'?'vi-VN':'en-GB',{timeZone:'Asia/Ho_Chi_Minh'})}</time></li>)}</ol>
  </section>
}
