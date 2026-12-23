import { usePlannerBooking } from '../../hooks/usePlannerBooking.js'
import { tripDate } from '../../lib/tripOrders.js'
import { useSessionDraftState } from '../../hooks/useSessionDraftState.js'
import { useEffect, useRef, useState } from 'react'

import { Link } from 'react-router-dom'
import { Compass } from '@phosphor-icons/react'
import { tourError, tourMoney, vnTime, tourPayOptions, tourPayMethodFor } from '../../lib/tours.js'
import { childAgeLabel, partyPrice, pricingOf } from '../../lib/tourPricing.js'
import { profileOf } from '../../lib/profile.js'

const C = {
  vi: {
    title: 'Giữ chỗ tour trong lịch trình',
    hint: 'Lưu tour vào giỏ và hoàn tất lịch trình. Tour mô phỏng tự xác nhận nếu đủ chỗ khi đặt đơn. Bạn thanh toán chung bằng mã QR, phần tour mô phỏng thu tiền thật bằng 1/1.000 giá niêm yết.',
    payHow: 'Cách thanh toán',
    pay: {
      online: ['Thanh toán online qua FoodTrip', 'Chuyển khoản QR sau khi đơn vị xác nhận. Huỷ trước 48 giờ được hoàn đủ.'],
      direct: ['Trả trực tiếp cho đơn vị tour', 'Không trả trước trên FoodTrip. Bạn trả cho đơn vị tour theo hướng dẫn của họ hoặc vào ngày đi.'],
    },
    payOnly: { online: 'Đơn vị này nhận thanh toán online qua FoodTrip.', direct: 'Đơn vị này nhận tiền trực tiếp — bạn trả cho đơn vị tour.' },
    login: 'Đăng nhập để lưu tour',
    name: 'Họ tên người đặt', phone: 'Số điện thoại', seats: 'Số người',
    adults: 'Người lớn', children: 'Trẻ em', infants: 'Em bé (miễn phí)', singles: 'Phòng đơn', lodging: 'Hạng lưu trú',
    total: (amount) => `Tổng giá báo: ${amount} — chưa thanh toán`,
    review: 'Kiểm tra thông tin đặt tour', reviewTitle: 'Kiểm tra và xác nhận', edit: 'Chỉnh sửa thông tin', confirm: 'Xác nhận đặt tour', submit: 'Gửi yêu cầu giữ chỗ', sending: 'Đang gửi…',
    done: 'Đã gửi yêu cầu — chờ đơn vị xác nhận.',
    view: 'Xem trong "Đặt chỗ của tôi"',
  },
  en: {
    title: 'Reserve the tours in this itinerary',
    hint: 'Save your tour and finish the itinerary. Simulated tours confirm automatically at checkout if space is available. Pay once by QR. Simulated tours charge real money at 1/1,000 of the listed price.',
    payHow: 'How to pay',
    pay: {
      online: ['Pay online through FoodTrip', 'QR transfer once the operator confirms. Full refund up to 48 hours before.'],
      direct: ['Pay the operator directly', 'Nothing up front on FoodTrip. Pay the operator as they explain, or on the day.'],
    },
    payOnly: { online: 'This operator takes payment online through FoodTrip.', direct: 'This operator takes payment directly — you pay the operator.' },
    login: 'Sign in to reserve',
    name: 'Name', phone: 'Phone', seats: 'People',
    adults: 'Adults', children: 'Children', infants: 'Infants (free)', singles: 'Single rooms', lodging: 'Lodging',
    total: (amount) => `Quoted total: ${amount} — not paid`,
    review: 'Review tour booking', reviewTitle: 'Review and confirm', edit: 'Edit details', confirm: 'Confirm tour booking', submit: 'Send reservation request', sending: 'Sending…',
    done: 'Request sent — waiting for the operator to confirm.',
    view: 'See it in "My bookings"',
  },
}

