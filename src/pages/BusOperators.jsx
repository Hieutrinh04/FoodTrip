import {serviceDisplayName} from '../lib/serviceDisplayName.js'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bus, ArrowRight, MapPin, Phone, Handshake } from '@phosphor-icons/react'
import { busError, busOperatorDirectory, publicBusOperator } from '../lib/bus.js'
import { VEHICLE_KINDS } from '../lib/busLayout.js'
import BusSimulationNotice, { SimulationBadge } from '../components/bus/BusSimulationNotice.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { usePageMeta } from '../hooks/usePageMeta.js'

const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink'
const ghost = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line-strong px-5 py-2.5 text-sm font-semibold hover:border-chili'
const today = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)

export default function BusOperators() {
  const { lang } = useLanguage()
  const t = (vi, en) => lang === 'vi' ? vi : en
  const [state, setState] = useState({ loading: true })
  const [attempt, setAttempt] = useState(0)
  usePageMeta({ title: t('Nhà xe trên FoodTrip', 'Bus operators on FoodTrip') })
  useEffect(() => {
    let live = true
    busOperatorDirectory().then((operators) => { if (live) setState({ operators }) }).catch((error) => { if (live) setState({ error }) })
    return () => { live = false }
  }, [attempt])
  return <div className="service-page max-w-[1120px]">
    <span className="eyebrow eyebrow-tick">FoodTrip · Bus</span>
    <h1 className="mt-3 text-3xl font-bold md:text-4xl">{t('Chọn nhà xe cho hành trình của bạn', 'Choose an operator for your journey')}</h1>
    <p className="mt-3 max-w-[65ch] text-ink-muted">{t('Xem giới thiệu, loại xe và các tuyến của từng nhà xe. Các chuyến giả lập được ghi nhãn riêng; vé xe thật do nhà xe đối tác vận hành.', 'Browse each operator’s profile, coaches and routes. Simulation departures are labelled; real transport is operated by partner companies.')}</p>
    <div className="my-6 flex flex-wrap gap-3"><Link to="/bus" className={button}>{t('Tìm chuyến xe', 'Search departures')}</Link><Link to="/hop-tac/nha-xe" className={ghost}><Handshake size={18} />{t('Đăng ký hợp tác nhà xe', 'Become a bus partner')}</Link></div>
    {state.loading ? <Spinner label="…" /> : state.error ? <div role="alert"><p>{busError(state.error, lang)}</p><button type="button" onClick={() => setAttempt(attempt + 1)} className={`${ghost} mt-3`}>{t('Thử lại', 'Retry')}</button></div> : <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {state.operators.length === 0 && <p>{t('Chưa có nhà xe mở tuyến.', 'No operators have published routes yet.')}</p>}
      {state.operators.map((o) => <article key={o.id} className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-5 shadow-soft">
        <Bus size={30} className="text-chili" /><h2 className="mt-3 text-xl font-bold">{serviceDisplayName(o.name,lang)}</h2>
        {o.is_simulated && <div className="mt-2"><SimulationBadge lang={lang} /></div>}
        <p className="mt-3 line-clamp-3 text-sm text-ink-muted">{o.description || t('Xem tuyến, loại xe và điểm đón trả của nhà xe.', 'View this operator’s routes, coaches and pick-up points.')}</p>
        <p className="mt-3 text-sm font-semibold">{o.routes} {t('tuyến', 'routes')} · {o.vehicles} {t('xe đang hoạt động', 'active coaches')}</p>
        <Link to={`/bus/operators/${o.id}`} className={`${ghost} mt-5`}>{t('Xem nhà xe', 'View operator')}<ArrowRight size={16} /></Link>
      </article>)}
    </div>}
  </div>
}

export function BusOperatorProfile() {
  const { operatorId } = useParams()
  return <OperatorProfile key={operatorId} id={operatorId} />
}

