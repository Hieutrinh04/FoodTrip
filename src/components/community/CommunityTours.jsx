import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CaretRight } from '@phosphor-icons/react'
import { supabase } from '../../lib/supabaseClient.js'
import { tourMoney } from '../../lib/tours.js'
import RemoteImage from '../ui/RemoteImage.jsx'
import { useCommunityText } from './communityUi.js'

const PAGE_SIZE = 2

// Tours have their own cursor and never consume a member post's place in the feed.
export default function CommunityTours() {
  const t = useCommunityText()
  const [rows, setRows] = useState([])
  const [cursor, setCursor] = useState(null)
  const [status, setStatus] = useState('loading')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const { data, error } = await supabase.rpc('community_tour_feed', {
          p_before: cursor?.created_at ?? null, p_before_id: cursor?.id ?? null,
          p_limit: PAGE_SIZE + 1, p_search: '',
        }).abortSignal(controller.signal)
        if (controller.signal.aborted) return
        if (error || !Array.isArray(data)) throw new Error('tour-feed')
        const page = data.slice(0, PAGE_SIZE)
        setRows(previous => [...previous, ...page])
        setStatus(data.length > PAGE_SIZE ? 'more' : 'done')
      } catch {
        if (!controller.signal.aborted) setStatus('error')
      }
    }
    load()
    return () => controller.abort()
  }, [cursor, retry])

  if (!rows.length) return null
  return <section className="community-partner-tours" aria-labelledby="partner-tours-title">
    <h2 id="partner-tours-title" className="text-base font-semibold">{t('Tour từ đối tác', 'Partner tours')}</h2>
    {rows.map(tour => <Link key={tour.id} to={`/tour/${tour.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-herb">
      {tour.cover_url && <RemoteImage src={tour.cover_url} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" />}
      <span className="min-w-0 flex-1">
        <strong className="block text-sm">{tour.title}</strong>
        <span className="text-xs text-ink-muted">{[tour.destination, tour.operator_name, tour.from_price != null && t('Từ ', 'From ') + tourMoney(tour.from_price)].filter(Boolean).join(' · ')}</span>
      </span>
      <CaretRight size={16} className="shrink-0" />
    </Link>)}
    {status !== 'done' && <button type="button" className="community-button community-load-more" disabled={status === 'loading'}
      onClick={() => {
        setStatus('loading')
        if (status === 'error') setRetry(value => value + 1)
        else setCursor(rows.at(-1))
      }}>
      {status === 'error' ? t('Thử tải lại tour', 'Retry loading tours') : status === 'loading' ? t('Đang tải…', 'Loading…') : t('Xem thêm tour', 'More tours')}
    </button>}
  </section>
}
