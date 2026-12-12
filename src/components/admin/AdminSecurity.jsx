import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle, Info, LockKey, ShieldCheck, WarningCircle } from '@phosphor-icons/react'
import { getSecurityOverview } from '../../lib/admin.js'
import { ChartCard, SegmentedBar } from '../charts/Charts.jsx'
import Spinner from '../ui/Spinner.jsx'
import { BUTTON } from '../ui/buttonStyles.js'

// The response headers the deployed site must send (scripts/securityHeaders.mjs).
const HEADERS = [
  ['content-security-policy', 'Content-Security-Policy', 'Chỉ chạy mã của FoodTrip; chặn script lạ (XSS).', 'Only FoodTrip code runs; foreign scripts (XSS) are blocked.'],
  ['strict-transport-security', 'Strict-Transport-Security', 'Luôn dùng HTTPS.', 'Always HTTPS.'],
  ['x-frame-options', 'X-Frame-Options', 'Không cho trang khác nhúng FoodTrip (clickjacking).', 'No other site may frame FoodTrip (clickjacking).'],
  ['x-content-type-options', 'X-Content-Type-Options', 'Trình duyệt không đoán sai loại tệp.', 'Browsers never guess file types.'],
  ['referrer-policy', 'Referrer-Policy', 'Không lộ đường dẫn đầy đủ sang trang khác.', 'Full addresses are not leaked to other sites.'],
  ['permissions-policy', 'Permissions-Policy', 'Tắt camera, micro, thanh toán trình duyệt; vị trí chỉ cho FoodTrip.', 'Camera, microphone and browser payments off; location for FoodTrip only.'],
]

// What protects the site, and where. Each line names the real mechanism.
const MEASURES = [
  ['Phân quyền dữ liệu từng dòng (RLS) trên mọi bảng; khách, đối tác, nhân viên, quản trị chỉ thấy phần của mình.', 'Row level security on every table: guests, partners, staff and admins see only their own part.'],
  ['Xác thực 2 bước (TOTP) cho tài khoản; quản trị viên đã bật thì phải nhập mã mới vào được dữ liệu quản trị.', 'Two-step sign-in (TOTP); an admin who has it on needs the code to reach admin data.'],
  ['Mật khẩu ít nhất 8 ký tự, có chữ và số, chặn mật khẩu phổ biến; Supabase lưu mật khẩu dạng băm bcrypt.', 'Passwords: 8+ characters with letters and digits, common ones refused; Supabase stores bcrypt hashes.'],
  ['Giới hạn số lần đăng nhập, đăng ký, gửi email của Supabase Auth chống dò mật khẩu và spam.', 'Supabase Auth rate limits on sign-in, sign-up and email stop password guessing and spam.'],
  ['Webhook thanh toán SePay chỉ nhận khi đúng API key; số tiền, mã đơn được kiểm tra trên máy chủ.', 'The SePay payment webhook needs its API key; amount and booking code are checked on the server.'],
  ['Khoá bí mật (Gemini, SePay, Resend…) chỉ nằm trong Edge Functions, không có trong mã trình duyệt.', 'Secrets (Gemini, SePay, Resend…) live only in Edge Functions, never in browser code.'],
  ['Phiên quản trị tự đăng xuất sau 30 phút không thao tác; có nút đăng xuất khỏi mọi thiết bị.', 'Admin sessions sign out after 30 idle minutes; users can sign out on every device.'],
  ['Mọi thao tác quản trị được ghi vào Nhật ký; người dùng có thể báo cáo nội dung vi phạm.', 'Every admin action is written to the activity log; users can report abusive content.'],
]

