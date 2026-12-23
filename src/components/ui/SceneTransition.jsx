import { useLayoutEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useMotionPreference } from '../../motion/MotionPreference.jsx'
import { sceneOf } from '../../lib/scenes.js'

// A short accent on section changes. Leave filters, anchors and 3D sessions alone.
export default function SceneTransition() {
  const { pathname } = useLocation()
  const { effective } = useMotionPreference()
  const scene = sceneOf(pathname)
  const last = useRef(scene)
  const bar = useRef(null)

  useLayoutEffect(() => {
    const changed = last.current !== scene
    last.current = scene
    if (!changed || effective !== 'on' || pathname.startsWith('/explore/3d/')) return
    const animation = bar.current?.animate?.([
      { transform: 'scaleX(0)', opacity: 1 },
      { transform: 'scaleX(.86)', opacity: 1, offset: .62 },
      { transform: 'scaleX(1)', opacity: 0 },
    ], { duration: 480, easing: 'cubic-bezier(.2,.65,.3,1)' })
    return () => animation?.cancel()
  }, [scene, pathname, effective])

  return <div ref={bar} className="ft-route-accent no-print" aria-hidden="true" />
}
