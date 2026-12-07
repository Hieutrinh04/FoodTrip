import { lazy, Suspense } from 'react'
import { SpinnerGap } from '@phosphor-icons/react'
import { useExploreView } from '../hooks/useExploreView.js'
import './Explore.css'

const Explore = lazy(() => import('./Explore.jsx'))
const Explore3D = lazy(() => import('./Explore3D.jsx'))

/** /explore — the food map, or (?view=3d) Việt Nam's landmarks in 3D; a tab in the heading switches. */
export default function ExploreHub() {
  const view = useExploreView()
  return (
    <Suspense fallback={<div role="status" className="explore-page grid place-items-center text-ink-muted"><SpinnerGap size={28} className="animate-spin" /></div>}>
      {view === '3d' ? <Explore3D /> : <Explore />}
    </Suspense>
  )
}
