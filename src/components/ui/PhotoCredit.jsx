import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadCredits, mediaPath } from '../../lib/photoCredits.js'
import { useLanguage } from '../../i18n/LanguageContext.jsx'

/**
 * The author and licence of a FoodTrip-shipped photo, as its licence requires.
 * Renders nothing for photos a partner or a search provider supplied.
 */
export default function PhotoCredit({ src, className = '' }) {
  const { lang } = useLanguage()
  const path = mediaPath(src)
  const [credit, setCredit] = useState(null)
  useEffect(() => {
    let active = true
    setCredit(null)
    if (path) loadCredits().then((all) => { if (active) setCredit(all.get(path) ?? null) })
    return () => { active = false }
  }, [path])
  if (!credit) return null
  const label = lang === 'vi' ? 'Ảnh' : 'Photo'
  return (
    <p className={`font-utility text-2xs text-ink-faint ${className}`}>
      {label}: {credit.source ? <a href={credit.source} target="_blank" rel="noopener noreferrer" className="underline hover:text-chili">{credit.author ?? 'Wikimedia Commons'}</a> : (credit.author ?? 'Wikimedia Commons')}
      {credit.licence && <>, {credit.licenceUrl ? <a href={credit.licenceUrl} target="_blank" rel="noopener noreferrer license" className="underline hover:text-chili">{credit.licence}</a> : credit.licence}</>}
      {' · '}<Link to="/ghi-cong-anh" className="underline hover:text-chili">{lang === 'vi' ? 'Nguồn ảnh' : 'Photo credits'}</Link>
    </p>
  )
}
