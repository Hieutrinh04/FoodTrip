import { AirplaneTilt } from '@phosphor-icons/react'
import { flightSeatLabel } from '../../lib/flights.js'

export default function FlightSeatMap({flight,selected,names,onSeat,disabled=false,lang='vi',direction='out'}) {
  const t=(vi,en)=>lang==='vi'?vi:en
  const taken=new Set(flight.taken??[]),picked=new Set(selected)
  const title=direction==='out'?t('Ghế lượt đi','Outbound seats'):t('Ghế lượt về','Return seats')
  return <section aria-label={title} className="mt-4 rounded-2xl border border-line bg-paper-2 p-3 sm:p-4">
    <h4 className="font-bold">{title} · {flight.origin} → {flight.destination}</h4>
    <p className="mt-1 text-sm text-ink-muted">{t(`Đã chọn ${selected.length}/${names.length} ghế. Chọn theo thứ tự hành khách.`,`Selected ${selected.length}/${names.length} seats. Select in passenger order.`)}</p>
    <div className="mx-auto mt-4 max-w-[380px] rounded-t-[60px] rounded-b-2xl border border-line-strong bg-surface px-2 pb-4 pt-5 sm:px-4">
      <div className="mb-4 flex items-center justify-center gap-2 text-xs text-ink-muted"><AirplaneTilt size={20}/>{t('Đầu máy bay','Aircraft front')}</div>
      <div className="space-y-1">
        {Array.from({length:12},(_,row)=><div key={row} className="grid items-center gap-1" style={{gridTemplateColumns:'16px repeat(3,minmax(0,1fr)) 12px repeat(3,minmax(0,1fr))'}}>
          <span aria-hidden="true" className="text-center text-micro text-ink-faint">{row+1}</span>
          {[0,1,2,null,3,4,5].map((col,i)=>{
            if(col===null)return <span key="aisle" aria-hidden="true"/>
            const seat=row*6+col+1,isTaken=taken.has(seat),mine=picked.has(seat),label=flightSeatLabel(seat)
            return <button key={i} type="button" disabled={disabled||(isTaken&&!mine)||(!mine&&selected.length>=names.length)} aria-pressed={mine}
              aria-label={isTaken?t(`Ghế ${label}, đã có người${mine?', bỏ chọn':''}`,`Seat ${label}, occupied${mine?', deselect':''}`):t(`Ghế ${label}`,`Seat ${label}`)}
              onClick={()=>onSeat(seat)} className={`ft-seat min-h-11 min-w-0 rounded-lg border font-utility text-xs font-bold disabled:cursor-not-allowed ${isTaken?'border-line bg-line/60 text-ink-faint line-through':mine?'border-chili bg-chili text-chili-ink':'border-herb/50 bg-paper text-ink hover:border-chili'} ${disabled?'opacity-60':''}`}>
              {label}
            </button>
          })}
        </div>)}
      </div>
    </div>
    <div className="mt-3 flex flex-wrap gap-3 text-xs text-ink-muted"><span>□ {t('Còn trống','Available')}</span><span className="text-chili">■ {t('Bạn chọn','Selected')}</span><span className="line-through">■ {t('Đã có người','Occupied')}</span></div>
    <p className="mt-2 text-xs text-ink-muted">{t('A, F: cạnh cửa sổ · C, D: cạnh lối đi.','A, F: window · C, D: aisle.')}</p>
    <ul className="mt-3 space-y-1 text-sm">{names.map((name,i)=><li key={i} className="flex justify-between gap-3"><span className="min-w-0 break-words">{name.trim()||t(`Hành khách ${i+1}`,`Passenger ${i+1}`)}</span><b className="shrink-0">{selected[i]?flightSeatLabel(selected[i]):'—'}</b></li>)}</ul>
    {selected.some(s=>taken.has(s))&&<p role="alert" className="mt-3 text-sm text-chili">{t('Một ghế bạn chọn vừa có người giữ. Bỏ chọn ghế đó và chọn ghế khác.','A selected seat was just taken. Deselect it and choose another.')}</p>}
    <p className="mt-2 text-xs text-ink-muted">{t("Ghế được giữ sau khi bấm Giữ chỗ.","Seats are held after you submit the simulated reservation.")}</p>
  </section>
}
