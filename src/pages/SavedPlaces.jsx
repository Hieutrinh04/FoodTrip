import { personalPage, PersonalHeader, personalAction, CollectionFilters, personalField } from '../components/account/PersonalPage.jsx'
import { useEffect, useState } from 'react'
import { useToast } from '../components/ui/Toast.jsx'
import { Link } from 'react-router-dom'
import { BookmarkSimple, Compass, Star, MapPin, UserCircle } from '@phosphor-icons/react'
import CityPattern from '../components/CityPattern.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import AuthModal from '../components/auth/AuthModal.jsx'
import { getPlace, getCity, CATEGORY_LABEL } from '../data/destinations.js'
import { getSavedPlaceIds, setPlaceSaved } from '../lib/savedPlaces.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { searchKey } from '../lib/searchKey.js'

const C = {
  vi: {
    eyebrow: 'Địa điểm đã lưu',
    loading: 'Đang tải địa điểm đã lưu…', emptyTitle: 'Chưa lưu địa điểm nào',
    empty: 'Bấm “Lưu địa điểm” để xem lại tại đây.',
    explore: 'Khám phá địa điểm', remove: 'Bỏ lưu', error: 'Không tải được danh sách đã lưu. Hãy thử lại.',
    localHint: 'Đã lưu trên máy. Đăng nhập để đồng bộ.', login: 'Đăng nhập để đồng bộ',
  },
  en: {
    eyebrow: 'Saved places',
    loading: 'Loading saved places…', emptyTitle: 'No saved places yet',
    empty: 'When you find a place you like, choose “Save place” to keep it here.',
    explore: 'Explore places', remove: 'Remove', error: 'Saved places could not be loaded. Please try again.',
    localHint: 'This list is stored on this device. Log in to sync it to your account.', login: 'Log in to sync',
  },
}

