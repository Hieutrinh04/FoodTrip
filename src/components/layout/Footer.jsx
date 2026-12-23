import { memo, useState } from 'react'
import { useToast } from '../ui/Toast.jsx'
import { NavLink } from 'react-router-dom'
import { CaretDown, EnvelopeSimple, FacebookLogo, InstagramLogo, TiktokLogo, CheckCircle } from '@phosphor-icons/react'
import LogoMark from '../ui/LogoMark.jsx'
import Wordmark from '../ui/Wordmark.jsx'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { supabase, hasSupabase } from '../../lib/supabaseClient.js'

const CONTENT = {
  vi: {
    newsletterPlaceholder: 'Email của bạn',
    newsletterSuccess: 'Đã đăng ký! Cảm ơn bạn.',
    newsletterError: 'Có lỗi xảy ra, thử lại nhé.',
    newsletterDuplicate: 'Email này đã đăng ký rồi.',
    cols: [
      { title: 'Sản phẩm', links: [{ to: '/explore', label: 'Khám phá' }, { to: '/#thanh-pho', label: 'Các thành phố' }, { to: '/explore?view=3d', label: 'Khám phá 3D' }, { to: '/su-kien', label: 'Sự kiện ẩm thực' }, { to: '/uu-dai', label: 'Ưu đãi' }, { to: '/plan', label: 'Lịch trình' }, { to: '/tickets?type=bus', label: 'Vé xe khách' }, { to: '/tickets?type=flight', label: "Vé máy bay" }, { to: '/community', label: 'Cộng đồng du lịch' }] },
      { title: 'Công ty', links: [{ to: '/about', label: 'Về chúng tôi' }, { to: '/blog', label: 'Blog ẩm thực' }, { to: '/hop-tac', label: 'Hợp tác với FoodTrip' }] },
      { title: 'Hỗ trợ', links: [{ to: '/help', label: 'Trung tâm trợ giúp' }, { to: '/permissions', label: 'Vai trò & quyền truy cập' }, { to: '/contact', label: 'Liên hệ' }, { to: '/terms', label: 'Điều khoản' }, { to: '/privacy', label: 'Quyền riêng tư' }, { to: '/ghi-cong-anh', label: 'Nguồn ảnh' }] },
    ],
    bottom: '© 2026 FoodTrip',
  },
  en: {
    newsletterPlaceholder: 'Your email',
    newsletterSuccess: "You're subscribed! Thanks.",
    newsletterError: 'Something went wrong — please try again.',
    newsletterDuplicate: 'That email is already subscribed.',
    cols: [
      { title: 'Product', links: [{ to: '/explore', label: 'Explore' }, { to: '/#thanh-pho', label: 'Cities' }, { to: '/explore?view=3d', label: '3D explorer' }, { to: '/su-kien', label: 'Food events' }, { to: '/uu-dai', label: 'Offers' }, { to: '/plan', label: 'Itinerary' }, { to: '/tickets?type=bus', label: 'Bus tickets' }, { to: '/tickets?type=flight', label: "Flights" }, { to: '/community', label: 'Travel community' }] },
      { title: 'Company', links: [{ to: '/about', label: 'About us' }, { to: '/blog', label: 'Food blog' }, { to: '/hop-tac', label: 'Partner with FoodTrip' }] },
      { title: 'Support', links: [{ to: '/help', label: 'Help center' }, { to: '/permissions', label: 'Roles & permissions' }, { to: '/contact', label: 'Contact' }, { to: '/terms', label: 'Terms' }, { to: '/privacy', label: 'Privacy' }, { to: '/ghi-cong-anh', label: 'Photo credits' }] },
    ],
    bottom: '© 2026 FoodTrip',
  },
}

// Fill in a real profile URL to bring an icon back; an icon that links
// nowhere is worse than no icon.
const SOCIAL_LINKS = [
  { Icon: FacebookLogo, label: 'Facebook', href: null },
  { Icon: InstagramLogo, label: 'Instagram', href: null },
  { Icon: TiktokLogo, label: 'TikTok', href: null },
]

