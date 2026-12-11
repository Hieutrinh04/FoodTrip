import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { WarningCircle } from '@phosphor-icons/react'
import { useAuth } from '../../auth/AuthContext.jsx'

const COPY = {
  vi: {
    title: 'Xoá tài khoản',
    what: 'Xoá vĩnh viễn tài khoản cùng lịch trình, địa điểm đã lưu, bài viết, bình luận, đánh giá, ảnh đại diện và thông báo của bạn. Không thể khôi phục.',
    checking: 'Đang kiểm tra tài khoản…', checkFailed: 'Chưa kiểm tra được tài khoản. Hãy tải lại trang.',
    blocked: 'Tài khoản chưa xoá được vì:',
    blockers: {
      admin: 'Bạn đang là quản trị viên. Nhờ một quản trị viên khác gỡ quyền trước.',
      'stay-partner': 'Bạn đang là chủ hoặc nhân viên của một cơ sở lưu trú. Hãy chuyển quyền hoặc rời cơ sở trước.',
      'tour-partner': 'Bạn đang thuộc hoặc đã đăng ký một đơn vị tour. Hãy rời đơn vị hoặc liên hệ hỗ trợ.',
      'booking-active': 'Bạn có đơn đặt phòng đang chờ thanh toán. Hãy huỷ đơn hoặc đợi đơn hết hạn.',
      'booking-record': 'Bạn có đơn đặt phòng đã thanh toán hoặc đã hoàn tiền. Đơn này là chứng từ của khách sạn và kế toán, nên cần liên hệ hỗ trợ để xử lý.',
      'tour-record': 'Bạn có yêu cầu giữ chỗ tour. Đây là chứng từ của đơn vị tour, nên cần liên hệ hỗ trợ để xử lý.',
      'bus-partner': 'Bạn đang thuộc hoặc đã đăng ký một nhà xe. Hãy rời nhà xe hoặc liên hệ hỗ trợ.',
      'bus-record': 'Bạn có vé xe đã đặt. Đây là chứng từ của nhà xe, nên cần liên hệ hỗ trợ để xử lý.',
    },
    contact: 'Liên hệ hỗ trợ', confirmLabel: (e) => `Nhập email ${e} để xác nhận`,
    submit: 'Xoá vĩnh viễn tài khoản', deleting: 'Đang xoá…', ask: 'Xoá vĩnh viễn tài khoản này? Không thể hoàn tác.',
    errors: { 'confirm-mismatch': 'Email nhập vào chưa khớp với email tài khoản.', 'auth-required': 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.', fallback: 'Chưa xoá được tài khoản. Hãy thử lại sau hoặc liên hệ hỗ trợ.' },
  },
  en: {
    title: 'Delete account',
    what: 'Permanently delete your account with its trips, saved places, posts, comments, reviews, profile photo and notifications. This cannot be undone.',
    checking: 'Checking your account…', checkFailed: 'Could not check your account. Please reload the page.',
    blocked: 'Your account cannot be deleted yet:',
    blockers: {
      admin: 'You are an administrator. Ask another administrator to remove that role first.',
      'stay-partner': 'You are an owner or staff member of a property. Hand it over or leave it first.',
      'tour-partner': 'You belong to, or applied as, a tour operator. Leave it or contact support.',
      'booking-active': 'You have a room booking waiting for payment. Cancel it or let it expire.',
      'booking-record': 'You have a paid or refunded room booking. It is a record for the hotel and the accounts, so contact support to handle it.',
      'tour-record': 'You have a tour reservation. It is a record for the operator, so contact support to handle it.',
      'bus-partner': 'You belong to, or applied as, a bus operator. Leave it or contact support.',
      'bus-record': 'You have bus tickets. They are a record for the operator, so contact support to handle them.',
    },
    contact: 'Contact support', confirmLabel: (e) => `Type ${e} to confirm`,
    submit: 'Permanently delete my account', deleting: 'Deleting…', ask: 'Permanently delete this account? This cannot be undone.',
    errors: { 'confirm-mismatch': 'That email does not match your account.', 'auth-required': 'Your session has expired. Please sign in again.', fallback: 'Could not delete the account. Try again later or contact support.' },
  },
}

/** The danger zone: explains what goes, lists what must be settled first, then deletes. */
export default function DeleteAccount({ lang }) {
  const c = COPY[lang] ?? COPY.vi
  const { user, accountDeletionBlockers, deleteAccount } = useAuth()
  const navigate = useNavigate()
  const [check, setCheck] = useState({ state: 'loading', blockers: [] })
  const [confirm, setConfirm] = useState('')
  const [status, setStatus] = useState({ state: 'idle' })

  useEffect(() => {
    let active = true
    accountDeletionBlockers().then(({ error, blockers }) => { if (active) setCheck({ state: error ? 'error' : 'ready', blockers }) })
    return () => { active = false }
  }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const matches = confirm.trim().toLowerCase() === String(user?.email ?? '').toLowerCase()
  const blocked = check.blockers.length > 0

  async function submit(e) {
    e.preventDefault()
    if (!matches || blocked || !window.confirm(c.ask)) return
    setStatus({ state: 'busy' })
    const result = await deleteAccount(confirm)
    if (!result.error) return navigate('/', { replace: true })
    if (result.blockers?.length) setCheck({ state: 'ready', blockers: result.blockers })
    setStatus({ state: 'error', error: result.error })
  }

  return (
    <section className="mt-9" aria-labelledby="delete-account-title">
      <form onSubmit={submit} noValidate className="grid gap-3 rounded-2xl border border-chili/40 bg-chili/5 p-5">
        <h2 id="delete-account-title" className="flex items-center gap-2 text-xl font-bold text-chili"><WarningCircle size={22} />{c.title}</h2>
        <p className="max-w-[70ch] text-sm text-ink-muted">{c.what}</p>
        {check.state === 'loading' && <p role="status" className="text-sm text-ink-muted">{c.checking}</p>}
        {check.state === 'error' && <p role="alert" className="text-sm text-chili">{c.checkFailed}</p>}
        {blocked && (
          <div role="alert" className="grid gap-2 rounded-xl border border-line-strong bg-surface p-4 text-sm">
            <p className="font-semibold">{c.blocked}</p>
            <ul className="grid list-disc gap-1 pl-5">{check.blockers.map((b) => <li key={b}>{c.blockers[b] ?? b}</li>)}</ul>
            <Link to="/contact" className="justify-self-start font-semibold text-chili underline">{c.contact}</Link>
          </div>
        )}
        {check.state === 'ready' && !blocked && <>
          <label className="max-w-md text-sm font-semibold">{c.confirmLabel(user?.email)}
            <input type="email" autoComplete="off" value={confirm} onChange={(e) => { setConfirm(e.target.value); setStatus({ state: 'idle' }) }} className="mt-1.5 block w-full rounded-xl border border-line-strong bg-paper px-3.5 py-2.5 text-md text-ink outline-none focus:border-chili" />
          </label>
          {status.state === 'error' && <p role="alert" className="text-sm text-chili">{c.errors[status.error] ?? c.errors.fallback}</p>}
          <button disabled={!matches || status.state === 'busy'} className="inline-flex min-h-11 items-center justify-center justify-self-start rounded-full border border-chili bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink disabled:opacity-50">
            {status.state === 'busy' ? c.deleting : c.submit}
          </button>
        </>}
      </form>
    </section>
  )
}
