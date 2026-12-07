import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { sceneOf } from '../../lib/scenes.js'

/**
 * A curtain that lifts when the visitor moves to another part of the site
 * (home → city → tour), not on the first load, not when only the query or the
 * hash changes, and not between pages of the same part. It never blocks a
 * click, and it is not drawn at all with reduced motion (see index.css).
 */
export default function SceneTransition() {
  const { pathname } = useLocation()
  const scene = sceneOf(pathname)
  const last = useRef(scene)
  const [run, setRun] = useState(0)

  useEffect(() => {
    if (last.current === scene) return
    last.current = scene
    setRun((n) => n + 1)
  }, [scene])

  if (!run) return null
  return (
    <div key={run} className="scene-wipe" aria-hidden="true" onAnimationEnd={(e) => { if (e.target === e.currentTarget && !e.pseudoElement) setRun(0) }}>
      <span className="scene-wipe-mark">FoodTrip</span>
    </div>
  )
}