export default function SavedPlaces() {
  const toast = useToast()
  const { lang } = useLanguage()
  const { user, hasAuth } = useAuth()
  const c = C[lang]
  const [status, setStatus] = useState('loading')
  const [places, setPlaces] = useState([])
  const [authOpen, setAuthOpen] = useState(false)

  const t = (vi, en) => lang === 'vi' ? vi : en
  const [query, setQuery] = useState('')
  const [city, setCity] = useState('')
  const [category, setCategory] = useState('')
  const [retry, setRetry] = useState(0)
  const [removing, setRemoving] = useState(null)
  const cities = [...new Set(places.map(p => p.city))]
  const categories = [...new Set(places.map(p => p.category))]
  const term = searchKey(query)
  const visible = places.filter(p =>
    (!city || p.city === city) && (!category || p.category === category) &&
    (!term || searchKey([p.name[lang], p.address?.[lang], getCity(p.city)?.name[lang]].join(' ')).includes(term)))
  const reset = () => { setQuery(''); setCity(''); setCategory('') }
  useEffect(() => {
    let cancelled = false
    setStatus('loading')
    getSavedPlaceIds(user?.id)
      .then((ids) => {
        if (cancelled) return
        setPlaces(ids.map(getPlace).filter(Boolean))
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) setStatus('error')
      })
    return () => { cancelled = true }
  }, [user?.id, retry])

  async function removePlace(placeId) {
    setRemoving(placeId)
    try {
      await setPlaceSaved({ userId: user?.id, placeId, saved: false })
      setPlaces(current => current.filter(p => p.id !== placeId))
      if (places.length === 1) reset()
      if (!places.some(p => p.id !== placeId && p.city === city)) setCity('')
      if (!places.some(p => p.id !== placeId && p.category === category)) setCategory('')
      toast.success({ vi: 'Đã bỏ lưu địa điểm.', en: 'Place removed from saved.' })
    } catch {
      toast.error({ vi: 'Chưa bỏ lưu được. Hãy thử lại.', en: 'Could not remove place. Please retry.' })
    } finally {
      setRemoving(null)
    }
  }

  return (
    <div className={personalPage}>
      <PersonalHeader icon={BookmarkSimple} tone="lantern" title={c.eyebrow}>
        {status === 'ready' && places.length > 0 && <Link to="/explore" className={personalAction + ' max-sm:hidden'}>
          <Compass size={18} />{c.explore}
        </Link>}
      </PersonalHeader>

      {!user && hasAuth && status === 'ready' && places.length > 0 && (
        <div className="mb-6 flex flex-col items-start justify-between gap-3 rounded-xl border border-lantern/30 bg-lantern/10 px-4 py-3 sm:flex-row sm:items-center">
          <p className="text-sm text-ink-muted">{c.localHint}</p>
          <button type="button" onClick={() => setAuthOpen(true)} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-4 py-2 font-utility text-xs font-semibold hover:border-chili hover:text-chili">
            <UserCircle size={14} />{c.login}
          </button>
        </div>
      )}

      {status === 'loading' && <Spinner label={c.loading} />}
      {status === 'error' && <p role="alert" className="mb-5 rounded-xl border border-chili/25 bg-chili/10 px-4 py-3 text-sm text-chili">{c.error} <button onClick={() => setRetry(n => n + 1)} className="underline">{t('Thử lại','Retry')}</button></p>}
      {status === 'ready' && places.length === 0 && (
        <EmptyState
          icon={BookmarkSimple}
          title={c.emptyTitle}
          body={c.empty}
          action={<Link to="/explore" className="inline-flex items-center gap-2 rounded-full bg-chili px-6 py-[13px] font-utility text-md font-semibold text-chili-ink shadow-soft"><Compass size={16} />{c.explore}</Link>}
        />
      )}
      {status === 'ready' && places.length > 0 && <>
        <CollectionFilters query={query} onQuery={setQuery} label={t('Tìm địa điểm','Search places')}
          placeholder={t('Tìm theo tên hoặc địa chỉ','Search by name or address')}
          count={visible.length} total={places.length} unit={t('địa điểm','places')}
          active={Boolean(city || category || query)} reset={reset}>
          <div className="grid min-w-0 grid-cols-2 gap-3">
          <select aria-label={t('Thành phố','City')} value={city} onChange={e => setCity(e.target.value)} className={personalField}>
            <option value="">{t('Mọi thành phố','All cities')}</option>
            {cities.map(id => <option key={id} value={id}>{getCity(id)?.name[lang] ?? id}</option>)}
          </select>
          <select aria-label={t('Loại địa điểm','Category')} value={category} onChange={e => setCategory(e.target.value)} className={personalField}>
            <option value="">{t('Tất cả loại','All types')}</option>
            {categories.map(id => <option key={id} value={id}>{CATEGORY_LABEL[id]?.[lang] ?? id}</option>)}
          </select>
          </div>
        </CollectionFilters>
        {!visible.length && <p className="rounded-xl border border-dashed border-line-strong p-8 text-center">{t('Không có địa điểm phù hợp. Hãy thử tên hoặc bộ lọc khác.','No matches. Try a different name or filter.')}</p>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map(place => {
            const destination = getCity(place.city)
            return <article key={place.id} className="relative overflow-hidden rounded-2xl border border-line bg-surface transition-shadow hover:shadow-soft">
              <Link to={'/place/' + place.id} className="group block h-full focus-visible:outline-offset-[-4px]">
                <div className="relative h-36 overflow-hidden bg-herb/10 sm:h-44">
                  <CityPattern pattern={destination?.pattern} accent={destination?.accent} className="h-full" />
                  {place.image && <img src={place.image} alt="" loading="lazy" onError={e => { e.currentTarget.hidden = true }}
                    className="absolute inset-0 size-full object-cover motion-safe:transition-transform group-hover:scale-105" />}
                  <span className="absolute bottom-3 left-3 rounded-full bg-surface px-3 py-1 text-xs font-bold text-herb">{CATEGORY_LABEL[place.category]?.[lang]}</span>
                </div>
                <div className="p-4">
                  <div className="flex items-center justify-between gap-2 text-sm font-semibold text-ink-muted">
                    <span className="flex items-center gap-1"><MapPin size={16} className="text-chili"/>{destination?.name[lang]}</span>
                    {place.rating != null && <span className="flex items-center gap-1 text-ink"><Star size={16} weight="fill" className="text-lantern"/>{place.rating.toFixed(1)}</span>}
                  </div>
                  <h2 className="my-1 text-lg font-bold group-hover:text-chili">{place.name[lang]}</h2>
                  <p className="line-clamp-2 text-sm leading-relaxed text-ink-muted">{place.shortDesc?.[lang] || place.address?.[lang]}</p>
                </div>
              </Link>
              <button disabled={!!removing} onClick={() => removePlace(place.id)} aria-label={c.remove + ' ' + place.name[lang]} title={c.remove}
                className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-surface text-chili shadow-soft hover:bg-chili hover:text-chili-ink disabled:opacity-60">
                <BookmarkSimple size={21} weight="fill" />
              </button>
            </article>
          })}
        </div>
      </>}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
    </div>
  )
}