function OperatorProfile({ id }) {
  const { lang } = useLanguage()
  const t = (vi, en) => lang === 'vi' ? vi : en
  const [state, setState] = useState({ loading: true })
  const [date, setDate] = useState(today)
  const [attempt, setAttempt] = useState(0)
  usePageMeta({ title: serviceDisplayName(state.operator?.name,lang) ?? t('Nhà xe', 'Bus operator') })
  useEffect(() => {
    let live = true
    publicBusOperator(id).then((operator) => { if (live) setState({ operator }) }).catch((error) => { if (live) setState({ error }) })
    return () => { live = false }
  }, [id, attempt])
  if (state.loading) return <div className="py-16"><Spinner label="…" /></div>
  if (state.error) return <div role="alert" className="mx-auto max-w-[900px] px-5 py-14"><h1 className="text-2xl font-bold">{t('Chưa tải được nhà xe', 'Operator unavailable')}</h1><p className="mt-2">{busError(state.error, lang)}</p><div className="mt-4 flex gap-3"><button type="button" className={ghost} onClick={() => setAttempt(attempt + 1)}>{t('Thử lại', 'Retry')}</button><Link to="/bus/operators" className={button}>{t('Nhà xe khác', 'Other operators')}</Link></div></div>
  const o = state.operator
  return <div className="service-page max-w-[1120px]">
    <Link to="/bus/operators" className="text-sm text-chili underline">{t('Tất cả nhà xe', 'All operators')}</Link>
    <h1 className="mt-4 text-3xl font-bold md:text-4xl">{serviceDisplayName(o.name,lang)}</h1>
    {o.is_simulated && <BusSimulationNotice lang={lang} />}
    <p className="mt-4 max-w-[70ch] whitespace-pre-line text-ink-muted">{o.description}</p>
    <div className="mt-4 flex flex-wrap gap-4 text-sm"><span className="flex items-center gap-2"><MapPin size={17} />{o.address}</span>{o.phone && <a href={`tel:${o.phone.replace(/[^\d+]/g, '')}`} className="flex items-center gap-2 text-chili"><Phone size={17} />{o.phone}</a>}</div>
    <section className="mt-8 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-4"><h2 className="text-xl font-bold">{t('Tuyến & điểm đón trả', 'Routes & pick-up points')}</h2><label className="text-sm font-semibold">{t('Ngày đi', 'Departure date')}<input type="date" min={today()} value={date} required onChange={(e) => setDate(e.target.value)} className="ml-3 rounded-xl border border-line-strong bg-paper px-3 py-2" /></label></div>
      {o.routes.length === 0 && <p className="mt-4 text-ink-muted">{t('Nhà xe chưa mở tuyến. Hãy quay lại sau.', 'No routes published yet. Please check back later.')}</p>}
      <ul className="mt-5 grid gap-3">{o.routes.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line p-4"><div><h3 className="font-bold">{r.from_name} → {r.to_name}</h3><p className="mt-1 text-sm text-ink-muted">{r.pickup} → {r.dropoff} · {r.duration_minutes} {t('phút dự kiến', 'estimated minutes')}</p></div><Link aria-disabled={!date || date < today()} onClick={(e) => { if (!date || date < today()) e.preventDefault() }} to={`/bus?${new URLSearchParams({ from: r.from_stop, to: r.to_stop, date, people: '1', operator: o.id })}`} className={button}>{t('Tìm chuyến nhà xe này', 'Search this operator')}</Link></li>)}</ul>
    </section>
    <section className="mt-8"><h2 className="text-xl font-bold">{t('Đội xe', 'Coaches')}</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{o.vehicles.map((v, i) => <article key={`${v.name}-${i}`} className="rounded-xl border border-line bg-surface p-4"><Bus size={22} className="text-chili" /><h3 className="mt-2 font-bold">{serviceDisplayName(v.name,lang)}</h3><p className="mt-1 text-sm text-ink-muted">{VEHICLE_KINDS[v.kind]?.[lang]} · {v.seat_count} {t('chỗ', 'seats')}</p></article>)}</div></section>
  </div>
}

export function BusPartnership() {
  const { lang } = useLanguage()
  const t = (vi, en) => lang === 'vi' ? vi : en
  usePageMeta({ title: t('Hợp tác nhà xe với FoodTrip', 'Bus partnerships with FoodTrip') })
  return <div className="mx-auto max-w-[1120px] px-5 py-12 md:px-8 md:py-16">
    <span className="eyebrow eyebrow-tick">FoodTrip · Partner</span>
    <h1 className="mt-4 max-w-[22ch] text-4xl font-bold leading-tight md:text-5xl">{t('Đưa nhà xe của bạn lên FoodTrip.', 'Bring your bus company to FoodTrip.')}</h1>
    <p className="mt-5 max-w-[65ch] text-lg text-ink-muted">{t('Nhà xe giữ thương hiệu và tự vận hành. FoodTrip cung cấp trang giới thiệu, tìm chuyến, chọn ghế, đặt vé và khu vực quản lý riêng cho từng đối tác.', 'Keep your brand and manage your own operations. FoodTrip provides operator pages, departure search, seat selection, bookings and a workspace for each partner.')}</p>
    <div className="mt-7 flex flex-wrap gap-3"><Link to="/partner/bus?view=application" className={button}>{t('Đăng ký hợp tác', 'Apply for partnership')}<ArrowRight size={18} /></Link><Link to="/bus/operators" className={ghost}>{t('Khám phá hệ thống nhà xe', 'Explore bus operators')}</Link></div>
    <div className="mt-12 grid gap-4 sm:grid-cols-2">{[
      [t('Thương hiệu riêng', 'Your own brand'), t('Trang nhà xe với giới thiệu, đội xe, tuyến và điểm đón trả.', 'Your operator page with a profile, coaches, routes and pick-up points.')],
      [t('Tự quản lý kho ghế', 'Control your inventory'), t('Tạo sơ đồ xe, giá, lịch chạy và mở hoặc đóng bán từng chuyến.', 'Create seat maps, fares and departures; open or close sales per trip.')],
      [t('Bán vé & phục vụ khách', 'Bookings & passengers'), t('Khách chọn ghế trực tiếp. Nhân viên xem danh sách khách và đánh dấu lên xe.', 'Travellers pick seats directly. Staff view manifests and record boarding.')],
      [t('Phân quyền & đối soát', 'Roles & settlements'), t('Chủ xe quản lý nhân viên, cách thanh toán và đối soát. Nhân viên chỉ phục vụ chuyến được phân công trong nhà xe.', 'Owners manage staff, payment methods and settlements. Staff serve departures within their assigned operator.')],
    ].map(([title, body]) => <section key={title} className="rounded-2xl border border-line bg-surface p-6"><h2 className="text-xl font-bold">{title}</h2><p className="mt-3 text-ink-muted">{body}</p></section>)}</div>
    <section className="mt-10 rounded-2xl border border-line bg-paper-2 p-6"><h2 className="text-2xl font-bold">{t('Từ đăng ký đến nhận đặt vé', 'From application to bookings')}</h2><ol className="mt-5 grid gap-5 md:grid-cols-4">{[t('Gửi thông tin đơn vị và người liên hệ.', 'Submit your business and contact details.'), t('FoodTrip xem hồ sơ, phản hồi hoặc duyệt hợp tác.', 'FoodTrip reviews, requests changes or approves.'), t('Chủ xe thêm xe, tuyến, lịch chạy và cách thanh toán.', 'Add coaches, routes, departures and payment methods.'), t('Mở bán để khách tìm chuyến và đặt vé trên FoodTrip.', 'Open sales for travellers to search and book.')].map((s, i) => <li key={s}><span className="font-display text-3xl font-bold text-chili">0{i + 1}</span><p className="mt-2 text-sm">{s}</p></li>)}</ol><p className="mt-5 text-sm text-ink-muted">{t('Điều kiện hợp tác, hoa hồng và đối soát được xác nhận khi xét duyệt. FoodTrip không cấp quyền bán vé tự động sau khi gửi hồ sơ.', 'Partnership terms, commission and settlements are confirmed during review. Submitting an application does not automatically enable ticket sales.')}</p></section>
  </div>
}
