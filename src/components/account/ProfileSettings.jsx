import { useState } from 'react'
import PasswordStrength from '../auth/PasswordStrength.jsx'
import { CheckCircle, EnvelopeSimple, LockSimple, UserCircle } from '@phosphor-icons/react'
import { useAuth } from '../../auth/AuthContext.jsx'
import AvatarPicker from './AvatarPicker.jsx'
import { useToast } from '../ui/Toast.jsx'
import { emailError, hasPassword, NAME_MAX, PASSWORD_MIN, passwordError, profileError, profileOf, profileUpdate } from '../../lib/profile.js'

const FIELD = 'mt-1.5 block w-full rounded-xl border border-line-strong bg-paper px-3.5 py-2.5 text-md text-ink outline-none focus:border-chili'
const PRIMARY = 'inline-flex min-h-11 items-center justify-center rounded-full bg-chili px-5 py-2.5 font-display text-sm font-semibold text-chili-ink disabled:opacity-50'

const COPY = {
  vi: {
    title: 'Thông tin cá nhân', hint: 'Dùng để điền sẵn khi bạn đặt phòng hoặc giữ chỗ tour. Chỉ bạn xem và sửa được.',
    name: 'Họ tên', phone: 'Số điện thoại (không bắt buộc)', phoneHint: 'Số di động Việt Nam, ví dụ 0901234567.', save: 'Lưu thông tin', saving: 'Đang lưu…', saved: 'Đã lưu thông tin.',
    emailTitle: 'Email đăng nhập', current: 'Email hiện tại', newEmail: 'Email mới', changeEmail: 'Đổi email', sending: 'Đang gửi…',
    emailSent: (e) => `Đã gửi liên kết xác nhận đến ${e}. Email chỉ đổi sau khi bạn mở liên kết đó; có thể bạn cũng cần xác nhận từ email cũ.`,
    pendingEmail: (e) => `Đang chờ xác nhận đổi sang ${e}.`,
    passwordTitle: 'Mật khẩu', password: 'Mật khẩu mới', confirm: 'Nhập lại mật khẩu mới', changePassword: 'Đổi mật khẩu', passwordSaved: 'Đã đổi mật khẩu.',
    passwordHint: `Ít nhất ${PASSWORD_MIN} ký tự, có chữ cái và chữ số.`, noPassword: 'Bạn đăng nhập bằng Google hoặc Facebook nên tài khoản không có mật khẩu FoodTrip để đổi.',
    errors: {
      name: `Nhập họ tên từ 2 đến ${NAME_MAX} ký tự.`, phone: 'Số điện thoại chưa đúng. Dùng số di động Việt Nam, ví dụ 0901234567.',
      email: 'Email chưa đúng định dạng.', 'same-email': 'Đây đã là email hiện tại của bạn.', email_exists: 'Email này đã thuộc một tài khoản khác.',
      password: `Mật khẩu cần ít nhất ${PASSWORD_MIN} ký tự, có chữ cái và chữ số, không phải mật khẩu phổ biến.`, confirm: 'Hai lần nhập mật khẩu chưa khớp.',
      same_password: 'Mật khẩu mới cần khác mật khẩu hiện tại.', weak_password: 'Mật khẩu quá yếu, hãy chọn mật khẩu dài hơn.',
      reauthentication_needed: 'Vì lý do bảo mật, hãy đăng xuất rồi đăng nhập lại trước khi đổi mật khẩu.',
      over_email_send_rate_limit: 'Bạn vừa yêu cầu quá nhiều lần. Hãy thử lại sau ít phút.',
      fallback: 'Chưa lưu được. Hãy thử lại sau.',
    },
  },
  en: {
    title: 'Personal details', hint: 'Used to prefill your bookings and tour reservations. Only you can see and change them.',
    name: 'Full name', phone: 'Phone number (optional)', phoneHint: 'A Vietnamese mobile number, e.g. 0901234567.', save: 'Save details', saving: 'Saving…', saved: 'Details saved.',
    emailTitle: 'Sign-in email', current: 'Current email', newEmail: 'New email', changeEmail: 'Change email', sending: 'Sending…',
    emailSent: (e) => `A confirmation link was sent to ${e}. Your email changes only once you open it; you may also need to confirm from your current address.`,
    pendingEmail: (e) => `Waiting for confirmation to change to ${e}.`,
    passwordTitle: 'Password', password: 'New password', confirm: 'Repeat new password', changePassword: 'Change password', passwordSaved: 'Password changed.',
    passwordHint: `At least ${PASSWORD_MIN} characters, with letters and digits.`, noPassword: 'You sign in with Google or Facebook, so there is no FoodTrip password to change.',
    errors: {
      name: `Enter a name of 2 to ${NAME_MAX} characters.`, phone: 'That phone number does not look right. Use a Vietnamese mobile, e.g. 0901234567.',
      email: 'That is not a valid email address.', 'same-email': 'That is already your email.', email_exists: 'That email belongs to another account.',
      password: `Use at least ${PASSWORD_MIN} characters with letters and digits, not a common password.`, confirm: 'The two passwords do not match.',
      same_password: 'Choose a password different from your current one.', weak_password: 'That password is too weak; choose a longer one.',
      reauthentication_needed: 'For your security, sign out and back in before changing your password.',
      over_email_send_rate_limit: 'Too many requests. Please try again in a few minutes.',
      fallback: 'Could not save. Please try again later.',
    },
  },
}