function Footer() {
  const toast = useToast()
  const { lang } = useLanguage()
  const c = CONTENT[lang]
  const [openGroup, setOpenGroup] = useState(null)
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState('idle') // idle | busy | success | error | duplicate

  async function handleSubscribe(e) {
    e.preventDefault()
    if (!email.trim() || status === 'busy') return
    if (!hasSupabase) {
      setStatus('error')
      return
    }
    setStatus('busy')
    try {
      const { error } = await supabase.from('newsletter_subscribers').insert({ email: email.trim() })
      if (error) { setStatus(error.code === '23505' ? 'duplicate' : 'error'); return }
      setStatus('success'); setEmail('')
      toast.success({ vi: 'Đăng ký nhận tin thành công.', en: 'Subscribed to the newsletter.' })
    } catch { setStatus('error') }
  }

  return (
    <footer className="no-print border-t border-line bg-surface pt-8 pb-6 font-display">
      <div className="max-w-[1180px] mx-auto px-5 md:px-8">
        <div className="grid gap-x-6 gap-y-1 md:grid-cols-[1.3fr_1fr_1fr_1fr]">
          {/* Full width on phones: in half a column the email box was too
              narrow to show its own placeholder. */}
          <div className="mb-3 min-w-0 md:mb-0">
            <div className="flex items-center gap-2 font-display font-bold text-xl mb-3">
              <LogoMark size={26} />
              <Wordmark />
            </div>
            <form className="flex gap-2 max-w-[340px]" onSubmit={handleSubscribe}>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={lang === 'vi' ? 'Nhập email nhận tin' : 'Email for updates'}
                aria-label={c.newsletterPlaceholder}
                className="flex-1 min-w-0 px-3.5 py-[11px] rounded-full border-[1.5px] border-line-strong bg-transparent text-md placeholder:text-ink-faint"
              />
              <button
                type="submit"
                disabled={status === 'busy'}
                aria-label={lang === 'vi' ? 'Đăng ký nhận tin' : 'Subscribe to updates'}
                className="flex items-center justify-center w-11 h-11 shrink-0 rounded-full bg-chili text-chili-ink disabled:opacity-60"
              >
                {status === 'success' ? <CheckCircle size={16} /> : <EnvelopeSimple size={16} />}
              </button>
            </form>
            {status === 'success' && <p className="text-sm text-herb font-medium mt-2">{c.newsletterSuccess}</p>}
            {status === 'duplicate' && <p className="text-sm text-lantern font-medium mt-2">{c.newsletterDuplicate}</p>}
            {status === 'error' && <p className="text-sm text-chili font-medium mt-2">{c.newsletterError}</p>}
          </div>

          {c.cols.map((col, i) => (
            <div key={col.title} className="border-t border-line md:border-0">
              <h4 className="mb-3 hidden font-bold md:block">{col.title}</h4>
              <button type="button" className="flex min-h-11 w-full items-center justify-between font-bold md:hidden"
                aria-expanded={openGroup === i} aria-controls={'footer-links-' + i}
                onClick={() => setOpenGroup(openGroup === i ? null : i)}>
                {col.title}<CaretDown aria-hidden size={17} className={openGroup === i ? 'rotate-180' : ''} />
              </button>
              <ul id={'footer-links-' + i} className={openGroup === i ? 'block' : 'hidden md:block'}>
                {col.links.map((l) => (
                  <li key={l.label}>
                    <NavLink to={l.to} className="inline-flex min-h-11 items-center text-sm md:min-h-9 text-ink-muted hover:text-chili transition-colors">{l.label}</NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex justify-between items-center flex-wrap gap-3 mt-7 pt-5 border-t border-line text-sm text-ink-faint">
          <span>{c.bottom}</span>
          <div className="flex gap-3 empty:hidden">
            {SOCIAL_LINKS.filter((s) => s.href).map(({ Icon, label, href }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noreferrer"
                aria-label={label}
                className="w-9 h-9 rounded-full border-[1.5px] border-line-strong flex items-center justify-center hover:border-chili hover:text-chili transition-colors"
              >
                <Icon size={16} />
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  )
}

export default memo(Footer)