/** The admin Security tab: who has two-step sign-in, data protection, live response headers, and the measures in place. */
export default function AdminSecurity({ t }) {
  const [state, setState] = useState({ status: 'loading', data: null })
  const [headers, setHeaders] = useState(null)
  const load = useCallback(() => {
    setState({ status: 'loading', data: null })
    getSecurityOverview().then((data) => setState({ status: 'ready', data })).catch(() => setState({ status: 'error', data: null }))
    fetch(`${window.location.origin}/`, { cache: 'no-store' })
      .then((r) => setHeaders(Object.fromEntries(HEADERS.map(([key]) => [key, r.headers.get(key)]))))
      .catch(() => setHeaders({}))
  }, [])
  useEffect(load, [load])

  if (state.status === 'loading') return <Spinner label={t('Đang kiểm tra bảo mật…', 'Checking security…')} />
  if (state.status === 'error') return <div className="rounded-2xl border border-chili/40 bg-surface p-5 text-sm"><p>{t('Chưa tải được thông tin bảo mật. Có thể migration bảo mật chưa được áp dụng.', 'Could not load the security overview. The security migration may not be applied yet.')}</p><button type="button" onClick={load} className={`${BUTTON} mt-3`}>{t('Thử lại', 'Retry')}</button></div>

  const d = state.data
  const adminsWithMfa = d.admins.filter((a) => a.mfa).length
  const sentHeaders = headers ? HEADERS.filter(([key]) => headers[key]).length : 0
  const cards = [
    { label: t('Quản trị viên bật 2 bước', 'Admins with two-step'), value: `${adminsWithMfa}/${d.admins.length}`, ok: adminsWithMfa === d.admins.length },
    { label: t('Bảng có RLS', 'Tables with RLS'), value: `${d.tables - d.tables_without_rls.length}/${d.tables}`, ok: d.tables_without_rls.length === 0 },
    { label: t('Quy tắc phân quyền', 'Access policies'), value: d.policies, ok: true },
    { label: t('Header bảo mật', 'Security headers'), value: headers ? `${sentHeaders}/${HEADERS.length}` : '…', ok: sentHeaders === HEADERS.length },
  ]
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className={`rounded-2xl border bg-surface p-4 ${c.ok ? 'border-line' : 'border-lantern/60'}`}>
            <div className="flex items-center gap-1.5 font-utility text-micro uppercase tracking-wide text-ink-faint">{c.ok ? <CheckCircle size={13} weight="fill" className="text-herb" /> : <WarningCircle size={13} weight="fill" className="text-lantern" />}{c.label}</div>
            <div className="mt-1.5 font-utility text-2xl font-bold">{c.value}</div>
          </div>
        ))}
      </div>

      {d.session_aal !== 'aal2' && <p className="flex items-start gap-2 rounded-2xl border border-lantern/50 bg-lantern/10 px-4 py-3 text-sm"><LockKey size={18} className="mt-0.5 shrink-0 text-lantern" /><span>{t('Phiên này chưa qua xác thực 2 bước. Hãy bật xác thực 2 bước cho tài khoản quản trị trong', 'This session has not passed two-step sign-in. Turn it on for admin accounts in')} <Link to="/account" className="font-semibold text-chili underline">{t('Tài khoản → Bảo mật tài khoản', 'Account → Account security')}</Link>.</span></p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard t={t} title={t('Tài khoản dùng xác thực 2 bước', 'Accounts with two-step sign-in')} value={`${d.mfa_users}/${d.users}`} note={t('Tất cả tài khoản FoodTrip', 'All FoodTrip accounts')}
          columns={[t('Nhóm', 'Group'), t('Tài khoản', 'Accounts')]} rows={[[t('Đã bật', 'On'), d.mfa_users], [t('Chưa bật', 'Off'), d.users - d.mfa_users]]}>
          <SegmentedBar t={t} parts={[{ key: 'on', label: t('Đã bật 2 bước', 'Two-step on'), value: d.mfa_users, slot: 6 }, { key: 'off', label: t('Chỉ mật khẩu', 'Password only'), value: Math.max(0, d.users - d.mfa_users), slot: 4 }]} ariaLabel={t(`${d.mfa_users} trên ${d.users} tài khoản đã bật xác thực 2 bước`, `${d.mfa_users} of ${d.users} accounts use two-step sign-in`)} />
        </ChartCard>
        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <h3 className="font-utility text-xs font-bold uppercase tracking-wide text-ink-faint">{t('Quản trị viên', 'Administrators')}</h3>
          <ul className="mt-3 divide-y divide-line">
            {d.admins.map((a) => (
              <li key={a.email} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span className="min-w-0 break-all">{a.email}<span className="block text-2xs text-ink-faint">{a.last_sign_in_at ? t(`Đăng nhập gần nhất: ${new Date(a.last_sign_in_at).toLocaleString('vi-VN')}`, `Last sign-in: ${new Date(a.last_sign_in_at).toLocaleString('en-GB')}`) : t('Chưa đăng nhập', 'Never signed in')}</span></span>
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-utility text-2xs font-bold ${a.mfa ? 'bg-herb/15 text-herb' : 'bg-lantern/20 text-lantern'}`}>{a.mfa ? <><ShieldCheck size={12} weight="fill" />{t('Có 2 bước', 'Two-step')}</> : <><WarningCircle size={12} weight="fill" />{t('Chỉ mật khẩu', 'Password only')}</>}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h3 className="font-utility text-xs font-bold uppercase tracking-wide text-ink-faint">{t('Header bảo mật của trang đang mở', 'Security headers of this deployment')}</h3>
        {headers && sentHeaders === 0 && <p className="mt-2 flex items-start gap-1.5 text-sm text-ink-muted"><Info size={16} className="mt-0.5 shrink-0" />{t('Máy chủ phát triển (npm run dev) không gửi các header này; bản triển khai trên Vercel/Cloudflare và npm run preview thì có.', 'The dev server (npm run dev) does not send these; the Vercel/Cloudflare deployment and npm run preview do.')}</p>}
        <ul className="mt-3 grid gap-2 md:grid-cols-2">
          {HEADERS.map(([key, name, vi, en]) => (
            <li key={key} className="flex items-start gap-2 rounded-xl border border-line px-3 py-2.5 text-sm">
              {headers?.[key] ? <CheckCircle size={17} weight="fill" className="mt-0.5 shrink-0 text-herb" /> : <WarningCircle size={17} weight="fill" className="mt-0.5 shrink-0 text-ink-faint" />}
              <span className="min-w-0"><span className="block font-utility text-xs font-bold">{name}</span><span className="text-xs text-ink-muted">{t(vi, en)}</span></span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h3 className="font-utility text-xs font-bold uppercase tracking-wide text-ink-faint">{t('Các lớp bảo vệ đang áp dụng', 'Protections in place')}</h3>
        <ul className="mt-3 space-y-2">
          {MEASURES.map(([vi, en]) => <li key={vi} className="flex items-start gap-2 text-sm"><ShieldCheck size={17} weight="duotone" className="mt-0.5 shrink-0 text-herb" />{t(vi, en)}</li>)}
        </ul>
        {d.tables_without_rls.length > 0 && <p className="mt-3 text-sm text-chili">{t('Bảng chưa bật RLS:', 'Tables without RLS:')} {d.tables_without_rls.join(', ')}</p>}
      </section>
    </div>
  )
}
