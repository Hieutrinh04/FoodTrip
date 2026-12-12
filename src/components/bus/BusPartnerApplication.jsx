import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext.jsx'
import { busError, getBusApplication, submitBusApplication } from '../../lib/bus.js'
import Spinner from '../ui/Spinner.jsx'

const field = 'mt-1.5 w-full rounded-xl border border-line-strong bg-paper px-3 py-2.5 text-base text-ink outline-none focus:border-chili'
const label = 'block text-sm font-semibold'
const button = 'rounded-full bg-chili px-5 py-2.5 font-utility font-semibold text-chili-ink disabled:opacity-50'

export default function BusPartnerApplication({ operatorId = null, lang = 'vi', onDone, onCancel }) {
  const { user } = useAuth()
  const t = (vi, en) => lang === 'vi' ? vi : en
  const [form, setForm] = useState({ name: '', legal_name: '', tax_code: '', license: '', address: '', description: '', contact_name: user?.user_metadata?.full_name ?? '', contact_email: user?.email ?? '', phone: '', fleet_size: 1, service_area: '', accepted: false })
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(Boolean(operatorId))
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  useEffect(() => {
    if (!operatorId) return undefined
    let live = true
    getBusApplication(operatorId).then((a) => {
      if (live) setForm((f) => ({ ...f, ...a.profile, name: a.name, phone: a.phone, address: a.address, license: a.license ?? '', description: a.description, accepted: false }))
    }).catch((e) => { if (live) setError(busError(e, lang)) }).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [operatorId, lang])
  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  async function submit(e) {
    e.preventDefault()
    if (step < 3) { setStep(step + 1); return }
    if (submitting.current) return
    submitting.current = true
    setBusy(true); setError(null)
    try { onDone(await submitBusApplication(operatorId, form)) }
    catch (err) { setError(busError(err, lang)) }
    finally { submitting.current = false; setBusy(false) }
  }
  if (loading) return <Spinner label={t('Đang tải hồ sơ…', 'Loading application…')} />
  return (
    <form onSubmit={submit} className="rounded-2xl border border-line bg-surface p-5 shadow-soft sm:p-6" data-testid="bus-application">
      <h2 className="text-2xl font-bold">{t('Đăng ký hợp tác nhà xe', 'Bus partnership application')}</h2>
      <p className="mt-2 text-sm text-ink-muted">{t('FoodTrip kết nối hành khách với các nhà xe độc lập. Hồ sơ cần được FoodTrip xét duyệt trước khi mở bán.', 'FoodTrip connects travellers with independent operators. Your application must be reviewed before you can sell tickets.')}</p>
      <ol className="my-6 grid grid-cols-3 gap-2 text-sm" aria-label={t('Tiến trình đăng ký', 'Application progress')}>
        {[t('Nhà xe', 'Business'), t('Liên hệ & vận hành', 'Contact & operations'), t('Kiểm tra & gửi', 'Review & submit')].map((s, i) => <li key={s} aria-current={step === i + 1 ? 'step' : undefined} className={`rounded-xl border p-3 ${step === i + 1 ? 'border-chili bg-chili/5 font-bold' : 'border-line text-ink-muted'}`}>{i + 1}. {s}</li>)}
      </ol>
      {step === 1 && <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>{t('Tên thương hiệu nhà xe', 'Operator brand name')}<input required minLength={2} maxLength={200} value={form.name} onChange={update('name')} className={field} /></label>
        <label className={label}>{t('Tên đơn vị kinh doanh', 'Business name')}<input required minLength={2} maxLength={200} value={form.legal_name} onChange={update('legal_name')} className={field} /></label>
        <label className={label}>{t('Mã số thuế (nếu có)', 'Tax identifier (if available)')}<input maxLength={30} value={form.tax_code} onChange={update('tax_code')} className={field} /></label>
        <label className={label}>{t('Giấy phép vận tải (nếu có)', 'Transport licence (if available)')}<input maxLength={100} value={form.license} onChange={update('license')} className={field} /></label>
        <label className={`${label} sm:col-span-2`}>{t('Địa chỉ văn phòng / bến', 'Office or terminal address')}<input required minLength={5} maxLength={500} value={form.address} onChange={update('address')} className={field} /></label>
        <label className={`${label} sm:col-span-2`}>{t('Giới thiệu nhà xe', 'About your operator')}<textarea aria-label={t('Giới thiệu nhà xe', 'About your operator')} maxLength={2000} rows={3} value={form.description} onChange={update('description')} className={field} /></label>
      </div>}
      {step === 2 && <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>{t('Người phụ trách hợp tác', 'Partnership contact')}<input required minLength={2} maxLength={150} autoComplete="name" value={form.contact_name} onChange={update('contact_name')} className={field} /></label>
        <label className={label}>{t('Số điện thoại liên hệ', 'Contact phone')}<input required type="tel" maxLength={30} autoComplete="tel" value={form.phone} onChange={update('phone')} className={field} /></label>
        <label className={label}>{t('Email liên hệ', 'Contact email')}<input required type="email" maxLength={254} autoComplete="email" value={form.contact_email} onChange={update('contact_email')} className={field} /></label>
        <label className={label}>{t('Số xe dự kiến tham gia', 'Expected fleet size')}<input required type="number" min={1} max={10000} step={1} value={form.fleet_size} onChange={update('fleet_size')} className={field} /></label>
        <label className={`${label} sm:col-span-2`}>{t('Tuyến / khu vực đang hoạt động', 'Routes or service area')}<textarea aria-label={t('Tuyến / khu vực đang hoạt động', 'Routes or service area')} required minLength={2} maxLength={1000} rows={3} value={form.service_area} onChange={update('service_area')} className={field} /></label>
      </div>}
      {step === 3 && <div className="space-y-4">
        <dl className="grid gap-3 rounded-xl bg-paper p-4 text-sm [overflow-wrap:anywhere] sm:grid-cols-2">
          <div><dt className="text-ink-muted">{t('Nhà xe', 'Operator')}</dt><dd className="font-bold">{form.name} · {form.legal_name}</dd></div>
          <div><dt className="text-ink-muted">{t('Người liên hệ', 'Contact')}</dt><dd>{form.contact_name} · {form.phone}<br />{form.contact_email}</dd></div>
          <div><dt className="text-ink-muted">{t('Địa chỉ', 'Address')}</dt><dd>{form.address}</dd></div>
          <div><dt className="text-ink-muted">{t('Vận hành', 'Operations')}</dt><dd>{form.fleet_size} {t('xe', 'coaches')} · {form.service_area}</dd></div>
        </dl>
        <p className="text-sm text-ink-muted">{t('Hoa hồng và thông tin đối soát được FoodTrip xác nhận khi xét duyệt. Hồ sơ đăng ký chưa cấp quyền vận hành nhà xe.', 'Commission and settlement details are confirmed during review. Applying does not grant operator permissions.')}</p>
        <p className="text-sm text-ink-muted">{t('Tên thương hiệu, giới thiệu, số điện thoại và địa chỉ văn phòng có thể hiển thị trên trang nhà xe sau khi được duyệt. Email, mã số thuế và người liên hệ hợp tác không được công khai.', 'Your brand, description, phone and office address may appear on your approved operator page. Partnership email, tax identifier and contact person remain private.')}</p>
        <label className="flex items-start gap-3 text-sm"><input required type="checkbox" checked={form.accepted} onChange={update('accepted')} className="mt-1" /><span>{t('Tôi xác nhận thông tin hồ sơ và đồng ý để FoodTrip liên hệ xác minh việc hợp tác.', 'I confirm these details and agree to FoodTrip contacting me to verify this partnership.')} <Link to="/privacy" target="_blank" rel="noopener noreferrer" className="text-chili underline">{t('Quyền riêng tư', 'Privacy')}</Link></span></label>
      </div>}
      {error && <p role="alert" className="mt-4 text-sm text-chili">{error}</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        {step > 1 && <button type="button" disabled={busy} onClick={() => setStep(step - 1)} className="rounded-full border border-line-strong px-5 py-2.5">{t('Quay lại', 'Back')}</button>}
        <button type="submit" disabled={busy} className={button}>{busy ? t('Đang gửi…', 'Submitting…') : step < 3 ? t('Tiếp tục', 'Continue') : t('Gửi hồ sơ hợp tác', 'Submit application')}</button>
        {onCancel && <button type="button" disabled={busy} onClick={onCancel} className="px-3 text-sm underline">{t('Đóng', 'Close')}</button>}
      </div>
    </form>
  )
}

export function BusApplicationDetails({ operatorId, lang = 'vi' }) {
  const [state, setState] = useState({ loading: true })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    setState({ loading: true })
    getBusApplication(operatorId).then((data) => { if (live) setState({ data }) }).catch((error) => { if (live) setState({ error }) })
    return () => { live = false }
  }, [operatorId, attempt])
  const t = (vi, en) => lang === 'vi' ? vi : en
  if (state.loading) return <Spinner label="…" />
  if (state.error) return <div role="alert"><p>{busError(state.error, lang)}</p><button type="button" className="mt-2 text-chili underline" onClick={() => setAttempt(attempt + 1)}>{t('Thử lại', 'Retry')}</button></div>
  const { profile, history } = state.data
  const actions = { submitted: t('Đã gửi hồ sơ', 'Submitted'), updated: t('Đã bổ sung hồ sơ', 'Updated'), resubmitted: t('Đã gửi lại hồ sơ', 'Resubmitted'), approved: t('Đã duyệt', 'Approved'), rejected: t('Cần điều chỉnh hồ sơ', 'Application rejected'), suspended: t('Tạm khoá hợp tác', 'Suspended') }
  return <div className="mt-4 space-y-4 border-t border-line pt-4 text-sm">
    {!profile && <p className="text-ink-muted">{t('Hồ sơ chưa bổ sung thông tin hợp tác mới. Có thể yêu cầu nhà xe cập nhật trước khi duyệt.', 'This application has no extended partnership details yet. Ask the operator to update it before approval if needed.')}</p>}
    {profile && <dl className="grid gap-3 [overflow-wrap:anywhere] sm:grid-cols-2">
      <div><dt className="text-ink-muted">{t('Đơn vị kinh doanh', 'Business')}</dt><dd>{profile.legal_name}{profile.tax_code ? ` · ${profile.tax_code}` : ''}</dd></div>
      <div><dt className="text-ink-muted">{t('Liên hệ hợp tác', 'Partnership contact')}</dt><dd>{profile.contact_name} · {profile.contact_email}</dd></div>
      <div><dt className="text-ink-muted">{t('Quy mô / khu vực', 'Fleet / service area')}</dt><dd>{profile.fleet_size} {t('xe', 'coaches')} · {profile.service_area}</dd></div>
    </dl>}
    <h3 className="font-bold">{t('Lịch sử hồ sơ', 'Application history')}</h3>
    {history.length === 0 ? <p className="text-ink-muted">{t('Chưa có cập nhật hồ sơ.', 'No application updates yet.')}</p> : <ol className="space-y-2">{history.map((e) => <li key={e.id} className="border-l-2 border-line pl-3"><strong>{actions[e.action] ?? e.action}</strong> · {new Date(e.created_at).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: 'Asia/Ho_Chi_Minh' })}{e.note && <p className="mt-1 text-ink-muted">{e.note}</p>}</li>)}</ol>}
  </div>
}