function Message({ status, done, c }) {
  if (status.state === 'done') return <p role="status" className="flex items-start gap-1.5 text-sm text-herb"><CheckCircle size={16} className="mt-0.5 shrink-0" />{done}</p>
  if (status.state === 'error') return <p role="alert" className="text-sm text-chili">{c.errors[status.error] ?? c.errors.fallback}</p>
  return null
}

export default function ProfileSettings({ lang }) {
  const c = COPY[lang] ?? COPY.vi
  const { user, updateProfile, changeEmail, changePassword } = useAuth()
  const toast = useToast()
  const [details, setDetails] = useState(() => profileOf(user))
  const [detailStatus, setDetailStatus] = useState({ state: 'idle' })
  const [email, setEmail] = useState('')
  const [emailStatus, setEmailStatus] = useState({ state: 'idle' })
  const [sentTo, setSentTo] = useState('')
  const [password, setPassword] = useState({ next: '', confirm: '' })
  const [passwordStatus, setPasswordStatus] = useState({ state: 'idle' })
  if (!user) return null

  async function saveDetails(e) {
    e.preventDefault()
    const problem = profileError(details)
    if (problem) return setDetailStatus({ state: 'error', error: problem })
    setDetailStatus({ state: 'busy' })
    const { error } = await updateProfile(profileUpdate(details))
    setDetailStatus(error ? { state: 'error', error } : { state: 'idle' })
    if (!error) toast.success(c.saved)
  }
  async function saveEmail(e) {
    e.preventDefault()
    const problem = emailError(email, user.email)
    if (problem) return setEmailStatus({ state: 'error', error: problem })
    setEmailStatus({ state: 'busy' })
    const { error } = await changeEmail(email)
    if (error) return setEmailStatus({ state: 'error', error })
    setSentTo(email.trim()); setEmail(''); setEmailStatus({ state: 'done' })
    toast.info(lang === 'en' ? 'Confirmation link sent. Open it to finish changing your email.' : 'Đã gửi liên kết xác nhận. Mở liên kết để hoàn tất đổi email.')
  }
  async function savePassword(e) {
    e.preventDefault()
    const problem = passwordError(password.next, password.confirm)
    if (problem) return setPasswordStatus({ state: 'error', error: problem })
    setPasswordStatus({ state: 'busy' })
    const { error } = await changePassword(password.next)
    if (error) return setPasswordStatus({ state: 'error', error })
    setPassword({ next: '', confirm: '' }); setPasswordStatus({ state: 'idle' })
    toast.success(c.passwordSaved)
  }
  // Typing clears the last result, but never a save still in flight.
  const idle = (s) => (s.state === 'busy' ? s : { state: 'idle' })
  const editDetail = (key) => (e) => { setDetails((v) => ({ ...v, [key]: e.target.value })); setDetailStatus(idle) }
  const editPassword = (key) => (e) => { setPassword((v) => ({ ...v, [key]: e.target.value })); setPasswordStatus(idle) }

  return (
    <section className="mt-9" aria-labelledby="profile-title">
      <h2 id="profile-title" className="scroll-mt-28 text-xl font-bold">{c.title}</h2>
      <p className="mt-1 text-sm text-ink-muted">{c.hint}</p>
      <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <form onSubmit={saveDetails} noValidate className="md:col-span-2 lg:col-span-1 flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
          <h3 className="flex items-center gap-2 font-bold"><UserCircle size={20} className="text-herb" />{lang === 'vi' ? 'Hồ sơ liên hệ' : 'Contact details'}</h3>
          <AvatarPicker lang={lang} />
          <label className="text-sm font-semibold">{c.name}<input className={FIELD} autoComplete="name" maxLength={NAME_MAX} value={details.name} onChange={editDetail('name')} aria-invalid={detailStatus.error === 'name'} /></label>
          <label className="text-sm font-semibold">{c.phone}<input className={FIELD} type="tel" inputMode="tel" autoComplete="tel" maxLength={16} value={details.phone} onChange={editDetail('phone')} aria-invalid={detailStatus.error === 'phone'} aria-describedby="profile-phone-hint" /></label>
          <p id="profile-phone-hint" className="-mt-1 text-xs text-ink-muted">{c.phoneHint}</p>
          <Message status={detailStatus} done={c.saved} c={c} />
          <button className={`${PRIMARY} mt-auto self-start`} disabled={detailStatus.state === 'busy'}>{detailStatus.state === 'busy' ? c.saving : c.save}</button>
        </form>

        <form onSubmit={saveEmail} noValidate className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
          <h3 className="flex items-center gap-2 font-bold"><EnvelopeSimple size={20} className="text-herb" />{c.emailTitle}</h3>
          <p className="text-sm"><span className="text-ink-muted">{c.current}: </span><span className="break-all font-semibold">{user.email}</span></p>
          {user.new_email && emailStatus.state !== 'done' && <p className="text-sm text-ink-muted">{c.pendingEmail(user.new_email)}</p>}
          <label className="text-sm font-semibold">{c.newEmail}<input className={FIELD} type="email" autoComplete="email" maxLength={200} value={email} onChange={(e) => { setEmail(e.target.value); setEmailStatus(idle) }} aria-invalid={['email', 'same-email', 'email_exists'].includes(emailStatus.error)} /></label>
          <Message status={emailStatus} done={c.emailSent(sentTo)} c={c} />
          <button className={`${PRIMARY} mt-auto self-start`} disabled={emailStatus.state === 'busy' || !email.trim()}>{emailStatus.state === 'busy' ? c.sending : c.changeEmail}</button>
        </form>

        <form onSubmit={savePassword} noValidate className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
          <h3 className="flex items-center gap-2 font-bold"><LockSimple size={20} className="text-herb" />{c.passwordTitle}</h3>
          {hasPassword(user) ? <>
            <label className="text-sm font-semibold">{c.password}<input className={FIELD} type="password" autoComplete="new-password" value={password.next} onChange={editPassword('next')} aria-invalid={passwordStatus.error === 'password'} aria-describedby="profile-password-hint" /></label>
            <div className="-mt-1"><PasswordStrength id="profile-password-hint" password={password.next} email={user?.email} lang={lang} /></div>
            <label className="text-sm font-semibold">{c.confirm}<input className={FIELD} type="password" autoComplete="new-password" value={password.confirm} onChange={editPassword('confirm')} aria-invalid={passwordStatus.error === 'confirm'} /></label>
            <Message status={passwordStatus} done={c.passwordSaved} c={c} />
            <button className={`${PRIMARY} mt-auto self-start`} disabled={passwordStatus.state === 'busy' || !password.next}>{passwordStatus.state === 'busy' ? c.saving : c.changePassword}</button>
          </> : <p className="text-sm text-ink-muted">{c.noPassword}</p>}
        </form>
      </div>
    </section>
  )
}