export default function TourReservePanel({ tours, people, user, onLogin, lang, title }) {
 const planBooking = usePlannerBooking()
 const buildCartItem=()=>pending.map(tour=>({kind:'tour',identity:'tour:'+tour.id,title:tour.title,summary:tour.operator_name+' · '+tripDate(tour.starts_at,lang)+' → '+tripDate(tour.ends_at,lang),total:quote(tour).total,editHref:'/tour/'+tour.tour_id+'?departure='+tour.id+'&people='+people,args:{departure:tour.id,adults:quote(tour).adults,children:quote(tour).children,infants:quote(tour).infants,lodging:lodging[tour.id],singles:quote(tour).singleRooms,lodgingName:pricingOf(tour).lodgingOptions[lodging[tour.id]]?.name??null,total:quote(tour).total}}))

  const c = C[lang]
  const [form, setForm] = useSessionDraftState(`tour-reserve:${tours.map(t=>t.id).join(',')}:${people}:form`, () => ({ ...profileOf(user), adults: people, children: 0, infants: 0, singles: 0 }))
  // Lodging standard per tour (index into its options), the first by default.
  const [lodging, setLodging] = useSessionDraftState(`tour-reserve:${tours.map(t=>t.id).join(',')}:${people}:lodging`, () => Object.fromEntries(tours.map((tour) => [tour.id, pricingOf(tour).lodgingOptions.length ? 0 : null])))
  const [reviewed, setReviewed] = useState(false)
  const reviewHeading = useRef(null)

  const party = (tour) => ({ adults: form.adults, children: form.children, infants: form.infants, lodging: lodging[tour.id], singleRooms: pricingOf(tour).lodgingOptions.length ? form.singles : 0 })
  const quote = (tour) => partyPrice(tour.price, pricingOf(tour), party(tour))
  const pending = tours
  const payChoice = 'online'
  const supported = pending.every(tour => tourPayOptions(tour)?.online)
  const anyChildRate = tours.some((tour) => pricingOf(tour).childPct != null)
  const anyLodging = tours.some((tour) => pricingOf(tour).lodgingOptions.length)
  const quotes = pending.map(quote)
  const problem = quotes.find((q) => q.error)?.error

  const reviewSignature = JSON.stringify([form, lodging, payChoice, tours])
  useEffect(() => { setReviewed(false) }, [reviewSignature])
  useEffect(() => { if (reviewed) reviewHeading.current?.focus() }, [reviewed])

  function review(event) {
    event.preventDefault()
    if (!problem && user) setReviewed(true)
  }

  function update(field, value) {
    setForm((old) => ({ ...old, [field]: ['adults', 'children', 'infants', 'singles'].includes(field) ? Number(value) : value }))
  }

  function submit(event) {
    event.preventDefault()
    if(!supported || !reviewed || !user || problem)return
    planBooking(buildCartItem)
  }

  return (
    <section className="no-print mx-auto mt-8 max-w-[880px] rounded-[16px] border border-line-strong bg-surface p-5 shadow-soft">
      <h3 className="flex items-center gap-2 text-lg font-bold"><Compass size={20} className="text-herb" />{title ?? c.title}</h3>
      <p className="mt-1 text-sm text-ink-muted">{c.hint}</p>

      <ul className="mt-4 flex flex-col gap-2">
        {tours.map((tour) => (
          <li key={tour.id} className="rounded-lg border border-line px-3.5 py-2.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{tour.title}</span>
              <span className="tabular text-ink-muted">
                {new Date(tour.starts_at).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' })} · {vnTime(tour.starts_at)}–{vnTime(tour.ends_at)}
              </span>
            </div>
            <div className="text-ink-faint">{tour.operator_name} · {tourMoney(tour.price)}{lang === 'vi' ? '/người lớn' : '/adult'}</div>
            {pricingOf(tour).lodgingOptions.length > 0 && (
              <label className="mt-2 block text-sm">{c.lodging}
                <select disabled={reviewed} value={lodging[tour.id] ?? 0} onChange={(e) => { setLodging((old) => ({ ...old, [tour.id]: Number(e.target.value) })) }} className="mt-1 block w-full rounded-lg border border-line-strong bg-paper px-3 py-2">
                  {pricingOf(tour).lodgingOptions.map((o, i) => <option key={o.name} value={i}>{o.name}{Number(o.extra) ? ` (+${tourMoney(o.extra)}/${lang === 'vi' ? 'người' : 'person'})` : ''}</option>)}
                </select>
              </label>
            )}
            {!quote(tour).error && (
              <div className="mt-1 text-xs text-ink-muted tabular">
                {[`${quote(tour).adults} × ${tourMoney(quote(tour).adultUnit)}`,
                  quote(tour).children > 0 && `${quote(tour).children} × ${tourMoney(quote(tour).childUnit)}`,
                  quote(tour).singleRooms > 0 && `${quote(tour).singleRooms} × ${tourMoney(quote(tour).singleUnit)} ${lang === 'vi' ? 'phòng đơn' : 'single'}`,
                ].filter(Boolean).join(' + ')} = <span className="font-semibold text-ink">{tourMoney(quote(tour).total)}</span>
              </div>
            )}
          </li>
        ))}
      </ul>

      {!supported ? <p role="status">{lang==='vi'?'Tour này chưa hỗ trợ thanh toán chung.':'This tour does not support combined payment.'}</p> : !user ? (
        <button type="button" onClick={onLogin} className="mt-4 rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink">{c.login}</button>
      ) : pending.length === 0 ? (
        <Link to="/bookings#tours" className="mt-4 inline-block font-utility text-sm font-semibold text-chili hover:underline">{c.view} →</Link>
      ) : (
        <form onSubmit={reviewed ? submit : review} className="mt-4 grid gap-3 sm:grid-cols-2"><fieldset className={reviewed ? 'hidden' : 'contents'}>
          <label className="text-sm">{c.name}
            <input required minLength={2} maxLength={150} value={form.name} onChange={(e) => update('name', e.target.value)} className="mt-1 block w-full rounded-lg border border-line-strong bg-paper px-3 py-2" />
          </label>
          <label className="text-sm">{c.phone}
            <input required type="tel" minLength={8} maxLength={30} value={form.phone} onChange={(e) => update('phone', e.target.value)} className="mt-1 block w-full rounded-lg border border-line-strong bg-paper px-3 py-2" />
          </label>
          <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-4">
            <label className="text-sm">{anyChildRate ? c.adults : c.seats}
              <input required type="number" min={1} max={20} value={form.adults} onChange={(e) => update('adults', e.target.value)} className="mt-1 block w-full rounded-lg border border-line-strong bg-paper px-3 py-2" />
            </label>
            {anyChildRate && (
              <label className="text-sm">{c.children}{childAgeLabel(pricingOf(tours.find((tour) => pricingOf(tour).childPct != null)), lang) ? ` (${childAgeLabel(pricingOf(tours.find((tour) => pricingOf(tour).childPct != null)), lang)})` : ''}
                <input type="number" min={0} max={19} value={form.children} onChange={(e) => update('children', e.target.value)} className="mt-1 block w-full rounded-lg border border-line-strong bg-paper px-3 py-2" />
              </label>
            )}
            {anyChildRate && (
              <label className="text-sm">{c.infants}
                <input type="number" min={0} max={10} value={form.infants} onChange={(e) => update('infants', e.target.value)} className="mt-1 block w-full rounded-lg border border-line-strong bg-paper px-3 py-2" />
              </label>
            )}
            {anyLodging && (
              <label className="text-sm">{c.singles}
                <input type="number" min={0} max={20} value={form.singles} onChange={(e) => update('singles', e.target.value)} className="mt-1 block w-full rounded-lg border border-line-strong bg-paper px-3 py-2" />
              </label>
            )}
          </div>
          {problem && <p role="alert" className="text-sm text-chili sm:col-span-2">{tourError({ code: problem }, lang)}</p>}
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <button disabled={Boolean(problem)} className="rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink disabled:opacity-60">{c.review}</button>
            {!problem && <span className="text-sm font-semibold tabular">{c.total(tourMoney(quotes.reduce((sum, q) => sum + q.total, 0)))}</span>}
          </div>
        </fieldset>
          {reviewed && <section aria-label={c.reviewTitle} className="rounded-xl border border-line-strong bg-paper p-4 sm:col-span-2">
            <h4 ref={reviewHeading} tabIndex={-1} className="font-bold outline-none">{c.reviewTitle}</h4>
            <dl className="mt-3 grid gap-2 text-sm">
              <div><dt className="text-ink-muted">{c.name}</dt><dd className="font-semibold break-words">{form.name}</dd></div>
              <div><dt className="text-ink-muted">{c.phone}</dt><dd className="font-semibold">{form.phone}</dd></div>
              <div><dt className="text-ink-muted">{c.adults} / {c.children} / {c.infants}</dt><dd>{form.adults} / {form.children} / {form.infants}</dd></div>
            </dl>
            <ul className="mt-3 space-y-2 text-sm">{pending.map(tour => <li key={tour.id} className="border-t border-line pt-2">
              <p className="font-semibold">{tour.title}</p>
              <p>{c.pay[tourPayMethodFor(tour,payChoice) ?? payChoice]?.[0]}</p>
              {pricingOf(tour).lodgingOptions[lodging[tour.id]] && <p>{c.lodging}: {pricingOf(tour).lodgingOptions[lodging[tour.id]].name}</p>}
              <p className="font-semibold tabular">{tourMoney(quote(tour).total)}</p>
            </li>)}</ul>
            <p className="mt-3 font-semibold tabular">{c.total(tourMoney(quotes.reduce((sum,q)=>sum+q.total,0)))}</p>
            <p className="mt-2 text-sm text-ink-muted">{c.hint}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={()=>setReviewed(false)} className="rounded-full border border-line-strong px-4 py-2.5 font-utility text-sm font-semibold disabled:opacity-60">{c.edit}</button>
              <button type="submit" disabled={Boolean(problem) || !supported} className="rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink disabled:opacity-60">{(lang==='vi'?'Lưu tour & xem lịch trình':'Save tour & review itinerary')}</button>
            </div>
          </section>}
        </form>
      )}
    </section>
  )
}
