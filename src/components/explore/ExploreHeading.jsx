import { PageTitle } from '../account/PersonalPage.jsx'
import { Compass, CubeFocus, ForkKnife } from '@phosphor-icons/react'
import { useSearchParams } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { EXPLORE_3D_VIEW } from '../../lib/exploreUrl.js'
import { useExploreView } from '../../hooks/useExploreView.js'

const C = {
  vi: { label: 'Chế độ khám phá', places: 'Quán ăn & bản đồ', landmarks: 'Công trình 3D', fresh: 'Mới' },
  en: { label: 'Explore mode', places: 'Places & map', landmarks: '3D landmarks', fresh: 'New' },
}

/**
 * The switch between Explore's two views. The food map's filters stay in the
 * address while the 3D view is open, so coming back finds them as they were.
 */
export function ExploreTabs() {
  const { lang } = useLanguage()
  const c = C[lang]
  const view = useExploreView()
  const [, setParams] = useSearchParams()
  const go = (next) => setParams((p) => {
    const q = new URLSearchParams(p)
    if (next === EXPLORE_3D_VIEW) q.set('view', EXPLORE_3D_VIEW)
    else { q.delete('view'); q.delete('o') }
    return q
  })
  const tab = (id, Icon, label, badge) => (
    <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => view !== id && go(id)}
      className={`press inline-flex items-center justify-center gap-1.5 rounded-full px-2 py-2 font-display text-sm sm:px-4 font-semibold transition-colors ${view === id ? 'bg-herb text-herb-ink' : 'text-ink-muted hover:text-chili'}`}>
      <Icon size={16} weight={view === id ? 'fill' : 'regular'} />{label}
      {badge && <span className={`hidden sm:inline rounded-full px-1.5 py-0.5 text-micro font-bold ${view === id ? 'bg-chili text-chili-ink' : 'bg-chili/15 text-chili'}`}>{badge}</span>}
    </button>
  )
  return (
    <div role="tablist" aria-label={c.label} className="explore-tabs">
      {tab('places', ForkKnife, c.places)}
      {tab(EXPLORE_3D_VIEW, CubeFocus, c.landmarks, c.fresh)}
    </div>
  )
}

/** Explore's heading, the same on both views: title, a line about the view, the tabs, and the view's own controls. */
export default function ExploreHeading({ title, sub, children }) {
  const view = useExploreView()
  return (
    <header className="explore-heading">
      <div className="explore-heading-inner">
        <div className="min-w-0">
          <PageTitle icon={view === EXPLORE_3D_VIEW ? CubeFocus : Compass} title={title} />
          <p className="ml-14 hidden sm:block max-w-[70ch] text-sm text-ink-muted">{sub}</p>
        </div>
        <div className="explore-heading-controls">
          <ExploreTabs />
          {children}
        </div>
      </div>
    </header>
  )
}
