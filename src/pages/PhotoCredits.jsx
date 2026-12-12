import { useEffect, useState } from 'react'
import { loadCredits } from '../lib/photoCredits.js'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import Spinner from '../components/ui/Spinner.jsx'

/** Every freely licensed photo FoodTrip ships, with its author, licence and source. */
export default function PhotoCredits() {
  const { lang } = useLanguage()
  const t = (vi, en) => (lang === 'vi' ? vi : en)
  const [rows, setRows] = useState(null)
  useEffect(() => { document.title = lang === 'vi' ? 'Nguồn ảnh — FoodTrip' : 'Photo credits — FoodTrip' }, [lang])
  useEffect(() => {
    let active = true
    loadCredits().then((all) => { if (active) setRows([...all].sort(([a], [b]) => a.localeCompare(b))) })
    return () => { active = false }
  }, [])
  return (
    <div className="stagger-in mx-auto max-w-[1100px] px-5 py-10 md:px-8 md:py-14">
      <span className="eyebrow eyebrow-tick">{t('Giấy phép ảnh', 'Image licences')}</span>
      <h1 className="mb-3 mt-3 text-3xl font-bold md:text-4xl">{t('Nguồn ảnh', 'Photo credits')}</h1>
      <p className="mb-6 max-w-[70ch] text-ink-muted">{t(
        'Ảnh minh hoạ tour, điểm đến và khu vực quanh cơ sở lưu trú lấy từ Wikimedia Commons theo giấy phép tự do, thu nhỏ về chiều rộng 1024px và không chỉnh sửa khác. Ảnh do đối tác tự đăng thuộc quyền của đối tác.',
        'Illustrative photos of tours, destinations and the area around properties come from Wikimedia Commons under free licences, resized to 1024px wide and otherwise unchanged. Photos partners upload belong to them.',
      )}</p>
      {!rows ? <Spinner label="…" /> : (
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-paper-2 font-utility text-xs uppercase tracking-wide text-ink-muted">
              <tr><th className="px-3 py-2">{t('Ảnh', 'Photo')}</th><th className="px-3 py-2">{t('Tác giả', 'Author')}</th><th className="px-3 py-2">{t('Giấy phép', 'Licence')}</th><th className="px-3 py-2">{t('Nguồn', 'Source')}</th></tr>
            </thead>
            <tbody>
              {rows.map(([path, c]) => (
                <tr key={path} className="border-t border-line align-top">
                  <td className="px-3 py-2"><div className="flex items-center gap-3"><img src={path} alt="" loading="lazy" className="h-12 w-16 shrink-0 rounded object-cover" /><span className="break-all font-utility text-xs text-ink-muted">{path}</span></div></td>
                  <td className="px-3 py-2">{c.author ?? '—'}</td>
                  <td className="px-3 py-2">{c.licenceUrl ? <a href={c.licenceUrl} target="_blank" rel="noopener noreferrer license" className="underline hover:text-chili">{c.licence}</a> : (c.licence ?? '—')}</td>
                  <td className="px-3 py-2">{c.source ? <a href={c.source} target="_blank" rel="noopener noreferrer" className="underline hover:text-chili">Wikimedia Commons</a> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
