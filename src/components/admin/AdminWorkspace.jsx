import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CaretDown, MagnifyingGlass, SquaresFour } from '@phosphor-icons/react'
import { selectedSection } from '../../lib/portalView.js'

const groups = [
  { vi: 'Điều hành', en: 'Management', ids: ['operations', 'overview', 'bookings', 'payments', 'settlements'] },
  { vi: 'Đối tác & dịch vụ', en: 'Partners & services', ids: ['partners', 'tour-partners', 'bus', 'offers', 'events'] },
  { vi: 'Nội dung & hỗ trợ', en: 'Content & support', ids: ['community', 'videos', 'reviews', 'reports', 'messages', 'assistant', 'subscribers'] },
  { vi: 'Hệ thống', en: 'System', ids: ['users', 'security', 'system', 'audit'] },
]

function searchable(text) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').trim()
}

export default function AdminWorkspace({ sections, lang, children }) {
  const [params, setParams] = useSearchParams()
  const current = selectedSection(sections, params.get('tab'))
  const byId = new Map(sections.map(section => [section.id, section]))
  const active = byId.get(current)
  const title = lang === 'vi' ? 'Quản trị FoodTrip' : 'FoodTrip administration'
  const [filter, setFilter] = useState('')
  const menu = useRef(null)
  const query = searchable(filter)
  const matches = groups.map(group => ({
    ...group,
    ids: group.ids.filter(id => (searchable(byId.get(id)[lang]).includes(query) || searchable(group[lang]).includes(query))),
  })).filter(group => group.ids.length)

  useEffect(() => {
    const selected = menu.current?.querySelector('[aria-current="page"]')
    if (!selected || query) return
    const list = menu.current
    const offset = selected.getBoundingClientRect().top - list.getBoundingClientRect().top
    if (offset < 0 || offset + selected.offsetHeight > list.clientHeight) {
      list.scrollTop += offset - list.clientHeight / 2
    }
  }, [current, query])

  const open = id => {
    setFilter('')
    if (!byId.has(id) || id === current) return
    const next = new URLSearchParams(params)
    next.set('tab', id)
    setParams(next)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  return <div className="portal-workspace mx-auto grid max-w-[1440px] grid-cols-1 gap-4 px-4 py-5 sm:px-5 lg:grid-cols-[252px_minmax(0,1fr)] lg:gap-6 lg:px-8 lg:py-6">
    <nav aria-label={title} className="min-w-0 self-start rounded-2xl border border-line bg-surface lg:sticky lg:top-20 lg:max-h-[calc(100dvh-100px)] lg:flex lg:flex-col">
      <h1 className="flex items-center gap-2 px-4 pt-3 text-base font-bold lg:border-b lg:border-line lg:py-4">
        <SquaresFour size={22} weight="duotone" className="text-herb" />{title}
      </h1>
      <div className="relative p-3 lg:hidden">
        <select aria-label={lang === 'vi' ? 'Chọn mục quản trị' : 'Choose admin section'} value={current}
          onChange={event => open(event.target.value)}
          className="min-h-12 w-full min-w-0 appearance-none rounded-xl border border-line bg-herb/10 pl-3 pr-9 text-base font-semibold text-herb">
          {groups.map(group => <optgroup key={group.en} label={group[lang]}>
            {group.ids.map(id => <option key={id} value={id} className="bg-surface text-ink">{byId.get(id)[lang]}</option>)}
          </optgroup>)}
        </select>
        <CaretDown className="pointer-events-none absolute right-6 top-1/2 -translate-y-1/2 text-herb" />
      </div>
      <label className="mx-3 mt-3 hidden min-h-11 items-center gap-2 rounded-xl border border-line bg-paper px-3 focus-within:border-herb lg:flex">
        <MagnifyingGlass size={18} className="shrink-0 text-ink-muted" />
        <input type="search" value={filter} onChange={event => setFilter(event.target.value)}
          aria-label={lang === 'vi' ? 'Tìm mục quản trị' : 'Search admin sections'}
          placeholder={lang === 'vi' ? 'Tìm chức năng…' : 'Find a section…'}
          onKeyDown={event => {
            if (event.key === 'Escape') setFilter('')
          }}
          className="w-full min-w-0 bg-transparent text-sm" />
      </label>
      <div ref={menu} className="hidden min-h-0 overflow-y-auto p-2 lg:block">
        {!matches.length && <p role="status" className="p-3 text-sm text-ink-muted">{lang === 'vi' ? 'Không tìm thấy chức năng.' : 'No matching sections.'}</p>}
        {matches.map(group => <div key={group.en} className="mb-2">
          <p className="px-3 pb-2 pt-3 text-xs font-bold uppercase tracking-wide text-ink-muted">{group[lang]}</p>
          {group.ids.map(id => {
            const item = byId.get(id)
            const Icon = item.icon
            return <button key={id} type="button" onClick={() => open(id)} aria-controls="portal-content"
              aria-current={id === current ? 'page' : undefined}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold text-ink-muted hover:bg-paper aria-[current=page]:bg-herb aria-[current=page]:text-herb-ink">
              <Icon className="shrink-0" size={19} weight={id === current ? 'fill' : 'regular'} />{item[lang]}
            </button>
          })}
        </div>)}
      </div>
    </nav>
    <section key={current} id="portal-content" aria-label={active[lang]} className="min-w-0 [overflow-wrap:anywhere]">
      {children(current, open)}
    </section>
  </div>
}
