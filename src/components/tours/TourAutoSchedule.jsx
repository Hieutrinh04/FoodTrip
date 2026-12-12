import { useCallback,useRef,useState } from 'react'
import { useBusResource } from '../../hooks/useBusResource.js'
import { tourRpc,tourError } from '../../lib/tours.js'

const field='mt-1 min-h-11 w-full rounded-xl border border-line-strong bg-paper px-3 py-2'
export default function TourAutoSchedule({tourId,lang,onSaved}) {
  const t=(vi,en)=>lang==='vi'?vi:en
  const [open,setOpen]=useState(false)
  return <details className="mt-4 rounded-xl border border-line p-4" onToggle={e=>setOpen(e.currentTarget.open)}><summary className="cursor-pointer font-semibold">{t('Tự động bổ sung lịch khởi hành','Automatic departure schedule')}</summary>
    {open && <ScheduleEditor tourId={tourId} lang={lang} t={t} onSaved={onSaved} />}
  </details>
}
function ScheduleEditor({tourId,lang,t,onSaved}) {
  const load=useCallback(()=>tourRpc('tour_schedule_config',{p_tour:tourId}),[tourId])
  const {data,error,refresh,commit}=useBusResource(load)
  return <>
    {error && <p role="alert" className="mt-3">{tourError(error,lang)} <button type="button" onClick={refresh} className="text-chili underline">{t('Thử lại','Retry')}</button></p>}
    {!data && !error && <p className="mt-3">{t('Đang tải quy tắc…','Loading schedule…')}</p>}
    {data && <ScheduleForm key={tourId} data={data} tourId={tourId} lang={lang} t={t} commit={commit} onSaved={onSaved} />}
  </>
}

function ScheduleForm({data,tourId,lang,t,commit,onSaved}) {
  const initial=data.rule??data.template
  const [form,setForm]=useState(()=>({enabled:data.rule?.enabled??false,time:initial?.departure_time?.slice(0,5)??'07:00',weekdays:data.rule?.weekdays??[1,2,3,4,5,6,7],hours:initial?String(initial.duration_minutes/60):'4',capacity:String(initial?.capacity??10),price:String(initial?.price??500000),window:String(data.rule?.window_days??60),notice:String(data.rule?.notice_hours??24)}))
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('')
  const lock=useRef(false)
  const update=(key,value)=>setForm(f=>({...f,[key]:value}))
  async function run(name,args) {
    if(lock.current)return
    lock.current=true;setBusy(true);setError('');setMessage('')
    try {
      const result=await tourRpc(name,args);commit(result)
      setMessage(t(`Đã bổ sung ${result.created} chuyến.`,`${result.created} departures added.`))
      onSaved?.()
    } catch(e){setError(tourError(e,lang))}
    finally{lock.current=false;setBusy(false)}
  }
  function save(e) {
    e.preventDefault()
    run('tour_save_schedule',{p_tour:tourId,p_enabled:form.enabled,p_time:form.time,p_weekdays:form.weekdays,p_minutes:Math.round(Number(form.hours)*60),p_capacity:Number(form.capacity),p_price:Number(form.price),p_window:Number(form.window),p_notice:Number(form.notice)})
  }
  return <form onSubmit={save} className="mt-4">
    <p className="text-sm text-ink-muted">{t('Hệ thống nối tiếp lịch lúc 00:15 mỗi ngày theo giờ Việt Nam. Chỉ tạo chuyến còn thiếu; không mở lại chuyến đã đóng hoặc sửa chuyến đã có. Hướng dẫn viên được phân công riêng từng chuyến.','Schedules renew at 00:15 Vietnam time daily. Only missing departures are added; closed or existing departures stay unchanged. Assign guides separately.')}</p>
    <fieldset disabled={busy} className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className="flex items-center gap-2 sm:col-span-2"><input type="checkbox" checked={form.enabled} onChange={e=>update('enabled',e.target.checked)} />{t('Bật tự động bổ sung lịch','Enable automatic scheduling')}</label>
      <label>{t('Giờ khởi hành (giờ Việt Nam)','Departure time (Vietnam)')}<input required type="time" value={form.time} onChange={e=>update('time',e.target.value)} className={field} /></label>
      <label>{t('Thời lượng (giờ)','Duration (hours)')}<input required type="number" min="0.5" max="720" step="0.5" value={form.hours} onChange={e=>update('hours',e.target.value)} className={field} /></label>
      <label>{t('Số chỗ mỗi chuyến','Capacity per departure')}<input required type="number" min="1" max="500" value={form.capacity} onChange={e=>update('capacity',e.target.value)} className={field} /></label>
      <label>{t('Giá vé người lớn (đ)','Adult fare (VND)')}<input required type="number" min="1000" max="100000000" value={form.price} onChange={e=>update('price',e.target.value)} className={field} /></label>
      <label>{t('Duy trì lịch trong (ngày)','Rolling window (days)')}<input required type="number" min="7" max="90" value={form.window} onChange={e=>update('window',e.target.value)} className={field} /></label>
      <label>{t('Mở chuyến trước ít nhất (giờ)','Minimum advance notice (hours)')}<input required type="number" min="1" max="168" value={form.notice} onChange={e=>update('notice',e.target.value)} className={field} /></label>
      <div className="sm:col-span-2"><p className="mb-2 text-sm">{t('Ngày chạy trong tuần','Operating weekdays')}</p><div className="flex flex-wrap gap-3">{[1,2,3,4,5,6,7].map(day=><label key={day} className="flex min-h-11 items-center gap-1"><input type="checkbox" checked={form.weekdays.includes(day)} onChange={()=>update('weekdays',form.weekdays.includes(day)?form.weekdays.filter(d=>d!==day):[...form.weekdays,day].sort())} />{lang==='vi'?(day===7?'CN':`T${day+1}`):['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][day-1]}</label>)}</div></div>
      <div className="flex flex-wrap gap-3 sm:col-span-2"><button type="submit" disabled={!form.weekdays.length} className="tour-primary">{t('Lưu quy tắc & bổ sung lịch','Save rule & add departures')}</button><button type="button" disabled={!data.rule?.enabled} onClick={()=>run('tour_refresh_schedule',{p_tour:tourId})} className="tour-secondary">{t('Bổ sung ngay','Refresh now')}</button></div>
    </fieldset>
    {data.rule?.generated_until && <p className="mt-3 text-sm text-ink-muted">{t('Lần bổ sung gần nhất duy trì đến','Last renewal covered through')} {data.rule.generated_until}.</p>}
    {message && <p role="status" className="mt-3 text-herb">{message}</p>}
    {error && <p role="alert" className="mt-3 text-chili">{error}</p>}
  </form>
}
