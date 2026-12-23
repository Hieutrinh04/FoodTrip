import { useEffect, useState } from 'react'
import { loadCredits } from '../lib/photoCredits.js'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { MagnifyingGlass } from '@phosphor-icons/react'
import Spinner from '../components/ui/Spinner.jsx'

/** Every freely licensed photo FoodTrip ships, with its author, licence and source. */
export default function PhotoCredits() {
  const { lang } = useLanguage()
  const t = (vi, en) => (lang === 'vi' ? vi : en)
  const [rows, setRows] = useState(null)
  const [query, setQuery] = useState('')
  const search = query.trim().toLocaleLowerCase()
  const matches = search ? rows?.filter(([path, credit]) =>
    [path, credit.author, credit.licence].some(value => value?.toLocaleLowerCase().includes(search))
  ) : rows
  const prompt = t('Tìm ảnh, tác giả hoặc giấy phép', 'Find a photo, author or licence')
  useEffect(() => { document.title = lang === 'vi' ? 'Nguồn ảnh — FoodTrip' : 'Photo credits — FoodTrip' }, [lang])
  useEffect(() => {
    let active = true
    loadCredits().then((all) => { if (active) setRows([...all].sort(([a], [b]) => a.localeCompare(b))) })
    return () => { active = false }
  }, [])
  return (
    <div className="stagger-in mx-auto max-w-[1100px] px-4 py-6 md:px-8 md:py-10">
      <span className="eyebrow eyebrow-tick">{t('Giấy phép ảnh', 'Image licences')}</span>
      <h1 className="mb-3 mt-3 text-3xl font-bold md:text-4xl">{t('Nguồn ảnh', 'Photo credits')}</h1>
      <p className="mb-6 max-w-[70ch] text-ink-muted">{t(
        'Ảnh minh hoạ tour, điểm đến và khu vực quanh cơ sở lưu trú lấy từ Wikimedia Commons theo giấy phép tự do, thu nhỏ về chiều rộng 1024px và không chỉnh sửa khác. Ảnh do đối tác tự đăng thuộc quyền của đối tác.',
        'Illustrative photos of tours, destinations and the area around properties come from Wikimedia Commons under free licences, resized to 1024px wide and otherwise unchanged. Photos partners upload belong to them.',
      )}</p>
      {!rows ? <Spinner label="…" /> : (
        <div className="rounded-2xl border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4">
            <label className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-line-strong bg-paper/60 px-3 focus-within:border-herb sm:max-w-md">
              <MagnifyingGlass size={18} className="shrink-0 text-herb" />
              <input type="search" aria-label={prompt} placeholder={prompt} value={query} onChange={event => setQuery(event.target.value)}
                className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none" />
            </label>
            <span role="status" className="text-sm font-medium tabular-nums text-ink-muted">{matches.length} / {rows.length} {t('ảnh', 'photos')}</span>
          </div>
          <table className="w-full table-fixed text-left text-sm [overflow-wrap:anywhere] max-md:block">
            <thead className="bg-paper-2 text-xs text-ink-muted max-md:sr-only md:[&_th:first-child]:w-[40%]">
              <tr><th className="px-3 py-2">{t('Ảnh', 'Photo')}</th><th className="px-3 py-2">{t('Tác giả', 'Author')}</th><th className="px-3 py-2">{t('Giấy phép', 'Licence')}</th><th className="px-3 py-2">{t('Nguồn', 'Source')}</th></tr>
            </thead>
            <tbody className="max-md:block">
              {matches.map(([path, c]) => (
                <tr key={path} className="border-t border-line align-middle max-md:grid max-md:gap-1 max-md:p-4">
                  <td className="mb-2 md:m-0 md:p-3"><div className="flex items-center gap-3"><img src={path} alt="" loading="lazy" className="h-14 w-20 shrink-0 rounded-lg object-cover" /><span className="font-medium">{path}</span></div></td>
                  <td className="flex flex-wrap items-center gap-x-2 md:table-cell md:p-3"><span className="text-xs text-ink-muted md:hidden">{t('Tác giả', 'Author')}</span>{c.author ?? '—'}</td>
                  <td className="flex flex-wrap items-center gap-x-2 md:table-cell md:p-3"><span className="text-xs text-ink-muted md:hidden">{t('Giấy phép', 'Licence')}</span>{c.licenceUrl ? <a href={c.licenceUrl} target="_blank" rel="noopener noreferrer license" className="inline-flex min-h-11 items-center font-medium text-herb underline underline-offset-4 hover:text-chili">{c.licence}</a> : (c.licence ?? '—')}</td>
                  <td className="flex flex-wrap items-center gap-x-2 md:table-cell md:p-3"><span className="text-xs text-ink-muted md:hidden">{t('Nguồn', 'Source')}</span>{c.source ? <a href={c.source} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium text-herb underline underline-offset-4 hover:text-chili">Wikimedia Commons</a> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!matches.length && <p className="border-t border-line p-6 text-center text-ink-muted">{t('Không tìm thấy ảnh phù hợp.', 'No matching photos.')}</p>}
        </div>
      )}
    </div>
  )
}
