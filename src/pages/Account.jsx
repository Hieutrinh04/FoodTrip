import { personalPage } from '../components/account/PersonalPage.jsx'
import { avatarOf } from '../lib/avatar.js'
import { isZaloAccount, profileOf } from '../lib/profile.js'
import { Link, useLocation } from 'react-router-dom'
import { ArrowRight, Buildings, Bus, Compass, Flag, MapTrifold, BookmarkSimple, Ticket, ArrowsClockwise, ShieldCheck, UserCircle, Handshake, Lifebuoy } from '@phosphor-icons/react'
import { useAuth } from '../auth/AuthContext.jsx'
import { useAccess } from '../auth/AccessContext.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { accountWorkspaces, workspaceRole } from '../lib/workspaces.js'
import PortalLoadState from '../components/portal/PortalLoadState.jsx'
import ProfileSettings from '../components/account/ProfileSettings.jsx'
import DeleteAccount from '../components/account/DeleteAccount.jsx'
import SecuritySettings from '../components/account/SecuritySettings.jsx'

const ICONS = { hotel: Buildings, tour: Compass, bus: Bus, guide: Flag, admin: ShieldCheck }
const HINTS = {
  bus_owner: ['Quản lý xe, tuyến, lịch chạy, vé, nhân viên và đối soát.', 'Manage coaches, routes, departures, tickets, staff and settlements.'],
  bus_staff: ['Xem hành khách và đánh dấu lên xe tại nhà xe được giao.', 'View passenger manifests and record boarding for your assigned operator.'],
  hotel_owner: ['Quản lý đặt phòng, kho phòng, hồ sơ, nhân sự và đối soát.', 'Manage bookings, rooms, profile, team and payouts.'],
  hotel_staff: ['Theo dõi đặt phòng và phục vụ khách tại cơ sở được giao.', 'Manage stays and serve guests at your assigned property.'],
  tour_owner: ['Quản lý tour, lịch khởi hành, đoàn khách, nhân sự và hoa hồng.', 'Manage tours, departures, guests, team and commission.'],
  tour_manager: ['Vận hành tour, lịch khởi hành và đơn giữ chỗ của đơn vị.', 'Operate tours, departures and reservations for your operator.'],
  guide: ['Xem lịch hướng dẫn, điểm hẹn và danh sách khách được giao.', 'See assigned departures, meeting points and guest lists.'],
  admin: ['Theo dõi hệ thống, duyệt đối tác và xử lý công việc quản trị.', 'Monitor the platform, review partners and handle administration.'],
}

export function WorkspaceCards({ entries, lang }) {
  const t = (vi, en) => lang === 'vi' ? vi : en
  return <div className="mt-4 grid gap-4 md:grid-cols-2">{entries.map((entry) => {
    const Icon = ICONS[entry.type] ?? UserCircle
    return <article key={entry.id} className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-start gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-herb/10 text-herb"><Icon size={24} /></span><div className="min-w-0"><p className="text-xs font-semibold text-ink-muted">{workspaceRole(entry, lang)}</p><h3 className="mt-1 break-words text-lg font-bold">{entry.label[lang]}</h3></div></div>
      <p className="mt-4 text-sm text-ink-muted">{t(...HINTS[entry.role])}</p>
      {entry.suspended && <p className="mt-3 rounded-xl bg-chili/10 p-3 text-sm text-chili">{t('Cơ sở tạm khoá. Vào cổng để xem thông tin và liên hệ hỗ trợ.', 'Property suspended. Open the portal for details and support.')}</p>}
      <Link to={entry.to} className="mt-5 inline-flex min-h-11 items-center justify-between gap-3 rounded-xl border border-line-strong px-4 py-2.5 text-sm font-semibold hover:border-chili hover:text-chili">{entry.type === 'guide' ? t('Xem đoàn của tôi', 'View my groups') : t('Vào khu vực làm việc', 'Open workspace')}<ArrowRight size={17} /></Link>
    </article>
  })}</div>
}

export default function Account() {
  const { user } = useAuth()
  const access = useAccess()
  const { lang } = useLanguage()
  const t = (vi, en) => lang === 'vi' ? vi : en
  const { hash } = useLocation()
  const photo = user && avatarOf(user)
  const name = user && profileOf(user).name
  const workspaces = accountWorkspaces(access).filter((e) => e.type !== 'personal')
  const personal = [
    { to: '/trips', icon: MapTrifold, title: t('Lịch trình của tôi', 'My trips'), hint: t('Tiếp tục, chia sẻ hoặc xuất chuyến đi đã lưu.', 'Continue, share or export a saved trip.') },
    { to: '/saved', icon: BookmarkSimple, title: t('Địa điểm đã lưu', 'Saved places'), hint: t('Tìm lại quán và điểm đến yêu thích.', 'Return to your favourite places.') },
    { to: '/bookings', icon: Ticket, title: t('Đặt chỗ của tôi', 'My bookings'), hint: t('Theo dõi phòng, tour, vé và thanh toán.', 'Track rooms, tours, tickets and payments.') },
  ]
  const shortcuts = [
    ['profile-title', UserCircle, t('Hồ sơ', 'Profile')],
    ['security-title', ShieldCheck, t('Bảo mật', 'Security')],
    ['workspaces-title', Buildings, t('Công việc', 'Work')],
    ['support-title', Lifebuoy, t('Hỗ trợ', 'Support')],
  ]
  return <div className={'portal-workspace stagger-in ' + personalPage}>
    <header className="mb-5 flex items-center gap-3">
      {photo
        ? <img src={photo} alt="" referrerPolicy="no-referrer" className="size-14 shrink-0 rounded-full object-cover" />
        : <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-herb text-xl font-bold text-herb-ink">{(name?.[0] || user?.email?.[0] || '?').toUpperCase()}</span>}
      <div className="min-w-0">
        <h1 className="text-2xl font-bold sm:text-3xl">{t('Tài khoản & công việc', 'Account & workspaces')}</h1>
        <p className="mt-1 text-sm text-ink-muted [overflow-wrap:anywhere]">{name && <strong>{name} · </strong>}{isZaloAccount(user) ? t('Đăng nhập bằng Zalo', 'Signed in with Zalo') : user?.email}</p>
      </div>
    </header>
    <nav aria-label={t('Mục tài khoản', 'Account sections')} className="mb-7 grid grid-cols-2 gap-1 rounded-2xl border border-line bg-surface p-1.5 sm:grid-cols-4">
      {shortcuts.map(([id, Icon, title]) => <Link key={id} to={'#'+id} aria-current={hash === '#'+id ? 'location' : undefined}
        className="flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors hover:bg-paper hover:text-chili aria-[current=location]:bg-paper aria-[current=location]:text-chili">
        <Icon weight="duotone" size={20} className="text-herb" />{title}
      </Link>)}
    </nav>
    <section aria-labelledby="personal-title">
      <h2 id="personal-title" className="text-xl font-bold">{t('Chuyến đi của bạn', 'Your travels')}</h2>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {personal.map(({ to, icon: Icon, title, hint }) => (
          <Link key={to} to={to} className="group flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-chili md:flex-wrap lg:flex-nowrap">
            <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${to === '/trips' ? 'bg-herb/10 text-herb' : to === '/saved' ? 'bg-lantern/15 text-ink-muted' : 'bg-chili/10 text-chili'}`}>
              <Icon weight="duotone" size={24} />
            </span>
            <span className="min-w-0 flex-1 md:basis-1/2 lg:basis-0">
              <span className="block font-bold group-hover:text-chili">{title}</span>
              <span className="mt-1 block text-sm text-ink-muted">{hint}</span>
            </span>
            <ArrowRight size={17} className="shrink-0 text-ink-muted group-hover:text-chili" />
          </Link>
        ))}
      </div>
    </section>
    <ProfileSettings key={user?.id} lang={lang} />
    <section className="mt-9" aria-labelledby="workspaces-title"><div className="flex flex-wrap items-center justify-between gap-3"><h2 id="workspaces-title" className="scroll-mt-28 text-xl font-bold">{t('Khu vực làm việc', 'Workspaces')}</h2><button type="button" disabled={access.status === 'loading'} onClick={access.refresh} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold disabled:opacity-50"><ArrowsClockwise size={17} />{t('Cập nhật quyền', 'Refresh access')}</button></div><p className="mt-2 text-sm text-ink-muted">{t('Chọn đúng cơ sở hoặc đơn vị để bắt đầu công việc.', 'Choose a property or operator to start work.')}</p>
      {access.status !== 'ready' ? <div className="mt-4"><PortalLoadState status={access.status} onRetry={access.refresh} /></div> : workspaces.length ? <WorkspaceCards entries={workspaces} lang={lang} /> : <div className="mt-4 rounded-2xl border border-dashed border-line-strong p-6"><p className="font-semibold">{t('Chưa có khu vực làm việc được phân công', 'No workspaces assigned yet')}</p><p className="mt-2 text-sm text-ink-muted">{t('Nếu bạn là nhân viên hoặc hướng dẫn viên, hãy nhờ chủ cơ sở/đơn vị thêm tài khoản này vào nhân sự.', 'If you are staff or a guide, ask your property or operator owner to add this account to their team.')}</p></div>}
    </section>
    <section className="mt-8 grid gap-4 sm:grid-cols-2"><div className="rounded-2xl border border-line bg-surface p-5"><Handshake size={22} className="text-herb" /><h2 className="mt-3 font-bold">{t('Đăng ký hoặc theo dõi hồ sơ đối tác', 'Partner applications')}</h2><p className="mt-2 text-sm text-ink-muted">{t('Dùng tài khoản hiện tại để đăng ký và theo dõi hồ sơ tại từng cổng đối tác.', 'Apply with this account and follow pending applications in the relevant portal.')}</p><div className="mt-4 flex flex-wrap gap-x-4 text-sm font-semibold text-chili [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center hover:[&_a]:underline"><Link to="/partner?view=application">{t('Cơ sở lưu trú →', 'Property →')}</Link><Link to="/partner/tours?view=application">{t('Đơn vị tour →', 'Tour operator →')}</Link><Link to="/partner/bus">{t('Nhà xe →', 'Bus operator →')}</Link></div></div><div className="rounded-2xl border border-line bg-surface p-5"><Lifebuoy size={22} className="text-herb" /><h2 id="support-title" className="mt-3 scroll-mt-36 font-bold">{t('Quyền truy cập & hỗ trợ', 'Access & support')}</h2><p className="mt-2 text-sm text-ink-muted">{t('Kiểm tra phạm vi được cấp hoặc liên hệ FoodTrip khi cần hỗ trợ.', 'Check your access scope or contact FoodTrip for help.')}</p><div className="mt-4 flex flex-wrap gap-x-4 text-sm font-semibold text-chili [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center hover:[&_a]:underline"><Link to="/permissions">{t('Xem quyền →', 'View access →')}</Link><Link to="/contact">{t('Liên hệ →', 'Contact →')}</Link></div></div></section>
    <div className="mt-9"><SecuritySettings key={`security-${user?.id}`} lang={lang} isAdmin={access.admin} /></div>
    <DeleteAccount key={`delete-${user?.id}`} lang={lang} />
  </div>
}
